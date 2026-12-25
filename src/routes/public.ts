import type { SiteState } from "../lib/db";
import { ASSET_VERSION as BUILD } from "../lib/version";
import { Hono } from "hono";
import { matchedRoutes } from "hono/route";
import { cooling, quotaOf, recordLimit } from "../lib/availability";
import { unavailable, servicePage } from "../views/service";
import {
  getAdjacentPosts,
  getState,
  positiveInt,
  getAllAnime,
  getAllFriends,
  getPostBySlug,
  getPostComments,
  getSidebarData,
  getSiteSettings,
  listPosts,
} from "../lib/db";
import { escapeHtml } from "../lib/markdown";
import type { CustomPage, Env } from "../lib/types";
import { renderAdminHtml } from "../views/admin";
import { renderLayout } from "../views/layout";
import {
  renderAnimePage,
  renderArchivePage,
  renderCustomPage,
  renderFriendsPage,
  renderNotFoundPage,
  renderPostDetailPage,
  renderPostListPage,
} from "../views/pages";

export const publicRoutes = new Hono<{ Bindings: Env; Variables: { state: SiteState } }>();

// 屏蔽高频爬虫与采集脚本（保留常规浏览器与正常访客），防止扫遍 900+ 篇文章耗尽 D1 免费行读取额度
const BAD_BOT_RE =
  /Bytespider|GPTBot|ClaudeBot|CCBot|PetalBot|AhrefsBot|SemrushBot|MJ12bot|DotBot|BLEXBot|DataForSeoBot|Amazonbot|meta-externalagent|YandexBot|Sogou|360Spider|Baiduspider|Scrapy|python-requests|Go-http-client|HeadlessChrome|PhantomJS|MegaIndex|Barkrowler|ZoominfoBot|Seekport|ImagesiftBot|FacebookBot|Twitterbot|LinkedInBot/i;

publicRoutes.get("/favicon.ico", (c) => c.redirect("/assets/watch.png", 302));
publicRoutes.get("/robots.txt", (c) => {
  return c.text(
    [
      "User-agent: Bytespider",
      "Disallow: /",
      "User-agent: GPTBot",
      "Disallow: /",
      "User-agent: ClaudeBot",
      "Disallow: /",
      "User-agent: CCBot",
      "Disallow: /",
      "User-agent: PetalBot",
      "Disallow: /",
      "User-agent: AhrefsBot",
      "Disallow: /",
      "User-agent: SemrushBot",
      "Disallow: /",
      "User-agent: *",
      "Disallow: /api/",
      "Disallow: /admin",
      "Disallow: /random",
      "Crawl-delay: 10",
      `Sitemap: ${new URL(c.req.url).origin}/sitemap.xml`,
      "",
    ].join("\n"),
    200,
    { "Cache-Control": "public, max-age=86400" }
  );
});

