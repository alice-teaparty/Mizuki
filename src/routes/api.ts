import { bannerKeys, configuredSlides, defaultSlides, editSlides, MAX_SLIDES, NO_SLIDES, parseSlides, type BannerKey } from "../lib/banners";
import { BUILD } from "../lib/version";
import { Hono } from "hono";
import {
  DEFAULT_SETTINGS,
  generateSlug,
  getAllFriends,
  getPostBySlug,
  getSidebarData,
  getSiteSettings,
  getState,
  positiveInt,
  invalidateSidebarCache,
  listPosts,
  searchPosts,
  syncBangumiToD1,
} from "../lib/db";
import { countWords } from "../lib/markdown";
import type { CommentRow, CustomPage, CustomWidget, Env } from "../lib/types";

export const apiRoutes = new Hono<{ Bindings: Env }>();

async function fingerprint(values: unknown[]) {
  const bytes = new TextEncoder().encode(JSON.stringify(values));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}

// --- 公开接口 ---

type Search = ReturnType<typeof searchPosts>;
const searches = new WeakMap<D1Database, { revision: number; items: Map<string, { expires: number; value: Search }> }>();

apiRoutes.get("/public/search", async (c) => {
  c.header("Cache-Control", "private, no-store");
  const q = c.req.query("q")?.trim().slice(0, 150) || "";
  if (!q) return c.json({ posts: [] });
  const limit = positiveInt(c.req.query("limit"), 20, 50);
  const db = c.env.DB;
  const [{ revision }, key] = await Promise.all([getState(db), fingerprint([q, limit])]);
  let cache = searches.get(db);
  if (cache?.revision !== revision) {
    cache = { revision, items: new Map() };
    searches.set(db, cache);
  }
  const { items } = cache;
  const hit = items.get(key);
  if (hit && hit.expires > Date.now()) return c.json({ posts: await hit.value });
  items.delete(key);
  if (items.size >= 32) items.delete(items.keys().next().value!);
  const value = searchPosts(db, q, limit).catch(err => {
    if (items.get(key)?.value === value) items.delete(key);
    throw err;
  });
  items.set(key, { expires: Date.now() + 120_000, value });
  return c.json({ posts: await value });
});

apiRoutes.get("/public/stats", async (c) => {
  const sidebar = await getSidebarData(c.env.DB, undefined, true);
  return c.json(sidebar.stats);
});

apiRoutes.post("/public/posts/:slug/like", async (c) => {
  const slug = c.req.param("slug");
  await c.env.DB.prepare("UPDATE posts SET likes = likes + 1 WHERE slug = ? AND draft=0")
    .bind(slug)
    .run();
  const row = await c.env.DB.prepare("SELECT likes FROM posts WHERE slug = ? AND draft=0")
    .bind(slug)
    .first<{ likes: number }>();
  if (!row) return c.json({ error: "文章不存在" }, 404);
  return c.json({ likes: row.likes });
});

apiRoutes.get("/public/posts/:slug/comments", async (c) => {
  const slug = c.req.param("slug");
  const post = await c.env.DB.prepare("SELECT id,likes,views FROM posts WHERE slug = ? AND draft = 0")
    .bind(slug)
    .first<{ id: number; likes: number; views: number }>();
  if (!post) return c.json({ comments: [] }, 404);
  const { results } = await c.env.DB.prepare(
    "SELECT id, post_id, parent_id, author_name, author_avatar, is_admin, content, created_at FROM comments WHERE post_id = ? AND status = 'approved' ORDER BY created_at ASC, id ASC"
  )
    .bind(post.id)
    .all<CommentRow>();
  return c.json(
    { comments: results || [], views: post.views, likes: post.likes },
    200,
    { "Cache-Control": "no-store, no-cache, must-revalidate" }
  );
});

