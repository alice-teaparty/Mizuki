// Private browsing and embedded views may not have Web Storage.
const teaStore = (() => {
  const memory = new Map();
  return {
    getItem(key){ if(memory.has(key)) return memory.get(key); try { return localStorage.getItem(key); } catch { return null; } },
    setItem(key,value){ memory.set(key,String(value)); try { localStorage.setItem(key,String(value)); } catch {} },
    removeItem(key){ memory.set(key,null); try { localStorage.removeItem(key); } catch {} }
  };
})();
(() => {
  const cfg = window.__ALICE_CFG__ || {};

  function notice(message, error=false) {
    const el=document.getElementById('tea-notice');
    if(!el) return;
    clearTimeout(el.timer);
    el.textContent=message;el.hidden=false;el.classList.toggle('failure',error);
    el.timer=setTimeout(()=>{el.hidden=true;}, error?6000:3000);
  }
  function escapeHtml(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[c]));
  }

  // 1. 主题色与暗黑模式持久化
  function initThemeControls() {
    const $ = id => document.getElementById(id);
    const root = document.documentElement;
    const scheme = matchMedia('(prefers-color-scheme: dark)');
    const darkBtn = $('btn-dark'), hueBtn = $('btn-hue'), huePop = $('hue-popover');
    const hueSlider = $('hue-slider'), menuBtn = $('btn-menu'), navLinks = $('nav-links');
    const isNight = () => root.classList.contains('dark');
    const key = () => isNight() ? 'alice_night_hue' : 'alice_hue';
    const dots = document.querySelectorAll('.hue-dot');
    const setHue = (value, remember = true) => {
      const hue = Math.min(360, Math.max(0, Math.round(Number(value))));
      if (!Number.isFinite(hue)) return;
      root.style.setProperty('--hue', String(hue));
      if (remember) teaStore.setItem(key(), hue);
      root.classList.toggle('custom', isNight() && teaStore.getItem(key()) !== null);
      hueSlider.value = String(hue);
      $('hue-val').textContent = hue + '°';
      dots.forEach(dot => dot.setAttribute('aria-pressed', String(+dot.dataset.hue === hue)));
      window.dispatchEvent(new Event('tea:palette'));
    };
    let modeReady = false;
    const applyMode = () => {
      const saved = teaStore.getItem('alice_dark');
      const automatic = saved !== '0' && saved !== '1';
      const night = automatic ? scheme.matches : saved === '1';
      root.classList.toggle('dark', night);
      root.classList.toggle('auto-mode', automatic);
      darkBtn.setAttribute('aria-pressed', String(night));
      darkBtn.title = night ? '切换到白天' : '切换到夜间';
      darkBtn.setAttribute('aria-label', darkBtn.title);
      $('theme-auto').setAttribute('aria-pressed', String(automatic));
      $('hue-title').textContent = night ? '月夜茶会色相' : '爱丽丝茶会色相';
      const stored = teaStore.getItem(key());
      setHue(/^\d{1,3}$/.test(stored ?? '') ? stored : night ? 18 : cfg.themeHue ?? 265, false);
      if (modeReady) window.dispatchEvent(new Event('tea:theme'));
      modeReady = true;
    };
    darkBtn.onclick = () => { teaStore.setItem('alice_dark', isNight() ? '0' : '1'); applyMode(); };
    $('theme-auto').onclick = () => {
      if (root.classList.contains('auto-mode')) teaStore.setItem('alice_dark', isNight() ? '1' : '0');
      else teaStore.removeItem('alice_dark');
      applyMode();
    };
    $('hue-reset').onclick = () => { teaStore.removeItem(key()); applyMode(); };
    hueSlider.oninput = () => setHue(hueSlider.value);
    for (const dot of dots) {
      dot.setAttribute('aria-label', dot.title);
      dot.onclick = () => setHue(dot.dataset.hue);
    }
    window.addEventListener('tea:default-hue', applyMode);
    scheme.addEventListener('change', () => { if (root.classList.contains('auto-mode')) applyMode(); });
    applyMode();
    if (hueBtn && huePop) {
      hueBtn.onclick = (e) => {
        e.stopPropagation();
        navLinks?.classList.remove('mobile-open');menuBtn?.setAttribute('aria-expanded','false');
        hueBtn.setAttribute("aria-expanded",String(huePop.classList.toggle("open")));
      };
      document.addEventListener("click", (e) => {
        if (!huePop.contains(e.target) && !hueBtn.contains(e.target)) { huePop.classList.remove("open"); hueBtn.setAttribute("aria-expanded","false"); }
      });
    }
    if (menuBtn && navLinks) {
      const closeMenu = () => {navLinks.classList.remove('mobile-open');menuBtn.setAttribute('aria-expanded','false');};
      menuBtn.onclick = () => {
        const open=navLinks.classList.toggle('mobile-open');
        menuBtn.setAttribute('aria-expanded',String(open));
        if(open) navLinks.querySelector('a')?.focus({preventScroll:true});
      };
      document.addEventListener('click',event=>{
        if(!menuBtn.contains(event.target)&&(!navLinks.contains(event.target)||event.target.closest('a')))closeMenu();
      });
      document.addEventListener('focusin',event=>{
        if(!menuBtn.contains(event.target)&&!navLinks.contains(event.target))closeMenu();
      });
      document.addEventListener('keydown', event => {
        if (event.key !== 'Escape') return;
        if(navLinks.classList.contains('mobile-open'))menuBtn.focus({preventScroll:true});
        if(huePop?.classList.contains('open'))hueBtn?.focus({preventScroll:true});
        navLinks.classList.remove('mobile-open');
        menuBtn.setAttribute('aria-expanded','false');
        huePop?.classList.remove('open');
        hueBtn?.setAttribute('aria-expanded','false');
      });
    }
  }

  // 3. 阅读进度条 + TOC ScrollSpy
  let tocHeadings = [];
  function updateScrollState() {
    const bar = document.getElementById("read-progress");
    if (bar) {
      const h = document.documentElement.scrollHeight - window.innerHeight;
      bar.style.width = h > 0 ? Math.min(100, (window.scrollY / h) * 100) + "%" : "0%";
    }
    if (tocHeadings.length) {
      let activeId = tocHeadings[0].id;
      const offset = 120;
      for (const h of tocHeadings) {
        if (h.getBoundingClientRect().top <= offset) activeId = h.id;
      }
      document.querySelectorAll(".toc-link").forEach((a) => {
        a.classList.toggle("active", a.dataset.tocId === activeId);
      });
    }
  }
  window.addEventListener("scroll", updateScrollState, { passive: true });

  // 4. 搜索弹窗
  function initSearch() {
    const modal = document.getElementById("search-modal");
    const openBtn = document.getElementById("btn-search");
    const input = document.getElementById("search-input");
    const resBox = document.getElementById("search-results");
    if (!modal || !openBtn || !input || !resBox) return;

    let lastFocus, debounce, pending;
    function open(){
      if(!modal.classList.contains('open')) lastFocus=document.activeElement;
      modal.classList.add('open');
      document.body.classList.add('overlay-open');input.focus();
      if(input.value.trim()) input.oninput();
    }
    function close(){
      if(!modal.classList.contains('open'))return;
      clearTimeout(debounce);pending?.abort();modal.classList.remove('open');
      document.body.classList.remove('overlay-open');
      (lastFocus && lastFocus!==document.body && lastFocus.isConnected ? lastFocus : openBtn).focus({preventScroll:true});
    }
    openBtn.onclick = open;
    modal.querySelector('.search-close').onclick = close;
    modal.onclick = e => { if(e.target===modal)close(); };
    window.addEventListener('tea:page',close);
    document.addEventListener('keydown',e=>{
      if(e.isComposing)return;
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&!document.querySelector('#lightbox.open')){e.preventDefault();open();return;}
      if(!modal.classList.contains('open'))return;
      if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();close();return;}
      const hits=Array.from(resBox.querySelectorAll('.search-hit'));
      if(e.key==='Enter'&&e.target===input){ e.preventDefault();hits[0]?.click();return; }
      const options=e.key==='Tab'?[...modal.querySelectorAll('button,input,.search-hit')]:[input,...hits];
      if(['Tab','ArrowDown','ArrowUp'].includes(e.key)){
        e.preventDefault();const delta=e.key==='ArrowUp'||(e.key==='Tab'&&e.shiftKey)?-1:1;
        options[(options.indexOf(document.activeElement)+delta+options.length)%options.length]?.focus();
      }
    },true);
    input.oninput = () => {
      clearTimeout(debounce);pending?.abort();
      const request = pending = new AbortController();
      resBox.textContent='搜索中…';
      const q = input.value.trim();
      if (!q) {
        resBox.innerHTML = '<div style="color:var(--text-muted);font-size:.86rem;padding:8px">输入关键词搜索全站文章…</div>';
        return;
      }
      debounce = setTimeout(async () => {
        resBox.innerHTML = '<div style="color:var(--text-muted);font-size:.86rem;padding:8px">搜索中…</div>';
        try {
          const r = await fetch(`/api/public/search?q=${encodeURIComponent(q)}`,{signal:request.signal});
          const d = await r.json();
          if (request.signal.aborted || q !== input.value.trim()) return;
          if (!r.ok) {
            resBox.textContent = d.error || '搜索暂时不可用，请稍后重试。';
            return;
          }
          if (!d.posts || !d.posts.length) {
            resBox.innerHTML = '<div style="color:var(--text-muted);font-size:.86rem;padding:8px">没有找到相关文章</div>';
            return;
          }
          resBox.innerHTML = d.posts.map((p) => `
            <a class="search-hit" href="/posts/${encodeURIComponent(p.slug)}">
              <div style="font-weight:700;font-size:.94rem">${escapeHtml(p.title)}</div>
              <div style="font-size:.78rem;color:var(--text-muted);margin-top:2px">${escapeHtml(p.published_at.slice(0, 10))} · ${escapeHtml(p.category)}</div>
              ${p.description ? `<div style="font-size:.82rem;color:var(--text-muted);margin-top:4px">${escapeHtml(p.description)}</div>` : ""}
            </a>
          `).join("");
          resBox.querySelectorAll("a").forEach((a) => a.addEventListener("click", close));
        } catch {
          if(request.signal.aborted)return;
          resBox.innerHTML = '<div style="color:#ef4444;font-size:.86rem;padding:8px">搜索请求失败</div>';
        }
      }, 240);
    };
  }

  // 5. 画廊级图片灯箱（左右切图 + 键盘导航 + 图注与计数）
  let galleryItems = [];
  let galleryIdx = 0;

  function initGalleryLightboxControls() {
    const lb = document.getElementById("lightbox");
    const lbImg = document.getElementById("lightbox-img");
    const lbCap = document.getElementById("lb-caption");
    const lbCnt = document.getElementById("lb-counter");
    const prevBtn = document.getElementById("lb-prev");
    const nextBtn = document.getElementById("lb-next");
    const closeBtn = document.getElementById("lb-close");
    if (!lb || !lbImg) return;

    let opener;
    const showAt = (idx) => {
      if (!galleryItems.length) return;
      galleryIdx = (idx + galleryItems.length) % galleryItems.length;
      const item = galleryItems[galleryIdx];
      lbImg.src = item.src;lbImg.alt=item.caption||"文章配图";
      if (lbCap) lbCap.textContent = item.caption || "";
      if (lbCnt) lbCnt.textContent = galleryItems.length > 1 ? `${galleryIdx + 1} / ${galleryItems.length}` : "";
      const multi = galleryItems.length > 1;
      prevBtn?.classList.toggle("hidden", !multi);
      nextBtn?.classList.toggle("hidden", !multi);
      if(!lb.classList.contains('open')) {
        opener=document.activeElement;
        lb.classList.add('open');document.body.classList.add('overlay-open');closeBtn?.focus();
      }
    };
    window.__openGalleryAt = showAt;

    const close = () => {
      if(!lb.classList.contains('open'))return;
      lb.classList.remove('open');document.body.classList.remove('overlay-open');
      if(opener?.isConnected)opener.focus({preventScroll:true});
    };
    window.addEventListener('tea:page',close);
    closeBtn && (closeBtn.onclick = close);
    prevBtn && (prevBtn.onclick = (e) => { e.stopPropagation(); showAt(galleryIdx - 1); });
    nextBtn && (nextBtn.onclick = (e) => { e.stopPropagation(); showAt(galleryIdx + 1); });
    lb.onclick = (e) => { if (e.target === lb) close(); };
    document.addEventListener("keydown", (e) => {
      if (!lb.classList.contains("open")) return;
      if (e.key === "Escape") {e.preventDefault();e.stopImmediatePropagation();close();}
      else if (e.key === "Tab") {
        e.preventDefault();
        const buttons = Array.from(lb.querySelectorAll('button:not(.hidden):not(:disabled)'));
        const i = buttons.indexOf(document.activeElement);
        buttons[(i + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length]?.focus();
      }
      else if (e.key === "ArrowLeft") showAt(galleryIdx - 1);
      else if (e.key === "ArrowRight") showAt(galleryIdx + 1);
    },true);
  }

  // 6. 零依赖轻量代码语法高亮
  const CODE_REGEX = /(\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|\b(const|let|var|function|return|async|await|import|from|export|default|class|extends|if|else|for|while|try|catch|finally|throw|new|def|elif|pass|with|as|in|not|and|or|True|False|None|null|undefined|true|false|SELECT|FROM|WHERE|INSERT|UPDATE|DELETE|CREATE|TABLE|ORDER|BY|LIMIT)\b|\b(\d+(?:\.\d+)?)\b|\b([A-Za-z_]\w*)(?=\s*\()/g;

  function highlightCodeBlocks() {
    document.querySelectorAll(".code-block pre code").forEach((codeEl) => {
      if (codeEl.dataset.hlDone) return;
      const raw = codeEl.textContent || "";
      if (raw.length > 25000) return;
      let out = "";
      let last = 0;
      raw.replace(CODE_REGEX, (match, com, str, kw, num, fn, offset) => {
        if (offset > last) out += escapeHtml(raw.slice(last, offset));
        if (com) out += `<span class="tok-com">${escapeHtml(com)}</span>`;
        else if (str) out += `<span class="tok-str">${escapeHtml(str)}</span>`;
        else if (kw) out += `<span class="tok-kw">${escapeHtml(kw)}</span>`;
        else if (num) out += `<span class="tok-num">${escapeHtml(num)}</span>`;
        else if (fn) out += `<span class="tok-fn">${escapeHtml(fn)}</span>`;
        else out += escapeHtml(match);
        last = offset + match.length;
        return match;
      });
      if (last < raw.length) out += escapeHtml(raw.slice(last));
      codeEl.innerHTML = out;
      codeEl.dataset.hlDone = "1";
    });
  }

  // 7. 页面动态交互绑定（支持三区 PJAX 切换后重新绑定）
  function bindPageInteractions() {
    // 收集 TOC 标题用于 ScrollSpy
    tocHeadings = Array.from(document.querySelectorAll(".prose h2[id], .prose h3[id]"));
    updateScrollState();

    // 轻量语法高亮
    highlightCodeBlocks();

    // 代码复制
    document.querySelectorAll("[data-copy-code]").forEach((btn) => {
      btn.onclick = async () => {
        const code = btn.closest(".code-block")?.querySelector("code")?.textContent || "";
        try { await navigator.clipboard.writeText(code); } catch { notice('复制失败，请选中代码手动复制。',true);return; }
        const old = btn.textContent;
        btn.textContent = "已复制 ✓";
        setTimeout(() => (btn.textContent = old), 1500);
      };
    });

    // 画廊灯箱收集本页图片与图注
    const imgs = Array.from(document.querySelectorAll("#pjax-main [data-lightbox]"));
    galleryItems = imgs.map((img) => {
      const figCap = img.closest("figure")?.querySelector("figcaption")?.textContent?.trim() || "";
      return { src: img.src, caption: figCap || img.alt || "" };
    });
    imgs.forEach((img, idx) => {
      img.tabIndex=0;img.setAttribute('role','button');img.setAttribute('aria-label','放大图片 '+(img.alt||idx+1));
      img.onclick = () => {img.focus({preventScroll:true});window.__openGalleryAt?.(idx);};
      img.onkeydown = event => { if(event.key==='Enter'||event.key===' '){event.preventDefault();img.click();} };
    });

    // 归档页即时过滤
    const archInput = document.getElementById("archive-filter");
    if (archInput) {
      archInput.oninput = () => {
        const q = archInput.value.trim().toLowerCase();
        document.querySelectorAll(".archive-group").forEach((grp) => {
          let visible = 0;
          grp.querySelectorAll(".archive-row").forEach((row) => {
            const ok = !q || (row.dataset.archiveText || "").includes(q);
            row.style.display = ok ? "" : "none";
            if (ok) visible++;
          });
          grp.style.display = visible ? "" : "none";
          if (q && visible) grp.open = true;
        });
      };
    }

    // 追番页状态筛选 Tab
    const animeTabs = document.getElementById("anime-tabs");
    if (animeTabs) {
      animeTabs.querySelectorAll("[data-anime-status]").forEach((btn) => {
        btn.onclick = () => {
          animeTabs.querySelectorAll(".filter-pill").forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
          const st = btn.dataset.animeStatus;
          document.querySelectorAll("#anime-grid .anime-card").forEach((card) => {
            card.style.display = st === "all" || card.dataset.status === st ? "" : "none";
          });
        };
      });
    }

    // 点赞
    const likeBtn = document.getElementById("btn-like");
    if (likeBtn) {
      const slug = likeBtn.dataset.slug;
      const mark=()=>{likeBtn.classList.add('btn-primary');likeBtn.setAttribute('aria-pressed','true');likeBtn.disabled=true;};
      if(teaStore.getItem('liked_'+slug))mark();
      likeBtn.onclick=async()=>{
        if(likeBtn.disabled || teaStore.getItem('liked_'+slug))return;
        likeBtn.disabled=true;
        try {
          const r=await fetch(`/api/public/posts/${encodeURIComponent(slug)}/like`,{method:'POST'});
          const d = await r.json();
          if (!r.ok) {
            likeBtn.disabled=false;
            if (likeBtn.isConnected) notice(d.error || '未能送出喜欢，请稍后重试。',true);
            return;
          }
          teaStore.setItem('liked_'+slug,'1');mark();
          const count=likeBtn.querySelector('.like-count');if(count)count.textContent=String(d.likes);
        }catch{likeBtn.disabled=false;if(likeBtn.isConnected)notice('未能送出喜欢，请稍后重试。',true);}
      };
    }

    // 分享复制链接
    const shareBtn = document.getElementById("btn-share");
    if (shareBtn) {
      shareBtn.onclick = async () => {
        try {await navigator.clipboard.writeText(window.location.href);} catch {notice('复制失败，请从地址栏复制链接。',true);return;}
        const old = shareBtn.innerHTML;
        shareBtn.textContent = "链接已复制 ✓";
        setTimeout(() => (shareBtn.innerHTML = old), 1500);
      };
    }

    // 评论提交、自动记忆昵称邮箱与快捷颜文字
    const cForm = document.getElementById("comment-form");
    if (cForm) {
      const nameInput = cForm.querySelector('input[name="author_name"]');
      const emailInput = cForm.querySelector('input[name="author_email"]');
      const textArea = cForm.querySelector('textarea[name="content"]');
      if (nameInput && !nameInput.value) nameInput.value = teaStore.getItem("alice_cmt_name") || "";
      if (emailInput && !emailInput.value) emailInput.value = teaStore.getItem("alice_cmt_email") || "";

      cForm.querySelectorAll("[data-insert-emoji]").forEach((btn) => {
        btn.onclick = () => {
          if (!textArea) return;
          const ins = btn.dataset.insertEmoji || "";
          const start = textArea.selectionStart ?? textArea.value.length;
          const end = textArea.selectionEnd ?? textArea.value.length;
          textArea.value = textArea.value.slice(0, start) + ins + textArea.value.slice(end);
          textArea.focus();
          textArea.selectionStart = textArea.selectionEnd = start + ins.length;
        };
      });

      const parentInput = cForm.querySelector('input[name="parent_id"]');
      const replyHint = document.getElementById("reply-hint");
      document.querySelectorAll(".comment-reply-btn").forEach((btn) => {
        btn.onclick = () => {
          if (parentInput) parentInput.value = btn.dataset.id || "";
          if (replyHint) {
            replyHint.style.display = "flex";
            replyHint.querySelector("span").textContent = `正在回复 @${btn.dataset.author}`;
          }
          textArea?.focus();
        };
      });
      const cancelReply = document.getElementById("cancel-reply");
      if (cancelReply) {
        cancelReply.onclick = () => {
          if (parentInput) parentInput.value = "";
          if (replyHint) replyHint.style.display = "none";
        };
      }
      cForm.onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(cForm);
        const aName = String(fd.get("author_name") || "").trim();
        const aEmail = String(fd.get("author_email") || "").trim();
        if (aName) teaStore.setItem("alice_cmt_name", aName);
        teaStore.setItem("alice_cmt_email", aEmail);
        const submitBtn = cForm.querySelector('button[type="submit"]');
        if (submitBtn?.disabled) return;
        if (submitBtn) submitBtn.disabled = true;
        try {
          const r = await fetch(`/api/public/posts/${encodeURIComponent(cForm.dataset.slug)}/comments`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              author_name: aName,
              author_email: aEmail,
              content: fd.get("content"),
              parent_id: fd.get("parent_id") ? Number(fd.get("parent_id")) : null,
            }),
          });
          const d = await r.json();
          if (!r.ok) {
            if(cForm.isConnected)notice(d.error || "评论提交失败",true);
          } else {
            if(!cForm.isConnected)return;
            notice(d.duplicate?'留言已收到，无需重复提交。':'留言已送达。');
            if(textArea.value===fd.get('content'))textArea.value='';
            const pid = cForm.querySelector('[name="parent_id"]');
            if (pid) pid.value = '';
            const hint = document.getElementById('reply-hint');
            if (hint) hint.style.display = 'none';
            window.dispatchEvent(new Event('tea:comments'));
          }
        } catch {
          if(cForm.isConnected)notice('留言未确认送达，内容已保留。请稍后重试。',true);
        } finally {
          if (submitBtn) submitBtn.disabled = false;
        }
      };
    }
  }

  // 8. 三区同步 PJAX（同步更新 Hero + 侧栏 TOC + 主内容，切页不断音乐）
  function setPjaxBar(pct, visible) {
    const bar = document.getElementById("pjax-bar");
    if (!bar) return;
    bar.style.opacity = visible ? "1" : "0";
    bar.style.width = pct + "%";
  }

  let navigation;
  if('scrollRestoration' in history)history.scrollRestoration='manual';
  const savePosition=()=>history.replaceState({...history.state,teaY:scrollY},'');
  let scrollTimer;
  addEventListener('scroll',()=>{
    clearTimeout(scrollTimer);
    scrollTimer=setTimeout(()=>{if(currentPage===location.pathname+location.search)savePosition();},130);
  },{passive:true});
  let currentPage = location.pathname + location.search;
  async function navigatePjax(url, push = true) {
    clearTimeout(scrollTimer);
    const restored=push?null:history.state?.teaY;
    navigation?.abort();
    const controller = navigation = new AbortController();
    setPjaxBar(68, true);
    try {
      const resp = await fetch(url, { headers: { "X-PJAX": "1" }, signal: controller.signal });
      if (controller.signal.aborted) return;
      if (resp.status >= 500 && push) {
        // Do not throw away the current page or retry a failed navigation twice.
        const mode = resp.headers.get('X-Tea-Mode');
        const hint = mode === 'unavailable'
          ? new DOMParser().parseFromString(await resp.text(), 'text/html').querySelector('main p')?.textContent
          : '';
        if (!controller.signal.aborted) notice(hint || '暂时无法打开下一页，已保留当前阅读位置。',true);
        return;
      }
      if (!resp.ok) { location.assign(url); return; }
      const doc = new DOMParser().parseFromString(await resp.text(), "text/html");
      if (controller.signal.aborted) return;
      const finalUrl = new URL(resp.url || url, location.href);
      if (new URL(url, location.href).hash) finalUrl.hash = new URL(url, location.href).hash;
      if (!doc.getElementById("reading-room") || !!doc.getElementById('shelf-status') !== !!document.getElementById('shelf-status') || doc.querySelector('script[src*="/assets/app.js"]')?.src !== document.querySelector('script[src*="/assets/app.js"]')?.src) {
        location.assign(finalUrl); return;
      }
      if(push)savePosition();
      const head = 'link[rel="canonical"],meta[name="description"],meta[property^="og:"],meta[name^="twitter:"],#alice-custom-css';
      document.head.querySelectorAll(head).forEach(x => x.remove());
      document.head.append(...doc.head.querySelectorAll(head));
      document.title = doc.title;
      document.body.classList.toggle('is-article-page', doc.body.classList.contains('is-article-page'));
      for (const selector of ['#pjax-hero','#reading-room','.footer']) {
        const fresh = doc.querySelector(selector);
        if (fresh) document.querySelector(selector)?.replaceWith(fresh);
      }
      for (const selector of ['#nav-links','.brand']) {
        const old = document.querySelector(selector), fresh = doc.querySelector(selector);
        if (old && fresh) old.replaceChildren(...fresh.childNodes);
      }
      const defaultHue = doc.getElementById('hue-slider')?.getAttribute('value');
      if(defaultHue != null && String(cfg.themeHue) !== defaultHue){
        cfg.themeHue = +defaultHue;
        window.dispatchEvent(new Event('tea:default-hue'));
      }
      if (push) history.pushState({teaY:0}, "", finalUrl);
      currentPage = finalUrl.pathname + finalUrl.search;
      document.getElementById('nav-links')?.classList.remove('mobile-open');
      document.getElementById('btn-menu')?.setAttribute('aria-expanded','false');
      document.getElementById('hue-popover')?.classList.remove('open');
      document.getElementById('btn-hue')?.setAttribute('aria-expanded','false');
      document.getElementById('pjax-main')?.classList.add('pjax-enter');
      bindPageInteractions();
      window.dispatchEvent(new Event('tea:page'));
      const target = finalUrl.hash && document.getElementById(decodeURIComponent(finalUrl.hash.slice(1)));
      if (typeof restored === "number") window.scrollTo({top:restored,behavior:"instant"});
      else if (target) target.scrollIntoView();
      else window.scrollTo({ top: 0, behavior: 'instant' });
      document.getElementById('pjax-main')?.focus({preventScroll:true});
    } catch (error) {
      if (!controller.signal.aborted) {
        if (push) notice('网络连接中断，已保留当前页面。请稍后重试。',true);
        else location.assign(url);
      }
    } finally {
      if (!controller.signal.aborted) {
        setPjaxBar(100, true);
        setTimeout(() => { if (!controller.signal.aborted) setPjaxBar(0, false); }, 220);
      }
    }
  }

  document.addEventListener("click", (e) => {
    const a = e.target.closest("a");
    if (!a || e.defaultPrevented || a.hasAttribute("download") || e.button !== 0) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === "_blank") return;
    const href = a.getAttribute("href") || "";
    if (!href || href.startsWith("#") || href.startsWith("/admin") || href.startsWith("/rss") || href.startsWith("/atom")) return;
    try {
      const u = new URL(a.href);
      if (u.origin !== window.location.origin) return;
      e.preventDefault();
      navigatePjax(u.href, true);
    } catch {}
  });
  window.addEventListener("popstate", () => {
    if (currentPage !== location.pathname + location.search) navigatePjax(location.href, false);
    else {
      navigation?.abort();setPjaxBar(0,false);
      if (history.state?.teaY!=null) window.scrollTo({top:history.state.teaY,behavior:'instant'});
      else if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
    }
  });

  // 9. 持久化音乐播放器（多源容灾 + 同步歌词 + 列表/随机/单曲循环模式）
  function parseLrc(text) {
    const rows = [];
    for (const line of String(text || "").split(/\r?\n/)) {
      const matches = [...line.matchAll(/\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g)];
      if (!matches.length) continue;
      const body = line.replace(/\[[^\]]+\]/g, "").trim();
      if (!body) continue;
      for (const m of matches) {
        const ms = m[3] ? Number(m[3].padEnd(3, "0")) : 0;
        const sec = Number(m[1]) * 60 + Number(m[2]) + ms / 1000;
        rows.push({ t: sec, text: body });
      }
    }
    rows.sort((a, b) => a.t - b.t);
    return rows;
  }

  const SVG_PLAY = '<svg class="ico" width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><polygon points="7 4 20 12 7 20 7 4"/></svg>';
  const SVG_PAUSE = '<svg class="ico" width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>';
  const SVG_REPEAT = '<svg class="ico" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/></svg>';
  const SVG_SHUFFLE = '<svg class="ico" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5"/><path d="M4 20 21 3"/><path d="M21 16v5h-5"/><path d="M15 15l6 6"/><path d="M4 4l5 5"/></svg>';
  const SVG_REPEAT1 = '<svg class="ico" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/><path d="M12 10v5"/></svg>';

  function initMusicPlayer() {
    const fab = document.getElementById("music-fab");
    if (!fab || !cfg.musicEnabled) return;
    const audio = new Audio();
    audio.preload = "metadata";
    let tracks = [];
    let current = 0;
    let lyrics = [];
    let playMode = teaStore.getItem("alice_mp_mode") || "list"; // list | shuffle | single

    const coverEl = document.getElementById("mp-cover");
    const titleEl = document.getElementById("mp-title");
    const artistEl = document.getElementById("mp-artist");
    const lrcEl = document.getElementById("mp-lrc");
    const playBtn = document.getElementById("mp-play");
    const prevBtn = document.getElementById("mp-prev");
    const nextBtn = document.getElementById("mp-next");
    const modeBtn = document.getElementById("mp-mode");
    const listBtn = document.getElementById("mp-list-btn");
    const listEl = document.getElementById("mp-list");
    const barEl = document.getElementById("mp-bar");
    const fillEl = document.getElementById("mp-fill");
    const toggleBtn = document.getElementById("mp-toggle");

    if (window.innerWidth < 768) fab.classList.add("collapsed");
    if (coverEl) coverEl.onclick = () => { if (fab.classList.contains("collapsed")) fab.classList.remove("collapsed"); };
    if (toggleBtn) toggleBtn.onclick = () => fab.classList.toggle("collapsed");
    if (listBtn && listEl) listBtn.onclick = () => listEl.classList.toggle("open");

    const syncModeUi = () => {
      if (!modeBtn) return;
      if (playMode === "shuffle") {
        modeBtn.innerHTML = SVG_SHUFFLE;
        modeBtn.title = "播放模式：随机播放";
        modeBtn.classList.add("mode-active");
      } else if (playMode === "single") {
        modeBtn.innerHTML = SVG_REPEAT1;
        modeBtn.title = "播放模式：单曲循环";
        modeBtn.classList.add("mode-active");
      } else {
        modeBtn.innerHTML = SVG_REPEAT;
        modeBtn.title = "播放模式：列表循环";
        modeBtn.classList.remove("mode-active");
      }
    };
    syncModeUi();
    if (modeBtn) {
      modeBtn.onclick = () => {
        playMode = playMode === "list" ? "shuffle" : playMode === "shuffle" ? "single" : "list";
        teaStore.setItem("alice_mp_mode", playMode);
        syncModeUi();
      };
    }

    async function loadLyrics(lrcUrl) {
      lyrics = [];
      if (lrcEl) { lrcEl.textContent = ""; lrcEl.classList.remove("has-lrc"); }
      if (!lrcUrl || !/^https?:\/\//i.test(lrcUrl)) return;
      const safeUrl = lrcUrl.replace(/^http:\/\//i, "https://");
      try {
        const r = await fetch(safeUrl);
        if (!r.ok) return;
        const txt = await r.text();
        lyrics = parseLrc(txt);
      } catch {}
    }

    function nextIndex(step = 1) {
      if (!tracks.length) return 0;
      if (playMode === "shuffle" && tracks.length > 1) {
        let r = current;
        while (r === current) r = Math.floor(Math.random() * tracks.length);
        return r;
      }
      return (current + step + tracks.length) % tracks.length;
    }

    function renderTrack(i, autoplay = false) {
      if (!tracks.length) return;
      current = (i + tracks.length) % tracks.length;
      const t = tracks[current];
      titleEl.textContent = t.title || t.name || "未知曲目";
      artistEl.textContent = t.author || t.artist || "爱丽丝的歌单";
      coverEl.src = t.pic || "/assets/avatar.webp";
      audio.src = t.url;
      listEl.querySelectorAll(".music-track").forEach((el, idx) => el.classList.toggle("active", idx === current));
      loadLyrics(t.lrc);
      if (autoplay) audio.play().catch(() => {});
    }

    playBtn.onclick = () => {
      if (!tracks.length) return;
      if (audio.paused) audio.play().catch(() => {});
      else audio.pause();
    };
    prevBtn.onclick = () => renderTrack(nextIndex(-1), true);
    nextBtn.onclick = () => renderTrack(nextIndex(1), true);

    audio.addEventListener("play", () => { playBtn.innerHTML = SVG_PAUSE; coverEl.classList.add("spinning"); });
    audio.addEventListener("pause", () => { playBtn.innerHTML = SVG_PLAY; coverEl.classList.remove("spinning"); });
    audio.addEventListener("ended", () => {
      if (playMode === "single") { audio.currentTime = 0; audio.play().catch(() => {}); }
      else renderTrack(nextIndex(1), true);
    });
    audio.addEventListener("error", () => {
      if (tracks.length > 1 && !audio.paused) renderTrack(nextIndex(1), true);
    });
    audio.addEventListener("timeupdate", () => {
      if (audio.duration) fillEl.style.width = (audio.currentTime / audio.duration) * 100 + "%";
      if (lyrics.length && lrcEl) {
        const curT = audio.currentTime;
        let line = "";
        for (let i = 0; i < lyrics.length; i++) {
          if (lyrics[i].t <= curT) line = lyrics[i].text;
          else break;
        }
        if (line) {
          lrcEl.textContent = "♪ " + line;
          lrcEl.classList.add("has-lrc");
        }
      }
    });
    barEl.onclick = (e) => {
      if (!audio.duration) return;
      const rect = barEl.getBoundingClientRect();
      audio.currentTime = ((e.clientX - rect.left) / rect.width) * audio.duration;
    };

    const server = cfg.musicServer || "netease";
    const pid = cfg.musicPlaylistId || "17889254073";
    const buildUrl = (tpl) =>
      (tpl || "")
        .replace(":server", server)
        .replace(":type", "playlist")
        .replace(":id", pid)
        .replace(":auth", "")
        .replace(":r", String(Date.now()));

    const candidates = [
      buildUrl(cfg.metingApi),
      `https://api.i-meto.com/meting/api?server=${encodeURIComponent(server)}&type=playlist&id=${encodeURIComponent(pid)}`,
      `https://api.injahow.cn/meting/?server=${encodeURIComponent(server)}&type=playlist&id=${encodeURIComponent(pid)}`,
      `https://api.qijieya.cn/meting/?server=${encodeURIComponent(server)}&type=playlist&id=${encodeURIComponent(pid)}`,
    ].filter(Boolean);

    async function fetchWithTimeout(url, ms = 4500) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), ms);
      try {
        const r = await fetch(url, { signal: ctrl.signal });
        if (!r.ok) throw new Error("HTTP " + r.status);
        const data = await r.json();
        if (!Array.isArray(data) || !data.length) throw new Error("empty");
        return data;
      } finally {
        clearTimeout(timer);
      }
    }

    const loadTracks = async () => {
      for (const url of candidates) {
        try {
          const data = await fetchWithTimeout(url, 4500);
          tracks = data;
          listEl.innerHTML = tracks
            .map((t, i) => `<div class="music-track" data-idx="${i}">${i + 1}. ${escapeHtml(t.title || t.name)} - ${escapeHtml(t.author || t.artist)}</div>`)
            .join("");
          listEl.querySelectorAll(".music-track").forEach((el) => {
            el.onclick = () => renderTrack(Number(el.dataset.idx), true);
          });
          renderTrack(0, false);
          return;
        } catch {}
      }
      titleEl.textContent = "歌单暂不可用";
      artistEl.textContent = "刷新重试";
    };
    let requested = false;
    function expand() {
      fab.classList.remove('collapsed');
      if (!requested) { requested = true; loadTracks(); }
    }
    const shortcut = document.getElementById('menu-music');
    if (shortcut) shortcut.onclick = () => {
      document.getElementById('hue-popover')?.classList.remove('open');
      document.getElementById('btn-hue')?.setAttribute('aria-expanded','false');
      expand();
      coverEl.focus({preventScroll:true});
    };
    coverEl.onclick = expand;
    coverEl.onkeydown = event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); expand(); }
    };
  }

  // 10. 沉浸单栏阅读 + 右侧悬浮快捷条
  function initWonderlandAndRail() {
    const zenBtns = [...document.querySelectorAll('#btn-zen,#rail-zen,#menu-zen')];
    const topBtn = document.getElementById("rail-top");
    const cmtBtn = document.getElementById("rail-comments");

    const applyZen = (on) => {
      document.body.classList.toggle("zen-mode", on);
      zenBtns.forEach((b) => {b.classList.toggle("active", on);b.setAttribute("aria-pressed",String(on));});
      teaStore.setItem("alice_zen", on ? "1" : "0");
      window.dispatchEvent(new Event('tea:motion'));
    };
    applyZen(teaStore.getItem("alice_zen") === "1");
    zenBtns.forEach((b) => (b.onclick = () => applyZen(!document.body.classList.contains("zen-mode"))));
    if (topBtn) topBtn.onclick = () => window.scrollTo({ top: 0, behavior: document.documentElement.classList.contains("still") ? "instant" : "smooth" });
    if (cmtBtn) {
      cmtBtn.onclick = () => {
        const el = document.getElementById("comments");
        if (el) el.scrollIntoView({ behavior: document.documentElement.classList.contains("still") ? "instant" : "smooth" });
        else window.scrollTo({ top: document.body.scrollHeight, behavior: document.documentElement.classList.contains("still") ? "instant" : "smooth" });
      };
    }

  }

  initThemeControls();
  initSearch();
  initGalleryLightboxControls();
  bindPageInteractions();
  initMusicPlayer();
  initWonderlandAndRail();
})();

