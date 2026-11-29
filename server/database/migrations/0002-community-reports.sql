-- Add private community moderation reports. Safe to apply to existing databases.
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
