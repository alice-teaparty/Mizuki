"use strict";
const $=id=>document.getElementById(id);
let API_KEY='',categories=[],dirty=false,saving=false,currentPage=1;
let carouselDirty=false;
let tabVersion = 0, editorVersion = 0, listVersion = 0;
let filters={q:'', category:'', status:''};
$('app-view').addEventListener('input',e=>{
  if(e.target.closest('.carousel-editor'))return;
  if(e.target.closest('#panel-pages,#panel-widgets,#panel-friends,#panel-settings'))dirty=true;
});
let requestBody='',requestId='',version='';
try {API_KEY=sessionStorage.getItem('alice_blog_api_key')||'';}catch{}
function toast(msg,err=false){
  const t=$('toast');clearTimeout(t.timer);t.textContent=msg;t.hidden=false;
  t.classList.toggle('failure',err);t.timer=setTimeout(()=>t.hidden=true,err?7000:3400);
}
function mayLeave(){
  if(saving){toast('正在保存，请稍候。');return false;}
  if((dirty||carouselDirty) && !confirm('本次修改尚未保存。确定放弃吗？'))return false;
  dirty=false;carouselDirty=false;return true;
}
addEventListener('beforeunload',event=>{if(dirty||carouselDirty){event.preventDefault();event.returnValue='';}});
addEventListener('unhandledrejection',event=>{if(event.reason?.name==='AbortError'){event.preventDefault();return;}toast(event.reason?.message||'操作失败，输入已保留。',true);});
$('login-form').onsubmit=event=>{event.preventDefault();doLogin();};
function esc(s){ return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
async function api(path, opts={}){
  const version = tabVersion;
  const panel = document.querySelector('.panel:not(.hidden)');
  const write = !!opts.method && opts.method !== 'GET';
  const form = write && !saving && panel && !path.startsWith('/posts') && !path.startsWith('/anime');
  if (form) { saving=true; panel.inert=true; }
  try {
  const r = await fetch("/api/v1"+path, { ...opts, headers: { "Content-Type":"application/json", "Authorization":"Bearer "+API_KEY, ...(opts.headers||{}) } });
  const d = await r.json().catch(()=>{throw new Error('服务返回异常，请稍后重试（HTTP '+r.status+'）。');});
  if(!r.ok) throw new Error(d.error || ("HTTP "+r.status));
  if (!write && version !== tabVersion) throw new DOMException('已切换栏目','AbortError');
  if (form) dirty=false;
  return d;
  } finally { if(form){ saving=false;panel.inert=false; } }
}
async function doLogin(){
  const v = document.getElementById("key-input").value.trim();
  if(!v) return toast("请输入 API_KEY", true);
  API_KEY = v;
  try {
    await api("/health");
    try{sessionStorage.setItem("alice_blog_api_key", v);}catch{}
    $("key-input").value="";
    showApp();
  } catch(e){ toast("登录失败，"+e.message, true); }
}
function logout(){ if(!mayLeave())return;API_KEY='';try{sessionStorage.removeItem('alice_blog_api_key');}catch{}location.reload(); }
function showApp(){
  document.getElementById("login-view").classList.add("hidden");
  document.getElementById("app-view").classList.remove("hidden");
  document.getElementById("btn-logout").classList.remove("hidden");
  loadTab("overview");
}
document.querySelectorAll(".tab").forEach(btn=>{
  btn.onclick=()=>{
    if(btn.classList.contains("active")||!mayLeave())return;
    tabVersion++;editorVersion++;
    document.querySelectorAll('.tab').forEach(b=>{b.classList.remove('active');b.setAttribute('aria-pressed',String(b===btn));});
    document.querySelectorAll(".panel").forEach(p=>p.classList.add("hidden"));
    btn.classList.add("active");
    const panel = document.getElementById("panel-"+btn.dataset.tab);
    panel.textContent = '正在加载…';
    panel.classList.remove("hidden");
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
  } catch(e){
    if(e.name==='AbortError')return;
    const panel=$('panel-'+name);
    panel.innerHTML='<div class="card"><p role="alert">'+esc(e.message)+'</p><button class="btn">重试</button></div>';
    panel.querySelector('button').onclick=()=>loadTab(name);
  }
}

async function renderOverview(){
  const s = await api("/stats");
  categories=(s.categories||[]).map(c=>c.name);
  const format = value => Number(value || 0).toLocaleString("zh-CN");
  const labels = (s.categories || []).slice(0,8);
  const max = Math.max(...labels.map(c=>Number(c.count)),1);
  const shortcuts = [
    ['settings','首页轮播图','管理桌面与手机的图片和播放顺序'],
    ['posts','文章与草稿','继续上次写作，或查找已发布文章'],
    ['comments','留言箱',s.unreadComments ? `还有 ${format(s.unreadComments)} 条评论待回复` : '所有留言都已处理'],
    ['pages','独立页面',`当前启用 ${format(s.customPages)} 个独立页面`],
    ['widgets','自定义挂件',`当前启用 ${format(s.customWidgets)} 个挂件`],
  ];
  const panel = $('panel-overview');
  panel.innerHTML = `
    <div class="grid">
      ${[['已发布文章',s.postCount],['累计字数',s.totalWords],['总阅读量',s.totalViews],['总评论数',s.commentCount],['待回复评论',s.unreadComments]]
        .map(([label,value])=>`<div class="stat"><b>${format(value)}</b><span>${label}</span></div>`).join('')}
    </div>
    <div class="desk-home">
      <section class="card">
        <h3>常用操作</h3>
        ${shortcuts.map(([tab,label,detail])=>`<button type="button" class="jump" data-jump="${tab}"><span>${label}<small>${detail}</small></span><span aria-hidden="true">›</span></button>`).join('')}
      </section>
      <section class="card">
        <h3>分类文章分布</h3>
        ${labels.map(c=>`<div class="topic"><span>${esc(c.name)}</span><meter min="0" max="${max}" value="${Number(c.count)}"></meter><span>${format(c.count)} 篇</span></div>`).join('') || '<p>发布文章后，这里会显示各分类的篇数。</p>'}
        <div class="desk-sync"><button class="btn" onclick="syncBangumi()">同步 Bangumi 追番</button></div>
      </section>
    </div>`;
  for (const btn of panel.querySelectorAll('.jump')) btn.onclick = () => {
    const tab = document.querySelector(`.tab[data-tab="${btn.dataset.jump}"]`);
    tab.click();
    tab.focus({preventScroll:true});
    tab.closest('nav').scrollIntoView({block:'start'});
  };
}
async function syncBangumi(){
  const r = await api("/anime/sync", { method:"POST" });
  toast("已同步 " + r.synced + " 部番剧");
}

async function renderPosts(page=1){
  if(!mayLeave())return;
  const ticket=++listVersion;
  const query=new URLSearchParams({include_draft:'1',limit:'20',page:String(page),...filters});
  const d = await api("/posts?"+query);
  if(ticket!==listVersion)return;
  if(page>1&&page>d.totalPages)return renderPosts(d.totalPages);
  currentPage=d.page;
  categories=[...new Set([...categories,...d.posts.map(p=>p.category).filter(Boolean)])];
  const el = document.getElementById("panel-posts");
  el.innerHTML = `
    <div class="card">
      <div class="row" style="justify-content:space-between;margin-bottom:12px">
        <b>共 ${d.total} 篇文章（第 ${d.page}/${d.totalPages} 页）</b>
        <button class="btn btn-primary" onclick="openPostEditor()">+ 新建文章</button>
      </div>
      <form class="row post-filter" id="post-filter">
        <input id="p-search" type="search" maxlength="150" autocomplete="off" aria-label="搜索稿件" placeholder="标题、标签或正文" value="${esc(filters.q)}">
        <select aria-label="文章分类" id="p-cat-filter"><option value="">全部分类</option>${categories.map(name=>`<option value="${esc(name)}" ${filters.category===name?'selected':''}>${esc(name)}</option>`).join("")}</select>
        <select aria-label="发布状态" id="p-status"><option value="">全部状态</option><option value="draft" ${filters.status==='draft'?'selected':''}>仅草稿</option><option value="published" ${filters.status==='published'?'selected':''}>已发布</option></select>
        <button class="btn" type="submit">筛选</button>
        <button class="btn" type="button" id="p-reset">清空</button>
      </form>
      <div id="post-editor" class="hidden" oninput="dirty=true">
        <input type="hidden" id="pe-orig-slug" />
        <label>标题</label><input id="pe-title" />
        <div class="row">
          <div style="flex:1"><label>分类</label><input id="pe-cat" list="category-suggestions" value="日常日记" /><datalist id="category-suggestions">${categories.map(name=>`<option value="${esc(name)}"></option>`).join("")}</datalist></div>
          <div style="flex:1"><label>标签（逗号分隔）</label><input id="pe-tags" placeholder="日常,茶会" /></div>
          <div style="flex:1"><label>心情</label><input id="pe-mood" placeholder="开心" /></div>
        </div>
        <div class="row"><div style="flex:1"><label>天气</label><input id="pe-weather"></div><label><input type="checkbox" id="pe-pinned"> 置顶文章</label></div>
        <label>封面图 URL</label><input id="pe-cover" placeholder="https://..." />
        <label>摘要</label><input id="pe-desc" />
        <label>正文 Markdown（支持 ![图注](url) 与 ![表情:说明](url#meme)）</label><textarea id="pe-content"></textarea>
        <div class="row" style="margin-top:10px">
          <button id="pe-save" class="btn btn-primary" onclick="savePost(false)">发布文章</button>
          <button id="pe-draft" class="btn" onclick="savePost(true)">保存草稿</button>
          <button class="btn" onclick="if(mayLeave())$('post-editor').classList.add('hidden')">取消</button>
        </div>
        <div id="pe-error" role="alert"></div>
      </div>
      <table>
        <thead><tr><th>标题</th><th>分类</th><th>日期</th><th>操作</th></tr></thead>
        <tbody>
          ${d.posts.length?'':'<tr><td colspan="4">没有符合条件的稿件。</td></tr>'}
          ${d.posts.map(p=>`<tr>
            <td>${p.draft?esc(p.title)+' <span class="badge">草稿</span>':`<a href="/posts/${encodeURIComponent(p.slug)}" target="_blank" rel="noopener">${esc(p.title)}</a>`}</td>
            <td>${esc(p.category)}</td>
            <td>${esc((p.published_at||'').slice(0,10))}</td>
            <td class="row">
              <button class="btn" data-key="${esc(p.slug)}" onclick="editPost(this.dataset.key)">编辑</button>
              <button class="btn btn-danger" data-key="${esc(p.slug)}" onclick="delPost(this.dataset.key)">删除</button>
            </td>
          </tr>`).join("")}
        </tbody>
      </table>
      <div class="row" style="margin-top:12px;justify-content:center">
        ${d.page>1?`<button class="btn" onclick="renderPosts(${d.page-1})">上一页</button>`:""}
        ${d.page<d.totalPages?`<button class="btn" onclick="renderPosts(${d.page+1})">下一页</button>`:""}
      </div>
    </div>`;
  $('post-filter').onsubmit=e=>{
    e.preventDefault();
    if(!mayLeave())return;
    filters={q:$('p-search').value.trim(),category:$('p-cat-filter').value,status:$('p-status').value};
    renderPosts();
  };
  $('p-reset').onclick=()=>{if(!mayLeave())return;filters={q:'',category:'',status:''};renderPosts();};
}
function openPostEditor(p={}){
  if(!mayLeave())return;
  editorVersion++;listVersion++;
  version=p.updated_at||'';requestBody=requestId='';
  $('pe-orig-slug').value=p.slug||'';
  const live=p.slug&&!p.draft;
  $('pe-save').textContent=live?'更新文章':p.slug?'发布草稿':'发布文章';
  $('pe-draft').hidden=Boolean(live);
  $('pe-error').textContent='';
  ['title','mood','content','weather'].forEach(k=>$('pe-'+k).value=p[k]||'');
  $('pe-cover').value=p.cover_image||'';$('pe-desc').value=p.description||'';
  $('pe-pinned').checked=Boolean(p.pinned);$('pe-cat').value=p.category||'日常日记';
  let tags=p.tags||[];if(typeof tags==='string'){try{tags=JSON.parse(tags);}catch{tags=tags.split(',');}}
  $('pe-tags').value=Array.isArray(tags)?tags.join(','):'';
  $('post-editor').classList.remove('hidden');$('post-editor').scrollIntoView();$('pe-title').focus({preventScroll:true});
}
async function editPost(slug){const ticket=++editorVersion;const post=await api('/posts/'+encodeURIComponent(slug));if(ticket===editorVersion)openPostEditor(post);}
async function savePost(draft=false){
  if(saving)return;
  const orig=$('pe-orig-slug').value;
  const payload={draft,title:$('pe-title').value.trim(),content:$('pe-content').value,
    category:$('pe-cat').value.trim(),mood:$('pe-mood').value.trim(),weather:$('pe-weather').value.trim(),
    description:$('pe-desc').value.trim(),cover_image:$('pe-cover').value.trim(),pinned:$('pe-pinned').checked,
    tags:[...new Set($('pe-tags').value.split(/[,，]/).map(x=>x.trim()).filter(Boolean))]};
  if(!payload.title||!payload.category||!payload.content.trim())return toast('请填写标题、分类和正文。',true);
  if(!orig&&payload.tags.length>8)return toast('新文章最多使用 8 个标签。',true);
  if(orig)payload.expected_updated_at=version;
  else {
    const body=JSON.stringify(payload);
    if(requestBody!==body)requestId='admin-'+Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
    requestBody=body;payload.request_id=requestId;
  }
  saving=true;$('post-editor').inert=true;$('pe-error').textContent='';
  try {
    const saved=await api('/posts'+(orig?'/'+encodeURIComponent(orig):''),{method:orig?'PUT':'POST',body:JSON.stringify(payload)});
    toast(saved.duplicate?'已复用保存记录。':saved.draft?'草稿已保存。':orig&&!saved.published?'文章已更新。':'文章已发布。');
    if(!orig)filters={q:'',category:'',status:''};
    dirty=false;$('post-editor').classList.add('hidden');
  }catch(e){$('pe-error').textContent=e.message+' 编辑内容已保留。';toast(e.message,true);return;}
  finally{saving=false;$('post-editor').inert=false;}
  await renderPosts(orig?currentPage:1);
}
document.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'&&$('post-editor')?.offsetParent){
    e.preventDefault();savePost(!$('pe-draft').hidden);
  }
});
async function delPost(slug){
  if(!confirm("确定删除文章 "+slug+" ?")||!mayLeave()) return;
  await api("/posts/"+encodeURIComponent(slug), { method:"DELETE" });
  toast("已删除");
  renderPosts(currentPage);
}

