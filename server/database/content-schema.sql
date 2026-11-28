-- Public articles served by the Nuxt content repository.
-- Keep Markdown as the canonical body so SSR, RSS and llms-full share one source.
CREATE TABLE IF NOT EXISTS content_articles (
  id INTEGER PRIMARY KEY CHECK (id > 0),
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL CHECK (length(trim(title)) > 0),
  markdown TEXT NOT NULL,
  cover_url TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL CHECK (length(created_at) = 10),
  updated_at TEXT,
  category TEXT NOT NULL DEFAULT '随笔',
  tags_json TEXT NOT NULL DEFAULT '[]'
    CHECK (json_valid(tags_json) AND json_type(tags_json) = 'array'),
  summary TEXT NOT NULL DEFAULT '',
  -- Optional, additive revision records. Older rows and older deployed workers
  -- continue to work while the migration is applied.
  revisions_json TEXT NOT NULL DEFAULT '[]'
    CHECK (json_valid(revisions_json) AND json_type(revisions_json) = 'array'),
  status TEXT NOT NULL DEFAULT 'published'
    CHECK (status IN ('draft', 'published', 'archived'))
);

CREATE INDEX IF NOT EXISTS idx_content_articles_published
  ON content_articles (status, created_at DESC, slug ASC);

CREATE INDEX IF NOT EXISTS idx_content_articles_category
  ON content_articles (category, created_at DESC)
  WHERE status = 'published';


-- Additive migration for an existing blackstar-content database. Re-running it
-- is harmless; SQLite reports a duplicate column, which you can ignore.
-- ALTER TABLE content_articles
--   ADD COLUMN revisions_json TEXT NOT NULL DEFAULT '[]'
--   CHECK (json_valid(revisions_json) AND json_type(revisions_json) = 'array');