(function () {
  var VIEW_KEY = "alice_post_view";
  var ICON_GRID = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>';
  var ICON_LIST = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>';

  function getSavedView() {
    try {
      return teaStore.getItem(VIEW_KEY) === "list" ? "list" : "grid";
    } catch (e) {
      return "grid";
    }
  }

  function applyPostView(mode) {
    var m = mode === "list" ? "list" : "grid";
    var wrap = document.getElementById("post-list-wrap");
    if (wrap) {
      wrap.classList.remove("view-grid", "view-list");
      wrap.classList.add(m === "list" ? "view-list" : "view-grid");
    }
    for (const btn of document.querySelectorAll('#btn-view,#menu-view')) {
      const icon = btn.querySelector('span') || btn;
      icon.innerHTML = m === "list" ? ICON_LIST : ICON_GRID;
      btn.setAttribute('aria-pressed',String(m==='list'));
      btn.title = m === "list" ? "文章视图：当前经典列表（点击切换卡片）" : "文章视图：当前卡片网格（点击切换列表）";
    }
  }

  function initViewSwitcher() {
    applyPostView(getSavedView());
    for (const btn of document.querySelectorAll('#btn-view,#menu-view')) {
      if (btn.dataset.boundView) continue;
      btn.dataset.boundView = "1";
      btn.addEventListener("click", function () {
        var next = getSavedView() === "list" ? "grid" : "list";
        try {
          teaStore.setItem(VIEW_KEY, next);
        } catch (e) {}
        applyPostView(next);
      });
    }
  }

  window.addEventListener('tea:page', initViewSwitcher);
  initViewSwitcher();
})();
/* ==================== 评论区实时拉取（穿透边缘缓存，手机/电脑秒同步） ==================== */
(function () {
  function escHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
  function avatarHue(name) {
    var h = 0;
    for (var i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
    return h;
  }
  let liveRequest;
  function refreshLiveComments() {
    liveRequest?.abort();
    const controller = liveRequest = new AbortController();
    var form = document.getElementById("comment-form");
    var listEl = document.getElementById("comment-list");
    if (!form || !listEl) return;
    var slug = form.getAttribute("data-slug");
    if (!slug) return;
    fetch("/api/public/posts/" + encodeURIComponent(slug) + "/comments", { cache: "no-store", signal:controller.signal })
      .then(function (r) { if(!r.ok)throw new Error();return r.json(); })
      .then(function (data) {
        if (!data || !Array.isArray(data.comments)) return;
        if (!form.isConnected || controller.signal.aborted) return;
        document.getElementById("retry-comments")?.remove();
        const likes = document.querySelector('.like-count');
        const views = document.getElementById('live-views');
        if (views && data.views != null) views.textContent = String(Math.max(data.views, Number(views.textContent)));
        if (likes && data.likes != null) likes.textContent = String(Math.max(data.likes, Number(likes.textContent)));
        var comments = data.comments;
        var titleEl = document.querySelector("#comments .card-title");
        if (titleEl) titleEl.textContent = "茶会留言 (" + comments.length + ")";
        if (!comments.length) {
          listEl.innerHTML = '<div style="color:var(--text-muted);font-size:.88rem;text-align:center;padding:16px">还没有人留言，来做第一个喝茶的客人吧～</div>';
          return;
        }
        var roots = comments.filter(function (c) { return !c.parent_id; });
        var childrenMap = {};
        comments.forEach(function (c) {
          if (c.parent_id) {
            if (!childrenMap[c.parent_id]) childrenMap[c.parent_id] = [];
            childrenMap[c.parent_id].push(c);
          }
        });
        function renderItem(c, isReply) {
          var replies = childrenMap[c.id] || [];
          var name = c.author_name || "客";
          var initial = name.trim().slice(0, 1).toUpperCase();
          var avatar = c.is_admin
            ? '<img class="comment-avatar comment-avatar-alice" src="' + escHtml(c.author_avatar || "/assets/avatar.webp") + '" alt="爱丽丝" />'
            : '<div class="comment-avatar" style="--ah:' + avatarHue(name) + '">' + escHtml(initial) + "</div>";
          var rawT = String(c.created_at || "").trim();
          var isoT = rawT.indexOf("T") >= 0 ? rawT : rawT.replace(" ", "T");
          var msT = Date.parse(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(isoT) ? isoT : isoT + "Z");
          var t = isNaN(msT) ? rawT.slice(0, 16).replace("T", " ") : new Date(msT + 8 * 3600 * 1000).toISOString().slice(0, 16).replace("T", " ");
          return (
            '<div class="comment-item' + (isReply ? " is-reply" : "") + '" id="comment-' + c.id + '">' +
            '<div class="comment-layout">' + avatar +
            '<div class="comment-main">' +
            '<div class="comment-head">' +
            '<span class="comment-author">' + escHtml(name) + "</span>" +
            (c.is_admin ? '<span class="alice-badge">爱丽丝</span>' : "") +
            '<span class="comment-time">' + escHtml(t) + "</span>" +
            '<button type="button" class="comment-reply-btn" data-id="' + c.id + '" data-author="' + escHtml(name) + '">回复</button>' +
            "</div>" +
            '<div class="comment-body">' + escHtml(c.content) + "</div>" +
            "</div></div>" +
            replies.map(function (r) { return renderItem(r, true); }).join("") +
            "</div>"
          );
        }
        listEl.innerHTML = roots.map(function (c) { return renderItem(c, false); }).join("");
        listEl.querySelectorAll(".comment-reply-btn").forEach(function (btn) {
          btn.addEventListener("click", function () {
            var pidInput = form.querySelector('input[name="parent_id"]');
            var hint = document.getElementById("reply-hint");
            if (pidInput) pidInput.value = btn.getAttribute("data-id") || "";
            if (hint) {
              hint.style.display = "flex";
              var sp = hint.querySelector("span");
              if (sp) sp.textContent = "正在回复 @" + (btn.getAttribute("data-author") || "");
            }
            var ta = form.querySelector("textarea");
            if (ta) ta.focus();
          });
        });
      })
      .catch(function () {
        if(!form.isConnected || controller.signal.aborted)return;
        let retry=document.getElementById('retry-comments');
        if(!retry){retry=document.createElement('button');retry.id='retry-comments';retry.type='button';retry.className='btn';listEl.before(retry);}
        retry.textContent='留言更新失败，点击重试';retry.onclick=refreshLiveComments;
      });
  }
  window.addEventListener('tea:comments', refreshLiveComments);
  window.addEventListener('tea:page', refreshLiveComments);
  refreshLiveComments();
})();
