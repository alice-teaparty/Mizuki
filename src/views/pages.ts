import { parseTags } from "../lib/db";
import { escapeHtml, renderMarkdown } from "../lib/markdown";
import type {
  AnimeItem,
  CommentRow,
  CustomPage,
  CustomWidget,
  FriendItem,
  Post,
} from "../lib/types";

function formatDate(d: string): string {
  return (d || "").slice(0, 10);
}

export function renderPostListPage(opts: {
  posts: Post[];
  page: number;
  totalPages: number;
  total: number;
  categories: Array<{ name: string; count: number }>;
  homeWidgets?: CustomWidget[];
  activeCategory?: string;
  activeTag?: string;
  basePath: string;
}): string {
  const homeWidgetsHtml = (opts.homeWidgets || [])
    .filter((w) => w.placement === "home_top")
    .map((w) => {
      const inner =
        w.widget_type === "html" ? w.content : renderMarkdown(w.content || "").html;
      return `<section class="card custom-widget">
        <h3 class="card-title">${w.icon ? `${escapeHtml(w.icon)} ` : ""}${escapeHtml(w.title)}</h3>
        <div class="prose" style="font-size:.92rem">${inner}</div>
      </section>`;
    })
    .join("");

  const filterBar = `<div class="card filter-bar">
    <a class="filter-pill${!opts.activeCategory && !opts.activeTag ? " active" : ""}" href="/">全部 (${opts.categories.reduce((a, b) => a + b.count, 0)})</a>
    ${opts.categories
      .map(
        (c) =>
          `<a class="filter-pill${opts.activeCategory === c.name ? " active" : ""}" href="/category/${encodeURIComponent(c.name)}">${escapeHtml(c.name)} (${c.count})</a>`
      )
      .join("")}
    ${opts.activeTag ? `<span class="filter-pill active">标签: #${escapeHtml(opts.activeTag)}</span>` : ""}
  </div>`;

  const cards = opts.posts.length
    ? opts.posts
        .map((p) => {
          const tags = parseTags(p.tags).slice(0, 4);
          const hasCover = Boolean(p.cover_image);
          return `<article class="card post-card${hasCover ? "" : " no-cover"}">
            <div class="post-card-body">
              <div>
                <h2 class="post-card-title">
                  ${p.pinned ? '<span class="pin-badge">置顶</span>' : ""}
                  <a href="/posts/${encodeURIComponent(p.slug)}">${escapeHtml(p.title)}</a>
                  ${p.mood ? `<span class="mood-badge">${escapeHtml(p.mood)}</span>` : ""}
                </h2>
                <div class="post-meta">
                  <span>📅 ${escapeHtml(formatDate(p.published_at))}</span>
                  <a href="/category/${encodeURIComponent(p.category)}">📁 ${escapeHtml(p.category)}</a>
                  <span>📝 ${p.word_count || 0} 字 · 约 ${p.reading_time || 1} 分钟</span>
                  ${p.weather ? `<span>🌤️ ${escapeHtml(p.weather)}</span>` : ""}
                </div>
                ${p.description ? `<p class="post-desc">${escapeHtml(p.description)}</p>` : ""}
              </div>
              ${
                tags.length
                  ? `<div class="tag-cloud">${tags
                      .map(
                        (t) =>
                          `<a class="tag-chip" href="/tag/${encodeURIComponent(t)}">#${escapeHtml(t)}</a>`
                      )
                      .join("")}</div>`
                  : ""
              }
            </div>
            ${
              hasCover
                ? `<a class="post-card-cover" href="/posts/${encodeURIComponent(p.slug)}"><img src="${escapeHtml(p.cover_image)}" alt="${escapeHtml(p.title)}" loading="lazy" decoding="async" /></a>`
                : ""
            }
          </article>`;
        })
        .join("")
    : `<div class="card" style="text-align:center;padding:42px 20px;color:var(--text-muted)">
        <div style="font-size:2rem;margin-bottom:8px">🍵</div>
        <div>这里还没有文章呢，爱丽丝正在泡茶写日记中…</div>
      </div>`;

  const pageUrl = (n: number) => {
    if (opts.basePath === "/") return n === 1 ? "/" : `/page/${n}`;
    return n === 1 ? opts.basePath : `${opts.basePath}?page=${n}`;
  };

  let pagination = "";
  if (opts.totalPages > 1) {
    const start = Math.max(1, opts.page - 2);
    const end = Math.min(opts.totalPages, opts.page + 2);
    const nums: string[] = [];
    for (let i = start; i <= end; i++) {
      nums.push(
        `<a class="page-btn${i === opts.page ? " active" : ""}" href="${pageUrl(i)}">${i}</a>`
      );
    }
    pagination = `<nav class="pagination" aria-label="分页">
      <a class="page-btn${opts.page <= 1 ? " disabled" : ""}" href="${pageUrl(Math.max(1, opts.page - 1))}">← 上一页</a>
      ${start > 1 ? `<a class="page-btn" href="${pageUrl(1)}">1</a><span style="color:var(--text-muted)">…</span>` : ""}
      ${nums.join("")}
      ${end < opts.totalPages ? `<span style="color:var(--text-muted)">…</span><a class="page-btn" href="${pageUrl(opts.totalPages)}">${opts.totalPages}</a>` : ""}
      <a class="page-btn${opts.page >= opts.totalPages ? " disabled" : ""}" href="${pageUrl(Math.min(opts.totalPages, opts.page + 1))}">下一页 →</a>
    </nav>`;
  }

  return `${homeWidgetsHtml}${filterBar}${cards}${pagination}`;
}

