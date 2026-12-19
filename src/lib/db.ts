import type {
  AnimeItem,
  CommentRow,
  CustomPage,
  CustomWidget,
  FriendItem,
  Post,
  SidebarData,
  SiteSettings,
} from "./types";

const DEFAULT_SETTINGS: SiteSettings = {
  site_title: "爱丽丝的茶会",
  site_subtitle: "欢迎来到爱丽丝的茶会！",
  site_url: "https://blog.aliceteaparty.top",
  site_start_date: "2026-04-15",
  theme_hue: 265,
  profile_name: "爱丽丝",
  profile_bio: "这个博客由光美十年老粉、特摄中毒患者、以及一个正在喝茶的洛丽塔少女共同维护。",
  profile_avatar: "/assets/avatar.webp",
  announcement_title: "茶会进行中",
  announcement_content: "欢迎来到爱丽丝的茶会！茶水自助，别乱碰东西哦～有事直说，别太啰嗦。",
  home_title: "Alice's Tea Party",
  home_subtitles: ["欢迎光临，茶水自助", "今天也很好，因为还没到明天"],
  desktop_banners: [
    "/assets/banner-d1.webp",
    "/assets/banner-d2.webp",
    "/assets/banner-d3.webp",
    "/assets/banner-d4.webp",
  ],
  mobile_banners: [
    "/assets/banner-m1.webp",
    "/assets/banner-m2.webp",
    "/assets/banner-m3.webp",
    "/assets/banner-m4.webp",
  ],
  music_enabled: true,
  music_meting_api: "https://mapi.aliceteaparty.top/api?server=:server&type=:type&id=:id&auth=:auth&r=:r",
  music_playlist_id: "17889254073",
  music_server: "netease",
  bangumi_user_id: "710795",
  categories: ["日常日记", "晚间茶会", "ACG杂谈", "游戏随笔", "奇思妙想", "技术折腾"],
  comments_enabled: true,
  custom_css: "",
  custom_head_html: "",
};

function parseJsonArray(raw: string | undefined, fallback: string[]): string[] {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : fallback;
  } catch {
    return fallback;
  }
}

export function parseTags(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String).filter(Boolean) : [];
  } catch {
    return [];
  }
}

export async function getSiteSettings(db: D1Database): Promise<SiteSettings> {
  const { results } = await db
    .prepare("SELECT key, value FROM site_settings")
    .all<{ key: string; value: string }>();
  const map = new Map<string, string>();
  for (const r of results || []) map.set(r.key, r.value);

  return {
    site_title: map.get("site_title") || DEFAULT_SETTINGS.site_title,
    site_subtitle: map.get("site_subtitle") || DEFAULT_SETTINGS.site_subtitle,
    site_url: (map.get("site_url") || DEFAULT_SETTINGS.site_url).replace(/\/$/, ""),
    site_start_date: map.get("site_start_date") || DEFAULT_SETTINGS.site_start_date,
    theme_hue: Number(map.get("theme_hue") || DEFAULT_SETTINGS.theme_hue) || 265,
    profile_name: map.get("profile_name") || DEFAULT_SETTINGS.profile_name,
    profile_bio: map.get("profile_bio") || DEFAULT_SETTINGS.profile_bio,
    profile_avatar: map.get("profile_avatar") || DEFAULT_SETTINGS.profile_avatar,
    announcement_title: map.get("announcement_title") || DEFAULT_SETTINGS.announcement_title,
    announcement_content: map.get("announcement_content") || DEFAULT_SETTINGS.announcement_content,
    home_title: map.get("home_title") || DEFAULT_SETTINGS.home_title,
    home_subtitles: parseJsonArray(map.get("home_subtitles"), DEFAULT_SETTINGS.home_subtitles),
    desktop_banners: parseJsonArray(map.get("desktop_banners"), DEFAULT_SETTINGS.desktop_banners),
    mobile_banners: parseJsonArray(map.get("mobile_banners"), DEFAULT_SETTINGS.mobile_banners),
    music_enabled: (map.get("music_enabled") ?? "true") !== "false",
    music_meting_api: map.get("music_meting_api") || DEFAULT_SETTINGS.music_meting_api,
    music_playlist_id: map.get("music_playlist_id") || DEFAULT_SETTINGS.music_playlist_id,
    music_server: map.get("music_server") || DEFAULT_SETTINGS.music_server,
    bangumi_user_id: map.get("bangumi_user_id") || DEFAULT_SETTINGS.bangumi_user_id,
    categories: parseJsonArray(map.get("categories"), DEFAULT_SETTINGS.categories),
    comments_enabled: (map.get("comments_enabled") ?? "true") !== "false",
    custom_css: map.get("custom_css") || "",
    custom_head_html: map.get("custom_head_html") || "",
  };
}

let _sidebarCache: { data: SidebarData; exp: number } | null = null;
const SIDEBAR_TTL_MS = 30 * 60 * 1000; // 30 分钟内存缓存，大幅降低 D1 行读取消耗