async function renderComments(){
  const d = await api("/comments?limit=50");
  document.getElementById("panel-comments").innerHTML = `<div class="card">
    <h3 style="margin-top:0">最近评论 (${d.comments.length})</h3>
    <table><thead><tr><th>访客</th><th>文章</th><th>内容</th><th>操作</th></tr></thead><tbody>
    ${d.comments.map(c=>`<tr>
      <td><b>${esc(c.author_name)}</b> ${c.is_admin?'<span class="badge">爱丽丝</span>':''}<div style="font-size:.75rem;color:var(--muted)">${esc((c.created_at||'').slice(0,16))}</div></td>
      <td><a href="/posts/${encodeURIComponent(c.post_slug||'')}" target="_blank" style="color:var(--primary)">${esc(c.post_title||c.post_slug||'')}</a></td>
      <td style="white-space:pre-wrap">${esc(c.content)}</td>
      <td class="row">
        ${!c.is_admin?`<button class="btn btn-primary" onclick="replyComment(${c.id})">以爱丽丝回复</button>`:""}
        <button class="btn btn-danger" onclick="delComment(${c.id})">删除</button>
      </td>
    </tr>`).join("")}
    </tbody></table></div>`;
}
async function replyComment(id){
  const text = prompt("输入爱丽丝的回复内容：");
  if(!text) return;
  await api("/comments/"+id+"/reply", { method:"POST", body:JSON.stringify({ content:text }) });
  toast("已回复！");
  renderComments();
}
async function delComment(id){
  if(!confirm("确定删除该评论及其全部回复？")) return;
  await api("/comments/"+id, { method:"DELETE" });
  toast("已删除");
  renderComments();
}

