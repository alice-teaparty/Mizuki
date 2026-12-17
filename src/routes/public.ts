import { Hono } from "hono";
import {
  getAdjacentPosts,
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

export const publicRoutes = new Hono<{ Bindings: Env }>();

// Cloudflare 边缘 Cache API 缓存公开 HTML 页面（默认 5 分钟），将 D1 每日读行数降低 99%+
publicRoutes.use("*", async (c, next) => {
  const path = c.req.path;
  if (
    c.req.method !== "GET" ||
    path === "/random" ||
    path === "/admin" ||
    path.startsWith("/api/")
  ) {
    return next();
  }
  const cache = (caches as unknown as { default?: Cache }).default;
  const cacheKey = new Request(c.req.url, { method: "GET" });
  if (cache) {
    const hit = await cache.match(cacheKey);
    if (hit) return hit;
  }
  await next();
  if (c.res.status === 200) {
    const ttl = path === "/archive" || path === "/sitemap.xml" ? 1800 : 300;
    const headers = new Headers(c.res.headers);
    headers.set("Cache-Control", `public, max-age=60, s-maxage=${ttl}, stale-while-revalidate=600`);
    const resp = new Response(c.res.body, { status: c.res.status, headers });
    c.res = resp.clone();
    if (cache) {
      c.executionCtx?.waitUntil?.(cache.put(cacheKey, resp));
    }
  }
});

async function renderHomeOrPage(c: any, page: number) {
  const [sidebar, list] = await Promise.all([
    getSidebarData(c.env.DB),
    listPosts(c.env.DB, { page, limit: 12 }),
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
publicRoutes.get("/page/:n", (c) => renderHomeOrPage(c, Math.max(1, Number(c.req.param("n")) || 1)));

// 🎲 随缘品茶：随机逛一篇历史文章（使用 COUNT + OFFSET 避免 ORDER BY RANDOM() 全表扫描）
publicRoutes.get("/random", async (c) => {
  const cntRow = await c.env.DB.prepare("SELECT COUNT(*) as cnt FROM posts WHERE draft = 0").first<{ cnt: number }>();
  const total = cntRow?.cnt || 0;
  if (!total) return c.redirect("/", 302);
  const offset = Math.floor(Math.random() * total);
  const row = await c.env.DB.prepare(
    "SELECT slug FROM posts WHERE draft = 0 LIMIT 1 OFFSET ?"
  ).bind(offset).first<{ slug: string }>();
  if (!row) return c.redirect("/", 302);
  return c.redirect(`/posts/${encodeURIComponent(row.slug)}`, 302);
});

publicRoutes.get("/category/:cat", async (c) => {
  const category = decodeURIComponent(c.req.param("cat"));
  const page = Math.max(1, Number(c.req.query("page")) || 1);
  const [sidebar, list] = await Promise.all([
    getSidebarData(c.env.DB),
    listPosts(c.env.DB, { page, limit: 12, category }),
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
      canonicalPath: `/category/${encodeURIComponent(category)}`,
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
  const tag = decodeURIComponent(c.req.param("tag"));
  const page = Math.max(1, Number(c.req.query("page")) || 1);
  const [sidebar, list] = await Promise.all([
    getSidebarData(c.env.DB),
    listPosts(c.env.DB, { page, limit: 12, tag }),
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
      canonicalPath: `/tag/${encodeURIComponent(tag)}`,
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
  const slug = decodeURIComponent(c.req.param("slug"));
  const [sidebar, post] = await Promise.all([
    getSidebarData(c.env.DB),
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

  // 异步累加阅读量（不阻塞响应）
  c.executionCtx?.waitUntil?.(
    c.env.DB.prepare("UPDATE posts SET views = views + 1 WHERE id = ?").bind(post.id).run()
  );

  const [comments, adjacent] = await Promise.all([
    getPostComments(c.env.DB, post.id),
    getAdjacentPosts(c.env.DB, post.published_at, post.id),
  ]);

  const { bodyHtml, tocSidebarHtml } = renderPostDetailPage({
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
      heroTitle: post.title,
      heroSubtitle: `${post.published_at.slice(0, 10)} · ${post.category}`,
      sidebar,
      bodyHtml,
      extraSidebarHtml: tocSidebarHtml,
    })
  );
});

publicRoutes.get("/archive", async (c) => {
  const [sidebar, rows] = await Promise.all([
    getSidebarData(c.env.DB),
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
    getSidebarData(c.env.DB),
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
    getSidebarData(c.env.DB),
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
  const slug = decodeURIComponent(c.req.param("slug"));
  const [sidebar, page] = await Promise.all([
    getSidebarData(c.env.DB),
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
publicRoutes.get("/admin", (c) => c.html(renderAdminHtml()));

// RSS / Atom / Sitemap / Robots
publicRoutes.get("/rss.xml", async (c) => {
  const [s, list] = await Promise.all([
    getSiteSettings(c.env.DB),
    listPosts(c.env.DB, { page: 1, limit: 30 }),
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

publicRoutes.get("/sitemap.xml", async (c) => {
  const [s, rows] = await Promise.all([
    getSiteSettings(c.env.DB),
    c.env.DB.prepare("SELECT slug, updated_at FROM posts WHERE draft = 0 ORDER BY published_at DESC LIMIT 1000").all<{
      slug: string;
      updated_at: string;
    }>(),
  ]);
  const urls = [
    `<url><loc>${escapeHtml(s.site_url)}/</loc></url>`,
    `<url><loc>${escapeHtml(s.site_url)}/archive</loc></url>`,
    `<url><loc>${escapeHtml(s.site_url)}/anime</loc></url>`,
    `<url><loc>${escapeHtml(s.site_url)}/friends</loc></url>`,
    ...(rows.results || []).map(
      (r) =>
        `<url><loc>${escapeHtml(`${s.site_url}/posts/${encodeURIComponent(r.slug)}`)}</loc><lastmod>${escapeHtml((r.updated_at || "").slice(0, 10))}</lastmod></url>`
    ),
  ].join("\n");
  return c.body(
    `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`,
    200,
    { "Content-Type": "application/xml; charset=utf-8" }
  );
});

publicRoutes.get("/robots.txt", async (c) => {
  const s = await getSiteSettings(c.env.DB);
  return c.text(`User-agent: *\nAllow: /\nDisallow: /admin\nSitemap: ${s.site_url}/sitemap.xml\n`);
});
