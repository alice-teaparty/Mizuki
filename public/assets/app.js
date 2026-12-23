(() => {
  const cfg = window.__ALICE_CFG__ || {};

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
  const savedHue = localStorage.getItem("alice_hue");
  if (savedHue) document.documentElement.style.setProperty("--hue", savedHue);
  const savedDark = localStorage.getItem("alice_dark");
  if (savedDark === "1" || (savedDark === null && matchMedia("(prefers-color-scheme: dark)").matches)) {
    document.documentElement.classList.add("dark");
  }

  function initThemeControls() {
    const darkBtn = document.getElementById("btn-dark");
    const hueBtn = document.getElementById("btn-hue");
    const huePop = document.getElementById("hue-popover");
    const hueSlider = document.getElementById("hue-slider");
    const hueVal = document.getElementById("hue-val");
    const menuBtn = document.getElementById("btn-menu");
    const navLinks = document.getElementById("nav-links");

    if (darkBtn) {
      darkBtn.onclick = () => {
        const isDark = document.documentElement.classList.toggle("dark");
        localStorage.setItem("alice_dark", isDark ? "1" : "0");
      };
    }
    if (hueBtn && huePop) {
      hueBtn.onclick = (e) => {
        e.stopPropagation();
        huePop.classList.toggle("open");
      };
      document.addEventListener("click", (e) => {
        if (!huePop.contains(e.target) && !hueBtn.contains(e.target)) huePop.classList.remove("open");
      });
    }
    const setHue = (v) => {
      document.documentElement.style.setProperty("--hue", String(v));
      localStorage.setItem("alice_hue", String(v));
      if (hueSlider) hueSlider.value = String(v);
      if (hueVal) hueVal.textContent = String(v) + "°";
    };
    if (hueSlider) {
      const cur = savedHue || cfg.themeHue || 265;
      hueSlider.value = String(cur);
      if (hueVal) hueVal.textContent = String(cur) + "°";
      hueSlider.oninput = () => setHue(hueSlider.value);
    }
    document.querySelectorAll(".hue-dot").forEach((dot) => {
      dot.onclick = () => setHue(dot.dataset.hue);
    });
    if (menuBtn && navLinks) {
      menuBtn.onclick = () => navLinks.classList.toggle("mobile-open");
    }
  }

  // 2. Hero 轮播 + 打字机（支持 PJAX 切换副标题时平滑重启动画）
  let heroTimer = null;
  let typeTimer = null;

  function startTypewriter(lines) {
    clearTimeout(typeTimer);
    const heroEl = document.getElementById("pjax-hero");
    if (heroEl && heroEl.getAttribute("data-home-fx") === "1") return;
    const subEl = document.getElementById("hero-subtitle");
    if (!subEl || !Array.isArray(lines) || !lines.length) return;
    if (lines.length === 1) {
      subEl.textContent = lines[0];
      return;
    }
    let li = 0, ci = 0, del = false;
    const tick = () => {
      const text = lines[li] || "";
      if (!del) {
        ci++;
        subEl.textContent = text.slice(0, ci);
        if (ci >= text.length) {
          del = true;
          typeTimer = setTimeout(tick, 2200);
          return;
        }
        typeTimer = setTimeout(tick, 85);
      } else {
        ci--;
        subEl.textContent = text.slice(0, ci);
        if (ci <= 0) {
          del = false;
          li = (li + 1) % lines.length;
          typeTimer = setTimeout(tick, 400);
          return;
        }
        typeTimer = setTimeout(tick, 42);
      }
    };
    tick();
  }

  function initHero() {
    clearInterval(heroTimer);
    const slides = document.querySelectorAll(".hero-slide");
    if (window.innerWidth <= 768 && Array.isArray(cfg.mobileBanners) && cfg.mobileBanners.length) {
      slides.forEach((el, idx) => {
        const mUrl = cfg.mobileBanners[idx % cfg.mobileBanners.length];
        if (mUrl) el.style.backgroundImage = `url('${mUrl}')`;
      });
    }
    if (slides.length > 1) {
      let idx = 0;
      heroTimer = setInterval(() => {
        slides[idx]?.classList.remove("active");
        idx = (idx + 1) % slides.length;
        slides[idx]?.classList.add("active");
      }, 4800);
    }
    startTypewriter(cfg.subtitles || []);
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

    const open = () => { modal.classList.add("open"); setTimeout(() => input.focus(), 50); };
    const close = () => modal.classList.remove("open");
    openBtn.onclick = open;
    modal.onclick = (e) => { if (e.target === modal) close(); };
    document.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); open(); }
      if (e.key === "Escape") close();
    });

    let debounce = null;
    input.oninput = () => {
      clearTimeout(debounce);
      const q = input.value.trim();
      if (!q) {
        resBox.innerHTML = '<div style="color:var(--text-muted);font-size:.86rem;padding:8px">输入关键词搜索全站文章…</div>';
        return;
      }
      debounce = setTimeout(async () => {
        resBox.innerHTML = '<div style="color:var(--text-muted);font-size:.86rem;padding:8px">搜索中…</div>';
        try {
          const r = await fetch(`/api/public/search?q=${encodeURIComponent(q)}`);
          const d = await r.json();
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

    const showAt = (idx) => {
      if (!galleryItems.length) return;
      galleryIdx = (idx + galleryItems.length) % galleryItems.length;
      const item = galleryItems[galleryIdx];
      lbImg.src = item.src;
      if (lbCap) lbCap.textContent = item.caption || "";
      if (lbCnt) lbCnt.textContent = galleryItems.length > 1 ? `${galleryIdx + 1} / ${galleryItems.length}` : "";
      const multi = galleryItems.length > 1;
      prevBtn?.classList.toggle("hidden", !multi);
      nextBtn?.classList.toggle("hidden", !multi);
      lb.classList.add("open");
    };
    window.__openGalleryAt = showAt;

    const close = () => lb.classList.remove("open");
    closeBtn && (closeBtn.onclick = close);
    prevBtn && (prevBtn.onclick = (e) => { e.stopPropagation(); showAt(galleryIdx - 1); });
    nextBtn && (nextBtn.onclick = (e) => { e.stopPropagation(); showAt(galleryIdx + 1); });
    lb.onclick = (e) => { if (e.target === lb) close(); };
    document.addEventListener("keydown", (e) => {
      if (!lb.classList.contains("open")) return;
      if (e.key === "Escape") close();
      else if (e.key === "ArrowLeft") showAt(galleryIdx - 1);
      else if (e.key === "ArrowRight") showAt(galleryIdx + 1);
    });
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
        await navigator.clipboard.writeText(code);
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
      img.onclick = () => window.__openGalleryAt?.(idx);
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
      if (localStorage.getItem("liked_" + slug)) likeBtn.classList.add("btn-primary");
      likeBtn.onclick = async () => {
        if (localStorage.getItem("liked_" + slug)) return;
        const r = await fetch(`/api/public/posts/${encodeURIComponent(slug)}/like`, { method: "POST" });
        if (r.ok) {
          const d = await r.json();
          localStorage.setItem("liked_" + slug, "1");
          const cnt = likeBtn.querySelector(".like-count");
          if (cnt) cnt.textContent = String(d.likes);
          likeBtn.classList.add("btn-primary");
        }
      };
    }

    // 分享复制链接
    const shareBtn = document.getElementById("btn-share");
    if (shareBtn) {
      shareBtn.onclick = async () => {
        await navigator.clipboard.writeText(window.location.href);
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
      if (nameInput && !nameInput.value) nameInput.value = localStorage.getItem("alice_cmt_name") || "";
      if (emailInput && !emailInput.value) emailInput.value = localStorage.getItem("alice_cmt_email") || "";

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
        if (aName) localStorage.setItem("alice_cmt_name", aName);
        if (aEmail) localStorage.setItem("alice_cmt_email", aEmail);
        const submitBtn = cForm.querySelector('button[type="submit"]');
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
            alert(d.error || "评论提交失败");
          } else {
            await navigatePjax(window.location.href, false);
          }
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

  async function navigatePjax(url, push = true) {
    setPjaxBar(68, true);
    try {
      const resp = await fetch(url, { headers: { "X-PJAX": "1" } });
      if (!resp.ok) { window.location.href = url; return; }
      const finalUrl = resp.url || url;
      const html = await resp.text();
      const doc = new DOMParser().parseFromString(html, "text/html");
      const newMain = doc.getElementById("pjax-main");
      const curMain = document.getElementById("pjax-main");
      if (!newMain || !curMain) { window.location.href = finalUrl; return; }

      // 1) 主内容替换 + 轻柔入场动画
      curMain.classList.remove("pjax-enter");
      curMain.innerHTML = newMain.innerHTML;
      void curMain.offsetWidth;
      curMain.classList.add("pjax-enter");

      // 2) 同步侧边栏扩展区（文章目录 TOC）
      const newExtra = doc.getElementById("pjax-sidebar-extra");
      const curExtra = document.getElementById("pjax-sidebar-extra");
      if (newExtra && curExtra) curExtra.innerHTML = newExtra.innerHTML;

      // 3) 同步 Hero 高度、标题与打字机副标题
      const newHero = doc.getElementById("pjax-hero");
      const curHero = document.getElementById("pjax-hero");
      if (newHero && curHero) {
        curHero.classList.toggle("hero-compact", newHero.dataset.compact === "1");
        const titleEl = document.getElementById("hero-title");
        if (titleEl) titleEl.textContent = newHero.dataset.title || "";
        try {
          const subs = JSON.parse(newHero.dataset.subtitles || "[]");
          startTypewriter(subs);
        } catch {}
      }

      document.title = doc.title;
      if (push) history.pushState({}, "", finalUrl);
      window.scrollTo({ top: 0, behavior: "instant" });
      const rbar = document.getElementById("read-progress");
      if (rbar) rbar.style.width = "0%";

      const pathname = new URL(finalUrl).pathname;
      document.querySelectorAll(".nav-link").forEach((a) => {
        const href = a.getAttribute("href") || "";
        a.classList.toggle("active", href === pathname || (href === "/" && pathname.startsWith("/page/")));
      });
      document.getElementById("nav-links")?.classList.remove("mobile-open");
      bindPageInteractions();
    } catch {
      window.location.href = url;
    } finally {
      setPjaxBar(100, true);
      setTimeout(() => setPjaxBar(0, false), 220);
    }
  }

  document.addEventListener("click", (e) => {
    const a = e.target.closest("a");
    if (!a) return;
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
  window.addEventListener("popstate", () => navigatePjax(window.location.href, false));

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
    let playMode = localStorage.getItem("alice_mp_mode") || "list"; // list | shuffle | single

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
        localStorage.setItem("alice_mp_mode", playMode);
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

    (async () => {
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
    })();
  }

  // 10. 爱丽丝仙境茶会星芒 & 扑克微粒特效 + 沉浸单栏阅读 + 右侧悬浮快捷条
  function initWonderlandAndRail() {
    const canvas = document.getElementById("wonderland-canvas");
    const fxBtns = [document.getElementById("btn-fx"), document.getElementById("rail-fx")].filter(Boolean);
    const zenBtns = [document.getElementById("btn-zen"), document.getElementById("rail-zen")].filter(Boolean);
    const topBtn = document.getElementById("rail-top");
    const cmtBtn = document.getElementById("rail-comments");

    const applyZen = (on) => {
      document.body.classList.toggle("zen-mode", on);
      zenBtns.forEach((b) => b.classList.toggle("active", on));
      localStorage.setItem("alice_zen", on ? "1" : "0");
    };
    if (localStorage.getItem("alice_zen") === "1") applyZen(true);
    zenBtns.forEach((b) => (b.onclick = () => applyZen(!document.body.classList.contains("zen-mode"))));
    if (topBtn) topBtn.onclick = () => window.scrollTo({ top: 0, behavior: "smooth" });
    if (cmtBtn) {
      cmtBtn.onclick = () => {
        const el = document.getElementById("comments");
        if (el) el.scrollIntoView({ behavior: "smooth" });
        else window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
      };
    }

    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    let rafId = null;
    let enabled = localStorage.getItem("alice_fx") !== "0";
    let particles = [];

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);

    const SUITS = ["♥", "♦", "♠", "♣"];
    const makeParticle = (randomY = false) => {
      const roll = Math.random();
      const kind = roll < 0.56 ? "star" : roll < 0.82 ? "suit" : "dot";
      return {
        kind,
        suit: SUITS[Math.floor(Math.random() * SUITS.length)],
        x: Math.random() * canvas.width,
        y: randomY ? Math.random() * canvas.height : canvas.height + 18,
        r: kind === "star" ? 4.5 + Math.random() * 4.5 : kind === "suit" ? 9 + Math.random() * 5 : 2 + Math.random() * 2.5,
        vx: (Math.random() - 0.5) * 0.35,
        vy: -(0.28 + Math.random() * 0.45),
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.015,
        phase: Math.random() * Math.PI * 2,
        twinkle: 0.02 + Math.random() * 0.025,
        isGold: Math.random() < 0.48,
      };
    };

    const drawFourStar = (r) => {
      const inner = r * 0.3;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI) / 4;
        const dist = i % 2 === 0 ? r : inner;
        const px = Math.cos(ang) * dist;
        const py = Math.sin(ang) * dist;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    };

    const getPalette = () => {
      const hue = Number(getComputedStyle(document.documentElement).getPropertyValue("--hue")) || 265;
      const dark = document.documentElement.classList.contains("dark");
      return {
        primary: dark ? `hsla(${hue}, 82%, 78%, 1)` : `hsla(${hue}, 68%, 62%, 1)`,
        gold: dark ? "hsla(44, 92%, 76%, 1)" : "hsla(38, 86%, 56%, 1)",
        rose: dark ? "hsla(342, 85%, 76%, 1)" : "hsla(342, 74%, 64%, 1)",
      };
    };

    const drawParticle = (p, pal) => {
      const pulse = 0.3 + 0.42 * (0.5 + 0.5 * Math.sin(p.phase));
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = p.kind === "suit" ? pulse * 0.52 : pulse * 0.78;
      if (p.kind === "star") {
        ctx.fillStyle = p.isGold ? pal.gold : pal.primary;
        drawFourStar(p.r);
      } else if (p.kind === "suit") {
        ctx.fillStyle = p.suit === "♥" || p.suit === "♦" ? pal.rose : pal.primary;
        ctx.font = `${Math.round(p.r)}px serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(p.suit, 0, 0);
      } else {
        ctx.fillStyle = p.isGold ? pal.gold : pal.primary;
        ctx.beginPath();
        ctx.arc(0, 0, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const pal = getPalette();
      for (const p of particles) {
        p.phase += p.twinkle;
        p.x += p.vx + Math.sin(p.phase * 0.7) * 0.25;
        p.y += p.vy;
        p.rot += p.vrot;
        if (p.y < -24 || p.x < -30 || p.x > canvas.width + 30) {
          Object.assign(p, makeParticle(false));
        }
        drawParticle(p, pal);
      }
      rafId = requestAnimationFrame(tick);
    };

    const syncFx = () => {
      fxBtns.forEach((b) => b.classList.toggle("active", enabled));
      if (enabled) {
        canvas.style.display = "block";
        if (!particles.length) {
          const count = window.innerWidth < 768 ? 14 : 24;
          particles = Array.from({ length: count }, () => makeParticle(true));
        }
        if (!rafId) tick();
      } else {
        if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        canvas.style.display = "none";
      }
    };

    fxBtns.forEach((b) => {
      b.onclick = () => {
        enabled = !enabled;
        localStorage.setItem("alice_fx", enabled ? "1" : "0");
        syncFx();
      };
    });
    syncFx();
  }

  initThemeControls();
  initHero();
  initSearch();
  initGalleryLightboxControls();
  bindPageInteractions();
  initMusicPlayer();
  initWonderlandAndRail();
})();

/* ==================== 右上角视图切换（默认卡片网格 / 经典列表）& 首页故障打字机特效 ==================== */
(function () {
  var VIEW_KEY = "alice_post_view";
  var ICON_GRID = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>';
  var ICON_LIST = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>';

  function getSavedView() {
    try {
      return localStorage.getItem(VIEW_KEY) === "list" ? "list" : "grid";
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
    var btn = document.getElementById("btn-view");
    if (btn) {
      btn.innerHTML = m === "list" ? ICON_LIST : ICON_GRID;
      btn.title = m === "list" ? "文章视图：当前经典列表（点击切换卡片）" : "文章视图：当前卡片网格（点击切换列表）";
    }
  }

  function initViewSwitcher() {
    applyPostView(getSavedView());
    var btn = document.getElementById("btn-view");
    if (btn && !btn.dataset.boundView) {
      btn.dataset.boundView = "1";
      btn.addEventListener("click", function () {
        var next = getSavedView() === "list" ? "grid" : "list";
        try {
          localStorage.setItem(VIEW_KEY, next);
        } catch (e) {}
        applyPostView(next);
      });
    }
  }

  var fxTimers = [];
  var GLYPHS = "!<>-_\\/[]{}—=+*^?#01@$%&";

  function clearFxTimers() {
    while (fxTimers.length) {
      clearTimeout(fxTimers.pop());
    }
  }

  function typeScramble(el, targetText, opts, onDone) {
    if (!el) return;
    var text = String(targetText || "");
    var speed = (opts && opts.speed) || 52;
    var idx = 0;
    el.classList.add("is-typing");
    el.classList.add("is-glitching");
    el.setAttribute("data-text", text);

    function step() {
      if (!document.body.contains(el)) return;
      idx++;
      var locked = text.slice(0, idx);
      var tail = "";
      var remain = Math.min(2, text.length - idx);
      for (var k = 0; k < remain; k++) {
        tail += GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
      }
      var curStr = locked + tail;
      el.textContent = curStr;
      el.setAttribute("data-text", curStr);
      if (idx < text.length) {
        fxTimers.push(setTimeout(step, speed));
      } else {
        el.textContent = text;
        el.setAttribute("data-text", text);
        fxTimers.push(
          setTimeout(function () {
            el.classList.remove("is-glitching");
            if (opts && opts.keepCaret === false) el.classList.remove("is-typing");
            if (onDone) onDone();
          }, 260)
        );
      }
    }
    el.textContent = "";
    fxTimers.push(setTimeout(step, 40));
  }

  function pulseGlitch(el, text) {
    if (!el || !text) return;
    var frame = 0;
    var total = 10;
    el.classList.add("is-glitching");
    function tick() {
      if (!document.body.contains(el)) return;
      var out = "";
      var progress = frame / total;
      for (var i = 0; i < text.length; i++) {
        var ch = text[i];
        if (ch === " " || i < Math.floor(progress * text.length)) out += ch;
        else out += GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
      }
      el.textContent = out;
      el.setAttribute("data-text", out);
      frame++;
      if (frame <= total) {
        fxTimers.push(setTimeout(tick, 58));
      } else {
        el.textContent = text;
        el.setAttribute("data-text", text);
        el.classList.remove("is-glitching");
      }
    }
    tick();
  }

  function initHeroGlitchFx() {
    clearFxTimers();
    var hero = document.getElementById("pjax-hero");
    var titleEl = document.getElementById("hero-title");
    var subEl = document.getElementById("hero-subtitle");
    if (!hero || !titleEl) return;
    var hideText = hero.getAttribute("data-hide-text") === "1";
    var contentEl = hero.querySelector(".hero-content");
    if (contentEl) contentEl.style.display = hideText ? "none" : "";
    var isHomeFx = hero.getAttribute("data-home-fx") === "1";
    titleEl.classList.toggle("hero-title-fx", isHomeFx);
    if (subEl) subEl.classList.toggle("hero-subtitle-fx", isHomeFx);
    if (!isHomeFx) return;

    var finalTitle = titleEl.getAttribute("data-text") || hero.getAttribute("data-title") || titleEl.textContent || "";
    titleEl.classList.remove("is-glitching", "is-typing");
    titleEl.innerHTML = "";
    for (var ti = 0; ti < finalTitle.length; ti++) {
      var ch = finalTitle[ti];
      var sp = document.createElement("span");
      if (ch === " ") {
        sp.className = "ht-space";
        sp.innerHTML = "&nbsp;";
      } else {
        sp.className = "ht-char";
        sp.textContent = ch;
        sp.style.setProperty("--d", ti * 48 + "ms");
      }
      titleEl.appendChild(sp);
    }

    if (!subEl) return;
    var subs = [];
    try {
      subs = JSON.parse(hero.getAttribute("data-subtitles") || "[]");
    } catch (e) {}
    if (!Array.isArray(subs) || !subs.length) {
      subs = [subEl.textContent || ""];
    }

    var subIdx = 0;
    function renderSub(str) {
      var curSub = document.getElementById("hero-subtitle");
      if (!curSub || !curSub.classList.contains("hero-subtitle-fx")) return false;
      curSub.textContent = str;
      var caret = document.createElement("span");
      caret.className = "hero-caret";
      caret.textContent = "✦";
      curSub.appendChild(caret);
      return true;
    }

    function playNextSub() {
      var line = String(subs[subIdx % subs.length] || "");
      subIdx++;
      var ci = 0;
      function typeStep() {
        ci++;
        if (!renderSub(line.slice(0, ci))) return;
        if (ci < line.length) {
          fxTimers.push(setTimeout(typeStep, 72));
        } else {
          if (subs.length <= 1) return;
          fxTimers.push(setTimeout(eraseStep, 5200));
        }
      }
      function eraseStep() {
        ci--;
        if (!renderSub(line.slice(0, Math.max(0, ci)))) return;
        if (ci > 0) {
          fxTimers.push(setTimeout(eraseStep, 32));
        } else {
          fxTimers.push(setTimeout(playNextSub, 380));
        }
      }
      fxTimers.push(setTimeout(typeStep, 180));
    }

    fxTimers.push(setTimeout(playNextSub, 320));
  }

  document.addEventListener("DOMContentLoaded", function () {
    initViewSwitcher();
    initHeroGlitchFx();
  });

  var mo = new MutationObserver(function () {
    initViewSwitcher();
    document.body.classList.toggle("is-article-page", location.pathname.indexOf("/posts/") === 0);
  });
  document.addEventListener("DOMContentLoaded", function () {
    document.body.classList.toggle("is-article-page", location.pathname.indexOf("/posts/") === 0);
    var main = document.getElementById("pjax-main");
    if (main) mo.observe(main, { childList: true });
    var hero = document.getElementById("pjax-hero");
    if (hero) {
      new MutationObserver(function () {
        initHeroGlitchFx();
      }).observe(hero, { attributes: true, attributeFilter: ["data-hide-text", "data-home-fx", "data-title"] });
    }
  });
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
  function refreshLiveComments() {
    var form = document.getElementById("comment-form");
    var listEl = document.getElementById("comment-list");
    if (!form || !listEl) return;
    var slug = form.getAttribute("data-slug");
    if (!slug) return;
    fetch("/api/public/posts/" + encodeURIComponent(slug) + "/comments", { cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        if (!data || !Array.isArray(data.comments)) return;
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
            (c.is_admin ? '<span class="alice-badge">爱丽丝本尊 🎀</span>' : "") +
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
      .catch(function () {});
  }
  document.addEventListener("DOMContentLoaded", function () {
    refreshLiveComments();
    var main = document.getElementById("pjax-main");
    if (main) {
      new MutationObserver(function () {
        refreshLiveComments();
      }).observe(main, { childList: true });
    }
  });
})();
