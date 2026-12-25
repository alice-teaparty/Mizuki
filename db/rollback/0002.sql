-- Roll application code back first. Receipts are retained for safe retries.
DROP TRIGGER IF EXISTS tea_label_add;
DROP TRIGGER IF EXISTS tea_label_remove;
DROP TRIGGER IF EXISTS tea_post_insert;
DROP TRIGGER IF EXISTS tea_comment_insert;
DROP TRIGGER IF EXISTS tea_custom_pages_insert;
DROP TRIGGER IF EXISTS tea_custom_widgets_insert;
DROP TRIGGER IF EXISTS tea_site_settings_insert;
DROP TRIGGER IF EXISTS tea_friends_insert;
DROP TRIGGER IF EXISTS tea_anime_items_insert;
DROP TRIGGER IF EXISTS tea_post_update;
DROP TRIGGER IF EXISTS tea_post_relabel;
DROP TRIGGER IF EXISTS tea_comment_update;
DROP TRIGGER IF EXISTS tea_custom_pages_update;
DROP TRIGGER IF EXISTS tea_custom_widgets_update;
DROP TRIGGER IF EXISTS tea_site_settings_update;
DROP TRIGGER IF EXISTS tea_friends_update;
DROP TRIGGER IF EXISTS tea_anime_items_update;
DROP TRIGGER IF EXISTS tea_post_delete;
DROP TRIGGER IF EXISTS tea_comment_delete;
DROP TRIGGER IF EXISTS tea_custom_pages_delete;
DROP TRIGGER IF EXISTS tea_custom_widgets_delete;
DROP TRIGGER IF EXISTS tea_site_settings_delete;
DROP TRIGGER IF EXISTS tea_friends_delete;
DROP TRIGGER IF EXISTS tea_anime_items_delete;
DROP TRIGGER IF EXISTS tea_views;
DROP TABLE IF EXISTS post_labels;
DROP TABLE IF EXISTS label_counts;
DROP TABLE IF EXISTS site_state;
DROP INDEX IF EXISTS idx_posts_chronological;
DROP INDEX IF EXISTS idx_posts_feed;
DROP INDEX IF EXISTS idx_comment_tree;
DROP TRIGGER IF EXISTS posts_au;
CREATE TRIGGER posts_au AFTER UPDATE ON posts BEGIN
  INSERT INTO posts_fts(posts_fts, rowid, title, description, content, tags, category)
  VALUES ('delete', old.id, old.title, old.description, old.content, old.tags, old.category);
  INSERT INTO posts_fts(rowid, title, description, content, tags, category)
  VALUES (new.id, new.title, new.description, new.content, new.tags, new.category);
END;