let pages=[],widgets=[];
function editPage(i){
  if(!mayLeave())return;
  const p=pages[i];
  $("pg-enabled").checked=!!p.enabled;$("pg-nav").checked=!!p.show_in_nav;$("pg-order").value=p.sort_order;$("pg-description").value=p.description||"";
  for(const k of ['slug','title','icon','content'])$('pg-'+k).value=p[k]||'';
  $('pg-slug').focus();
}
function editWidget(i){
  if(!mayLeave())return;
  const w=widgets[i];$("wg-enabled").checked=!!w.enabled;$("wg-order").value=w.sort_order;$("wg-icon").value=w.icon||"";$("wg-type").value=w.widget_type;$('wg-key').value=w.widget_key;$('wg-place').value=w.placement;
  for(const k of ['title','content'])$('wg-'+k).value=w[k]||'';
  $('wg-key').focus();
}
async function renderPages(){
  const d = await api("/pages");pages=d.pages;
  document.getElementById("panel-pages").innerHTML = `<div class="card">
    <h3 style="margin-top:0">自定义页面 · /p/页面地址</h3>
    <div class="row" style="margin-bottom:12px">
      <input id="pg-slug" placeholder="slug (如 tea-party)" style="flex:1" />
      <input id="pg-title" placeholder="页面标题" style="flex:1" />
      <input id="pg-icon" placeholder="图标" style="width:90px" />
    </div>
    <input id="pg-description" placeholder="页面摘要" aria-label="页面摘要">
    <div class="row"><label><input type="checkbox" id="pg-enabled" checked> 启用</label><label><input type="checkbox" id="pg-nav" checked> 顶部导航</label><label>顺序 <input type="number" id="pg-order" value="10" style="width:90px"></label></div>
    <textarea id="pg-content" placeholder="Markdown 内容…"></textarea>
    <div style="margin:10px 0 18px"><button class="btn btn-primary" onclick="savePage()">保存 / 更新页面</button></div>
    <table><thead><tr><th>路径</th><th>标题</th><th>操作</th></tr></thead><tbody>
      ${d.pages.map((p,i)=>`<tr><td>/p/${esc(p.slug)}</td><td>${esc(p.icon)} ${esc(p.title)}</td><td><button class="btn" onclick="editPage(${i})">编辑</button> <button class="btn btn-danger" data-key="${esc(p.slug)}" onclick="delPage(this.dataset.key)">删除</button></td></tr>`).join("")}
    </tbody></table></div>`;
}
async function savePage(){
  await api("/pages", { method:"POST", body:JSON.stringify({
    slug: document.getElementById("pg-slug").value.trim(),
    title: document.getElementById("pg-title").value.trim(),
    icon: document.getElementById("pg-icon").value.trim(),
    content: document.getElementById("pg-content").value,
    show_in_nav:+$('pg-nav').checked,enabled:+$('pg-enabled').checked,sort_order:Number($('pg-order').value),description:$('pg-description').value
  }) });
  toast("页面已保存！"); renderPages();
}
async function delPage(slug){
  if(!confirm('确定删除该记录吗？')||!mayLeave())return;
  await api("/pages/"+encodeURIComponent(slug), { method:"DELETE" });
  toast("已删除"); renderPages();
}