export function renderPostDetailPage(opts: {
  post: Post;
  comments: CommentRow[];
  commentsEnabled: boolean;
  adjacent: {
    prev: { slug: string; title: string } | null;
    next: { slug: string; title: string } | null;
  };
}): { bodyHtml: string; tocSidebarHtml: string } {
  const { post } = opts;
  const { html, toc } = renderMarkdown(post.content || "");
  const tags = parseTags(post.tags);

  const tocSidebarHtml = toc.length
    ? `<section class="card">
        <h3 class="card-title">文章目录</h3>
        <nav style="display:flex;flex-direction:column;gap:4px;font-size:.84rem">
          ${toc
            .map(
              (item) =>
                `<a href="#${escapeHtml(item.id)}" style="padding:3px 6px;border-radius:6px;padding-left:${item.depth === 3 ? 18 : 6}px;color:var(--text-muted)">${escapeHtml(item.text)}</a>`
            )
            .join("")}
        </nav>
      </section>`
    : "";

  const roots = opts.comments.filter((c) => !c.parent_id);
  const childrenMap = new Map<number, CommentRow[]>();
  for (const c of opts.comments) {
    if (c.parent_id) {
      const arr = childrenMap.get(c.parent_id) || [];
      arr.push(c);
      childrenMap.set(c.parent_id, arr);
    }
  }

  const renderComment = (c: CommentRow, isReply = false): string => {
    const replies = childrenMap.get(c.id) || [];
    return `<div class="comment-item${isReply ? " is-reply" : ""}" id="comment-${c.id}">
      <div class="comment-head">
        <span class="comment-author">${escapeHtml(c.author_name)}</span>
        ${c.is_admin ? '<span class="alice-badge">爱丽丝本尊 🎀</span>' : ""}
        <span class="comment-time">${escapeHtml(c.created_at.slice(0, 16).replace("T", " "))}</span>
        ${
          opts.commentsEnabled
            ? `<button type="button" class="comment-reply-btn" data-id="${c.id}" data-author="${escapeHtml(c.author_name)}">回复</button>`
            : ""
        }
      </div>
      <div class="comment-body">${escapeHtml(c.content)}</div>
      ${replies.map((r) => renderComment(r, true)).join("")}
    </div>`;
  };

  const commentSection = opts.commentsEnabled
    ? `<section class="card" id="comments">
        <h3 class="card-title">茶会留言 (${opts.comments.length})</h3>
        <form id="comment-form" class="comment-form" data-slug="${escapeHtml(post.slug)}">
          <input type="hidden" name="parent_id" value="" />
          <div id="reply-hint" style="display:none;align-items:center;justify-content:space-between;font-size:.84rem;padding:6px 12px;border-radius:8px;background:var(--primary-soft);color:var(--primary)">
            <span></span>
            <button type="button" id="cancel-reply" style="background:none;border:none;color:inherit;cursor:pointer;font-weight:700">取消回复</button>
          </div>
          <div class="comment-row">
            <input class="input" name="author_name" placeholder="你的昵称 *" required maxlength="40" />
            <input class="input" name="author_email" type="email" placeholder="邮箱（选填，不公开）" maxlength="80" />
          </div>
          <textarea class="textarea" name="content" placeholder="留下一句话给爱丽丝吧～（爱丽丝看到会亲自来回复哦）" required maxlength="1500"></textarea>
          <div style="display:flex;justify-content:flex-end">
            <button type="submit" class="btn btn-primary">发送留言 💌</button>
          </div>
        </form>
        <div>
          ${roots.length ? roots.map((c) => renderComment(c)).join("") : '<div style="color:var(--text-muted);font-size:.88rem;text-align:center;padding:12px">还没有人留言，来做第一个喝茶的客人吧～</div>'}
        </div>
      </section>`
    : "";

  const bodyHtml = `<article class="card article-card">
    <header class="article-header">
      <h1 class="article-title">${escapeHtml(post.title)}</h1>
      <div class="post-meta">
        <span>📅 ${escapeHtml(formatDate(post.published_at))}</span>
        <a href="/category/${encodeURIComponent(post.category)}">📁 ${escapeHtml(post.category)}</a>
        <span>📝 ${post.word_count || 0} 字 · 预计阅读 ${post.reading_time || 1} 分钟</span>
        <span>👀 ${post.views || 0} 次阅读</span>
        ${post.mood ? `<span class="mood-badge">心情：${escapeHtml(post.mood)}</span>` : ""}
        ${post.weather ? `<span>🌤️ ${escapeHtml(post.weather)}</span>` : ""}
      </div>
      ${
        tags.length
          ? `<div class="tag-cloud" style="margin-top:10px">${tags
              .map(
                (t) =>
                  `<a class="tag-chip" href="/tag/${encodeURIComponent(t)}">#${escapeHtml(t)}</a>`
              )
              .join("")}</div>`
          : ""
      }
    </header>

    ${
      post.cover_image
        ? `<div class="article-cover"><img src="${escapeHtml(post.cover_image)}" alt="${escapeHtml(post.title)}" data-lightbox="true" /></div>`
        : ""
    }

    <div class="prose">${html}</div>

    <div class="alice-divider" aria-hidden="true">♠ ♥ 🍵 ♦ ♣</div>

    <div class="article-actions">
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button id="btn-like" type="button" class="btn" data-slug="${escapeHtml(post.slug)}">❤️ 喜欢 <span class="like-count">${post.likes || 0}</span></button>
        <button id="btn-share" type="button" class="btn">🔗 复制链接</button>
      </div>
      <div style="font-size:.8rem;color:var(--text-muted)">最后更新：${escapeHtml(formatDate(post.updated_at || post.published_at))}</div>
    </div>

    <nav class="adj-nav">
      ${
        opts.adjacent.prev
          ? `<a class="adj-card" href="/posts/${encodeURIComponent(opts.adjacent.prev.slug)}"><span class="adj-label">← 上一篇</span><span class="adj-title">${escapeHtml(opts.adjacent.prev.title)}</span></a>`
          : `<div class="adj-card" style="opacity:.45"><span class="adj-label">← 上一篇</span><span class="adj-title">已经是最早一篇啦</span></div>`
      }
      ${
        opts.adjacent.next
          ? `<a class="adj-card" style="text-align:right" href="/posts/${encodeURIComponent(opts.adjacent.next.slug)}"><span class="adj-label">下一篇 →</span><span class="adj-title">${escapeHtml(opts.adjacent.next.title)}</span></a>`
          : `<div class="adj-card" style="text-align:right;opacity:.45"><span class="adj-label">下一篇 →</span><span class="adj-title">已经是最新一篇啦</span></div>`
      }
    </nav>
  </article>
  ${commentSection}`;

  return { bodyHtml, tocSidebarHtml };
}

