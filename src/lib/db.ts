import { configuredSlides, defaultSlides } from "./banners";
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

export const DEFAULT_SETTINGS: SiteSettings = {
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
  desktop_banners: defaultSlides("desktop_banners"),
  mobile_banners: defaultSlides("mobile_banners"),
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

  const hue = Number(map.get("theme_hue") || DEFAULT_SETTINGS.theme_hue);
  return {
    site_title: map.get("site_title") || DEFAULT_SETTINGS.site_title,
    site_subtitle: map.get("site_subtitle") || DEFAULT_SETTINGS.site_subtitle,
    site_url: (map.get("site_url") || DEFAULT_SETTINGS.site_url).replace(/\/$/, ""),
    site_start_date: map.get("site_start_date") || DEFAULT_SETTINGS.site_start_date,
    theme_hue: Number.isFinite(hue) ? Math.max(0, Math.min(360, hue)) : DEFAULT_SETTINGS.theme_hue,
    profile_name: map.get("profile_name") || DEFAULT_SETTINGS.profile_name,
    profile_bio: map.get("profile_bio") || DEFAULT_SETTINGS.profile_bio,
    profile_avatar: map.get("profile_avatar") || DEFAULT_SETTINGS.profile_avatar,
    announcement_title: map.get("announcement_title") || DEFAULT_SETTINGS.announcement_title,
    announcement_content: map.get("announcement_content") || DEFAULT_SETTINGS.announcement_content,
    home_title: map.get("home_title") || DEFAULT_SETTINGS.home_title,
    home_subtitles: parseJsonArray(map.get("home_subtitles"), DEFAULT_SETTINGS.home_subtitles),
    desktop_banners: configuredSlides(map.get("desktop_banners"), "desktop_banners"),
    mobile_banners: configuredSlides(map.get("mobile_banners"), "mobile_banners"),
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

export interface SiteState {
  revision: number;
  postCount: number;
  totalWords: number;
  totalViews: number;
  commentCount: number;
}

// One indexed read per GET gives all isolates a consistent cache generation.
export async function getState(db: D1Database): Promise<SiteState> {
  const row = await db.prepare(
    "SELECT revision, published AS postCount, words AS totalWords, views AS totalViews, comments AS commentCount FROM site_state WHERE id=1"
  ).first<SiteState>();
  if (!row) throw new Error("Run db/0002-reading-room.sql");
  return row;
}

type Shell = Pick<SidebarData, "settings" | "navPages">;
type Panels = Pick<SidebarData, "categories" | "tags" | "widgets">;
interface Cached<T> { revision: number; value: Promise<T> }
let shells = new WeakMap<D1Database, Cached<Shell>>();
let panels = new WeakMap<D1Database, Cached<Panels>>();
export function invalidateSidebarCache(): void {
  shells = new WeakMap();
  panels = new WeakMap();
}

function loadOnce<T>(map: WeakMap<D1Database, Cached<T>>, db: D1Database, revision: number, load: () => Promise<T>) {
  const entry = map.get(db);
  if (entry?.revision === revision) return entry.value;
  const value = load().catch((err) => {
    if (map.get(db)?.value === value) map.delete(db);
    throw err;
  });
  map.set(db, { revision, value });
  return value;
}

export async function getSidebarData(db: D1Database, state?: SiteState, minimal = false): Promise<SidebarData> {
  const { revision, ...stats } = state || await getState(db);
  const shell = loadOnce(shells, db, revision, async () => {
    const [settings, pages] = await Promise.all([
      getSiteSettings(db), db.prepare(
        "SELECT id,slug,title,icon,description,show_in_nav,sort_order,enabled,updated_at,'' AS content FROM custom_pages WHERE enabled=1 AND show_in_nav=1 ORDER BY sort_order,id"
      ).all<CustomPage>(),
    ]);
    return { settings, navPages: pages.results };
  });
  const side = minimal ? { categories: [], tags: [], widgets: [] } : loadOnce(panels, db, revision, async () => {
    const labels = (kind: string, limit: number) => db.prepare(
      "SELECT label AS name, n AS count FROM label_counts WHERE kind=? ORDER BY n DESC,label LIMIT ?"
    ).bind(kind, limit).all<{ name: string; count: number }>();
    const [cats, tags, widgets] = await Promise.all([
      labels("category", -1), labels("tag", 32),
      db.prepare("SELECT * FROM custom_widgets WHERE enabled=1 ORDER BY sort_order,id").all<CustomWidget>(),
    ]);
    return { categories: cats.results, tags: tags.results, widgets: widgets.results };
  });
  const [common, extra] = await Promise.all([shell, side]);
  const start = Date.parse(common.settings.site_start_date) || Date.parse(DEFAULT_SETTINGS.site_start_date);
  const runDays = Math.max(1, Math.floor((Date.now() - start) / 86400000));
  return { ...common, ...extra, stats: { ...stats, runDays } };
}

export const positiveInt = (v: unknown, fallback: number, max = 1_000_000) => {
  const n = Number(v);
  return Number.isSafeInteger(n) && n > 0 ? Math.min(max, n) : fallback;
};

export async function listPosts(
  db: D1Database,
  opts: { page?: number; limit?: number; category?: string; tag?: string; includeDraft?: boolean; draftsOnly?: boolean; query?: string; state?: SiteState } = {}
): Promise<{ posts: Post[]; total: number; page: number; totalPages: number }> {
  const page = positiveInt(opts.page, 1);
  const limit = positiveInt(opts.limit, 12, 50);
  const offset = (page - 1) * limit;
  const filter = opts.tag || opts.category;
  const key = opts.tag ? "tag" : "category";
  const query = opts.query?.trim().slice(0, 150);
  const indexed = !query && filter && !opts.includeDraft && !(opts.tag && opts.category);
  const constraints: string[] = [];
  const params: string[] = [];
  if (indexed) {
    constraints.push("l.kind=? AND l.label=? AND p.draft=0");
    params.push(key, filter!);
  } else {
    if (!opts.includeDraft) constraints.push("p.draft=0");
    else if (opts.draftsOnly) constraints.push("p.draft=1");
    if (query) {
      constraints.push("(instr(lower(p.title), lower(?)) OR instr(lower(p.description), lower(?)) OR instr(lower(p.tags), lower(?)) OR instr(lower(p.category), lower(?)) OR instr(lower(p.content), lower(?)))");
      params.push(query,query,query,query,query);
    }
    if (opts.category) { constraints.push("p.category=?"); params.push(opts.category); }
    if (opts.tag) {
      constraints.push("EXISTS (SELECT 1 FROM json_each(CASE WHEN json_valid(p.tags) THEN p.tags ELSE '[]' END) WHERE trim(value)=?)");
      params.push(opts.tag);
    }
  }
  const where = constraints.length ? "WHERE " + constraints.join(" AND ") : "";
  const from = indexed ? "post_labels l INDEXED BY idx_label_feed CROSS JOIN posts p ON p.id=l.post_id" : "posts p";
  const sort = indexed ? "l.pinned DESC,l.published_at DESC,l.post_id DESC" : "p.pinned DESC,p.published_at DESC,p.id DESC";
  const count = indexed
    ? db.prepare("SELECT n AS total FROM label_counts WHERE kind=? AND label=?").bind(...params).first<{ total: number }>()
    : !filter && !query && !opts.includeDraft
      ? Promise.resolve(opts.state || getState(db)).then(x => ({ total: x.postCount }))
      : db.prepare(`SELECT COUNT(*) AS total FROM posts p ${where}`).bind(...params).first<{ total: number }>();
  const [row, rows] = await Promise.all([count, db.prepare(
    `SELECT p.id,p.slug,p.title,p.description,'' AS content,p.cover_image,p.category,p.tags,p.mood,p.weather,'' AS source_group,
            p.pinned,p.draft,p.views,p.likes,p.word_count,p.reading_time,p.published_at,p.updated_at,p.created_at
       FROM ${from} ${where} ORDER BY ${sort} LIMIT ? OFFSET ?`
  ).bind(...params, limit, offset).all<Post>()]);
  const total = row?.total || 0;
  return { posts: rows.results, total, page, totalPages: Math.max(1, Math.ceil(total / limit)) };
}

export async function searchPosts(
  db: D1Database,
  query: string,
  limit = 20
): Promise<Post[]> {
  const q = query.trim().slice(0, 150);
  if (!q) return [];
  const like = `%${q.replace(/[!%_]/g, "!$&")}%`;
  // 兼容中文子串检索（unicode61 对中文按整词切分，LIKE 兜底确保任意中文关键词可搜）
  const { results } = await db
    .prepare(
      `SELECT id, slug, title, description, '' as content, cover_image, category, tags, mood, weather, '' as source_group, pinned, draft, views, likes, word_count, reading_time, published_at, updated_at, created_at
       FROM posts
       WHERE draft = 0 AND (title LIKE ? ESCAPE '!' OR description LIKE ? ESCAPE '!' OR tags LIKE ? ESCAPE '!' OR category LIKE ? ESCAPE '!' OR content LIKE ? ESCAPE '!')
       ORDER BY
         CASE WHEN title LIKE ? ESCAPE '!' THEN 0 WHEN tags LIKE ? ESCAPE '!' THEN 1 WHEN description LIKE ? ESCAPE '!' THEN 2 ELSE 3 END,
         published_at DESC, id DESC
       LIMIT ?`
    )
    .bind(like, like, like, like, like, like, like, like, positiveInt(limit, 20, 50))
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
  // Tuple comparisons seek directly into the date index, including backfills and tied seconds.
  const neighbour = (op: "<" | ">", order: "ASC" | "DESC") => db.prepare(
    `SELECT slug,title FROM posts INDEXED BY idx_posts_chronological WHERE draft=0 AND (published_at,id) ${op} (?,?) ORDER BY published_at ${order},id ${order} LIMIT 1`
  ).bind(publishedAt, id).first<{slug: string; title: string}>();
  const [prev, next] = await Promise.all([neighbour("<", "DESC"), neighbour(">", "ASC")]);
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

export { syncBangumiToD1 } from "./bangumi";
