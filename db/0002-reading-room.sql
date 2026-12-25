-- Apply before 3.x. Idempotent, no changes to posts, comments or settings.
CREATE INDEX IF NOT EXISTS idx_posts_chronological ON posts(draft, published_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_posts_feed ON posts(draft, pinned DESC, published_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_comment_tree ON comments(parent_id, post_id);
CREATE TABLE IF NOT EXISTS site_state (
  id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL DEFAULT 1,
  published INTEGER NOT NULL, words INTEGER NOT NULL, views INTEGER NOT NULL, comments INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS post_labels (
  kind TEXT NOT NULL, label TEXT NOT NULL, post_id INTEGER NOT NULL, pinned INTEGER NOT NULL,
  published_at TEXT NOT NULL, PRIMARY KEY(post_id,kind,label)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_label_feed ON post_labels(kind,label,pinned DESC,published_at DESC,post_id DESC);
CREATE TABLE IF NOT EXISTS label_counts (
  kind TEXT NOT NULL, label TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY(kind,label)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_label_counts ON label_counts(kind,n DESC,label);
CREATE TABLE IF NOT EXISTS publish_receipts (
  request_key TEXT PRIMARY KEY, signature TEXT NOT NULL, slug TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_receipt_expiry ON publish_receipts(created_at);
CREATE INDEX IF NOT EXISTS idx_receipt_slug ON publish_receipts(slug);
DROP TRIGGER IF EXISTS posts_au;
CREATE TRIGGER posts_au AFTER UPDATE OF title, description, content, tags, category ON posts
WHEN new.title IS NOT old.title OR new.description IS NOT old.description
  OR new.content IS NOT old.content OR new.tags IS NOT old.tags OR new.category IS NOT old.category BEGIN
  INSERT INTO posts_fts(posts_fts, rowid, title, description, content, tags, category)
  VALUES ('delete', old.id, old.title, old.description, old.content, old.tags, old.category);
  INSERT INTO posts_fts(rowid, title, description, content, tags, category)
  VALUES (new.id, new.title, new.description, new.content, new.tags, new.category);
END;
CREATE TRIGGER IF NOT EXISTS tea_post_insert AFTER INSERT ON posts BEGIN
  UPDATE site_state SET revision=revision+1, published=published+(new.draft=0), words=words+(new.draft=0)*new.word_count, views=views+(new.draft=0)*new.views WHERE id=1;
  INSERT INTO post_labels SELECT 'category', new.category, new.id, new.pinned, new.published_at WHERE new.draft=0;
  INSERT INTO post_labels SELECT DISTINCT 'tag', trim(j.value), new.id, new.pinned, new.published_at
  FROM json_each(CASE WHEN json_valid(new.tags) THEN new.tags ELSE '[]' END) AS j
  WHERE new.draft=0 AND j.type='text' AND trim(j.value)<>'';
END;
CREATE TRIGGER IF NOT EXISTS tea_comment_insert AFTER INSERT ON comments BEGIN
  UPDATE site_state SET revision=revision+1, comments=comments+(new.status='approved') WHERE id=1;
END;
CREATE TRIGGER IF NOT EXISTS tea_custom_pages_insert AFTER INSERT ON custom_pages BEGIN
  UPDATE site_state SET revision=revision+1 WHERE id=1;
END;
CREATE TRIGGER IF NOT EXISTS tea_custom_widgets_insert AFTER INSERT ON custom_widgets BEGIN
  UPDATE site_state SET revision=revision+1 WHERE id=1;
END;
CREATE TRIGGER IF NOT EXISTS tea_site_settings_insert AFTER INSERT ON site_settings BEGIN
  UPDATE site_state SET revision=revision+1 WHERE id=1;
END;
CREATE TRIGGER IF NOT EXISTS tea_friends_insert AFTER INSERT ON friends BEGIN
  UPDATE site_state SET revision=revision+1 WHERE id=1;
END;
CREATE TRIGGER IF NOT EXISTS tea_anime_items_insert AFTER INSERT ON anime_items BEGIN
  UPDATE site_state SET revision=revision+1 WHERE id=1;
END;
-- A combined edit + view change must only count the view delta once.
DROP TRIGGER IF EXISTS tea_post_update;
CREATE TRIGGER tea_post_update AFTER UPDATE OF slug,title,description,content,cover_image,category,tags,mood,weather,pinned,draft,word_count,reading_time,published_at,updated_at ON posts BEGIN
  UPDATE site_state SET revision=revision+1, published=published+(new.draft=0)-(old.draft=0), words=words+(new.draft=0)*new.word_count-(old.draft=0)*old.word_count, views=views+CASE WHEN new.draft=old.draft THEN 0 WHEN new.draft=0 THEN new.views ELSE -old.views END WHERE id=1;
END;
-- A title or text edit should not rewrite all label associations.
CREATE TRIGGER IF NOT EXISTS tea_post_relabel AFTER UPDATE OF category,tags,pinned,draft,published_at ON posts
WHEN old.category IS NOT new.category OR old.tags IS NOT new.tags OR old.pinned IS NOT new.pinned
  OR old.draft IS NOT new.draft OR old.published_at IS NOT new.published_at BEGIN
  DELETE FROM post_labels WHERE post_id=old.id;
  INSERT INTO post_labels SELECT 'category', new.category, new.id, new.pinned, new.published_at WHERE new.draft=0;
  INSERT INTO post_labels SELECT DISTINCT 'tag', trim(j.value), new.id, new.pinned, new.published_at
  FROM json_each(CASE WHEN json_valid(new.tags) THEN new.tags ELSE '[]' END) AS j
  WHERE new.draft=0 AND j.type='text' AND trim(j.value)<>'';
END;
CREATE TRIGGER IF NOT EXISTS tea_comment_update AFTER UPDATE ON comments BEGIN
  UPDATE site_state SET revision=revision+1, comments=comments+(new.status='approved')-(old.status='approved') WHERE id=1;
END;
CREATE TRIGGER IF NOT EXISTS tea_custom_pages_update AFTER UPDATE ON custom_pages BEGIN
  UPDATE site_state SET revision=revision+1 WHERE id=1;
END;
CREATE TRIGGER IF NOT EXISTS tea_custom_widgets_update AFTER UPDATE ON custom_widgets BEGIN
  UPDATE site_state SET revision=revision+1 WHERE id=1;
END;
CREATE TRIGGER IF NOT EXISTS tea_site_settings_update AFTER UPDATE ON site_settings BEGIN
  UPDATE site_state SET revision=revision+1 WHERE id=1;
END;
CREATE TRIGGER IF NOT EXISTS tea_friends_update AFTER UPDATE ON friends BEGIN
  UPDATE site_state SET revision=revision+1 WHERE id=1;
END;
CREATE TRIGGER IF NOT EXISTS tea_anime_items_update AFTER UPDATE ON anime_items BEGIN
  UPDATE site_state SET revision=revision+1 WHERE id=1;
END;
DROP TRIGGER IF EXISTS tea_post_delete;
CREATE TRIGGER tea_post_delete AFTER DELETE ON posts BEGIN
  UPDATE publish_receipts SET slug='' WHERE slug=old.slug;
  UPDATE site_state SET revision=revision+1, published=published-(old.draft=0), words=words-(old.draft=0)*old.word_count, views=views-(old.draft=0)*old.views WHERE id=1;
  DELETE FROM post_labels WHERE post_id=old.id;
END;
CREATE TRIGGER IF NOT EXISTS tea_comment_delete AFTER DELETE ON comments BEGIN
  UPDATE site_state SET revision=revision+1, comments=comments-(old.status='approved') WHERE id=1;
END;
CREATE TRIGGER IF NOT EXISTS tea_custom_pages_delete AFTER DELETE ON custom_pages BEGIN
  UPDATE site_state SET revision=revision+1 WHERE id=1;
END;
CREATE TRIGGER IF NOT EXISTS tea_custom_widgets_delete AFTER DELETE ON custom_widgets BEGIN
  UPDATE site_state SET revision=revision+1 WHERE id=1;
END;
CREATE TRIGGER IF NOT EXISTS tea_site_settings_delete AFTER DELETE ON site_settings BEGIN
  UPDATE site_state SET revision=revision+1 WHERE id=1;
END;
CREATE TRIGGER IF NOT EXISTS tea_friends_delete AFTER DELETE ON friends BEGIN
  UPDATE site_state SET revision=revision+1 WHERE id=1;
END;
CREATE TRIGGER IF NOT EXISTS tea_anime_items_delete AFTER DELETE ON anime_items BEGIN
  UPDATE site_state SET revision=revision+1 WHERE id=1;
END;
CREATE TRIGGER IF NOT EXISTS tea_views AFTER UPDATE OF views ON posts WHEN new.draft=0 AND old.draft=0 AND new.views!=old.views BEGIN
  UPDATE site_state SET views=views+new.views-old.views WHERE id=1;
END;

-- Rebuild derived data once (safe to rerun after manual imports).
-- A bulk rebuild aggregates each label only once. Keep the whole file in a single D1 batch.
DROP TRIGGER IF EXISTS tea_label_add;
DROP TRIGGER IF EXISTS tea_label_remove;
DELETE FROM post_labels;
DELETE FROM label_counts;
INSERT INTO post_labels SELECT 'category',category,id,pinned,published_at FROM posts WHERE draft=0;
INSERT INTO post_labels SELECT DISTINCT 'tag',trim(j.value),p.id,p.pinned,p.published_at
FROM posts p, json_each(CASE WHEN json_valid(p.tags) THEN p.tags ELSE '[]' END) j
WHERE p.draft=0 AND j.type='text' AND trim(j.value)<>'';
INSERT INTO label_counts(kind,label,n)
SELECT kind,label,count(*) FROM post_labels GROUP BY kind,label;
CREATE TRIGGER IF NOT EXISTS tea_label_add AFTER INSERT ON post_labels BEGIN
  INSERT INTO label_counts(kind,label,n) VALUES(new.kind,new.label,1) ON CONFLICT(kind,label) DO UPDATE SET n=n+1;
END;
CREATE TRIGGER IF NOT EXISTS tea_label_remove AFTER DELETE ON post_labels BEGIN
  UPDATE label_counts SET n=n-1 WHERE kind=old.kind AND label=old.label;
  DELETE FROM label_counts WHERE kind=old.kind AND label=old.label AND n<=0;
END;
INSERT OR REPLACE INTO site_state
SELECT 1, COALESCE((SELECT revision+1 FROM site_state WHERE id=1),1), COUNT(*),COALESCE(SUM(word_count),0),COALESCE(SUM(views),0),
       (SELECT COUNT(*) FROM comments WHERE status='approved') FROM posts WHERE draft=0;
