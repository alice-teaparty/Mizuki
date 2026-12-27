// Night reading has its own clock. The glyphs are decorative, not a replacement
// for the original nodes, which continue to own layout, search and selection.
"use strict";
function createReadingInk({ enabled, slow, identity, showInk }) {
  const root = document.documentElement;
  const card = document.querySelector("article.article-card");
  const prose = card?.querySelector(".prose");
  if (!prose) return null;
  const layer = document.createElement("div");
  layer.className = "reading-imprint";
  layer.setAttribute("aria-hidden", "true");
  layer.inert = true;
  card.append(layer);
  const record = new AbortController();
  const listen = (el, type, fn) => el.addEventListener(type, fn, { signal: record.signal, passive: true });
  const contrast = matchMedia("(forced-colors: active)");
  const ignored =
    "pre,code,kbd,samp,svg,math,button,textarea,input,select,audio,video,table,form," +
    "a,[contenteditable],[hidden],[aria-hidden=true],.code-block,.heading-anchor,[data-no-ink]";
  const visible = new Set();
  const timing = () =>
    slow()
      ? { first: 6200, lead: 2100, rise: 3400, hold: 3600, fall: 3400, rest: 22000 }
      : { first: 4600, lead: 1500, rise: 2400, hold: 2700, fall: 2400, rest: 18000 };
  let state = 0,
    cycle = 0,
    clock = 0,
    frame = 0,
    started = 0,
    armed = false;
  let lastY = 0,
    origin = 0,
    fontReady = false;

  // Range returns one rectangle per printed line, including wrapped text.
  // Measure only blocks near the viewport, and batch all writes after reads.
  // The pseudo-elements hold invented glyphs, never copies of the article.
  function paint() {
    frame = 0;
    if (state < 2 || !card.isConnected) return;
    const base = layer.getBoundingClientRect();
    const range = document.createRange();
    const fragment = document.createDocumentFragment();
    const bounds = innerHeight * 0.55;
    const { rise, hold, fall } = timing();
    const elapsed = performance.now() - started;
    const addRow = (box, size, weight, paper, seed) => {
      if (box.bottom < -bounds || box.top > innerHeight + bounds || box.width < 3 || box.height < 4) return;
      const row = document.createElement("span");
      row.classList.toggle("ruby-ink", seed % 3 === 0);
      row.classList.toggle("page-ink", paper === "var(--card)");
      const count = Math.max(1, Math.round(box.width / size));
      let glyphs = "";
      for (let n = 0; n < count; n++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        glyphs += String.fromCharCode(0x4e00 + (seed % 0x5100));
      }
      row.dataset.glyphs = glyphs;
      Object.assign(row.style, {
        left: box.left - base.left + "px",
        top: box.top - base.top + "px",
        width: box.width + "px",
        height: box.height + "px",
        fontSize: size + "px",
        fontWeight: weight,
        backgroundColor: paper,
      });
      // Anchor the stagger to the page, so scrolling can't restart the wave.
      const offset = Math.min(1, Math.max(0, (box.top + scrollY - origin) / innerHeight));
      row.style.setProperty("--stretch", box.width / (size * 1.024 * count));
      row.style.setProperty("--arrive", offset * rise * 0.4 - elapsed + "ms");
      row.style.setProperty("--leave", rise + hold + (1 - offset) * fall * 0.4 - elapsed + "ms");
      fragment.append(row);
    };
    for (const block of visible) {
      if (!block.isConnected || block.matches(ignored)) continue;
      const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const el = node.parentElement;
        if (!node.data.trim() || el.closest(ignored)) continue;
        range.selectNodeContents(node);
        const style = getComputedStyle(el);
        const size = parseFloat(style.fontSize);
        if (!size || style.visibility !== "visible") continue;
        const surround = el.closest(".callout,blockquote");
        const paper = !surround
          ? "var(--card)"
          : surround.matches(".callout")
            ? "var(--card-2)"
            : "var(--primary-soft)";
        for (const rect of range.getClientRects()) {
          const seed = (cycle * 301 + Math.round(rect.top - base.top) * 37 + Math.round(rect.left)) >>> 0;
          addRow(rect, size, style.fontWeight, paper, seed);
        }
      }
    }
    layer.replaceChildren(fragment);
  }
  function redraw() {
    if (state >= 2 && !frame) frame = requestAnimationFrame(paint);
  }
  const observe =
    "IntersectionObserver" in window
      ? new IntersectionObserver(
          (entries) => {
            for (const e of entries) {
              if (e.isIntersecting) visible.add(e.target);
              else visible.delete(e.target);
            }
            redraw();
          },
          { rootMargin: "450px 0px" },
        )
      : null;
  function track(block) {
    if (!block || block.nodeType !== Node.ELEMENT_NODE || block.matches(ignored)) return;
    if (observe) observe.observe(block);
    else visible.add(block);
  }
  track(card.querySelector(".article-title"));
  for (const block of prose.children) track(block);
  const updates = new MutationObserver((changes) => {
    for (const change of changes) {
      if (change.target !== prose) continue;
      for (const block of change.removedNodes) {
        if (block.nodeType !== Node.ELEMENT_NODE) continue;
        observe?.unobserve(block);
        visible.delete(block);
      }
      for (const block of change.addedNodes) track(block);
    }
    redraw();
  });
  updates.observe(prose, { childList: true, subtree: true, characterData: true });
  // A single paragraph can be many screens tall.
  listen(window, "scroll", () => {
    if (Math.abs(scrollY - lastY) < innerHeight * 0.35) return;
    lastY = scrollY;
    redraw();
  });
  listen(window, "resize", redraw);
  card.addEventListener("toggle", redraw, { capture: true, signal: record.signal });
  const resize = typeof ResizeObserver !== "undefined" ? new ResizeObserver(redraw) : null;
  resize?.observe(card);

  const canPlay = () =>
    enabled() &&
    card.isConnected &&
    !record.signal.aborted &&
    !contrast.matches &&
    !document.activeElement?.matches(
      "input:not([type=range]),textarea,select,[contenteditable], [contenteditable] *",
    ) &&
    window.getSelection()?.isCollapsed !== false;
  function clear() {
    clearTimeout(clock);
    cancelAnimationFrame(frame);
    frame = 0;
    if (!state) return;
    state = 0;
    layer.replaceChildren();
    root.classList.remove("reading-cycle");
    delete root.dataset.phase;
    identity(false);
    showInk(false);
  }
  function begin() {
    if (!canPlay()) return refresh();
    // If the decorative typeface was blocked or is still downloading, keep
    // the original lines readable instead of drawing unrelated fallback text.
    if (!fontReady) return skip();
    const { lead, rise, hold, fall } = timing();
    cycle++;
    state = 1;
    root.classList.add("reading-cycle");
    root.dataset.phase = "1";
    layer.style.setProperty("--rise", rise * 0.6 + "ms");
    layer.style.setProperty("--fall", fall * 0.6 + "ms");
    clock = setTimeout(() => {
      if (!canPlay()) return refresh();
      state = 2;
      root.dataset.phase = "2";
      started = performance.now();
      origin = lastY = scrollY;
      showInk(true);
      paint();
      clock = setTimeout(() => {
        if (!canPlay()) return refresh();
        state = 4;
        root.dataset.phase = "4";
        identity(true);
        clock = setTimeout(() => {
          state = 5;
          root.dataset.phase = "5";
          identity(false);
          clock = setTimeout(skip, fall);
        }, hold);
      }, rise);
    }, lead);
  }
  function refresh(wait = timing().first) {
    clear();
    armed = canPlay();
    if (!armed) return;
    if (!fontReady)
      document.fonts
        ?.load("16px MirrorInk", "爱丽丝")
        .then((faces) => {
          fontReady = faces.length > 0;
        })
        .catch(() => {});
    clock = setTimeout(begin, wait);
  }
  function skip() {
    refresh(timing().rest);
  }
  function reconcile() {
    if (canPlay() !== armed) refresh();
  }
  const panels = new MutationObserver(reconcile);
  for (const q of ["#search-modal", "#lightbox", "#nav-links"]) {
    const el = document.querySelector(q);
    if (el) panels.observe(el, { attributes: true, attributeFilter: ["class"] });
  }
  listen(window, "tea:motion", reconcile);
  listen(document, "visibilitychange", reconcile);
  listen(document, "selectionchange", reconcile);
  listen(document, "focusin", reconcile);
  listen(document, "focusout", reconcile);
  listen(contrast, "change", reconcile);
  refresh();
  return {
    skip,
    refresh,
    running: () => !!state,
    dispose() {
      record.abort();
      updates.disconnect();
      panels.disconnect();
      resize?.disconnect();
      observe?.disconnect();
      clear();
      layer.remove();
    },
  };
}