apiRoutes.post("/public/posts/:slug/comments", async (c) => {
  const settings = await getSiteSettings(c.env.DB);
  if (!settings.comments_enabled) {
    return c.json({ error: "评论功能暂未开启" }, 403);
  }
  const slug = c.req.param("slug");
  const post = await getPostBySlug(c.env.DB, slug);
  if (!post || post.draft) return c.json({ error: "文章不存在" }, 404);

  const body = (await c.req.json().catch(() => ({}))) as Record<string, any>;
  const authorName = String(body.author_name || "").trim().slice(0, 40);
  const authorEmail = String(body.author_email || "").trim().slice(0, 80);
  const content = String(body.content || "").trim().slice(0, 1500);
  const parentId = body.parent_id ? Number(body.parent_id) : null;

  if (!authorName || !content) {
    return c.json({ error: "昵称和留言内容不能为空" }, 400);
  }

  if (parentId !== null && !Number.isSafeInteger(parentId)) return c.json({ error: "回复目标无效" }, 400);
  const res = await c.env.DB.prepare(
    `INSERT INTO comments (post_id,parent_id,author_name,author_email,is_admin,content,status,replied_by_alice)
     SELECT ?1,?2,?3,?4,0,?5,'approved',0
     WHERE (?2 IS NULL OR EXISTS(SELECT 1 FROM comments WHERE id=?2 AND post_id=?1 AND status='approved'))
       AND NOT EXISTS(SELECT 1 FROM comments WHERE post_id=?1 AND parent_id IS ?2 AND author_name=?3
           AND content=?5 AND created_at >= datetime('now','-60 seconds'))`
  ).bind(post.id, parentId, authorName, authorEmail, content).run();
  if (!res.meta.changes) {
    const dup = await c.env.DB.prepare(
      "SELECT id FROM comments WHERE post_id=? AND parent_id IS ? AND author_name=? AND content=? AND created_at>=datetime('now','-60 seconds') LIMIT 1"
    ).bind(post.id, parentId, authorName, content).first<{ id: number }>();
    if (dup) return c.json({ ok: true, id: dup.id, duplicate: true });
    return c.json({ error: "找不到同一篇文章下的原留言" }, 400);
  }
  return c.json({ ok: true, id: res.meta.last_row_id }, 201);
});

// --- 管理与插件专用接口 (/api/v1/*) ---

apiRoutes.use("/v1/*", async (c, next) => {
  const expected = c.env.API_KEY;
  if (!expected) return c.json({ error: "服务端未配置 API_KEY" }, 500);
  const auth = c.req.header("Authorization") || "";
  const token = auth.startsWith("Bearer ")
    ? auth.slice(7).trim()
    : c.req.header("X-API-Key") || "";
  if (token !== expected) {
    return c.json({ error: "未授权：API_KEY 无效" }, 401);
  }
  await next();
  c.header("Cache-Control", "no-store");
  if (c.req.method !== "GET" && c.res.status < 400) invalidateSidebarCache();
});

apiRoutes.get("/v1/health", (c) => {
  return c.json({ ok: true, service: "alice-blog", version: BUILD, time: new Date().toISOString() });
});

// Shared with the dashboard. This count only runs when an operator views the
// stats or the list. The background inbox never needs to count old comments.
const unreadWhere = "c.status='approved' AND c.is_admin=0 AND c.replied_by_alice=0 AND p.draft=0";
function unreadCount(db: D1Database) {
  return db.prepare(
    `SELECT COUNT(*) AS cnt FROM comments c JOIN posts p ON p.id=c.post_id WHERE ${unreadWhere}`
  ).first<{ cnt: number }>();
}

apiRoutes.get("/v1/stats", async (c) => {
  const [sidebar, unreadRow, pagesRow, widgetsRow] = await Promise.all([
    getSidebarData(c.env.DB),
    unreadCount(c.env.DB),
    c.env.DB.prepare("SELECT COUNT(*) as cnt FROM custom_pages WHERE enabled = 1").first<{
      cnt: number;
    }>(),
    c.env.DB.prepare("SELECT COUNT(*) as cnt FROM custom_widgets WHERE enabled = 1").first<{
      cnt: number;
    }>(),
  ]);
  return c.json({
    ...sidebar.stats,
    unreadComments: unreadRow?.cnt || 0,
    customPages: pagesRow?.cnt || 0,
    customWidgets: widgetsRow?.cnt || 0,
    categories: sidebar.categories,
  });
});

// 文章 CRUD
apiRoutes.get("/v1/posts", async (c) => {
  const page = Number(c.req.query("page") || 1);
  const limit = Number(c.req.query("limit") || 20);
  const category = c.req.query("category") || undefined;
  const tag = c.req.query("tag") || undefined;
  const status = c.req.query("status");
  const includeDraft = status === "draft" || (status !== "published" && c.req.query("include_draft") === "1");
  const res = await listPosts(c.env.DB, { page, limit, category, tag, includeDraft, draftsOnly: status === "draft", query: c.req.query("q") });
  return c.json(res);
});

