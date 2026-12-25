import { ASSET_VERSION as BUILD } from '../lib/version';

const sections = { overview:'概览', posts:'文章', comments:'留言', pages:'页面', widgets:'挂件', friends:'友链', settings:'设置' };

export function renderAdminHtml(): string {
  const names = Object.entries(sections);
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>茶会管理室 · 爱丽丝的茶会</title>
  <link rel="icon" href="/assets/watch.png" />
  <link rel="stylesheet" href="/assets/scene.css?v=${BUILD}" />
  <link rel="stylesheet" href="/assets/admin.css?v=${BUILD}" />
  <link rel="stylesheet" href="/assets/carousel.css?v=${BUILD}" />
  <link rel="stylesheet" href="/assets/appearance.css?v=${BUILD}" />
</head>
<body>
  <header class="topbar"><div class="wrap row">
    <h1><img src="/assets/watch.png" alt="">爱丽丝的茶会</h1>
    <span data-appearance="blog"></span>
    <a class="btn" href="/" target="_blank" rel="noopener">访问前台 ↗</a>
    <button id="btn-logout" class="btn hidden" onclick="logout()">退出登录</button>
  </div></header>
  <main class="wrap">
    <section data-scene data-title="茶会管理室" data-subtitles='["请进，桌上还有一封未拆的信。","茶水自取，日记也请记得保存。","你听见怀表的声音了吗？"]'>
      <img class="scene-art" alt="" src="/assets/midnight.webp?v=${BUILD}" fetchpriority="high">
      <div class="story"><h2 id="hero-title">茶会管理室</h2>
        <button type="button" class="speech" data-dialogue title="下一句"><span class="speaker" data-speaker>爱丽丝</span><span data-line>请进，桌上还有一封未拆的信。</span><i aria-hidden="true">▼</i></button>
        <div class="scene-actions"><button type="button" data-mirror aria-pressed="false"><span class="sen" data-sen>SEN 100</span> <span data-mirror-label>窥视镜中</span></button><button type="button" id="btn-fx" aria-pressed="true">动态演出</button></div>
      </div>
    </section>
    <div id="login-view">
      <form class="card login-box" id="login-form"><h2>管理登录</h2>
        <label for="key-input">管理密钥</label><input required id="key-input" name="key" type="password" autocomplete="current-password" placeholder="API_KEY" />
        <p>密钥仅在本次浏览器会话中使用。</p><button type="submit" class="btn btn-primary">进入管理室</button>
      </form>
    </div>
    <div id="app-view" class="hidden">
      <nav class="tabs" aria-label="管理栏目">${names.map(([key,label],i)=>`<button class="tab${i?'':' active'}" data-tab="${key}" aria-pressed="${!i}">${label}</button>`).join('')}</nav>
      ${names.map(([key],i)=>`<section id="panel-${key}" class="panel${i?' hidden':''}"></section>`).join('')}
    </div>
  </main>
  <div id="toast" role="status" aria-live="polite" hidden></div>
  <script src="/assets/appearance.js?v=${BUILD}"></script>
  <script src="/assets/mirror.js?v=${BUILD}"></script>
  <script src="/assets/carousel.js?v=${BUILD}"></script>
  <script src="/assets/admin.js?v=${BUILD}"></script>
</body></html>`;
}