async function renderWidgets(){
  const d = await api("/widgets");widgets=d.widgets;
  document.getElementById("panel-widgets").innerHTML = `<div class="card">
    <h3 style="margin-top:0">自定义模块（侧边栏 / 首页顶部挂件）</h3>
    <div class="row" style="margin-bottom:10px">
      <input id="wg-key" placeholder="唯一 key (如 mood-board)" style="flex:1" />
      <input id="wg-title" placeholder="模块标题" style="flex:1" />
      <select id="wg-place" style="width:150px"><option value="sidebar">侧边栏</option><option value="home_top">首页顶部</option></select>
    </div>
    <div class="row"><label><input type="checkbox" id="wg-enabled" checked> 启用</label><label>顺序 <input type="number" id="wg-order" value="10" style="width:90px"></label><input id="wg-icon" placeholder="图标" style="width:90px"><select id="wg-type" aria-label="模块格式" style="width:145px"><option value="markdown">Markdown</option><option value="html">HTML</option></select></div>
    <textarea id="wg-content" placeholder="Markdown 内容…"></textarea>
    <div style="margin:10px 0 18px"><button class="btn btn-primary" onclick="saveWidget()">保存 / 更新模块</button></div>
    <table><thead><tr><th>Key</th><th>标题</th><th>位置</th><th>操作</th></tr></thead><tbody>
      ${d.widgets.map((w,i)=>`<tr><td>${esc(w.widget_key)}</td><td>${esc(w.title)}</td><td>${esc(w.placement)}</td><td><button class="btn" onclick="editWidget(${i})">编辑</button> <button class="btn btn-danger" data-key="${esc(w.widget_key)}" onclick="delWidget(this.dataset.key)">删除</button></td></tr>`).join("")}
    </tbody></table></div>`;
}
async function saveWidget(){
  await api("/widgets", { method:"POST", body:JSON.stringify({
    widget_key: document.getElementById("wg-key").value.trim(),
    title: document.getElementById("wg-title").value.trim(),
    placement: document.getElementById("wg-place").value,
    content: document.getElementById("wg-content").value,
    widget_type:$('wg-type').value,icon:$('wg-icon').value,enabled:+$('wg-enabled').checked,sort_order:Number($('wg-order').value)
  }) });
  toast("模块已保存！"); renderWidgets();
}
async function delWidget(key){
  if(!confirm('确定删除该记录吗？')||!mayLeave())return;
  await api("/widgets/"+encodeURIComponent(key), { method:"DELETE" });
  toast("已删除"); renderWidgets();
}