apiRoutes.get("/v1/posts/search", async (c) => {
  const q = c.req.query("q") || "";
  const limit = Number(c.req.query("limit") || 20);
  const posts = await searchPosts(c.env.DB, q, limit);
  return c.json({ posts });
});

apiRoutes.get("/v1/posts/:slug", async (c) => {
  const post = await getPostBySlug(c.env.DB, c.req.param("slug"));
  if (!post) return c.json({ error: "文章不存在" }, 404);
  return c.json(post);
});

apiRoutes.post("/v1/posts", async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as Record<string, any>;
  const title = String(body.title || "").trim();
  const content = String(body.content || "").trim();
  if (!title || !content) {
    return c.json({ error: "title 和 content 不能为空" }, 400);
  }

  const beijingNow = new Date(Date.now() + 8 * 3600 * 1000)
    .toISOString()
    .slice(0, 19)
    .replace("T", " ");
  const publishedAt = String(body.published_at || beijingNow);
  let slug = String(body.slug || "").trim() || generateSlug(title, publishedAt);

  const category = String(body.category || "日常日记").trim();
  const tagsArr: string[] = Array.isArray(body.tags)
    ? body.tags.map((t: unknown) => String(t).trim()).filter(Boolean).slice(0, 8)
    : [];
  const description =
    String(body.description || "").trim() ||
    content.replace(/!\[[^\]]*\]\([^)]+\)/g, "").replace(/[#>*`_\-\n]+/g, " ").trim().slice(0, 140);
  const coverImage = String(body.cover_image || "").trim();
  const mood = String(body.mood || "").trim();
  const weather = String(body.weather || "").trim();
  const sourceGroup = ""; // 来源只留在插件本地
  const pinned = body.pinned ? 1 : 0;
  const draft = body.draft ? 1 : 0;
  const { words, minutes } = countWords(content);

  const key = String(c.req.header("Idempotency-Key") || body.request_id || "").trim();
  if (!category) return c.json({ error: "分类不能为空" }, 400);
  if (key.length > 160 || slug.length > 220 || /[/?#\s]/.test(slug) || slug === "search" || slug === "bulk") {
    return c.json({ error: "请求标识或文章地址无效" }, 400);
  }
  const signature = await fingerprint([title,content,description,coverImage,category,tagsArr,mood,weather,pinned,draft,body.published_at || "",body.slug || ""]);
  const requestKey = key ? "client:" + key : "auto:" + signature;
  const ttl = key ? 7 * 86400 : 600;
  const db = c.env.DB;
  // All reads needed to produce the response happen before the transaction.
  const lookup = () => db.prepare(
    "SELECT slug,signature FROM publish_receipts WHERE request_key=? AND created_at>=unixepoch()-?"
  ).bind(requestKey, ttl).first<{slug: string; signature: string}>();
  const [settings, receipt] = await Promise.all([getSiteSettings(db), lookup()]);
  const result = (value: string, duplicate: boolean, current?: {draft: number; word_count: number; reading_time: number}) => c.json({
    ok: true, slug: value, duplicate, draft: Boolean(current?.draft ?? draft),
    url: `${settings.site_url}/posts/${encodeURIComponent(value)}`, word_count: current?.word_count ?? words, reading_time: current?.reading_time ?? minutes,
  }, duplicate ? 200 : 201);
  const replay = async (prior: NonNullable<typeof receipt>) => {
    if (prior.signature !== signature) return c.json({ error: "请求标识已用于其他内容" }, 409);
    const post = prior.slug ? await getPostBySlug(db, prior.slug) : null;
    if (!post) return c.json({ error: "原稿已删除，请重新创建" }, 409);
    return result(prior.slug, true, post);
  };
  if (receipt) return replay(receipt);
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await db.batch([
        db.prepare("DELETE FROM publish_receipts WHERE created_at < unixepoch()-604800"),
        db.prepare("DELETE FROM publish_receipts WHERE request_key=? AND created_at < unixepoch()-?").bind(requestKey, ttl),
        db.prepare("INSERT INTO publish_receipts(request_key,signature,slug,created_at) VALUES (?,?,?,unixepoch())").bind(requestKey,signature,slug),
        db.prepare(`INSERT INTO posts (slug,title,description,content,cover_image,category,tags,mood,weather,source_group,pinned,draft,word_count,reading_time,published_at,updated_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,strftime('%Y-%m-%d %H:%M:%f','now'))`)
          .bind(slug,title,description,content,coverImage,category,JSON.stringify(tagsArr),mood,weather,sourceGroup,pinned,draft,words,minutes,publishedAt),
      ]);
      return result(slug, false);
    } catch (err) {
      const prior = await lookup();
      if (prior) return replay(prior);
      if (!/UNIQUE constraint failed: posts\.slug/i.test(String(err))) throw err;
      if (body.slug) return c.json({ error: "文章地址已存在" }, 409);
      slug = generateSlug(title, publishedAt) + "-" + crypto.randomUUID().slice(0, 8);
    }
  }
  return c.json({ error: "生成文章地址失败，请稍后重试" }, 409);
});