export function invalidateSidebarCache(): void {
  _sidebarCache = null;
}

export async function getSidebarData(db: D1Database, forceRefresh = false): Promise<SidebarData> {
  if (!forceRefresh && _sidebarCache && Date.now() < _sidebarCache.exp) {
    return _sidebarCache.data;
  }

  const [settings, catRes, tagRows, statRow, commentRow, widgetRes, pageRes] = await Promise.all([
    getSiteSettings(db),
    db
      .prepare(
        "SELECT category as name, COUNT(*) as count FROM posts WHERE draft = 0 GROUP BY category ORDER BY count DESC"
      )
      .all<{ name: string; count: number }>(),
    // 只抽样最近 180 篇的标签，避免每次全表扫描 912+ 篇浪费 D1 行读取配额
    db
      .prepare("SELECT tags FROM posts WHERE draft = 0 ORDER BY published_at DESC LIMIT 180")
      .all<{ tags: string }>(),
    db
      .prepare(
        "SELECT COUNT(*) as postCount, COALESCE(SUM(word_count), 0) as totalWords, COALESCE(SUM(views), 0) as totalViews FROM posts WHERE draft = 0"
      )
      .first<{ postCount: number; totalWords: number; totalViews: number }>(),
    db
      .prepare("SELECT COUNT(*) as commentCount FROM comments WHERE status = 'approved'")
      .first<{ commentCount: number }>(),
    db
      .prepare("SELECT * FROM custom_widgets WHERE enabled = 1 ORDER BY sort_order ASC, id ASC")
      .all<CustomWidget>(),
    db
      .prepare(
        "SELECT id, slug, title, icon, description, show_in_nav, sort_order, enabled, updated_at, '' as content FROM custom_pages WHERE enabled = 1 AND show_in_nav = 1 ORDER BY sort_order ASC, id ASC"
      )
      .all<CustomPage>(),
  ]);

  const tagCounter = new Map<string, number>();
  for (const row of tagRows.results || []) {
    for (const t of parseTags(row.tags)) {
      tagCounter.set(t, (tagCounter.get(t) || 0) + 1);
    }
  }
  const tags = Array.from(tagCounter.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 32);

  const startMs = Date.parse(settings.site_start_date) || Date.parse("2026-04-15");
  const runDays = Math.max(1, Math.floor((Date.now() - startMs) / 86400000));

  const data: SidebarData = {
    settings,
    categories: catRes.results || [],
    tags,
    stats: {
      postCount: statRow?.postCount || 0,
      totalWords: statRow?.totalWords || 0,
      totalViews: statRow?.totalViews || 0,
      commentCount: commentRow?.commentCount || 0,
      runDays,
    },
    widgets: widgetRes.results || [],
    navPages: pageRes.results || [],
  };
  _sidebarCache = { data, exp: Date.now() + SIDEBAR_TTL_MS };
  return data;
}

export async function listPosts(
  db: D1Database,
  opts: {
    page?: number;
    limit?: number;
    category?: string;
    tag?: string;
    includeDraft?: boolean;
  } = {}
): Promise<{ posts: Post[]; total: number; page: number; totalPages: number }> {
  const page = Math.max(1, opts.page || 1);
  const limit = Math.min(50, Math.max(1, opts.limit || 12));
  const offset = (page - 1) * limit;

  const where: string[] = [];
  const params: unknown[] = [];

  if (!opts.includeDraft) {
    where.push("draft = 0");
  }
  if (opts.category) {
    where.push("category = ?");
    params.push(opts.category);
  }
  if (opts.tag) {
    where.push("tags LIKE ?");
    params.push(`%"${opts.tag}"%`);
  }

  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const countRes = await db
    .prepare(`SELECT COUNT(*) as total FROM posts ${whereSql}`)
    .bind(...params)
    .first<{ total: number }>();
  const total = countRes?.total || 0;
  const totalPages = Math.max(1, Math.ceil(total / limit));

  const rows = await db
    .prepare(
      `SELECT id, slug, title, description, '' as content, cover_image, category, tags, mood, weather, source_group, pinned, draft, views, likes, word_count, reading_time, published_at, updated_at, created_at
       FROM posts ${whereSql}
       ORDER BY pinned DESC, published_at DESC, id DESC
       LIMIT ? OFFSET ?`
    )
    .bind(...params, limit, offset)
    .all<Post>();

  return { posts: rows.results || [], total, page, totalPages };
}