// All isolates read the same D1 generation. A late cache.put can only populate
// its original generation. Browsers revalidate; edge entries have their own TTL.
publicRoutes.use("*", async (c, next) => {
  const path = c.req.path;
  if (BAD_BOT_RE.test(c.req.header("user-agent") || "")) return c.text("Forbidden", 403);
  if (path.startsWith("/api/")) return c.json({error:"接口不存在"}, 404);
  if (!["GET", "HEAD"].includes(c.req.method) || path === "/admin" || path === "/atom.xml") return next();
  // Ignore unknown routes and missing files without opening a D1 connection.
  if (!matchedRoutes(c).some(({ method, path }) => method === "GET" && path !== "/*" && path !== "*")) return next();
  const kind = cooling(c.env.DB);
  if (kind) return unavailable(false, kind);
  const state = await getState(c.env.DB);
  c.set("state", state);
  if (path === "/random") return next();
  if (/^\/page\//.test(path) && (!/^\/page\/[1-9]\d{0,6}$/.test(path) || Number(path.slice(6)) > Math.max(1, Math.ceil(state.postCount / 12)))) {
    return c.html(servicePage("这一页没有手札。", true), 404);
  }
  const url = new URL(c.req.url);
  url.search = "";
  if (/^\/(category|tag)\//.test(path)) url.searchParams.set("page", String(positiveInt(c.req.query("page"), 1)));
  url.searchParams.set("__cv", BUILD + "-" + state.revision);
  const key = new Request(url);
  const cache = (globalThis.caches as unknown as { default?: Cache })?.default;
  const hit = cache && await cache.match(key).catch(() => undefined);
  if (hit) c.res = new Response(hit.body, hit);
  else {
    await next();
    if (c.res.status !== 200) return;
    if (cache && c.req.method === "GET") {
      const copy = c.res.clone();
      const headers = new Headers(copy.headers);
      // Content writes change the generation immediately. Views and likes are
      // refreshed separately on detail pages, so the same revision can live longer.
      headers.set("Cache-Control", "public, max-age=3600");
      c.executionCtx.waitUntil(cache.put(key, new Response(copy.body, { headers })).catch(() => undefined));
    }
  }
  c.header("Cache-Control", "no-cache, max-age=0, must-revalidate");
  c.header("X-Tea-Cache", hit ? "HIT" : "MISS");
  if (c.req.method === "GET" && path.startsWith("/posts/") && c.res.status === 200 &&
      !/prefetch|prerender/i.test((c.req.header("Sec-Purpose") || "") + " " + (c.req.header("Purpose") || "")) &&
      !/bot\b|crawler|spider|preview|feedfetcher/i.test(c.req.header("user-agent") || "") && !cooling(c.env.DB, true)) {
    let slug: string;
    try { slug = decodeURIComponent(path.slice(7)); } catch { return; }
    // An unavailable counter must never turn an already rendered page into an error.
    c.executionCtx.waitUntil((async () => {
      try {
        await c.env.DB.prepare("UPDATE posts SET views=views+1 WHERE slug=? AND draft=0").bind(slug).run();
      } catch (err) {
        const kind = quotaOf(err);
        if (kind) recordLimit(c.env.DB, kind);
        else console.warn("[tea] view counter unavailable");
      }
    })());
  }
});

async function renderHomeOrPage(c: any, page: number) {
  const [sidebar, list] = await Promise.all([
    getSidebarData(c.env.DB, c.get("state")),
    listPosts(c.env.DB, { state: c.get("state"), page, limit: 12 }),
  ]);
  const bodyHtml = renderPostListPage({
    posts: list.posts,
    page: list.page,
    totalPages: list.totalPages,
    total: list.total,
    categories: sidebar.categories,
    homeWidgets: page === 1 ? sidebar.widgets : [],
    basePath: "/",
  });
  return c.html(
    renderLayout({
      title: sidebar.settings.site_title,
      canonicalPath: page === 1 ? "/" : `/page/${page}`,
      activeNav: "home",
      compactHero: page > 1,
      sidebar,
      bodyHtml,
    })
  );
}

publicRoutes.get("/", (c) => renderHomeOrPage(c, 1));
publicRoutes.get("/page/:n", (c) => renderHomeOrPage(c, positiveInt(c.req.param("n"), 1)));

// Try a uniformly random primary key. Holes and drafts use the exact uniform
// fallback. A full history in a dense table usually needs only two row reads.
publicRoutes.get("/random", async (c) => {
  const total = c.get("state").postCount;
  if (!total) return c.redirect("/", 302);
  const direct = await c.env.DB.prepare(
    "SELECT slug FROM posts WHERE id = (SELECT 1 + abs(random() % max(id)) FROM posts) AND draft=0"
  ).first<{ slug: string }>();
  const row = direct ?? await c.env.DB.prepare(
    "SELECT slug FROM posts WHERE draft=0 LIMIT 1 OFFSET ?"
  ).bind(Math.floor(Math.random() * total)).first<{ slug: string }>();
  c.header("Cache-Control", "no-store");
  return c.redirect(row ? `/posts/${encodeURIComponent(row.slug)}` : "/", 302);
});

publicRoutes.get("/category/:cat", async (c) => {
  const category = c.req.param("cat");
  const page = positiveInt(c.req.query("page"), 1);
  const [sidebar, list] = await Promise.all([
    getSidebarData(c.env.DB, c.get("state")),
    listPosts(c.env.DB, { state: c.get("state"), page, limit: 12, category }),
  ]);
  const bodyHtml = renderPostListPage({
    posts: list.posts,
    page: list.page,
    totalPages: list.totalPages,
    total: list.total,
    categories: sidebar.categories,
    activeCategory: category,
    basePath: `/category/${encodeURIComponent(category)}`,
  });
  return c.html(
    renderLayout({
      title: `分类：${category}`,
      canonicalPath: `/category/${encodeURIComponent(category)}` + (page > 1 ? `?page=${page}` : ""),
      activeNav: `cat:${category}`,
      compactHero: true,
      heroTitle: category,
      heroSubtitle: `共 ${list.total} 篇文章`,
      sidebar,
      bodyHtml,
    })
  );
});

publicRoutes.get("/tag/:tag", async (c) => {
  const tag = c.req.param("tag");
  const page = positiveInt(c.req.query("page"), 1);
  const [sidebar, list] = await Promise.all([
    getSidebarData(c.env.DB, c.get("state")),
    listPosts(c.env.DB, { state: c.get("state"), page, limit: 12, tag }),
  ]);
  const bodyHtml = renderPostListPage({
    posts: list.posts,
    page: list.page,
    totalPages: list.totalPages,
    total: list.total,
    categories: sidebar.categories,
    activeTag: tag,
    basePath: `/tag/${encodeURIComponent(tag)}`,
  });
  return c.html(
    renderLayout({
      title: `标签：#${tag}`,
      canonicalPath: `/tag/${encodeURIComponent(tag)}` + (page > 1 ? `?page=${page}` : ""),
      activeNav: `tag:${tag}`,
      compactHero: true,
      heroTitle: `#${tag}`,
      heroSubtitle: `共 ${list.total} 篇相关文章`,
      sidebar,
      bodyHtml,
    })
  );
});

publicRoutes.get("/posts/:slug", async (c) => {
  const slug = c.req.param("slug");
  const [sidebar, post] = await Promise.all([
    getSidebarData(c.env.DB, c.get("state"), true),
    getPostBySlug(c.env.DB, slug),
  ]);
  if (!post || post.draft) {
    return c.html(
      renderLayout({
        title: "页面未找到",
        compactHero: true,
        sidebar,
        bodyHtml: renderNotFoundPage(),
      }),
      404
    );
  }

  const [comments, adjacent] = await Promise.all([
    getPostComments(c.env.DB, post.id),
    getAdjacentPosts(c.env.DB, post.published_at, post.id),
  ]);

  const { bodyHtml } = renderPostDetailPage({
    post: { ...post, views: (post.views || 0) + 1 },
    comments,
    commentsEnabled: sidebar.settings.comments_enabled,
    adjacent,
  });

  return c.html(
    renderLayout({
      title: post.title,
      description: post.description,
      canonicalPath: `/posts/${encodeURIComponent(post.slug)}`,
      ogType: "article",
      ogImage: post.cover_image || undefined,
      compactHero: true,
      hideHeroText: true,
      sidebar,
      bodyHtml,
    })
  );
});

publicRoutes.get("/archive", async (c) => {
  const [sidebar, rows] = await Promise.all([
    getSidebarData(c.env.DB, c.get("state")),
    c.env.DB.prepare(
      "SELECT slug, title, category, published_at FROM posts WHERE draft = 0 ORDER BY published_at DESC, id DESC"
    ).all<{ slug: string; title: string; category: string; published_at: string }>(),
  ]);
  return c.html(
    renderLayout({
      title: "时光归档",
      canonicalPath: "/archive",
      activeNav: "archive",
      compactHero: true,
      heroTitle: "时光归档",
      heroSubtitle: "爱丽丝的每一天都被好好收进了红茶罐里",
      sidebar,
      bodyHtml: renderArchivePage(rows.results || []),
    })
  );
});

publicRoutes.get("/anime", async (c) => {
  const [sidebar, items] = await Promise.all([
    getSidebarData(c.env.DB, c.get("state")),
    getAllAnime(c.env.DB),
  ]);
  return c.html(
    renderLayout({
      title: "追番列表",
      canonicalPath: "/anime",
      activeNav: "anime",
      compactHero: true,
      heroTitle: "追番列表",
      heroSubtitle: "光美十年老粉与特摄中毒患者的日常补番",
      sidebar,
      bodyHtml: renderAnimePage(items),
    })
  );
});

publicRoutes.get("/friends", async (c) => {
  const [sidebar, friends] = await Promise.all([
    getSidebarData(c.env.DB, c.get("state")),
    getAllFriends(c.env.DB),
  ]);
  return c.html(
    renderLayout({
      title: "茶会友链",
      canonicalPath: "/friends",
      activeNav: "friends",
      compactHero: true,
      heroTitle: "茶会友链",
      heroSubtitle: "欢迎常来喝茶聊天",
      sidebar,
      bodyHtml: renderFriendsPage(friends),
    })
  );
});

publicRoutes.get("/p/:slug", async (c) => {
  const slug = c.req.param("slug");
  const [sidebar, page] = await Promise.all([
    getSidebarData(c.env.DB, c.get("state")),
    c.env.DB.prepare("SELECT * FROM custom_pages WHERE slug = ? AND enabled = 1")
      .bind(slug)
      .first<CustomPage>(),
  ]);
  if (!page) {
    return c.html(
      renderLayout({
        title: "页面未找到",
        compactHero: true,
        sidebar,
        bodyHtml: renderNotFoundPage(),
      }),
      404
    );
  }
  return c.html(
    renderLayout({
      title: page.title,
      description: page.description,
      canonicalPath: `/p/${encodeURIComponent(page.slug)}`,
      activeNav: `page:${page.slug}`,
      compactHero: true,
      heroTitle: page.title,
      heroSubtitle: page.description || sidebar.settings.site_subtitle,
      sidebar,
      bodyHtml: renderCustomPage(page),
    })
  );
});

// 内置后台
publicRoutes.get("/admin", (c) => c.html(renderAdminHtml(), 200, { "Cache-Control": "no-store" }));

// RSS / Atom / Sitemap / Robots
publicRoutes.get("/rss.xml", async (c) => {
  const [s, list] = await Promise.all([
    getSiteSettings(c.env.DB),
    listPosts(c.env.DB, { state: c.get("state"), page: 1, limit: 30 }),
  ]);
  const items = list.posts
    .map(
      (p) => `<item>
      <title>${escapeHtml(p.title)}</title>
      <link>${escapeHtml(`${s.site_url}/posts/${encodeURIComponent(p.slug)}`)}</link>
      <guid>${escapeHtml(`${s.site_url}/posts/${encodeURIComponent(p.slug)}`)}</guid>
      <pubDate>${new Date(p.published_at.replace(" ", "T") + "+08:00").toUTCString()}</pubDate>
      <category>${escapeHtml(p.category)}</category>
      <description>${escapeHtml(p.description)}</description>
    </item>`
    )
    .join("\n");
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
  <title>${escapeHtml(s.site_title)}</title>
  <link>${escapeHtml(s.site_url)}</link>
  <description>${escapeHtml(s.site_subtitle)}</description>
  <language>zh-CN</language>
  ${items}
</channel></rss>`;
  return c.body(xml, 200, { "Content-Type": "application/xml; charset=utf-8" });
});

publicRoutes.get("/atom.xml", (c) => c.redirect("/rss.xml", 302));

const sitemapSize = 5000;
const xmlHeaders = { "Content-Type": "application/xml; charset=utf-8" };
const ns = 'xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"';
const declaration = '<?xml version="1.0" encoding="UTF-8"?>';
publicRoutes.get("/sitemap.xml", async (c) => {
  const pages = Math.ceil(c.get("state").postCount / sitemapSize);
  if (pages <= 1) return renderSitemap(c.env.DB, 1);
  const s = await getSiteSettings(c.env.DB);
  const links = Array.from({ length: pages }, (_, i) =>
    `<sitemap><loc>${escapeHtml(s.site_url)}/sitemap/${i+1}.xml</loc></sitemap>`).join("\n");
  return c.body(`${declaration}<sitemapindex ${ns}>${links}</sitemapindex>`, 200, xmlHeaders);
});
publicRoutes.get("/sitemap/:part", async (c) => {
  const page = Number(/^(\d+)\.xml$/.exec(c.req.param("part"))?.[1]);
  if (!page || page > Math.ceil(c.get("state").postCount / sitemapSize)) return c.text("Not found", 404);
  return renderSitemap(c.env.DB, page);
});
async function renderSitemap(db: D1Database, page: number) {
  type Link = { slug: string; updated_at: string };
  const [s, rows, extra] = await Promise.all([
    getSiteSettings(db),
    db.prepare("SELECT slug,updated_at FROM posts WHERE draft=0 ORDER BY published_at DESC,id DESC LIMIT ? OFFSET ?")
      .bind(sitemapSize, (page - 1) * sitemapSize).all<Link>(),
    page === 1 ? db.prepare("SELECT slug,updated_at FROM custom_pages WHERE enabled=1 ORDER BY id").all<Link>() : { results: [] },
  ]);
  const url = (path: string, date = "") => `<url><loc>${escapeHtml(s.site_url + path)}</loc>${date ? "<lastmod>" + escapeHtml(date.slice(0, 10)) + "</lastmod>" : ""}</url>`;
  const urls = [
    ...(page === 1 ? ["/", "/archive", "/anime", "/friends"].map(path => url(path)) : []),
    ...extra.results.map(r => url("/p/" + encodeURIComponent(r.slug), r.updated_at)),
    ...rows.results.map(r => url("/posts/" + encodeURIComponent(r.slug), r.updated_at)),
  ];
  return new Response(`${declaration}<urlset ${ns}>${urls.join("\n")}</urlset>`, { headers: xmlHeaders });
}

// Catch unrecognised URLs explicitly. Do not serve the home page as a soft 404.
publicRoutes.get("*", async (c) => {
  if (c.req.path.startsWith("/api/")) return c.json({ error: "接口不存在" }, 404);
  if (c.env.ASSETS && /\.[a-z\d]{1,10}$/i.test(c.req.path)) {
    const asset = await c.env.ASSETS.fetch(c.req.raw);
    if (asset.status !== 404) return asset;
  }
  return c.html(servicePage("你找的页面好像被爱丽丝藏进红茶罐里了。", true), 404, { "Cache-Control": "no-store" });
});