// 批量导入（供历史文章迁移脚本使用）
apiRoutes.post("/v1/posts/bulk", async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { posts?: Array<Record<string, any>> };
  const items = Array.isArray(body.posts) ? body.posts : [];
  if (!items.length) return c.json({ ok: true, inserted: 0, skipped: 0 });

  const stmts: D1PreparedStatement[] = [];
  for (const item of items) {
    const title = String(item.title || "").trim();
    const content = String(item.content || "").trim();
    if (!title || !content) continue;
    const publishedAt = String(item.published_at || "2026-01-01 00:00:00");
    const slug = String(item.slug || generateSlug(title, publishedAt));
    const category = String(item.category || "日常日记");
    const tagsJson = JSON.stringify(Array.isArray(item.tags) ? item.tags : []);
    const desc = String(item.description || "").slice(0, 220);
    const cover = String(item.cover_image || "");
    const mood = String(item.mood || "");
    const weather = String(item.weather || "");
    const { words, minutes } = countWords(content);

    stmts.push(
      c.env.DB.prepare(
        `INSERT OR IGNORE INTO posts (slug, title, description, content, cover_image, category, tags, mood, weather, pinned, draft, word_count, reading_time, published_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        slug,
        title,
        desc,
        content,
        cover,
        category,
        tagsJson,
        mood,
        weather,
        item.pinned ? 1 : 0,
        item.draft ? 1 : 0,
        words,
        minutes,
        publishedAt,
        publishedAt
      )
    );
  }

  let inserted = 0;
  if (stmts.length) {
    const results = await c.env.DB.batch(stmts);
    for (const r of results) {
      inserted += r.meta.changes || 0;
    }
  }
  return c.json({ ok: true, received: items.length, inserted, skipped: items.length - inserted });
});

apiRoutes.put("/v1/posts/:slug", async (c) => {
  const slug = c.req.param("slug");
  const existing = await getPostBySlug(c.env.DB, slug);
  if (!existing) return c.json({ error: "文章不存在" }, 404);

  const body = (await c.req.json().catch(() => ({}))) as Record<string, any>;
  const title = body.title !== undefined ? String(body.title).trim() : existing.title;
  const content = body.content !== undefined ? String(body.content) : existing.content;
  const description =
    body.description !== undefined ? String(body.description).trim() : existing.description;
  const coverImage =
    body.cover_image !== undefined ? String(body.cover_image).trim() : existing.cover_image;
  const category = body.category !== undefined ? String(body.category).trim() : existing.category;
  const tags =
    body.tags !== undefined
      ? JSON.stringify(Array.isArray(body.tags) ? body.tags.map(String) : [])
      : existing.tags;
  const mood = body.mood !== undefined ? String(body.mood).trim() : existing.mood;
  const weather = body.weather !== undefined ? String(body.weather).trim() : existing.weather;
  const pinned = body.pinned !== undefined ? (body.pinned ? 1 : 0) : existing.pinned;
  const draft = body.draft !== undefined ? (body.draft ? 1 : 0) : existing.draft;
  const { words, minutes } = countWords(content);

  if (!title || !content.trim() || !category) return c.json({ error: "标题、分类、正文不能为空" }, 400);
  const expected = body.expected_updated_at || c.req.header("If-Match") || existing.updated_at;
  const updatedAt = new Date(Math.max(Date.now(), (Date.parse(existing.updated_at.replace(" ", "T") + "Z") || 0) + 1))
    .toISOString().slice(0, 23).replace("T", " ");
  const res = await c.env.DB.prepare(
    `UPDATE posts SET title=?,description=?,content=?,cover_image=?,category=?,tags=?,mood=?,weather=?,pinned=?,draft=?,word_count=?,reading_time=?,updated_at=?
     WHERE slug=? AND updated_at=?`
  ).bind(title,description,content,coverImage,category,tags,mood,weather,pinned,draft,words,minutes,updatedAt,slug,expected).run();
  if (!res.meta.changes) return c.json({ error: "稿件已在其他地方更新，请保留当前修改并重新加载后合并。" }, 409);
  return c.json({ ok: true, slug, updated_at: updatedAt, draft: !!draft, published: !!existing.draft && !draft });
});

apiRoutes.delete("/v1/posts/:slug", async (c) => {
  const slug = c.req.param("slug");
  const res = await c.env.DB.prepare("DELETE FROM posts WHERE slug = ?").bind(slug).run();
  if (!res.meta.changes) return c.json({ error: "文章不存在" }, 404);
  return c.json({ ok: true, slug });
});

// 评论管理
// One bounded primary-key range per poll. Advance past admin/hidden rows too,
// even when a page has no work. No visitor identity or comment body in the queue.
apiRoutes.get("/v1/comments/inbox", async (c) => {
  const after = c.req.query("after");
  if (after === undefined) {
    const last = await c.env.DB.prepare("SELECT id FROM comments ORDER BY id DESC LIMIT 1").first<{ id: number }>();
    return c.json({ cursor: last?.id ?? 0, ids: [] });
  }
  if (!/^\d+$/.test(after) || !Number.isSafeInteger(Number(after))) return c.json({ error: "无效的评论位置" }, 400);
  const limit = positiveInt(c.req.query("limit"), 20, 40);
  const { results } = await c.env.DB.prepare(
    "SELECT id, status, is_admin, replied_by_alice FROM comments WHERE id > ? ORDER BY id LIMIT ?"
  ).bind(Number(after), limit).all<Pick<CommentRow, "id" | "status" | "is_admin" | "replied_by_alice">>();
  return c.json({
    cursor: results.at(-1)?.id ?? Number(after),
    ids: results.filter(row => row.status === "approved" && !row.is_admin && !row.replied_by_alice).map(row => row.id),
  });
});

// Only follow the direct chain on this public post. A display name isn't an identity.
apiRoutes.get("/v1/comments/:id/context", async (c) => {
  const id = Number(c.req.param("id"));
  if (!Number.isSafeInteger(id) || id <= 0) return c.json({ error: "无效的评论编号" }, 400);
  const depth = Math.min(12, Math.max(0, Math.trunc(Number(c.req.query("depth") ?? 6)) || 0));
  const row = await c.env.DB.prepare(
    `SELECT c.id,c.post_id,c.parent_id,c.author_name,c.content,p.title AS post_title,p.slug AS post_slug,
            substr(p.description,1,300) AS description,substr(p.content,1,1600) AS excerpt
     FROM comments c JOIN posts p ON c.post_id=p.id AND p.draft=0
     WHERE c.id=? AND c.status='approved' AND c.is_admin=0 AND c.replied_by_alice=0
       AND NOT EXISTS (SELECT 1 FROM site_settings WHERE key='comments_enabled' AND value='false')`
  ).bind(id).first<Pick<CommentRow, "id" | "post_id" | "parent_id" | "author_name" | "content" | "post_title" | "post_slug"> & {description: string; excerpt: string}>();
  if (!row) return c.json({ error: "评论已回复或不再可回复" }, 409);
  const history = row.parent_id && depth ? (await c.env.DB.prepare(
    `WITH RECURSIVE chain(id,parent_id,is_admin,author_name,content,level) AS (
       SELECT id,parent_id,is_admin,author_name,content,1 FROM comments
       WHERE id=? AND post_id=? AND status='approved'
       UNION ALL
       SELECT c.id,c.parent_id,c.is_admin,c.author_name,c.content,h.level+1
       FROM comments c JOIN chain h ON c.id=h.parent_id
       WHERE c.post_id=? AND c.status='approved' AND c.id<h.id AND h.level<?
     ) SELECT id,is_admin,author_name,substr(content,1,500) AS content FROM chain ORDER BY level DESC`
  ).bind(row.parent_id, row.post_id, row.post_id, depth).all()).results : [];
  return c.json({ ...row, history });
});

// Separate route so an older server can never silently ignore the unread guard.
// Both conditional statements are in the same D1 batch, including the last check
// after a model call, when an operator may have replied, hidden or deleted the post.
apiRoutes.post("/v1/comments/:id/reply-once", async (c) => {
  const id = Number(c.req.param("id"));
  const body = await c.req.json<{content?: unknown}>().catch(() => null);
  const content = typeof body?.content === "string" ? body.content.trim() : "";
  if (!Number.isSafeInteger(id) || id <= 0 || !content || Array.from(content).length > 1500) {
    return c.json({ error: "请填写有效的评论编号与 1 至 1500 字的回复" }, 400);
  }
  const eligible = `id=? AND is_admin=0 AND replied_by_alice=0 AND status='approved'
    AND EXISTS (SELECT 1 FROM posts WHERE id=comments.post_id AND draft=0)
    AND NOT EXISTS (SELECT 1 FROM site_settings WHERE key='comments_enabled' AND value='false')`;
  const [added] = await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO comments (post_id,parent_id,author_name,author_avatar,is_admin,content,status,replied_by_alice)
       SELECT post_id,id,
              COALESCE(NULLIF((SELECT value FROM site_settings WHERE key='profile_name'),''),?),
              COALESCE(NULLIF((SELECT value FROM site_settings WHERE key='profile_avatar'),''),?),
              1,?,'approved',1 FROM comments WHERE ${eligible}`
    ).bind(DEFAULT_SETTINGS.profile_name, DEFAULT_SETTINGS.profile_avatar, content, id),
    c.env.DB.prepare(`UPDATE comments SET replied_by_alice=1 WHERE ${eligible}`).bind(id),
  ]);
  if (!added.meta.changes) return c.json({ error: "评论已回复或不再可回复" }, 409);
  return c.json({ ok: true, id: added.meta.last_row_id }, 201);
});

