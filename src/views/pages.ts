import { parseTags } from "../lib/db";
import { ICONS } from "../lib/icons";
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

function avatarHue(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i++) {
    h = (h * 31 + name.charCodeAt(i)) % 360;
  }
  return h;
}

function extractFallbackCover(p: Post): string {
  if (p.cover_image && p.cover_image.trim()) return p.cover_image.trim();
  const content = p.content || "";
  const m = content.match(/!\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/);
  if (m && m[1] && !m[1].includes("#meme")) return m[1];
  const idx = (Math.abs(Number(p.id) || 0) % 4) + 1;
  return `/assets/banner-d${idx}.webp`;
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
    <div class="filter-pills-group">
      <a class="filter-pill${!opts.activeCategory && !opts.activeTag ? " active" : ""}" href="/">全部 (${opts.categories.reduce((a, b) => a + b.count, 0)})</a>
      ${opts.categories
        .map(
          (c) =>
            `<a class="filter-pill${opts.activeCategory === c.name ? " active" : ""}" href="/category/${encodeURIComponent(c.name)}">${escapeHtml(c.name)} (${c.count})</a>`
        )
        .join("")}
      ${opts.activeTag ? `<span class="filter-pill active">标签: #${escapeHtml(opts.activeTag)}</span>` : ""}
      <a class="filter-pill filter-pill-random" href="/random" title="从全部茶会日记中随机抽一篇">${ICONS.shuffle(13)} 随缘品茶</a>
    </div>
    <div class="view-switcher" role="group" aria-label="文章展示方式">
      <button type="button" class="view-btn active" data-view="grid" title="卡片网格视图">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>
        <span>卡片</span>
      </button>
      <button type="button" class="view-btn" data-view="list" title="经典列表视图">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>
        <span>列表</span>
      </button>
    </div>
  </div>`;

  const cards = opts.posts.length
    ? `<div id="post-list-wrap" class="post-list-wrap view-grid">${opts.posts
        .map((p) => {
          const tags = parseTags(p.tags).slice(0, 4);
          const rawCover = (p.cover_image || "").trim();
          const cardCover = extractFallbackCover(p);
          const hasExplicitCover = Boolean(rawCover);
          const postUrl = `/posts/${encodeURIComponent(p.slug)}`;
          return `<article class="card post-card${hasExplicitCover ? "" : " no-explicit-cover"}">
            <a class="post-card-cover" href="${postUrl}">
              <img src="${escapeHtml(cardCover)}" alt="${escapeHtml(p.title)}" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='/assets/banner-d1.webp'" />
              <img class="post-card-avatar" src="/assets/avatar.webp" alt="爱丽丝" loading="lazy" />
              ${p.pinned ? '<span class="post-cover-pin">置顶</span>' : ""}
              ${p.mood ? `<span class="post-cover-mood">${escapeHtml(p.mood)}</span>` : ""}
            </a>
            <div class="post-card-body">
              <div class="post-card-top">
                <a class="post-card-cat" href="/category/${encodeURIComponent(p.category)}">${escapeHtml(p.category)}</a>
                <h2 class="post-card-title">
                  ${p.pinned ? '<span class="pin-badge">置顶</span>' : ""}
                  <a href="${postUrl}">${escapeHtml(p.title)}</a>
                  ${p.mood ? `<span class="mood-badge">${escapeHtml(p.mood)}</span>` : ""}
                </h2>
                <div class="post-meta">
                  <span class="meta-chip">${ICONS.calendar(13)}${escapeHtml(formatDate(p.published_at))}</span>
                  <a class="meta-chip meta-cat" href="/category/${encodeURIComponent(p.category)}">${ICONS.folder(13)}${escapeHtml(p.category)}</a>
                  <span class="meta-chip">${ICONS.fileText(13)}${p.word_count || 0} 字 · 约 ${p.reading_time || 1} 分钟</span>
                  ${p.weather ? `<span class="meta-chip">${ICONS.cloud(13)}${escapeHtml(p.weather)}</span>` : ""}
                </div>
                ${p.description ? `<p class="post-desc">${escapeHtml(p.description)}</p>` : ""}
              </div>
              <div class="post-card-footer">
                <span class="grid-meta">${escapeHtml(formatDate(p.published_at))} · ${p.reading_time || 1} min read</span>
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
            </div>
          </article>`;
        })
        .join("")}</div>`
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
    ? `<section class="card toc-card">
        <h3 class="card-title">文章目录</h3>
        <nav class="toc-nav">
          ${toc
            .map(
              (item) =>
                `<a class="toc-link${item.depth === 3 ? " toc-sub" : ""}" href="#${escapeHtml(item.id)}" data-toc-id="${escapeHtml(item.id)}">${escapeHtml(item.text)}</a>`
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
    const initial = (c.author_name || "客").trim().slice(0, 1).toUpperCase();
    const avatarHtml = c.is_admin
      ? `<img class="comment-avatar comment-avatar-alice" src="${escapeHtml(c.author_avatar || "/assets/avatar.webp")}" alt="爱丽丝" />`
      : `<div class="comment-avatar" style="--ah:${avatarHue(c.author_name || "guest")}">${escapeHtml(initial)}</div>`;
    return `<div class="comment-item${isReply ? " is-reply" : ""}" id="comment-${c.id}">
      <div class="comment-layout">
        ${avatarHtml}
        <div class="comment-main">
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
        </div>
      </div>
      ${replies.map((r) => renderComment(r, true)).join("")}
    </div>`;
  };

  const kaomoji = ["🍵", "🎀", "✨", "💖", "(｡•̀ᴗ-)✧", "(◍•ᴗ•◍)", "٩(ˊᗜˋ*)و", "(・ω・)", "QAQ"];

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
          <div class="kaomoji-bar">
            ${kaomoji
              .map((k) => `<button type="button" class="kaomoji-btn" data-insert-emoji="${escapeHtml(k)}">${escapeHtml(k)}</button>`)
              .join("")}
          </div>
          <textarea class="textarea" name="content" placeholder="留下一句话给爱丽丝吧～（爱丽丝看到会亲自来回复哦）" required maxlength="1500"></textarea>
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
            <span style="font-size:.78rem;color:var(--text-muted)">昵称与邮箱会自动记住，下次不用重填</span>
            <button type="submit" class="btn btn-primary">${ICONS.message(15)} 发送留言</button>
          </div>
        </form>
        <div>
          ${roots.length ? roots.map((c) => renderComment(c)).join("") : '<div style="color:var(--text-muted);font-size:.88rem;text-align:center;padding:16px">还没有人留言，来做第一个喝茶的客人吧～</div>'}
        </div>
      </section>`
    : "";

  const bodyHtml = `<article class="card article-card">
    <header class="article-header">
      <h1 class="article-title">${escapeHtml(post.title)}</h1>
      <div class="post-meta">
        <span class="meta-chip">${ICONS.calendar(14)}${escapeHtml(formatDate(post.published_at))}</span>
        <a class="meta-chip meta-cat" href="/category/${encodeURIComponent(post.category)}">${ICONS.folder(14)}${escapeHtml(post.category)}</a>
        <span class="meta-chip">${ICONS.fileText(14)}${post.word_count || 0} 字 · 预计阅读 ${post.reading_time || 1} 分钟</span>
        <span class="meta-chip">${ICONS.eye(14)}${post.views || 0} 次阅读</span>
        ${post.mood ? `<span class="mood-badge">心情：${escapeHtml(post.mood)}</span>` : ""}
        ${post.weather ? `<span class="meta-chip">${ICONS.cloud(14)}${escapeHtml(post.weather)}</span>` : ""}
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
        ? `<div class="article-cover"><img src="${escapeHtml(post.cover_image)}" alt="${escapeHtml(post.title)}" data-lightbox="true" onerror="this.closest('.article-cover').classList.add('img-broken')" /></div>`
        : ""
    }

    <div class="prose">${html}</div>

    <div class="alice-divider" aria-hidden="true">♠ ♥ 🍵 ♦ ♣</div>

    <div class="article-actions">
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button id="btn-like" type="button" class="btn" data-slug="${escapeHtml(post.slug)}">${ICONS.heart(15)} 喜欢 <span class="like-count">${post.likes || 0}</span></button>
        <button id="btn-share" type="button" class="btn">${ICONS.share(15)} 复制链接</button>
        <a class="btn" href="/random">${ICONS.shuffle(15)} 随缘逛一篇</a>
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
  // 1. 构造最近 26 周（182 天）茶会发文热力图（基于文章最新日期或今天）
  const dayCounts = new Map<string, number>();
  for (const p of posts) {
    const d = (p.published_at || "").slice(0, 10);
    if (d) dayCounts.set(d, (dayCounts.get(d) || 0) + 1);
  }
  const latestStr = posts[0]?.published_at?.slice(0, 10) || new Date().toISOString().slice(0, 10);
  const endDate = new Date(latestStr + "T00:00:00Z");
  const cells: string[] = [];
  let activeDays = 0;
  for (let i = 181; i >= 0; i--) {
    const dt = new Date(endDate.getTime() - i * 86400000);
    const key = dt.toISOString().slice(0, 10);
    const cnt = dayCounts.get(key) || 0;
    if (cnt > 0) activeDays++;
    const lv = cnt === 0 ? 0 : cnt === 1 ? 1 : cnt <= 3 ? 2 : cnt <= 5 ? 3 : 4;
    cells.push(`<span class="hm-cell hm-l${lv}" title="${key}：${cnt} 篇"></span>`);
  }

  // 2. 按 YYYY-MM 月份分组（最近 3 个月默认展开）
  const byMonth = new Map<string, typeof posts>();
  for (const p of posts) {
    const ym = (p.published_at || "2026-01").slice(0, 7);
    const arr = byMonth.get(ym) || [];
    arr.push(p);
    byMonth.set(ym, arr);
  }

  let groupsHtml = "";
  let idx = 0;
  for (const [ym, items] of byMonth.entries()) {
    const openAttr = idx < 3 ? " open" : "";
    idx++;
    groupsHtml += `<details class="archive-group"${openAttr}>
      <summary class="archive-summary">
        <span class="archive-ym">${escapeHtml(ym)}</span>
        <span class="cat-count">${items.length} 篇</span>
      </summary>
      <div class="archive-list">
        ${items
          .map(
            (p) => `<a class="archive-row" data-archive-text="${escapeHtml((p.title + " " + p.category + " " + p.published_at).toLowerCase())}" href="/posts/${encodeURIComponent(p.slug)}">
              <span class="archive-date">${escapeHtml((p.published_at || "").slice(5, 10))}</span>
              <span class="archive-title-txt">${escapeHtml(p.title)}</span>
              <span class="cat-count">${escapeHtml(p.category)}</span>
            </a>`
          )
          .join("")}
      </div>
    </details>`;
  }

  return `<section class="card article-card">
    <div style="display:flex;align-items:flex-end;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:16px">
      <div>
        <h1 class="article-title" style="margin-bottom:4px">时光归档</h1>
        <p style="color:var(--text-muted);margin:0;font-size:.9rem">共收录 ${posts.length} 篇茶会记录 · 近半年活跃 ${activeDays} 天</p>
      </div>
      <input id="archive-filter" class="input" style="max-width:260px" type="search" placeholder="筛选标题、分类或日期…" />
    </div>

    <div class="heatmap-box">
      <div class="heatmap-head">
        <span>茶会更新热力图（近 26 周）</span>
        <span class="hm-legend">少 <i class="hm-cell hm-l0"></i><i class="hm-cell hm-l1"></i><i class="hm-cell hm-l2"></i><i class="hm-cell hm-l3"></i><i class="hm-cell hm-l4"></i> 多</span>
      </div>
      <div class="heatmap-grid">${cells.join("")}</div>
    </div>

    <div id="archive-groups">${groupsHtml}</div>
  </section>`;
}

