-- Empty D1 only. Existing 2.x sites start at 0002.
CREATE TABLE anime_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  cover TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'watching',
  progress INTEGER DEFAULT 0,
  total_episodes INTEGER DEFAULT 0,
  rating REAL DEFAULT 0,
  comment TEXT DEFAULT '',
  link TEXT DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id INTEGER NOT NULL,
  parent_id INTEGER DEFAULT NULL,
  author_name TEXT NOT NULL,
  author_email TEXT DEFAULT '',
  author_avatar TEXT DEFAULT '',
  author_url TEXT DEFAULT '',
  is_admin INTEGER NOT NULL DEFAULT 0,
  content TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'approved',
  replied_by_alice INTEGER NOT NULL DEFAULT 0,
  ip_hash TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE
);
CREATE INDEX idx_comments_post ON comments(post_id, status, created_at ASC);
CREATE INDEX idx_comments_unread ON comments(status, is_admin, replied_by_alice, created_at DESC);
CREATE TABLE custom_pages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  icon TEXT DEFAULT '✨',
  description TEXT DEFAULT '',
  content TEXT NOT NULL,
  show_in_nav INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 100,
  enabled INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE custom_widgets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  widget_key TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  icon TEXT DEFAULT '🎀',
  placement TEXT NOT NULL DEFAULT 'sidebar',
  widget_type TEXT NOT NULL DEFAULT 'markdown',
  content TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 100,
  enabled INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE friends (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  avatar TEXT DEFAULT '',
  description TEXT DEFAULT '',
  tag TEXT DEFAULT '茶会常客',
  sort_order INTEGER NOT NULL DEFAULT 100,
  enabled INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  content TEXT NOT NULL,
  cover_image TEXT DEFAULT '',
  category TEXT NOT NULL DEFAULT '日常日记',
  tags TEXT NOT NULL DEFAULT '[]',
  mood TEXT DEFAULT '',
  weather TEXT DEFAULT '',
  source_group TEXT DEFAULT '',
  pinned INTEGER NOT NULL DEFAULT 0,
  draft INTEGER NOT NULL DEFAULT 0,
  views INTEGER NOT NULL DEFAULT 0,
  likes INTEGER NOT NULL DEFAULT 0,
  word_count INTEGER NOT NULL DEFAULT 0,
  reading_time INTEGER NOT NULL DEFAULT 1,
  published_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_posts_published ON posts(draft, pinned DESC, published_at DESC);
CREATE INDEX idx_posts_category ON posts(draft, category, published_at DESC);
CREATE TABLE site_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE VIRTUAL TABLE posts_fts USING fts5(
  title,
  description,
  content,
  tags,
  category,
  content='posts',
  content_rowid='id',
  tokenize='unicode61'
);
CREATE TRIGGER posts_ai AFTER INSERT ON posts BEGIN
  INSERT INTO posts_fts(rowid, title, description, content, tags, category)
  VALUES (new.id, new.title, new.description, new.content, new.tags, new.category);
END;
CREATE TRIGGER posts_ad AFTER DELETE ON posts BEGIN
  INSERT INTO posts_fts(posts_fts, rowid, title, description, content, tags, category)
  VALUES ('delete', old.id, old.title, old.description, old.content, old.tags, old.category);
END;
CREATE TRIGGER posts_au AFTER UPDATE ON posts BEGIN
  INSERT INTO posts_fts(posts_fts, rowid, title, description, content, tags, category)
  VALUES ('delete', old.id, old.title, old.description, old.content, old.tags, old.category);
  INSERT INTO posts_fts(rowid, title, description, content, tags, category)
  VALUES (new.id, new.title, new.description, new.content, new.tags, new.category);
END;