apiRoutes.get("/v1/comments", async (c) => {
  const unread = c.req.query("unread") === "1";
  const limit = positiveInt(c.req.query("limit"), 30, 100);
  const where = unread ? "WHERE " + unreadWhere : "";
  const { results } = await c.env.DB.prepare(
    `SELECT c.*, p.title as post_title, p.slug as post_slug
     FROM comments c LEFT JOIN posts p ON c.post_id = p.id
     ${where}
     ORDER BY c.created_at DESC, c.id DESC LIMIT ?`
  )
    .bind(limit)
    .all<CommentRow>();
  if (c.req.query("count") === "1") {
    const total = unread && results.length < limit ? results.length : (await unreadCount(c.env.DB))?.cnt ?? 0;
    return c.json({ comments: results, unread_total: total });
  }
  return c.json({ comments: results || [] });
});

apiRoutes.post("/v1/comments/:id/reply", async (c) => {
  const id = Number(c.req.param("id"));
  const parent = await c.env.DB.prepare("SELECT * FROM comments WHERE id = ?")
    .bind(id)
    .first<CommentRow>();
  if (!parent) return c.json({ error: "原评论不存在" }, 404);

  const body = (await c.req.json().catch(() => ({}))) as Record<string, any>;
  const content = String(body.content || "").trim();
  if (!content) return c.json({ error: "回复内容不能为空" }, 400);

  const settings = await getSiteSettings(c.env.DB);
  const [res] = await c.env.DB.batch([
    c.env.DB.prepare(
      "INSERT INTO comments (post_id,parent_id,author_name,author_avatar,is_admin,content,status,replied_by_alice) SELECT post_id,id,?,?,1,?,'approved',1 FROM comments WHERE id=?"
    ).bind(settings.profile_name || "爱丽丝", settings.profile_avatar, content, parent.id),
    c.env.DB.prepare("UPDATE comments SET replied_by_alice=1 WHERE id=?").bind(parent.id),
  ]);
  if (!res.meta.changes) return c.json({ error: "原评论已删除" }, 404);
  return c.json({ ok: true, id: res.meta.last_row_id }, 201);
});