export async function searchPosts(
  db: D1Database,
  query: string,
  limit = 20
): Promise<Post[]> {
  const q = query.trim();
  if (!q) return [];
  const like = `%${q}%`;
  // 兼容中文子串检索（unicode61 对中文按整词切分，LIKE 兜底确保任意中文关键词可搜）
  const { results } = await db
    .prepare(
      `SELECT id, slug, title, description, '' as content, cover_image, category, tags, mood, weather, source_group, pinned, draft, views, likes, word_count, reading_time, published_at, updated_at, created_at
       FROM posts
       WHERE draft = 0 AND (title LIKE ? OR description LIKE ? OR tags LIKE ? OR category LIKE ? OR content LIKE ?)
       ORDER BY
         CASE WHEN title LIKE ? THEN 0 WHEN tags LIKE ? THEN 1 WHEN description LIKE ? THEN 2 ELSE 3 END,
         published_at DESC
       LIMIT ?`
    )
    .bind(like, like, like, like, like, like, like, like, Math.min(50, limit))
    .all<Post>();
  return results || [];
}

export async function getPostBySlug(db: D1Database, slug: string): Promise<Post | null> {
  return await db
    .prepare("SELECT * FROM posts WHERE slug = ?")
    .bind(slug)
    .first<Post>();
}

export async function getAdjacentPosts(
  db: D1Database,
  publishedAt: string,
  id: number
): Promise<{ prev: { slug: string; title: string } | null; next: { slug: string; title: string } | null }> {
  const [prev, next] = await Promise.all([
    db
      .prepare(
        "SELECT slug, title FROM posts WHERE draft = 0 AND (published_at < ? OR (published_at = ? AND id < ?)) ORDER BY published_at DESC, id DESC LIMIT 1"
      )
      .bind(publishedAt, publishedAt, id)
      .first<{ slug: string; title: string }>(),
    db
      .prepare(
        "SELECT slug, title FROM posts WHERE draft = 0 AND (published_at > ? OR (published_at = ? AND id > ?)) ORDER BY published_at ASC, id ASC LIMIT 1"
      )
      .bind(publishedAt, publishedAt, id)
      .first<{ slug: string; title: string }>(),
  ]);
  return { prev: prev || null, next: next || null };
}

export async function getPostComments(db: D1Database, postId: number): Promise<CommentRow[]> {
  const { results } = await db
    .prepare(
      "SELECT * FROM comments WHERE post_id = ? AND status = 'approved' ORDER BY created_at ASC, id ASC"
    )
    .bind(postId)
    .all<CommentRow>();
  return results || [];
}

export async function getAllFriends(db: D1Database): Promise<FriendItem[]> {
  const { results } = await db
    .prepare("SELECT * FROM friends WHERE enabled = 1 ORDER BY sort_order ASC, id ASC")
    .all<FriendItem>();
  return results || [];
}

export async function getAllAnime(db: D1Database): Promise<AnimeItem[]> {
  const { results } = await db
    .prepare("SELECT * FROM anime_items ORDER BY CASE status WHEN 'watching' THEN 0 WHEN 'completed' THEN 1 ELSE 2 END, rating DESC, id DESC")
    .all<AnimeItem>();
  return results || [];
}

export function generateSlug(title: string, publishedAt?: string): string {
  const datePart = (publishedAt || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const ascii = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  // 简短确定性哈希后缀防止冲突
  let hash = 2166136261;
  for (let i = 0; i < title.length; i++) {
    hash ^= title.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(36).slice(0, 5);
  return ascii ? `${datePart}-${ascii}-${hex}` : `${datePart}-${hex}`;
}

export async function syncBangumiToD1(db: D1Database, userId: string): Promise<number> {
  if (!userId) return 0;
  const url = `https://api.bgm.tv/v0/users/${encodeURIComponent(userId)}/collections?subject_type=2&limit=50`;
  const resp = await fetch(url, {
    headers: { "User-Agent": "AliceTeaPartyBlog/2.0 (https://blog.aliceteaparty.top)" },
  });
  if (!resp.ok) return 0;
  const data = (await resp.json()) as { data?: Array<Record<string, any>> };
  const items = data.data || [];
  if (!items.length) return 0;

  const typeMap: Record<number, string> = {
    1: "planned",
    2: "completed",
    3: "watching",
    4: "on_hold",
    5: "dropped",
  };

  await db.prepare("DELETE FROM anime_items").run();
  let count = 0;
  for (const it of items) {
    const subj = it.subject || {};
    const title = subj.name_cn || subj.name || "未命名番剧";
    const cover = subj.images?.large || subj.images?.common || subj.images?.medium || "";
    const status = typeMap[it.type] || "watching";
    const progress = Number(it.ep_status || 0);
    const total = Number(subj.eps || 0);
    const rating = Number(it.rate || subj.score || 0);
    const comment = String(it.comment || "").slice(0, 300);
    const link = subj.id ? `https://bgm.tv/subject/${subj.id}` : "";
    await db
      .prepare(
        "INSERT INTO anime_items (title, cover, status, progress, total_episodes, rating, comment, link, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))"
      )
      .bind(title, cover, status, progress, total, rating, comment, link)
      .run();
    count++;
  }
  return count;
}