export function renderAnimePage(items: AnimeItem[]): string {
  const statusLabel: Record<string, string> = {
    watching: "在看",
    completed: "看过",
    planned: "想看",
    on_hold: "搁置",
    dropped: "抛弃",
  };
  const counts: Record<string, number> = { all: items.length };
  for (const a of items) {
    counts[a.status] = (counts[a.status] || 0) + 1;
  }
  const tabs = [
    ["all", "全部"],
    ["watching", "在看"],
    ["completed", "看过"],
    ["planned", "想看"],
    ["on_hold", "搁置"],
  ].filter(([k]) => k === "all" || (counts[k] || 0) > 0);

  return `<section class="card article-card">
    <h1 class="article-title" style="margin-bottom:6px">爱丽丝的追番列表</h1>
    <p style="color:var(--text-muted);margin:0 0 14px;font-size:.9rem">自动同步自 Bangumi · 共 ${items.length} 部作品</p>
    ${
      items.length
        ? `<div class="anime-tabs" id="anime-tabs">
            ${tabs
              .map(
                ([k, label], i) =>
                  `<button type="button" class="filter-pill${i === 0 ? " active" : ""}" data-anime-status="${k}">${label} (${counts[k] || 0})</button>`
              )
              .join("")}
          </div>
          <div class="grid-cards" id="anime-grid">${items
            .map((a) => {
              const pct =
                a.total_episodes > 0
                  ? Math.min(100, Math.round((a.progress / a.total_episodes) * 100))
                  : a.status === "completed"
                    ? 100
                    : 0;
              return `<a class="anime-card" data-status="${escapeHtml(a.status)}" href="${escapeHtml(a.link || "#")}" target="_blank" rel="noopener noreferrer">
                <div class="anime-cover-wrap">
                  ${a.cover ? `<img class="anime-cover" src="${escapeHtml(a.cover)}" alt="${escapeHtml(a.title)}" loading="lazy" />` : ""}
                  <span class="anime-badge anime-st-${escapeHtml(a.status)}">${escapeHtml(statusLabel[a.status] || a.status)}</span>
                  ${a.rating ? `<span class="anime-rating">★ ${a.rating}</span>` : ""}
                </div>
                <div class="anime-info">
                  <div class="anime-title">${escapeHtml(a.title)}</div>
                  <div class="anime-prog-meta">
                    <span>进度 ${a.progress}/${a.total_episodes || "?"} 话</span>
                    <span>${pct}%</span>
                  </div>
                  <div class="anime-prog-bar"><span style="width:${pct}%"></span></div>
                  ${a.comment ? `<div class="anime-comment">${escapeHtml(a.comment)}</div>` : ""}
                </div>
              </a>`;
            })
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
    <div style="font-size:3rem;margin-bottom:10px">🍵</div>
    <h1 style="margin:0 0 8px">404 · 茶会迷路了</h1>
    <p style="color:var(--text-muted);margin:0 0 22px">你找的页面好像被爱丽丝藏进红茶罐里了…</p>
    <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
      <a class="btn btn-primary" href="/">回到茶会首页</a>
      <a class="btn" href="/random">${ICONS.shuffle(15)} 随缘品茶一篇</a>
    </div>
  </section>`;
}