apiRoutes.delete("/v1/comments/:id", async (c) => {
  const id = Number(c.req.param("id"));
  await c.env.DB.prepare(`WITH RECURSIVE tree(id,post_id) AS (
    SELECT id,post_id FROM comments WHERE id=? UNION
    SELECT c.id,c.post_id FROM comments c JOIN tree t ON c.parent_id=t.id AND c.post_id=t.post_id
  ) DELETE FROM comments WHERE id IN (SELECT id FROM tree)`).bind(id).run();
  return c.json({ ok: true });
});

// 成长系统：自定义页面
apiRoutes.get("/v1/pages", async (c) => {
  const { results } = await c.env.DB.prepare(
    "SELECT * FROM custom_pages ORDER BY sort_order ASC, id ASC"
  ).all<CustomPage>();
  return c.json({ pages: results || [] });
});

apiRoutes.post("/v1/pages", async (c) => {
  const b = (await c.req.json().catch(() => ({}))) as Record<string, any>;
  const slug = String(b.slug || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, "");
  const title = String(b.title || "").trim();
  if (!slug || !title) return c.json({ error: "slug(英文/数字) 与 title 不能为空" }, 400);

  await c.env.DB.prepare(
    `INSERT INTO custom_pages (slug, title, icon, description, content, show_in_nav, sort_order, enabled, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(slug) DO UPDATE SET
       title=excluded.title, icon=excluded.icon, description=excluded.description,
       content=excluded.content, show_in_nav=excluded.show_in_nav, sort_order=excluded.sort_order,
       enabled=excluded.enabled, updated_at=datetime('now')`
  )
    .bind(
      slug,
      title,
      String(b.icon ?? "📄"),
      String(b.description || ""),
      String(b.content || ""),
      b.show_in_nav === 0 || b.show_in_nav === false ? 0 : 1,
      Number(b.sort_order ?? 10),
      b.enabled === 0 || b.enabled === false ? 0 : 1
    )
    .run();
  return c.json({ ok: true, slug, path: `/p/${slug}` });
});