export function renderArchivePage(
  posts: Array<{ slug: string; title: string; category: string; published_at: string }>
): string {
  const byYear = new Map<string, typeof posts>();
  for (const p of posts) {
    const y = (p.published_at || "2026").slice(0, 4);
    const arr = byYear.get(y) || [];
    arr.push(p);
    byYear.set(y, arr);
  }
  let html = `<section class="card article-card">
    <h1 class="article-title" style="margin-bottom:6px">时光归档</h1>
    <p style="color:var(--text-muted);margin:0 0 18px;font-size:.9rem">共收录 ${posts.length} 篇茶会记录</p>`;
  for (const [year, items] of byYear.entries()) {
    html += `<div class="archive-year">${escapeHtml(year)} <span style="font-size:.88rem;color:var(--text-muted);font-weight:500">(${items.length} 篇)</span></div>`;
    for (const p of items) {
      html += `<a class="archive-row" href="/posts/${encodeURIComponent(p.slug)}">
        <span class="archive-date">${escapeHtml((p.published_at || "").slice(5, 10))}</span>
        <span style="font-weight:600;flex:1">${escapeHtml(p.title)}</span>
        <span class="cat-count">${escapeHtml(p.category)}</span>
      </a>`;
    }
  }
  html += `</section>`;
  return html;
}

