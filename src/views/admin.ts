export function renderAdminHtml(): string {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>爱丽丝的茶会 · 后台管理</title>
  <link rel="icon" href="/assets/iconwiki.gif" />
  <style>
    :root { --bg:#0f111a; --card:#171a26; --card2:#1f2436; --border:#2b3148; --text:#e8ecf8; --muted:#9aa3bd; --primary:#8b7cff; --danger:#ef4444; --ok:#10b981; }
    * { box-sizing:border-box; }
    body { margin:0; font-family:system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif; background:var(--bg); color:var(--text); }
    .topbar { display:flex; align-items:center; justify-content:space-between; padding:14px 22px; background:var(--card); border-bottom:1px solid var(--border); position:sticky; top:0; z-index:20; }
    .topbar h1 { margin:0; font-size:1.08rem; }
    .wrap { max-width:1180px; margin:20px auto; padding:0 16px 40px; }
    .tabs { display:flex; gap:8px; flex-wrap:wrap; margin-bottom:16px; }
    .tab { padding:8px 15px; border-radius:10px; border:1px solid var(--border); background:var(--card); color:var(--muted); cursor:pointer; font-weight:600; font-size:.88rem; }
    .tab.active { background:var(--primary); border-color:var(--primary); color:#fff; }
    .card { background:var(--card); border:1px solid var(--border); border-radius:14px; padding:18px; margin-bottom:16px; }
    .grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(180px,1fr)); gap:12px; }
    .stat { background:var(--card2); border-radius:12px; padding:14px; }
    .stat b { font-size:1.5rem; color:var(--primary); display:block; }
    .row { display:flex; gap:10px; flex-wrap:wrap; align-items:center; }
    input, textarea, select { width:100%; padding:9px 12px; border-radius:9px; border:1px solid var(--border); background:var(--card2); color:var(--text); font-family:inherit; font-size:.9rem; }
    textarea { min-height:140px; resize:vertical; }
    label { display:block; font-size:.82rem; color:var(--muted); margin:10px 0 4px; }
    .btn { padding:8px 14px; border-radius:9px; border:1px solid var(--border); background:var(--card2); color:var(--text); cursor:pointer; font-weight:600; font-size:.86rem; }
    .btn-primary { background:var(--primary); border-color:var(--primary); color:#fff; }
    .btn-danger { background:transparent; border-color:var(--danger); color:var(--danger); }
    table { width:100%; border-collapse:collapse; font-size:.88rem; }
    th, td { padding:10px 8px; border-bottom:1px solid var(--border); text-align:left; vertical-align:top; }
    th { color:var(--muted); font-weight:600; }
    .badge { display:inline-block; padding:2px 8px; border-radius:99px; font-size:.75rem; background:var(--card2); color:var(--primary); }
    .login-box { max-width:420px; margin:12vh auto; }
    .hidden { display:none !important; }
    #toast { position:fixed; right:20px; bottom:20px; padding:10px 16px; border-radius:10px; background:var(--ok); color:#fff; font-weight:600; display:none; z-index:99; }
  </style>
</head>
<body>
  <div class="topbar">
    <h1>🎀 爱丽丝的茶会 · 博客后台</h1>
    <div class="row">
      <a class="btn" href="/" target="_blank">访问前台 ↗</a>
      <button id="btn-logout" class="btn hidden" onclick="logout()">退出登录</button>
    </div>
  </div>

  <div id="login-view" class="wrap">
    <div class="card login-box">
      <h2 style="margin-top:0">输入管理密钥 (API_KEY)</h2>
      <p style="color:var(--muted);font-size:.86rem">密钥仅保存在当前浏览器会话中，用于鉴权 /api/v1/* 接口。</p>
      <input id="key-input" type="password" placeholder="粘贴 API_KEY…" />
      <div style="margin-top:14px"><button class="btn btn-primary" style="width:100%" onclick="doLogin()">进入茶会后台</button></div>
    </div>
  </div>

  <div id="app-view" class="wrap hidden">
    <div class="tabs">
      <button class="tab active" data-tab="overview">📊 概览</button>
      <button class="tab" data-tab="posts">📝 文章管理</button>
      <button class="tab" data-tab="comments">💬 评论互动</button>
      <button class="tab" data-tab="pages">📄 自定义页面</button>
      <button class="tab" data-tab="widgets">🧩 自定义模块</button>
      <button class="tab" data-tab="friends">🤝 友链</button>
      <button class="tab" data-tab="settings">⚙️ 站点设置</button>
    </div>

    <div id="panel-overview" class="panel"></div>
    <div id="panel-posts" class="panel hidden"></div>
    <div id="panel-comments" class="panel hidden"></div>
    <div id="panel-pages" class="panel hidden"></div>
    <div id="panel-widgets" class="panel hidden"></div>
    <div id="panel-friends" class="panel hidden"></div>
    <div id="panel-settings" class="panel hidden"></div>
  </div>
  <div id="toast"></div>

<script>
let API_KEY = sessionStorage.getItem("alice_blog_api_key") || "";
function toast(msg, err=false){ const t=document.getElementById("toast"); t.textContent=msg; t.style.background=err?"#ef4444":"#10b981"; t.style.display="block"; setTimeout(()=>t.style.display="none",2400); }
function esc(s){ return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
async function api(path, opts={}){
  const r = await fetch("/api/v1"+path, { ...opts, headers: { "Content-Type":"application/json", "Authorization":"Bearer "+API_KEY, ...(opts.headers||{}) } });
  const d = await r.json().catch(()=>({}));
  if(!r.ok) throw new Error(d.error || ("HTTP "+r.status));
  return d;
}
async function doLogin(){
  const v = document.getElementById("key-input").value.trim();
  if(!v) return toast("请输入 API_KEY", true);
  API_KEY = v;
  try {
    await api("/health");
    sessionStorage.setItem("alice_blog_api_key", v);
    showApp();
  } catch(e){ toast("密钥无效: "+e.message, true); }
}
function logout(){ sessionStorage.removeItem("alice_blog_api_key"); location.reload(); }
function showApp(){
  document.getElementById("login-view").classList.add("hidden");
  document.getElementById("app-view").classList.remove("hidden");
  document.getElementById("btn-logout").classList.remove("hidden");
  loadTab("overview");
}
document.querySelectorAll(".tab").forEach(btn=>{
  btn.onclick=()=>{
    document.querySelectorAll(".tab").forEach(b=>b.classList.remove("active"));
    document.querySelectorAll(".panel").forEach(p=>p.classList.add("hidden"));
    btn.classList.add("active");
    document.getElementById("panel-"+btn.dataset.tab).classList.remove("hidden");
    loadTab(btn.dataset.tab);
  };
});

async function loadTab(name){
  try {
    if(name==="overview") await renderOverview();
    if(name==="posts") await renderPosts();
    if(name==="comments") await renderComments();
    if(name==="pages") await renderPages();
    if(name==="widgets") await renderWidgets();
    if(name==="friends") await renderFriends();
    if(name==="settings") await renderSettings();
  } catch(e){ toast(e.message, true); }
}

async function renderOverview(){
  const s = await api("/stats");
  document.getElementById("panel-overview").innerHTML = \`
    <div class="grid">
      <div class="stat"><b>\${s.postCount}</b><span>已发布文章</span></div>
      <div class="stat"><b>\${s.totalWords}</b><span>累计字数</span></div>
      <div class="stat"><b>\${s.totalViews}</b><span>总阅读量</span></div>
      <div class="stat"><b>\${s.commentCount}</b><span>总评论数</span></div>
      <div class="stat"><b>\${s.unreadComments}</b><span>待回复评论</span></div>
    </div>
    <div class="card" style="margin-top:16px">
      <div class="row">
        <button class="btn btn-primary" onclick="syncBangumi()">🔄 立即同步 Bangumi 追番</button>
      </div>
    </div>\`;
}
async function syncBangumi(){
  const r = await api("/anime/sync", { method:"POST" });
  toast("已同步 " + r.synced + " 部番剧");
}

async function renderPosts(page=1){
  const d = await api("/posts?include_draft=1&limit=20&page="+page);
  const el = document.getElementById("panel-posts");
  el.innerHTML = \`
    <div class="card">
      <div class="row" style="justify-content:space-between;margin-bottom:12px">
        <b>共 \${d.total} 篇文章（第 \${d.page}/\${d.totalPages} 页）</b>
        <button class="btn btn-primary" onclick="openPostEditor()">+ 新建文章</button>
      </div>
      <div id="post-editor" class="hidden" style="margin-bottom:16px;padding:14px;background:var(--card2);border-radius:12px">
        <input type="hidden" id="pe-orig-slug" />
        <label>标题</label><input id="pe-title" />
        <div class="row">
          <div style="flex:1"><label>分类</label><input id="pe-cat" value="日常日记" /></div>
          <div style="flex:1"><label>标签（逗号分隔）</label><input id="pe-tags" placeholder="日常,茶会" /></div>
          <div style="flex:1"><label>心情</label><input id="pe-mood" placeholder="开心" /></div>
        </div>
        <label>封面图 URL</label><input id="pe-cover" placeholder="https://..." />
        <label>摘要</label><input id="pe-desc" />
        <label>正文 Markdown（支持 ![图注](url) 与 ![表情:说明](url#meme)）</label><textarea id="pe-content"></textarea>
        <div class="row" style="margin-top:10px">
          <button class="btn btn-primary" onclick="savePost()">保存发布</button>
          <button class="btn" onclick="document.getElementById('post-editor').classList.add('hidden')">取消</button>
        </div>
      </div>
      <table>
        <thead><tr><th>标题</th><th>分类</th><th>日期</th><th>操作</th></tr></thead>
        <tbody>
          \${d.posts.map(p=>\`<tr>
            <td><a href="/posts/\${encodeURIComponent(p.slug)}" target="_blank" style="color:var(--text)">\${esc(p.title)}</a> \${p.draft?'<span class="badge">草稿</span>':''}</td>
            <td>\${esc(p.category)}</td>
            <td>\${esc((p.published_at||'').slice(0,10))}</td>
            <td class="row">
              <button class="btn" onclick="editPost('\${esc(p.slug)}')">编辑</button>
              <button class="btn btn-danger" onclick="delPost('\${esc(p.slug)}')">删除</button>
            </td>
          </tr>\`).join("")}
        </tbody>
      </table>
      <div class="row" style="margin-top:12px;justify-content:center">
        \${d.page>1?\`<button class="btn" onclick="renderPosts(\${d.page-1})">上一页</button>\`:""}
        \${d.page<d.totalPages?\`<button class="btn" onclick="renderPosts(\${d.page+1})">下一页</button>\`:""}
      </div>
    </div>\`;
}
function openPostEditor(){
  document.getElementById("pe-orig-slug").value="";
  ["pe-title","pe-tags","pe-mood","pe-cover","pe-desc","pe-content"].forEach(id=>document.getElementById(id).value="");
  document.getElementById("pe-cat").value="日常日记";
  document.getElementById("post-editor").classList.remove("hidden");
}
async function editPost(slug){
  const p = await api("/posts/"+encodeURIComponent(slug));
  document.getElementById("pe-orig-slug").value=p.slug;
  document.getElementById("pe-title").value=p.title;
  document.getElementById("pe-cat").value=p.category;
  document.getElementById("pe-tags").value=(JSON.parse(p.tags||"[]")||[]).join(",");
  document.getElementById("pe-mood").value=p.mood||"";
  document.getElementById("pe-cover").value=p.cover_image||"";
  document.getElementById("pe-desc").value=p.description||"";
  document.getElementById("pe-content").value=p.content||"";
  document.getElementById("post-editor").classList.remove("hidden");
}
async function savePost(){
  const orig = document.getElementById("pe-orig-slug").value;
  const payload = {
    title: document.getElementById("pe-title").value.trim(),
    category: document.getElementById("pe-cat").value.trim() || "日常日记",
    tags: document.getElementById("pe-tags").value.split(/[,，]/).map(s=>s.trim()).filter(Boolean),
    mood: document.getElementById("pe-mood").value.trim(),
    cover_image: document.getElementById("pe-cover").value.trim(),
    description: document.getElementById("pe-desc").value.trim(),
    content: document.getElementById("pe-content").value,
  };
  if(orig) await api("/posts/"+encodeURIComponent(orig), { method:"PUT", body:JSON.stringify(payload) });
  else await api("/posts", { method:"POST", body:JSON.stringify(payload) });
  toast("文章已保存！");
  renderPosts();
}
async function delPost(slug){
  if(!confirm("确定删除文章 "+slug+" ?")) return;
  await api("/posts/"+encodeURIComponent(slug), { method:"DELETE" });
  toast("已删除");
  renderPosts();
}

async function renderComments(){
  const d = await api("/comments?limit=50");
  document.getElementById("panel-comments").innerHTML = \`<div class="card">
    <h3 style="margin-top:0">最近评论 (\${d.comments.length})</h3>
    <table><thead><tr><th>访客</th><th>文章</th><th>内容</th><th>操作</th></tr></thead><tbody>
    \${d.comments.map(c=>\`<tr>
      <td><b>\${esc(c.author_name)}</b> \${c.is_admin?'<span class="badge">爱丽丝</span>':''}<div style="font-size:.75rem;color:var(--muted)">\${esc((c.created_at||'').slice(0,16))}</div></td>
      <td><a href="/posts/\${encodeURIComponent(c.post_slug||'')}" target="_blank" style="color:var(--primary)">\${esc(c.post_title||c.post_slug||'')}</a></td>
      <td style="white-space:pre-wrap">\${esc(c.content)}</td>
      <td class="row">
        \${!c.is_admin?\`<button class="btn btn-primary" onclick="replyComment(\${c.id})">以爱丽丝回复</button>\`:""}
        <button class="btn btn-danger" onclick="delComment(\${c.id})">删除</button>
      </td>
    </tr>\`).join("")}
    </tbody></table></div>\`;
}
async function replyComment(id){
  const text = prompt("输入爱丽丝的回复内容：");
  if(!text) return;
  await api("/comments/"+id+"/reply", { method:"POST", body:JSON.stringify({ content:text }) });
  toast("已回复！");
  renderComments();
}
async function delComment(id){
  if(!confirm("确定删除该评论？")) return;
  await api("/comments/"+id, { method:"DELETE" });
  toast("已删除");
  renderComments();
}

async function renderPages(){
  const d = await api("/pages");
  document.getElementById("panel-pages").innerHTML = \`<div class="card">
    <h3 style="margin-top:0">自定义页面（成长系统：/p/:slug）</h3>
    <div class="row" style="margin-bottom:12px">
      <input id="pg-slug" placeholder="slug (如 tea-party)" style="flex:1" />
      <input id="pg-title" placeholder="页面标题" style="flex:1" />
      <input id="pg-icon" placeholder="图标 (如 🫖)" style="width:90px" />
    </div>
    <textarea id="pg-content" placeholder="Markdown 内容…"></textarea>
    <div style="margin:10px 0 18px"><button class="btn btn-primary" onclick="savePage()">保存 / 更新页面</button></div>
    <table><thead><tr><th>路径</th><th>标题</th><th>操作</th></tr></thead><tbody>
      \${d.pages.map(p=>\`<tr><td>/p/\${esc(p.slug)}</td><td>\${esc(p.icon)} \${esc(p.title)}</td><td><button class="btn btn-danger" onclick="delPage('\${esc(p.slug)}')">删除</button></td></tr>\`).join("")}
    </tbody></table></div>\`;
}
async function savePage(){
  await api("/pages", { method:"POST", body:JSON.stringify({
    slug: document.getElementById("pg-slug").value.trim(),
    title: document.getElementById("pg-title").value.trim(),
    icon: document.getElementById("pg-icon").value.trim(),
    content: document.getElementById("pg-content").value,
    show_in_nav: 1, enabled: 1
  }) });
  toast("页面已保存！"); renderPages();
}
async function delPage(slug){
  await api("/pages/"+encodeURIComponent(slug), { method:"DELETE" });
  toast("已删除"); renderPages();
}

async function renderWidgets(){
  const d = await api("/widgets");
  document.getElementById("panel-widgets").innerHTML = \`<div class="card">
    <h3 style="margin-top:0">自定义模块（侧边栏 / 首页顶部挂件）</h3>
    <div class="row" style="margin-bottom:10px">
      <input id="wg-key" placeholder="唯一 key (如 mood-board)" style="flex:1" />
      <input id="wg-title" placeholder="模块标题" style="flex:1" />
      <select id="wg-place" style="width:150px"><option value="sidebar">侧边栏</option><option value="home_top">首页顶部</option></select>
    </div>
    <textarea id="wg-content" placeholder="Markdown 内容…"></textarea>
    <div style="margin:10px 0 18px"><button class="btn btn-primary" onclick="saveWidget()">保存 / 更新模块</button></div>
    <table><thead><tr><th>Key</th><th>标题</th><th>位置</th><th>操作</th></tr></thead><tbody>
      \${d.widgets.map(w=>\`<tr><td>\${esc(w.widget_key)}</td><td>\${esc(w.title)}</td><td>\${esc(w.placement)}</td><td><button class="btn btn-danger" onclick="delWidget('\${esc(w.widget_key)}')">删除</button></td></tr>\`).join("")}
    </tbody></table></div>\`;
}
async function saveWidget(){
  await api("/widgets", { method:"POST", body:JSON.stringify({
    widget_key: document.getElementById("wg-key").value.trim(),
    title: document.getElementById("wg-title").value.trim(),
    placement: document.getElementById("wg-place").value,
    content: document.getElementById("wg-content").value,
    widget_type: "markdown", enabled: 1
  }) });
  toast("模块已保存！"); renderWidgets();
}
async function delWidget(key){
  await api("/widgets/"+encodeURIComponent(key), { method:"DELETE" });
  toast("已删除"); renderWidgets();
}

async function renderFriends(){
  const d = await api("/friends");
  document.getElementById("panel-friends").innerHTML = \`<div class="card">
    <h3 style="margin-top:0">友链管理</h3>
    <div class="row" style="margin-bottom:12px">
      <input id="fr-name" placeholder="名称" style="flex:1" />
      <input id="fr-url" placeholder="链接 https://..." style="flex:2" />
      <input id="fr-avatar" placeholder="头像 URL" style="flex:2" />
      <input id="fr-desc" placeholder="简介" style="flex:2" />
      <button class="btn btn-primary" onclick="addFriend()">添加</button>
    </div>
    <table><thead><tr><th>名称</th><th>链接</th><th>操作</th></tr></thead><tbody>
      \${d.friends.map(f=>\`<tr><td>\${esc(f.name)}</td><td>\${esc(f.url)}</td><td><button class="btn btn-danger" onclick="delFriend(\${f.id})">删除</button></td></tr>\`).join("")}
    </tbody></table></div>\`;
}
async function addFriend(){
  await api("/friends", { method:"POST", body:JSON.stringify({
    name: document.getElementById("fr-name").value.trim(),
    url: document.getElementById("fr-url").value.trim(),
    avatar: document.getElementById("fr-avatar").value.trim(),
    description: document.getElementById("fr-desc").value.trim(),
  }) });
  toast("友链已添加"); renderFriends();
}
async function delFriend(id){
  await api("/friends/"+id, { method:"DELETE" });
  toast("已删除"); renderFriends();
}

async function renderSettings(){
  const s = await api("/settings");
  const keys = ["site_title","site_subtitle","theme_hue","profile_name","profile_bio","announcement_title","announcement_content","home_title","music_playlist_id","bangumi_user_id","custom_css"];
  document.getElementById("panel-settings").innerHTML = \`<div class="card">
    <h3 style="margin-top:0">站点设置</h3>
    \${keys.map(k=>\`<label>\${k}</label>\${k==="custom_css"||k==="announcement_content"||k==="profile_bio"
      ?\`<textarea id="st-\${k}" style="min-height:80px">\${esc(s[k]??"")}</textarea>\`
      :\`<input id="st-\${k}" value="\${esc(s[k]??"")}" />\`}\`).join("")}
    <div style="margin-top:14px"><button class="btn btn-primary" onclick="saveSettings()">保存全部设置</button></div>
  </div>\`;
}
async function saveSettings(){
  const keys = ["site_title","site_subtitle","theme_hue","profile_name","profile_bio","announcement_title","announcement_content","home_title","music_playlist_id","bangumi_user_id","custom_css"];
  const body = {};
  keys.forEach(k => body[k] = document.getElementById("st-"+k).value);
  await api("/settings", { method:"PUT", body:JSON.stringify(body) });
  toast("设置已生效！");
}

if(API_KEY) api("/health").then(showApp).catch(()=>{});
</script>
</body>
</html>`;
}