apiRoutes.delete("/v1/pages/:slug", async (c) => {
  await c.env.DB.prepare("DELETE FROM custom_pages WHERE slug = ?").bind(c.req.param("slug")).run();
  return c.json({ ok: true });
});

// 成长系统：自定义模块（侧边栏 / 首页挂件）
apiRoutes.get("/v1/widgets", async (c) => {
  const { results } = await c.env.DB.prepare(
    "SELECT * FROM custom_widgets ORDER BY sort_order ASC, id ASC"
  ).all<CustomWidget>();
  return c.json({ widgets: results || [] });
});

apiRoutes.post("/v1/widgets", async (c) => {
  const b = (await c.req.json().catch(() => ({}))) as Record<string, any>;
  const key = String(b.widget_key || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, "");
  const title = String(b.title || "").trim();
  if (!key || !title) return c.json({ error: "widget_key 与 title 不能为空" }, 400);

  await c.env.DB.prepare(
    `INSERT INTO custom_widgets (widget_key, title, icon, placement, widget_type, content, sort_order, enabled, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(widget_key) DO UPDATE SET
       title=excluded.title, icon=excluded.icon, placement=excluded.placement,
       widget_type=excluded.widget_type, content=excluded.content, sort_order=excluded.sort_order,
       enabled=excluded.enabled, updated_at=datetime('now')`
  )
    .bind(
      key,
      title,
      String(b.icon ?? "✨"),
      b.placement === "home_top" ? "home_top" : "sidebar",
      b.widget_type === "html" ? "html" : "markdown",
      String(b.content || ""),
      Number(b.sort_order ?? 10),
      b.enabled === 0 || b.enabled === false ? 0 : 1
    )
    .run();
  return c.json({ ok: true, widget_key: key });
});

apiRoutes.delete("/v1/widgets/:key", async (c) => {
  await c.env.DB.prepare("DELETE FROM custom_widgets WHERE widget_key = ?")
    .bind(c.req.param("key"))
    .run();
  return c.json({ ok: true });
});

// Only fetch these two settings. Never pass the other site settings into the model.
async function bannerState(key: BannerKey, raw?: string) {
  const items = configuredSlides(raw, key);
  const version = (await fingerprint([key, items])).slice(0, 16);
  return { items, version, defaults: defaultSlides(key), limit: MAX_SLIDES };
}

apiRoutes.get("/v1/banners", async (c) => {
  const { results } = await c.env.DB.prepare(
    "SELECT key, value FROM site_settings WHERE key IN ('desktop_banners','mobile_banners')"
  ).all<{ key: string; value: string }>();
  const data = new Map(results.map(row => [row.key, row.value]));
  const [desktop, mobile] = await Promise.all(bannerKeys.map(key => bannerState(key, data.get(key))));
  return c.json({ desktop, mobile });
});

