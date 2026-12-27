import { renderStorybook } from "./storybook";
import { EMPTY_ART } from "../lib/banners";
import { ASSET_VERSION as BUILD } from "../lib/version";
import { ICONS } from "../lib/icons";
import { escapeHtml, renderMarkdown } from "../lib/markdown";
import type { SidebarData } from "../lib/types";

export interface LayoutOptions {
  title: string;
  description?: string;
  canonicalPath?: string;
  ogType?: "website" | "article";
  ogImage?: string;
  activeNav?: string;
  compactHero?: boolean;
  hideHeroText?: boolean;
  heroTitle?: string;
  heroSubtitle?: string;
  sidebar: SidebarData;
  bodyHtml: string;
}

export function renderLayout(opts: LayoutOptions): string {
  const { sidebar } = opts;
  const s = sidebar.settings;
  const fullTitle =
    opts.title === s.site_title ? s.site_title : `${opts.title} - ${s.site_title}`;
  const desc = opts.description || s.site_subtitle;
  const canonical = `${s.site_url}${opts.canonicalPath || "/"}`;
  const desktop = s.desktop_banners;
  const mobile = s.mobile_banners;
  const ogImgRaw = opts.ogImage || desktop[0] || mobile[0] || s.profile_avatar;
  const ogImage = /^https?:\/\//i.test(ogImgRaw) ? ogImgRaw : `${s.site_url}${ogImgRaw}`;

  const customNavLinks = sidebar.navPages
    .map(
      (p) =>
        `<a class="nav-link${opts.activeNav === `page:${p.slug}` ? " active" : ""}" href="/p/${encodeURIComponent(p.slug)}">${p.icon ? `<span aria-hidden="true">${escapeHtml(p.icon)}</span> ` : ""}${escapeHtml(p.title)}</a>`
    )
    .join("");

  const sidebarWidgetsHtml = sidebar.widgets
    .filter((w) => w.placement === "sidebar")
    .map((w) => {
      const inner =
        w.widget_type === "html" ? w.content : renderMarkdown(w.content || "").html;
      return `<section class="card custom-widget" data-widget="${escapeHtml(w.widget_key)}">
        <h3 class="card-title">${escapeHtml(w.title)}</h3>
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

  const heroSubtitles = opts.heroSubtitle ? [opts.heroSubtitle] : s.home_subtitles.filter(text => text.trim());
  const clientCfg = JSON.stringify({
    themeHue: s.theme_hue,
    subtitles: heroSubtitles,

    musicEnabled: s.music_enabled,
    metingApi: s.music_meting_api,
    musicPlaylistId: s.music_playlist_id,
    musicServer: s.music_server,
  }).replace(/</g, "\\u003c");

  const musicHtml = s.music_enabled
    ? `<aside id="music-fab" class="music-fab collapsed" aria-label="茶会音乐播放器">
        <div id="mp-lrc" class="music-lrc" aria-live="polite"></div>
        <div class="music-mini">
          <img id="mp-cover" class="music-cover" src="/assets/sen-rose.webp" alt="打开音乐播放器" role="button" tabindex="0" title="打开音乐播放器" />
          <div class="music-meta">
            <div id="mp-title" class="music-title">加载茶会歌单中…</div>
            <div id="mp-artist" class="music-artist">Alice's Playlist</div>
          </div>
          <div class="music-controls">
            <button id="mp-prev" type="button" title="上一首">${ICONS.skipBack(14)}</button>
            <button id="mp-play" type="button" title="播放/暂停">${ICONS.play(15)}</button>
            <button id="mp-next" type="button" title="下一首">${ICONS.skipForward(14)}</button>
            <button id="mp-mode" type="button" title="播放模式：列表循环">${ICONS.repeat(14)}</button>
            <button id="mp-list-btn" type="button" title="播放列表">${ICONS.listMusic(14)}</button>
            <button id="mp-toggle" type="button" title="折叠">${ICONS.minus(14)}</button>
          </div>
        </div>
        <div class="music-progress-wrap">
          <div id="mp-bar" class="music-bar"><div id="mp-fill" class="music-bar-fill"></div></div>
        </div>
        <div id="mp-list" class="music-list"></div>
      </aside>`
    : "";

  const heroTitleText = opts.heroTitle || s.home_title || s.site_title;
  const isHomeHero = !opts.compactHero && !opts.hideHeroText;
  const backgrounds = escapeHtml(JSON.stringify([desktop, mobile]));
  // The browser chooses the right first image before JavaScript runs. The
  // other slides are fetched on demand, and only once their turn approaches.
  const art = opts.hideHeroText ? "" : `
    <picture class="hero-slide current" aria-hidden="true">
      <source media="(max-width: 768px)" srcset="${escapeHtml(mobile[0] || EMPTY_ART)}">
      <img class="scene-art" referrerpolicy="no-referrer" src="${escapeHtml(desktop[0] || EMPTY_ART)}" width="1600" height="900" alt="" fetchpriority="high" />
    </picture>`;
  const controls = `<div class="slide-controls" role="group" aria-label="轮播控制" hidden>
    <button type="button" data-prev aria-label="上一张">${ICONS.chevronLeft(17)}</button>
    <span data-slide-position aria-live="off"></span>
    <button type="button" data-next aria-label="下一张">${ICONS.chevronRight(17)}</button>
    <button type="button" data-pause aria-label="暂停轮播"><span aria-hidden="true"></span></button>
  </div>`;
  const hero = isHomeHero ? renderStorybook(heroTitleText, heroSubtitles[0] || s.site_subtitle, art) : opts.hideHeroText ? "" : `
    <div class="hero-content"><h1 id="hero-title">${escapeHtml(heroTitleText)}</h1><p id="hero-subtitle">${escapeHtml(heroSubtitles[0] || "")}</p></div>
    <div class="hero-tools">${controls}</div>`;
  return `<!DOCTYPE html>
<html lang="zh-CN" style="--hue:${s.theme_hue ?? 265}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(fullTitle)}</title>
  <meta name="description" content="${escapeHtml(desc)}" />
  <link rel="canonical" href="${escapeHtml(canonical)}" />
  <meta property="og:type" content="${opts.ogType || "website"}" />
  <meta property="og:site_name" content="${escapeHtml(s.site_title)}" />
  <meta property="og:title" content="${escapeHtml(fullTitle)}" />
  <meta property="og:description" content="${escapeHtml(desc)}" />
  <meta property="og:url" content="${escapeHtml(canonical)}" />
  <meta property="og:image" content="${escapeHtml(ogImage)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(fullTitle)}" />
  <meta name="twitter:description" content="${escapeHtml(desc)}" />
  <meta name="twitter:image" content="${escapeHtml(ogImage)}" />
  <link rel="icon" href="/assets/iconwiki.gif" />
  <link rel="alternate" type="application/rss+xml" title="${escapeHtml(s.site_title)} RSS" href="/rss.xml" />
  <meta name="theme-color" content="#110d16" />
  <link rel="stylesheet" href="/assets/scene.css?v=${BUILD}" />
  <link rel="stylesheet" href="/assets/reading.css?v=${BUILD}" />
  <link rel="stylesheet" href="/assets/app.css?v=${BUILD}" />
  <link rel="stylesheet" href="/assets/teaparty.css?v=${BUILD}" />
  <link rel="stylesheet" href="/assets/storybook.css?v=${BUILD}" />
  <link rel="stylesheet" href="/assets/tea-room.css?v=${BUILD}" />
  ${s.custom_css ? `<style id="alice-custom-css">${s.custom_css}</style>` : ""}
  ${s.custom_head_html || ""}
  <script>
    (function(){
      var root=document.documentElement, dark=matchMedia('(prefers-color-scheme: dark)').matches;
      try {
        var mode=localStorage.getItem('alice_dark');
        if(mode==='1'||mode==='0')dark=mode==='1';
        var hue=localStorage.getItem(dark?'alice_night_hue':'alice_hue');
        if(hue!==null && /^\\d{1,3}$/.test(hue) && +hue<=360)root.style.setProperty('--hue',hue);
        else if(dark)root.style.setProperty('--hue','18');
        if(localStorage.getItem('alice_fx')==='0')root.classList.add('still');
      } catch { if(dark)root.style.setProperty('--hue','18'); }
      root.classList.toggle('dark',dark);
    })();
  </script>
</head>
<body class="${opts.ogType === "article" ? "is-article-page" : ""}">
  <div id="read-progress"></div>
  <div id="pjax-bar"></div>

  <a href="#pjax-main" class="skip">跳到正文</a>
  <header class="navbar">
    <div class="navbar-inner">
      <a class="brand" href="/">
        <img class="day-only" src="${escapeHtml(s.profile_avatar)}" width="30" height="30" alt="" />
        <span class="night-only sen-pixel" aria-hidden="true"><img src="/assets/sen-pix0.png" width="23" height="33" alt="" /><img class="sen-shadow" src="/assets/sen-pix1.png" width="23" height="33" alt="" /></span>
        <span data-brand-name>${escapeHtml(s.site_title)}</span>
      </a>
      <nav id="nav-links" class="nav-links" aria-label="主导航">
        <a class="nav-link${opts.activeNav === "home" ? " active" : ""}" href="/">首页</a>
        <a class="nav-link${opts.activeNav === "archive" ? " active" : ""}" href="/archive">归档</a>
        <a class="nav-link${opts.activeNav === "anime" ? " active" : ""}" href="/anime">追番</a>
        <a class="nav-link${opts.activeNav === "friends" ? " active" : ""}" href="/friends">友链</a>
        ${customNavLinks}
      </nav>
      <div class="nav-actions">
        <a class="icon-btn wide-tool" href="/random" title="随缘品茶" aria-label="随缘品茶">${ICONS.shuffle(17)}</a>
        <button id="btn-search" class="icon-btn" type="button" title="搜索 (Ctrl+K)" aria-label="搜索">${ICONS.search(18)}</button>
        <button id="btn-fx" class="icon-btn wide-tool" type="button" title="仙境茶会星芒开关" aria-label="动态演出">${ICONS.sparkles(18)}</button>
        <button id="btn-view" class="icon-btn wide-tool" type="button" title="切换文章视图" aria-label="切换文章视图">${ICONS.listMusic(17)}</button>
        <button id="btn-zen" class="icon-btn wide-tool" type="button" title="沉浸单栏阅读" aria-label="沉浸单栏阅读">${ICONS.bookOpen(17)}</button>
        <button id="btn-hue" class="icon-btn" type="button" title="爱丽丝主题调色板" aria-label="主题调色板" aria-controls="hue-popover" aria-expanded="false">${ICONS.palette(18)}</button>
        <button id="btn-dark" class="icon-btn" type="button" title="切换明暗" aria-label="切换明暗"><span class="day-only">${ICONS.moon(17)}</span><span class="night-only"><svg aria-hidden="true" focusable="false" class="lucide lucide-sun" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" > <circle cx="12" cy="12" r="4" /> <path d="M12 2v2" /> <path d="M12 20v2" /> <path d="m4.93 4.93 1.41 1.41" /> <path d="m17.66 17.66 1.41 1.41" /> <path d="M2 12h2" /> <path d="M20 12h2" /> <path d="m6.34 17.66-1.41 1.41" /> <path d="m19.07 4.93-1.41 1.41" /> </svg></span></button>
        <a class="icon-btn wide-tool" href="/rss.xml" title="RSS 订阅" aria-label="RSS 订阅">${ICONS.rss(17)}</a>
        <a class="icon-btn wide-tool" href="/admin" title="茶会后台管理" aria-label="茶会后台管理">${ICONS.settings(17)}</a>
        <button id="btn-menu" class="icon-btn mobile-menu-btn" type="button" aria-label="菜单" aria-controls="nav-links" aria-expanded="false" title="菜单">${ICONS.menu(18)}</button>
      </div>
    </div>
  </header>

  <div id="hue-popover" class="hue-popover" aria-label="主题调色板">
    <label for="hue-slider"><span id="hue-title">爱丽丝茶会色相</span><span id="hue-val">${s.theme_hue}°</span></label>
    <input id="hue-slider" class="hue-slider" type="range" min="0" max="360" value="${s.theme_hue}" />
    <div class="hue-presets">
      <button type="button" class="hue-dot" data-hue="265" style="background:oklch(0.65 0.17 265)" title="爱丽丝梦境紫"></button>
      <button type="button" class="hue-dot" data-hue="345" style="background:oklch(0.64 0.18 345)" title="红心皇后玫瑰"></button>
      <button type="button" class="hue-dot" data-hue="232" style="background:oklch(0.63 0.17 232)" title="柴郡猫星夜蓝"></button>
      <button type="button" class="hue-dot" data-hue="42" style="background:oklch(0.68 0.16 42)" title="大吉岭红茶金"></button>
      <button type="button" class="hue-dot" data-hue="318" style="background:oklch(0.66 0.18 318)" title="光美莓果粉"></button>
    </div>
    <div class="hue-bottom">
      <button type="button" id="theme-auto" aria-pressed="false">跟随系统</button>
      <button type="button" id="hue-reset">恢复默认</button>
    </div>
    <div class="story-settings" aria-label="茶会演出">
      <button id="book-auto" type="button" aria-pressed="true">夜间自动入镜</button>
      <button id="book-ink" type="button" aria-pressed="true">全页乱码</button>
      <button id="book-slow" type="button" aria-pressed="true">慢速演出</button>
      <button id="book-gallery" type="button" aria-pressed="true">夜间绘本</button>
      <button id="book-reading" type="button" aria-pressed="true">阅读乱码<small>夜间文章 · 渐变循环</small></button>
    </div>
    <p id="book-hint">夜间首页循环入镜、全页乱码、恢复并翻页。按 Esc 跳过本轮。</p>
    <button type="button" id="book-preview" hidden>预览本页全屏乱码</button>
    ${ s.music_enabled ? '<button class="music-shortcut" type="button" id="menu-music">打开音乐播放器</button>' : '' }
    <div class="settings-choices">
      <button id="menu-fx" type="button">${ICONS.sparkles(16)} 动态演出</button>
      <button id="menu-zen" type="button">${ICONS.bookOpen(16)} 专注阅读</button>
      <a href="/random">${ICONS.shuffle(16)} 随缘品茶</a>
      <button id="menu-view" type="button"><span aria-hidden="true"></span> 文章视图</button>
      <a href="/rss.xml">${ICONS.rss(16)} 订阅</a><a href="/admin">${ICONS.settings(16)} 管理</a>
    </div>
  </div>

  <section id="pjax-hero" class="${isHomeHero ? "book-page" : "hero"}${opts.compactHero ? " hero-compact" : ""}${opts.hideHeroText ? " hero-no-text" : ""}"
    data-home-fx="${isHomeHero ? "1" : "0"}" data-hide-text="${opts.hideHeroText ? "1" : "0"}" data-title="${escapeHtml(heroTitleText)}"
    data-subtitles="${escapeHtml(JSON.stringify(heroSubtitles))}" data-empty-art="${EMPTY_ART}" data-backgrounds="${backgrounds}" ${isHomeHero ? "" : "data-scene"} aria-label="茶会横幅" aria-roledescription="轮播图">
    ${isHomeHero ? "" : art}
    ${hero}
    ${isHomeHero ? "" : `<div class="hero-waves" aria-hidden="true">
      <svg viewBox="0 0 1440 70" preserveAspectRatio="none">
        <path d="M0,36 C240,76 480,0 720,34 C960,68 1200,12 1440,38 L1440,70 L0,70 Z"></path>
      </svg>
    </div>`}
  </section>
  <div class="container" id="reading-room">
    <main id="pjax-main" class="main-col" tabindex="-1">${opts.bodyHtml}</main>
    ${opts.ogType === "article" ? "" : `
    <aside class="sidebar sidebar-left" aria-label="茶会信息">
      <section class="card profile-card">
        <div class="sen-portrait">
          <img class="profile-avatar" src="${escapeHtml(s.profile_avatar)}" alt="${escapeHtml(s.profile_name)}" />
          <img class="sen-shadow" src="/assets/sen-face1.png" alt="" aria-hidden="true" />
        </div>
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
              <h3 class="card-title">${ICONS.bell(15)} ${escapeHtml(s.announcement_title || "茶会公告")}</h3>
              <div style="font-size:.88rem;color:var(--text-muted);line-height:1.65">${escapeHtml(s.announcement_content)}</div>
            </section>`
          : ""
      }

      ${sidebarWidgetsHtml}
    </aside>
    <aside class="sidebar sidebar-right" aria-label="分类与标签">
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

      <section class="card quick-links-card">
        <h3 class="card-title">🍵 茶会传送门</h3>
        <div class="quick-links-grid">
          <a class="quick-link-item" href="/random"><span>🎲</span><span>随缘品茶</span></a>
          <a class="quick-link-item" href="/archive"><span>🕰️</span><span>时光归档</span></a>
          <a class="quick-link-item" href="/anime"><span>📺</span><span>追番记录</span></a>
          <a class="quick-link-item" href="/friends"><span>🎀</span><span>茶会友链</span></a>
        </div>
      </section>
    </aside>`}
  </div>

  <footer class="footer"><span class="sen-pixel" aria-hidden="true"><img src="/assets/sen-pix0.png" width="30" height="34" alt="" /><img class="sen-shadow" src="/assets/sen-pix1.png" width="30" height="34" alt="" /></span>
    <div>© ${new Date().getFullYear()} ${escapeHtml(s.profile_name)} · ${escapeHtml(s.site_title)} · 累计 ${sidebar.stats.postCount} 篇 · ${sidebar.stats.commentCount} 条茶会留言</div>
  </footer>

  <div id="tea-notice" role="status" aria-live="polite" hidden></div>
  <div id="search-modal" class="search-modal" role="dialog" aria-modal="true" aria-label="搜索文章">
    <div class="search-box">
      <button type="button" class="search-close" aria-label="关闭搜索">${ICONS.x(18)}</button><input aria-label="搜索文章" id="search-input" class="input" type="search" placeholder="搜索文章标题、标签、正文关键词… (Esc 关闭)" autocomplete="off" />
      <div id="search-results" class="search-results" aria-live="polite">
        <div style="color:var(--text-muted);font-size:.86rem;padding:8px">输入关键词搜索全站文章…</div>
      </div>
    </div>
  </div>

  <div id="lightbox" class="lightbox" role="dialog" aria-modal="true" aria-label="图片预览">
    <button id="lb-close" class="lb-btn lb-close" type="button" title="关闭 (Esc)">${ICONS.x(20)}</button>
    <button id="lb-prev" class="lb-btn lb-nav lb-prev" type="button" title="上一张 (←)">${ICONS.chevronLeft(24)}</button>
    <div class="lb-stage">
      <img id="lightbox-img" src="" alt="preview" />
      <div class="lb-bar">
        <span id="lb-caption"></span>
        <span id="lb-counter"></span>
      </div>
    </div>
    <button id="lb-next" class="lb-btn lb-nav lb-next" type="button" title="下一张 (→)">${ICONS.chevronRight(24)}</button>
  </div>



  <div id="mirror-veil" aria-hidden="true"></div>
  <button type="button" id="restore-ink" hidden>恢复文字 <span aria-hidden="true">×</span></button>
  <canvas id="wonderland-canvas" aria-hidden="true"></canvas>
  <div class="float-rail" aria-label="快捷工具">
    <button id="rail-top" class="float-rail-btn" type="button" title="回到顶部">${ICONS.arrowUp(17)}</button>
    <a class="float-rail-btn" href="/random" title="随缘品茶（随机逛一篇）" aria-label="随缘品茶"><span class="day-only" aria-hidden="true">🍵</span><span class="night-only">${ICONS.shuffle(16)}</span></a>
    <button id="rail-zen" class="float-rail-btn" type="button" title="切换沉浸阅读">${ICONS.bookOpen(17)}</button>
    <button id="rail-fx" class="float-rail-btn" type="button" title="动态演出开关">${ICONS.sparkles(17)}</button>
    <button id="rail-comments" class="float-rail-btn" type="button" title="直达评论区">${ICONS.message(17)}</button>
  </div>

  ${musicHtml}

  <script>window.__ALICE_CFG__=${clientCfg};</script>
  <script src="/assets/mirror.js?v=${BUILD}"></script>
  <script src="/assets/app.js?v=${BUILD}"></script>
  <script src="/assets/reading-ink.js?v=${BUILD}"></script>
  <script src="/assets/storybook.js?v=${BUILD}"></script>
  <script src="/assets/wonderland.js?v=${BUILD}"></script>
</body>
</html>`;
}
