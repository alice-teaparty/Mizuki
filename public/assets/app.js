(() => {
  const cfg = window.__ALICE_CFG__ || {};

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
        if (!huePop.contains(e.target) && e.target !== hueBtn) huePop.classList.remove("open");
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

  // 2. Hero 轮播 + 打字机
  let heroTimer = null;
  let typeTimer = null;
  function initHero() {
    clearInterval(heroTimer);
    clearTimeout(typeTimer);
    const slides = document.querySelectorAll(".hero-slide");
    if (slides.length > 1) {
      let idx = 0;
      heroTimer = setInterval(() => {
        slides[idx]?.classList.remove("active");
        idx = (idx + 1) % slides.length;
        slides[idx]?.classList.add("active");
      }, 4500);
    }
    const subEl = document.getElementById("hero-subtitle");
    const lines = cfg.subtitles || [];
    if (subEl && lines.length) {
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
          typeTimer = setTimeout(tick, 90);
        } else {
          ci--;
          subEl.textContent = text.slice(0, ci);
          if (ci <= 0) {
            del = false;
            li = (li + 1) % lines.length;
            typeTimer = setTimeout(tick, 400);
            return;
          }
          typeTimer = setTimeout(tick, 45);
        }
      };
      tick();
    }
  }

  // 3. 阅读进度条
  window.addEventListener("scroll", () => {
    const bar = document.getElementById("read-progress");
    if (!bar) return;
    const h = document.documentElement.scrollHeight - window.innerHeight;
    bar.style.width = h > 0 ? Math.min(100, (window.scrollY / h) * 100) + "%" : "0%";
  }, { passive: true });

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
      if (!q) { resBox.innerHTML = '<div style="color:var(--text-muted);font-size:.86rem;padding:8px">输入关键词搜索全站文章…</div>'; return; }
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

  function escapeHtml(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  // 5. 页面动态交互绑定（支持 PJAX 切换后重新绑定）
  function bindPageInteractions() {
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

    // 图片灯箱
    const lb = document.getElementById("lightbox");
    const lbImg = document.getElementById("lightbox-img");
    if (lb && lbImg) {
      document.querySelectorAll("[data-lightbox]").forEach((img) => {
        img.onclick = () => { lbImg.src = img.src; lb.classList.add("open"); };
      });
      lb.onclick = () => lb.classList.remove("open");
    }

    // 点赞
    const likeBtn = document.getElementById("btn-like");
    if (likeBtn) {
      const slug = likeBtn.dataset.slug;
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
        const old = shareBtn.textContent;
        shareBtn.textContent = "链接已复制 ✓";
        setTimeout(() => (shareBtn.textContent = old), 1500);
      };
    }

    // 评论提交与回复
    const cForm = document.getElementById("comment-form");
    if (cForm) {
      const parentInput = cForm.querySelector('input[name="parent_id"]');
      const replyHint = document.getElementById("reply-hint");
      document.querySelectorAll(".comment-reply-btn").forEach((btn) => {
        btn.onclick = () => {
          if (parentInput) parentInput.value = btn.dataset.id || "";
          if (replyHint) {
            replyHint.style.display = "flex";
            replyHint.querySelector("span").textContent = `正在回复 @${btn.dataset.author}`;
          }
          cForm.querySelector("textarea")?.focus();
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
        const submitBtn = cForm.querySelector('button[type="submit"]');
        if (submitBtn) submitBtn.disabled = true;
        try {
          const r = await fetch(`/api/public/posts/${encodeURIComponent(cForm.dataset.slug)}/comments`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              author_name: fd.get("author_name"),
              author_email: fd.get("author_email"),
              content: fd.get("content"),
              parent_id: fd.get("parent_id") ? Number(fd.get("parent_id")) : null,
            }),
          });
          const d = await r.json();
          if (!r.ok) {
            alert(d.error || "评论提交失败");
          } else {
            // 无刷新重载当前页评论区
            await navigatePjax(window.location.href, false);
          }
        } finally {
          if (submitBtn) submitBtn.disabled = false;
        }
      };
    }
  }

  // 6. 轻量 PJAX（切页不断音乐！）
  async function navigatePjax(url, push = true) {
    try {
      const resp = await fetch(url, { headers: { "X-PJAX": "1" } });
      if (!resp.ok) { window.location.href = url; return; }
      const html = await resp.text();
      const doc = new DOMParser().parseFromString(html, "text/html");
      const newMain = doc.getElementById("pjax-main");
      const curMain = document.getElementById("pjax-main");
      if (!newMain || !curMain) { window.location.href = url; return; }
      curMain.innerHTML = newMain.innerHTML;
      document.title = doc.title;
      if (push) history.pushState({}, "", url);
      window.scrollTo({ top: 0, behavior: "instant" });
      document.getElementById("nav-links")?.classList.remove("mobile-open");
      bindPageInteractions();
    } catch {
      window.location.href = url;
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

  // 7. 持久化音乐播放器（优先自建 mapi.aliceteaparty.top，超时/522 自动平滑切换备用 Meting 源）
  function initMusicPlayer() {
    const fab = document.getElementById("music-fab");
    if (!fab || !cfg.musicEnabled) return;
    const audio = new Audio();
    // 不强设 crossOrigin="anonymous"，避免部分音频 CDN 未带 CORS 头导致无法播放
    audio.preload = "metadata";
    let tracks = [];
    let current = 0;

    const coverEl = document.getElementById("mp-cover");
    const titleEl = document.getElementById("mp-title");
    const artistEl = document.getElementById("mp-artist");
    const playBtn = document.getElementById("mp-play");
    const prevBtn = document.getElementById("mp-prev");
    const nextBtn = document.getElementById("mp-next");
    const listBtn = document.getElementById("mp-list-btn");
    const listEl = document.getElementById("mp-list");
    const barEl = document.getElementById("mp-bar");
    const fillEl = document.getElementById("mp-fill");
    const toggleBtn = document.getElementById("mp-toggle");

    // 移动端默认折叠为小圆形图标
    if (window.innerWidth < 768) fab.classList.add("collapsed");
    if (coverEl) coverEl.onclick = () => { if (fab.classList.contains("collapsed")) fab.classList.remove("collapsed"); };
    if (toggleBtn) toggleBtn.onclick = () => fab.classList.toggle("collapsed");
    if (listBtn && listEl) listBtn.onclick = () => listEl.classList.toggle("open");

    function renderTrack(i, autoplay = false) {
      if (!tracks.length) return;
      current = (i + tracks.length) % tracks.length;
      const t = tracks[current];
      titleEl.textContent = t.title || t.name || "未知曲目";
      artistEl.textContent = t.author || t.artist || "爱丽丝的歌单";
      coverEl.src = t.pic || "/assets/avatar.webp";
      audio.src = t.url;
      listEl.querySelectorAll(".music-track").forEach((el, idx) => el.classList.toggle("active", idx === current));
      if (autoplay) audio.play().catch(() => {});
    }

    playBtn.onclick = () => {
      if (!tracks.length) return;
      if (audio.paused) audio.play().catch(() => {});
      else audio.pause();
    };
    prevBtn.onclick = () => renderTrack(current - 1, true);
    nextBtn.onclick = () => renderTrack(current + 1, true);

    audio.addEventListener("play", () => { playBtn.textContent = "⏸"; coverEl.classList.add("spinning"); });
    audio.addEventListener("pause", () => { playBtn.textContent = "▶"; coverEl.classList.remove("spinning"); });
    audio.addEventListener("ended", () => renderTrack(current + 1, true));
    audio.addEventListener("error", () => {
      // 单曲加载失败时自动跳下一首（避免死循环仅尝试一次）
      if (tracks.length > 1 && !audio.paused) renderTrack(current + 1, true);
    });
    audio.addEventListener("timeupdate", () => {
      if (audio.duration) fillEl.style.width = (audio.currentTime / audio.duration) * 100 + "%";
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
        } catch {
          // 当前源超时或 522，继续尝试下一个备用 Meting 源
        }
      }
      titleEl.textContent = "歌单暂不可用";
      artistEl.textContent = "点击刷新重试";
    })();
  }

  initThemeControls();
  initHero();
  initSearch();
  bindPageInteractions();
  initMusicPlayer();
})();