async function renderFriends(){
  const d = await api("/friends");
  document.getElementById("panel-friends").innerHTML = `<div class="card">
    <h3 style="margin-top:0">友链管理</h3>
    <div class="row" style="margin-bottom:12px">
      <input id="fr-name" placeholder="名称" style="flex:1" />
      <input id="fr-url" placeholder="链接 https://..." style="flex:2" />
      <input id="fr-avatar" placeholder="头像 URL" style="flex:2" />
      <input id="fr-desc" placeholder="简介" style="flex:2" />
      <button class="btn btn-primary" onclick="addFriend()">添加</button>
    </div>
    <table><thead><tr><th>名称</th><th>链接</th><th>操作</th></tr></thead><tbody>
      ${d.friends.map(f=>`<tr><td>${esc(f.name)}</td><td>${esc(f.url)}</td><td><button class="btn btn-danger" onclick="delFriend(${f.id})">删除</button></td></tr>`).join("")}
    </tbody></table></div>`;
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
  if(!confirm('确定删除该记录吗？')||!mayLeave())return;
  await api("/friends/"+id, { method:"DELETE" });
  toast("已删除"); renderFriends();
}

const lineSettings = ['home_subtitles'];
const labels={site_title:'站点名称',site_subtitle:'站点简介',home_title:'首页英文标题',home_subtitles:'首页台词，每行一句',profile_name:'昵称',profile_bio:'个人简介',announcement_title:'公告标题',announcement_content:'公告内容',theme_hue:'阅读强调色相（0 到 360）',music_playlist_id:'歌单编号',bangumi_user_id:'Bangumi 用户名',custom_css:'自定义 CSS'};
async function renderSettings(){
  const s=await api('/settings');
  const values={...s};
  for(const k of lineSettings){
    try{values[k]=(Array.isArray(s[k])?s[k]:JSON.parse(s[k]||'[]')).join('\n');}catch{}
  }
  $('panel-settings').innerHTML=`<div class="card carousel-editor" id="admin-carousel">正在读取轮播图…</div>
    <div class="card"><h3>站点设置</h3>${Object.entries(labels).map(([k,label])=>
    `<label for="st-${k}">${label}</label>${['custom_css','announcement_content','profile_bio',...lineSettings].includes(k)?
    `<textarea id="st-${k}">${esc(values[k]||'')}</textarea>` : `<input id="st-${k}" value="${esc(values[k]||'')}">`}`).join('')}
    <div style="margin-top:16px"><button class="btn btn-primary" id="save-settings">保存修改</button></div></div>`;
  const carousel=$('admin-carousel');
  window.mountCarousel(carousel,{
    load:()=>api('/banners'),
    save:({device,items,version})=>api('/banners/'+device,{method:'PUT',body:JSON.stringify({action:'save',items,version})}),
    dirty:value=>{carouselDirty=value;},
    busy:value=>{saving=value;$('panel-settings').inert=value;},
    confirm:(_title,message)=>confirm(message),toast,
  }).catch(error=>{if(error.name!=='AbortError')carousel.textContent='轮播图读取失败。'+error.message;});
  $('save-settings').onclick=async()=>{
    const body={};
    for(const k of Object.keys(labels)){
      const v=$('st-'+k).value;
      if(v!==(values[k]||''))body[k]=lineSettings.includes(k)?v.split('\n').map(t=>t.trim()).filter(Boolean):v;
    }
    if(!Object.keys(body).length){dirty=false;return toast('没有需要保存的更改。');}
    if('theme_hue' in body && !(Number(body.theme_hue)>=0&&Number(body.theme_hue)<=360))return toast('色相应在 0 到 360 之间。',true);
    await api('/settings',{method:'PUT',body:JSON.stringify(body)});
    for(const k of Object.keys(labels))values[k]=$('st-'+k).value;
    toast('设置已生效。');
  };
}

if(API_KEY) api("/health").then(showApp).catch(()=>{});