apiRoutes.put("/v1/banners/:device", async (c) => {
  const device = c.req.param("device");
  if (device !== "desktop" && device !== "mobile") return c.json({ error: "请指定桌面端或手机端。" }, 400);
  const key: BannerKey = `${device}_banners`;
  const edit = await c.req.json<Record<string, unknown>>().catch(() => null);
  if (!edit || typeof edit.version !== "string" || !edit.version) {
    return c.json({ error: "修改前请先查看最新轮播列表。" }, 400);
  }
  const db = c.env.DB;
  const row = await db.prepare("SELECT value FROM site_settings WHERE key=?").bind(key).first<{ value: string }>();
  const state = await bannerState(key, row?.value);
  const conflict = { error: "轮播已在其他地方修改。请重新加载该端列表，核对后再操作。", code: "BANNER_CONFLICT" };
  if (state.version !== edit.version) return c.json(conflict, 409);
  const changed = editSlides(key, state.items, edit);
  if ("error" in changed) return c.json(changed, 400);
  const raw = changed.items.length ? JSON.stringify(changed.items) : NO_SLIDES;
  const next = await bannerState(key, raw);
  if (state.version === next.version) return c.json({ ...state, unchanged: true });

  // Compare-and-swap inside a single SQL statement, including the very first
  // write. A second editor can never overwrite a concurrent change.
  const result = row
    ? await db.prepare("UPDATE site_settings SET value=?,updated_at=datetime('now') WHERE key=? AND value=?")
        .bind(raw, key, row.value).run()
    : await db.prepare("INSERT INTO site_settings (key,value,updated_at) VALUES (?,?,datetime('now')) ON CONFLICT(key) DO NOTHING")
        .bind(key, raw).run();
  if (!result.meta.changes) return c.json(conflict, 409);
  return c.json(next);
});

// 站点设置
apiRoutes.get("/v1/settings", async (c) => {
  const { results } = await c.env.DB.prepare("SELECT key, value FROM site_settings").all<{
    key: string;
    value: string;
  }>();
  const obj: Record<string, string> = {};
  for (const r of results || []) obj[r.key] = r.value;
  for (const key of bannerKeys) {
    obj[key] = JSON.stringify(configuredSlides(obj[key], key));
  }
  return c.json(obj);
});

apiRoutes.put("/v1/settings", async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const stmts: D1PreparedStatement[] = [];
  if (!body || typeof body !== "object" || Array.isArray(body)) return c.json({ error: "无效的站点设置" }, 400);
  for (const key of bannerKeys) {
    if (!(key in body)) continue;
    const items = parseSlides(body[key]);
    if (!items) return c.json({ error: "轮播图片请填写站内路径或完整的网址，每行一张。" }, 400);
    body[key] = items;
  }
  for (const [k, v] of Object.entries(body)) {
    if (!/^[a-z0-9_]{1,48}$/.test(k)) continue;
    const val = typeof v === "string" ? v : JSON.stringify(v);
    stmts.push(
      c.env.DB.prepare(
        "INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, datetime('now')) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=datetime('now')"
      ).bind(k, val)
    );
  }
  if (stmts.length) await c.env.DB.batch(stmts);
  return c.json({ ok: true, updated: stmts.length });
});

// 友链
apiRoutes.get("/v1/friends", async (c) => {
  const friends = await getAllFriends(c.env.DB);
  return c.json({ friends });
});

apiRoutes.post("/v1/friends", async (c) => {
  const b = (await c.req.json().catch(() => ({}))) as Record<string, any>;
  const name = String(b.name || "").trim();
  const url = String(b.url || "").trim();
  if (!name || !url) return c.json({ error: "name 和 url 不能为空" }, 400);
  const res = await c.env.DB.prepare(
    "INSERT INTO friends (name, url, avatar, description, tag, sort_order, enabled) VALUES (?, ?, ?, ?, ?, ?, 1)"
  )
    .bind(name, url, String(b.avatar || ""), String(b.description || ""), String(b.tag || ""), Number(b.sort_order ?? 10))
    .run();
  return c.json({ ok: true, id: res.meta.last_row_id }, 201);
});

apiRoutes.delete("/v1/friends/:id", async (c) => {
  await c.env.DB.prepare("DELETE FROM friends WHERE id = ?").bind(Number(c.req.param("id"))).run();
  return c.json({ ok: true });
});

// Bangumi 同步
apiRoutes.post("/v1/anime/sync", async (c) => {
  const settings = await getSiteSettings(c.env.DB);
  try {
    const synced = await syncBangumiToD1(c.env.DB, settings.bangumi_user_id);
    return c.json({ ok: true, synced });
  } catch (err) {
    const detail = String((err as Error).message);
    return c.json({ error: "同步失败，旧列表已保留。" + (/^(Bangumi HTTP|收藏|未设置|未获取)/.test(detail) ? detail : "请稍后重试。") }, 502);
  }
});
