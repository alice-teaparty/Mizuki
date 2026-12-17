import { escapeHtml, renderMarkdown } from "../lib/markdown";
import type { SidebarData } from "../lib/types";

export interface LayoutOptions {
  title: string;
  description?: string;
  canonicalPath?: string;
  activeNav?: string;
  compactHero?: boolean;
  heroTitle?: string;
  heroSubtitle?: string;
  sidebar: SidebarData;
  bodyHtml: string;
  extraSidebarHtml?: string;
}

export function renderLayout(opts: LayoutOptions): string {
  const { sidebar } = opts;
  const s = sidebar.settings;
  const fullTitle =
    opts.title === s.site_title ? s.site_title : `${opts.title} - ${s.site_title}`;
  const desc = opts.description || s.site_subtitle;
  const canonical = `${s.site_url}${opts.canonicalPath || "/"}`;

  const banners = s.desktop_banners.length ? s.desktop_banners : ["/assets/banner-d1.webp"];
  const slidesHtml = banners
    .map(
      (url, i) =>
        `<div class="hero-slide${i === 0 ? " active" : ""}" style="background-image:url('${escapeHtml(url)}')"></div>`
    )
    .join("");

  const customNavLinks = sidebar.navPages
    .map(
      (p) =>
        `<a class="nav-link${opts.activeNav === `page:${p.slug}` ? " active" : ""}" href="/p/${encodeURIComponent(p.slug)}">${p.icon ? `${escapeHtml(p.icon)} ` : ""}${escapeHtml(p.title)}</a>`
    )
    .join("");

  const sidebarWidgetsHtml = sidebar.widgets
    .filter((w) => w.placement === "sidebar")
    .map((w) => {
      const inner =
        w.widget_type === "html" ? w.content : renderMarkdown(w.content || "").html;
      return `<section class="card custom-widget" data-widget="${escapeHtml(w.widget_key)}">
        <h3 class="card-title">${w.icon ? `${escapeHtml(w.icon)} ` : ""}${escapeHtml(w.title)}</h3>
        <div class="prose" style="font-size:.9rem;line-height:1.65">${inner}</div>
      </section>`;
    })
    .join("");

  const catHtml = sidebar.categories
    .map(
      (c) =>
        `<a class="cat-item${opts.activeNav === `cat:${c.name}` ? " active" : ""}" href="/category/${encodeURIComponent(c.name)}"><span>${escapeHtml(c.name)}</span><span class="cat-count">${c.count}</span></a>`
    )
    .join("");

  const tagHtml = sidebar.tags
    .map(
      (t) =>
        `<a class="tag-chip${opts.activeNav === `tag:${t.name}` ? " active" : ""}" href="/tag/${encodeURIComponent(t.name)}">#${escapeHtml(t.name)}</a>`
    )
    .join("");

  const totalWordsDisplay =
    sidebar.stats.totalWords >= 10000
      ? `${(sidebar.stats.totalWords / 10000).toFixed(1)}w`
      : String(sidebar.stats.totalWords);

  const clientCfg = JSON.stringify({
    themeHue: s.theme_hue,
    subtitles: opts.heroSubtitle ? [opts.heroSubtitle] : s.home_subtitles,
    desktopBanners: s.desktop_banners,
    mobileBanners: s.mobile_banners,
    musicEnabled: s.music_enabled,
    metingApi: s.music_meting_api,
    musicPlaylistId: s.music_playlist_id,
    musicServer: s.music_server,
  }).replace(/</g, "\\u003c");

  const musicHtml = s.music_enabled
    ? `<aside id="music-fab" class="music-fab" aria-label="茶会音乐播放器">
        <div class="music-mini">
          <img id="mp-cover" class="music-cover" src="${escapeHtml(s.profile_avatar)}" alt="cover" title="展开/折叠播放器" />
          <div class="music-meta">
            <div id="mp-title" class="music-title">加载茶会歌单中…</div>
            <div id="mp-artist" class="music-artist">Alice's Playlist</div>
          </div>
          <div class="music-controls">
            <button id="mp-prev" type="button" title="上一首">⏮</button>
            <button id="mp-play" type="button" title="播放/暂停">▶</button>
            <button id="mp-next" type="button" title="下一首">⏭</button>
            <button id="mp-list-btn" type="button" title="播放列表">☰</button>
            <button id="mp-toggle" type="button" title="折叠">—</button>
          </div>
        </div>
        <div class="music-progress-wrap">
          <div id="mp-bar" class="music-bar"><div id="mp-fill" class="music-bar-fill"></div></div>
        </div>
        <div id="mp-list" class="music-list"></div>
      </aside>`
    : "";

  return `<!DOCTYPE html>
<html lang="zh-CN" style="--hue:${Number(s.theme_hue) || 265}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(fullTitle)}</title>
  <meta name="description" content="${escapeHtml(desc)}" />
  <link rel="canonical" href="${escapeHtml(canonical)}" />
  <link rel="icon" href="/assets/iconwiki.gif" />
  <link rel="alternate" type="application/rss+xml" title="${escapeHtml(s.site_title)} RSS" href="/rss.xml" />
  <link rel="stylesheet" href="/assets/app.css?v=4" />
  ${s.custom_css ? `<style id="alice-custom-css">${s.custom_css}</style>` : ""}
  ${s.custom_head_html || ""}
  <script>
    (function(){
      var h=localStorage.getItem("alice_hue");
      if(h) document.documentElement.style.setProperty("--hue",h);
      var d=localStorage.getItem("alice_dark");
      if(d==="1"||(d===null&&matchMedia("(prefers-color-scheme: dark)").matches)) document.documentElement.classList.add("dark");
    })();
  </script>
</head>
<body>
  <div id="read-progress"></div>

  <header class="navbar">
    <div class="navbar-inner">
      <a class="brand" href="/">
        <img src="${escapeHtml(s.profile_avatar)}" alt="avatar" />
        <span>${escapeHtml(s.site_title)}</span>
      </a>
      <nav id="nav-links" class="nav-links">
        <a class="nav-link${opts.activeNav === "home" ? " active" : ""}" href="/">首页</a>
        <a class="nav-link${opts.activeNav === "archive" ? " active" : ""}" href="/archive">归档</a>
        <a class="nav-link${opts.activeNav === "anime" ? " active" : ""}" href="/anime">追番</a>
        <a class="nav-link${opts.activeNav === "friends" ? " active" : ""}" href="/friends">友链</a>
        ${customNavLinks}
      </nav>
      <div class="nav-actions">
        <button id="btn-search" class="icon-btn" type="button" title="搜索 (Ctrl+K)">🔍</button>
        <button id="btn-fx" class="icon-btn" type="button" title="仙境茶会星芒特效开关">✨</button>
        <button id="btn-zen" class="icon-btn" type="button" title="沉浸单栏阅读切换">📖</button>
        <button id="btn-hue" class="icon-btn" type="button" title="爱丽丝主题调色板">🎨</button>
        <button id="btn-dark" class="icon-btn" type="button" title="切换暗黑模式">🌓</button>
        <a class="icon-btn" href="/rss.xml" title="RSS 订阅">📡</a>
        <a class="icon-btn" href="/admin" title="茶会后台管理">⚙️</a>
        <button id="btn-menu" class="icon-btn mobile-menu-btn" type="button" title="菜单">☰</button>
      </div>
    </div>
  </header>

  <div id="hue-popover" class="hue-popover">
    <label><span>爱丽丝茶会色相</span><span id="hue-val">${s.theme_hue}°</span></label>
    <input id="hue-slider" class="hue-slider" type="range" min="0" max="360" value="${s.theme_hue}" />
    <div class="hue-presets">
      <button type="button" class="hue-dot" data-hue="265" style="background:oklch(0.65 0.17 265)" title="爱丽丝梦境紫"></button>
      <button type="button" class="hue-dot" data-hue="345" style="background:oklch(0.64 0.18 345)" title="红心皇后玫瑰"></button>
      <button type="button" class="hue-dot" data-hue="232" style="background:oklch(0.63 0.17 232)" title="柴郡猫星夜蓝"></button>
      <button type="button" class="hue-dot" data-hue="42" style="background:oklch(0.68 0.16 42)" title="大吉岭红茶金"></button>
      <button type="button" class="hue-dot" data-hue="318" style="background:oklch(0.66 0.18 318)" title="光美莓果粉"></button>
    </div>
  </div>

  <section class="hero${opts.compactHero ? " hero-compact" : ""}">
    ${slidesHtml}
    <div class="hero-overlay"></div>
    <div class="hero-content">
      <h1 class="hero-title">${escapeHtml(opts.heroTitle || s.home_title)}</h1>
      <p id="hero-subtitle" class="hero-subtitle">${escapeHtml(opts.heroSubtitle || s.home_subtitles[0] || s.site_subtitle)}</p>
    </div>
    <div class="hero-waves" aria-hidden="true">
      <svg viewBox="0 0 1440 70" preserveAspectRatio="none">
        <path d="M0,36 C240,76 480,0 720,34 C960,68 1200,12 1440,38 L1440,70 L0,70 Z"></path>
      </svg>
    </div>
  </section>

  <div class="container">
    <aside class="sidebar">
      <section class="card profile-card">
        <img class="profile-avatar" src="${escapeHtml(s.profile_avatar)}" alt="${escapeHtml(s.profile_name)}" />
        <h2 class="profile-name">${escapeHtml(s.profile_name)}</h2>
        <p class="profile-bio">${escapeHtml(s.profile_bio)}</p>
        <div class="profile-stats">
          <div><span class="stat-num">${sidebar.stats.postCount}</span><span class="stat-label">文章</span></div>
          <div><span class="stat-num">${totalWordsDisplay}</span><span class="stat-label">字数</span></div>
          <div><span class="stat-num">${sidebar.stats.runDays}天</span><span class="stat-label">茶会运行</span></div>
        </div>
      </section>

      ${
        s.announcement_content
          ? `<section class="card">
              <h3 class="card-title">📢 ${escapeHtml(s.announcement_title || "茶会公告")}</h3>
              <div style="font-size:.88rem;color:var(--text-muted);line-height:1.65">${escapeHtml(s.announcement_content)}</div>
            </section>`
          : ""
      }

      ${opts.extraSidebarHtml || ""}
      ${sidebarWidgetsHtml}

      <section class="card">
        <h3 class="card-title">分类目录</h3>
        <div class="cat-list">${catHtml || '<div style="font-size:.84rem;color:var(--text-muted)">暂无分类</div>'}</div>
      </section>

      ${
        tagHtml
          ? `<section class="card">
              <h3 class="card-title">热门标签</h3>
              <div class="tag-cloud">${tagHtml}</div>
            </section>`
          : ""
      }
    </aside>

    <main id="pjax-main" class="main-col">
      ${opts.bodyHtml}
    </main>
  </div>

  <footer class="footer">
    <div>© ${new Date().getFullYear()} ${escapeHtml(s.profile_name)} · ${escapeHtml(s.site_title)} · 累计 ${sidebar.stats.postCount} 篇 · ${sidebar.stats.commentCount} 条茶会留言</div>
    <div style="margin-top:4px">Powered by <a href="https://workers.cloudflare.com" target="_blank" rel="noopener">Cloudflare Workers + D1</a> · <a href="/rss.xml">RSS</a> · <a href="/sitemap.xml">Sitemap</a> · <a href="/admin">管理后台</a></div>
  </footer>

  <div id="search-modal" class="search-modal">
    <div class="search-box">
      <input id="search-input" class="input" type="search" placeholder="搜索文章标题、标签、正文关键词… (Esc 关闭)" autocomplete="off" />
      <div id="search-results" class="search-results">
        <div style="color:var(--text-muted);font-size:.86rem;padding:8px">输入关键词搜索全站文章…</div>
      </div>
    </div>
  </div>

  <div id="lightbox" class="lightbox" title="点击关闭"><img id="lightbox-img" src="" alt="preview" /></div>

  <canvas id="wonderland-canvas" aria-hidden="true"></canvas>

  <div class="float-rail" aria-label="快捷工具">
    <button id="rail-top" class="float-rail-btn" type="button" title="回到顶部">↑</button>
    <button id="rail-zen" class="float-rail-btn" type="button" title="切换沉浸阅读">📖</button>
    <button id="rail-fx" class="float-rail-btn" type="button" title="仙境茶会星芒开关">✨</button>
    <button id="rail-comments" class="float-rail-btn" type="button" title="直达评论区">💬</button>
  </div>

  ${musicHtml}

  <script>window.__ALICE_CFG__=${clientCfg};</script>
  <script src="/assets/app.js?v=4"></script>
</body>
</html>`;
}
