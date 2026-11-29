-- 留言板表。放在 D1 上，让访客看到彼此写下的内容，而不是各存各的浏览器。
--
-- 设计取舍：
--   * `delete_hash` 存的是删除令牌的 SHA-256，删留言时用它校验所有权，
--     数据库里不出现明文令牌；令牌只发给发布者本人。
--   * `ip_hash` 同样只存哈希，仅用于按来源限流。
--   * `status` 保留字段：将来要加审核时，把 'visible' 之外的记录过滤掉即可，
--     不必改表结构。
CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  text TEXT NOT NULL,
  emoji TEXT NOT NULL,
  created_at TEXT NOT NULL,
  delete_hash TEXT NOT NULL,
  ip_hash TEXT,
  status TEXT NOT NULL DEFAULT 'visible'
);

CREATE INDEX IF NOT EXISTS idx_messages_created_at ON messages (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_ip_created ON messages (ip_hash, created_at DESC);

-- Article comments share the same optional MESSAGE_DB binding. Comments keep
-- the article slug rather than a numeric content id so the feature works for
-- both Markdown and D1-backed articles during the Nuxt migration.
CREATE TABLE IF NOT EXISTS article_comments (
  id TEXT PRIMARY KEY,
  article_slug TEXT NOT NULL,
  parent_id TEXT,
  name TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at TEXT NOT NULL,
  delete_hash TEXT NOT NULL,
  ip_hash TEXT,
  status TEXT NOT NULL DEFAULT 'visible',
  like_count INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_article_comments_article
  ON article_comments (article_slug, status, created_at DESC);
-- Include the id tie-breaker so cursor pages with equal timestamps use an
-- indexed tuple range without sorting every comment in a busy article.
CREATE INDEX IF NOT EXISTS idx_article_comments_page
  ON article_comments (article_slug, status, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_article_comments_parent
  ON article_comments (parent_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_article_comments_ip_created
  ON article_comments (ip_hash, created_at DESC);

-- Private moderation reports. The report stores target references, not copies
-- of public content. reporter_hash is used only for idempotency and throttling.
CREATE TABLE IF NOT EXISTS community_reports (
  id TEXT PRIMARY KEY,
  target_kind TEXT NOT NULL CHECK (target_kind IN ('comment', 'message')),
  target_id TEXT NOT NULL,
  article_slug TEXT,
  reason TEXT NOT NULL CHECK (reason IN ('spam', 'abuse', 'privacy', 'other')),
  details TEXT,
  reporter_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'resolved', 'dismissed')),
  resolved_at TEXT,
  CHECK ((target_kind = 'comment' AND article_slug IS NOT NULL) OR (target_kind = 'message' AND article_slug IS NULL)),
  CHECK ((status = 'pending' AND resolved_at IS NULL) OR (status IN ('resolved', 'dismissed') AND resolved_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS idx_community_reports_status_created
  ON community_reports (status, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_community_reports_reporter_created
  ON community_reports (reporter_hash, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_community_reports_pending_dedupe
  ON community_reports (target_kind, COALESCE(article_slug, ''), target_id, reporter_hash)
  WHERE status = 'pending';