export function renderAnimePage(items: AnimeItem[]): string {
  const statusLabel: Record<string, string> = {
    watching: "在看",
    completed: "看过",
    planned: "想看",
    on_hold: "搁置",
    dropped: "抛弃",
  };
  return `<section class="card article-card">
    <h1 class="article-title" style="margin-bottom:6px">爱丽丝的追番列表</h1>
    <p style="color:var(--text-muted);margin:0 0 18px;font-size:.9rem">自动同步自 Bangumi · 共 ${items.length} 部作品</p>
    ${
      items.length
        ? `<div class="grid-cards">${items
            .map(
              (a) => `<a class="anime-card" href="${escapeHtml(a.link || "#")}" target="_blank" rel="noopener noreferrer">
                ${a.cover ? `<img class="anime-cover" src="${escapeHtml(a.cover)}" alt="${escapeHtml(a.title)}" loading="lazy" />` : ""}
                <div class="anime-info">
                  <div class="anime-title">${escapeHtml(a.title)}</div>
                  <div style="font-size:.78rem;color:var(--text-muted);display:flex;justify-content:space-between">
                    <span>${escapeHtml(statusLabel[a.status] || a.status)} · ${a.progress}/${a.total_episodes || "?"}</span>
                    ${a.rating ? `<span>⭐ ${a.rating}</span>` : ""}
                  </div>
                  ${a.comment ? `<div style="font-size:.78rem;color:var(--text-muted);margin-top:6px">${escapeHtml(a.comment)}</div>` : ""}
                </div>
              </a>`
            )
            .join("")}</div>`
        : `<div style="text-align:center;padding:36px;color:var(--text-muted)">暂无番剧数据，可在后台或插件中点击「同步 Bangumi」。</div>`
    }
  </section>`;
}

export function renderFriendsPage(friends: FriendItem[]): string {
  return `<section class="card article-card">
    <h1 class="article-title" style="margin-bottom:6px">茶会友链</h1>
    <p style="color:var(--text-muted);margin:0 0 18px;font-size:.9rem">常来茶会串门的朋友们</p>
    ${
      friends.length
        ? `<div class="grid-cards">${friends
            .map(
              (f) => `<a class="friend-card" href="${escapeHtml(f.url)}" target="_blank" rel="noopener noreferrer">
                <img class="friend-avatar" src="${escapeHtml(f.avatar || "/assets/avatar.webp")}" alt="${escapeHtml(f.name)}" loading="lazy" />
                <div style="min-width:0">
                  <div style="font-weight:700;font-size:.95rem">${escapeHtml(f.name)}</div>
                  <div style="font-size:.8rem;color:var(--text-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(f.description)}</div>
                </div>
              </a>`
            )
            .join("")}</div>`
        : `<div style="text-align:center;padding:36px;color:var(--text-muted)">友链虚位以待，爱丽丝随时可以通过后台或插件添加新朋友～</div>`
    }
  </section>`;
}

export function renderCustomPage(page: CustomPage): string {
  const { html } = renderMarkdown(page.content || "");
  return `<article class="card article-card">
    <header class="article-header">
      <h1 class="article-title">${page.icon ? `${escapeHtml(page.icon)} ` : ""}${escapeHtml(page.title)}</h1>
      ${page.description ? `<p style="margin:6px 0 0;color:var(--text-muted);font-size:.92rem">${escapeHtml(page.description)}</p>` : ""}
    </header>
    <div class="prose">${html}</div>
  </article>`;
}

export function renderNotFoundPage(): string {
  return `<section class="card article-card" style="text-align:center;padding:56px 24px">
    <div style="font-size:3rem;margin-bottom:10px">🫖</div>
    <h1 style="margin:0 0 8px">404 · 茶会迷路了</h1>
    <p style="color:var(--text-muted);margin:0 0 20px">你找的页面好像被爱丽丝藏进红茶罐里了…</p>
    <a class="btn btn-primary" href="/">回到茶会首页</a>
  </section>`;
}
