// Shared palette and clock ownership. Only the homepage mounts the storybook.
(() => {
  "use strict";
  const root = document.documentElement;
  const $ = (q) => document.querySelector(q);
  const night = () => root.classList.contains("dark");
  const quiet = () => root.classList.contains("still");
  const phone = matchMedia("(max-width: 768px)");
  const modal = () => !!$(".search-modal.open,.lightbox.open,.mobile-open");
  const usingPanel = () => modal() || !!$(".hue-popover.open");
  const zen = () => document.body.classList.contains("zen-mode");
  const prefs = {
    automatic: "alice_sen_auto",
    ink: "alice_sen_full",
    slow: "alice_sen_slow",
    album: "alice_sen_album",
    reading: "alice_sen_reading",
    play: "alice_slides",
  };
  // 3.1.0 stored Escape and “恢复文字” as a permanent opt-out. Retire that
  // ambiguous value once. From here on only the palette changes the preference.
  if (teaStore.getItem("alice_sen_cycle") === null) {
    if (teaStore.getItem(prefs.ink) === "0") teaStore.removeItem(prefs.ink);
    teaStore.setItem("alice_sen_cycle", "1");
  }
  const opts = Object.fromEntries(
    Object.entries(prefs).map(([key, name]) => [key, teaStore.getItem(name) !== "0"]),
  );
  const looping = () => night() && opts.album && opts.automatic;
  const buttons = {
    automatic: $("#book-auto"),
    ink: $("#book-ink"),
    slow: $("#book-slow"),
    album: $("#book-gallery"),
    reading: $("#book-reading"),
  };
  const restore = $("#restore-ink");
  const article = () => document.body.classList.contains("is-article-page");
  let controller = null,
    reader = null,
    preview = 0,
    phase = 0;
  function set(key, v) {
    opts[key] = v;
    teaStore.setItem(prefs[key], v ? "1" : "0");
  }
  function showInk(active) {
    const visible = active && !zen();
    if (visible !== root.classList.contains("inked")) controller?.reserveLines(visible);
    root.classList.toggle("inked", visible);
    restore.hidden = !visible;
  }
  function clearPreview() {
    clearTimeout(preview);
    preview = 0;
    showInk(false);
  }
  function paintInk() {
    const on = preview !== 0 || (opts.ink && phase >= 4 && phase <= 5);
    showInk(on);
  }
  function hint() {
    if (zen()) return "专注阅读时暂停演出和乱码。";
    if (quiet())
      return $("#btn-fx").disabled
        ? "系统已开启减少动态效果，自动演出暂停。仍可手动入镜。"
        : "动态演出已关闭。点亮星芒按钮即可恢复自动演出。";
    if (article()) {
      if (!night()) return "白天保留原文。切到夜间后，阅读乱码会按这里的设置循环。";
      if (!opts.reading) return "阅读乱码已关闭，首页演出不受影响。";
      return "夜间正文会逐行化墨、复原。选中文字或按 Esc 可跳过本轮。";
    }
    if (!night()) return "白天沿用站点轮播。切到夜间首页，绘本会按这里的设置演出。";
    if (!opts.album) return "正在使用站点轮播。开启夜间绘本可看三组插画和镜中演出。";
    if (!controller) return "回到首页即可观看夜间绘本。";
    if (controller.paused()) return "演出已暂停。点绘本左下角的播放键继续。";
    if (!opts.automatic) return "点「窥视镜中」手动入镜。开启夜间自动入镜可循环播放。";
    if (!opts.ink) return "首页循环入镜和翻页，保留原文。按 Esc 跳过本轮。";
    return "客人消失后，红眼睁开时全页变为乱码。按 Esc 跳过本轮。";
  }
  function settings() {
    root.classList.toggle("ink-enabled", article() ? opts.reading : opts.ink);
    for (const [key, b] of Object.entries(buttons)) b.setAttribute("aria-pressed", String(opts[key]));
    buttons.ink.textContent = article() ? "首页乱码" : "全页乱码";
    $("#book-preview").hidden = !article();
    $("#book-preview").disabled = zen();
    buttons.automatic.disabled = quiet();
    buttons.slow.disabled = quiet();
    buttons.ink.disabled = zen();
    $("#book-hint").textContent = hint();
  }
  function skip() {
    clearPreview();
    reader?.skip();
    if (phase) controller?.exit();
    settings();
  }
  function closePanel() {
    $("#hue-popover").classList.remove("open");
    $("#btn-hue").setAttribute("aria-expanded", "false");
    $("#btn-hue").focus({ preventScroll: true });
  }
  buttons.ink.onclick = () => {
    if (zen()) return;
    set("ink", !opts.ink);
    settings();
    if (article()) return;
    // Let the night sequence own both edges of the effect. A one-shot preview
    // is useful only where no automatic performance is running.
    if (opts.ink && !phase && (!controller || !looping() || quiet())) previewInk();
    else clearPreview();
    paintInk();
  };
  function previewInk() {
    closePanel();
    clearPreview();
    preview = setTimeout(
      () => {
        preview = 0;
        paintInk();
        reader?.refresh();
      },
      opts.slow ? 9400 : 6200,
    );
    reader?.refresh();
    paintInk();
  }
  $("#book-preview").onclick = previewInk;
  buttons.reading.onclick = () => {
    set("reading", !opts.reading);
    if (article()) {
      clearPreview();
      reader?.refresh();
    }
    settings();
  };
  restore.onclick = () => {
    skip();
    $("#btn-hue").focus({ preventScroll: true });
  };
  buttons.automatic.onclick = () => {
    set("automatic", !opts.automatic);
    controller?.autoChange();
    settings();
  };
  buttons.album.onclick = () => {
    set("album", !opts.album);
    if (night() && controller) mount();
    else settings();
  };
  buttons.slow.onclick = () => {
    set("slow", !opts.slow);
    root.classList.toggle("slow", opts.slow);
    controller?.speedChange();
    reader?.refresh();
    settings();
  };
  root.classList.toggle("slow", opts.slow);
  const asset = (name) => "/assets/sen-" + name;
  const story = [
    {
      name: "林中茶会",
      side: "left",
      guest: "白兔",
      detail: "白兔的椅子空了，茶杯还在。",
      speech: ["你来啦。白兔先生刚刚坐下。", "你要几块糖？他总爱放两块。", "看，杯沿还沾着他的胡子呢。"],
      lines: [
        "你也看见他了，对吧？",
        "白兔先[縺]刚刚坐下。",
        "白[蜈莠]先[縺薙]……谁呀？",
        "那把椅子一直是空的。",
        "你在找[繧｢繝ｪ繧ｹ]吗？",
        "爱丽丝？那是你的名字呀。",
      ],
      reply: ["你看，茶杯里映着谁？", "别回头。你的茶要凉了。", "你又忘了自己坐在哪一边。"],
      murmur: "白兔一直坐在你的位置上。",
      note: "第三个杯子明明还热着。",
    },
    {
      name: "旧图书室",
      side: "right",
      guest: "玩偶",
      detail: "书堆还在，熊玩偶不见了。",
      speech: ["小熊替你看着那一页呢。", "它说，你今天会来把书读完。", "你想从哪一句开始？"],
      lines: [
        "它的爪子还压在书页上。",
        "小熊在[繧]下做了记号。",
        "小[縺滂]替你看着[荳譁]页。",
        "这一页上，画着你的背影。",
        "落款是[繝翫う繧｢]。",
        "别合上书。我还在里面。",
      ],
      reply: ["你读到哪儿，我就活到哪儿。", "刚才是谁翻过了这一页？", "书架后面，藏着另一间书房。"],
      murmur: "这一页没有你的名字。",
      note: "书签在第一页。藏书票上的人却已经长大了。",
    },
    {
      name: "玫瑰庭院",
      side: "left",
      guest: "猫",
      detail: "石柱上只剩一张牌，白玫瑰变红了。",
      speech: ["那只猫说，它只喜欢白玫瑰。", "摸摸花瓣。今天没有刺。", "猜猜它把红心藏在哪里了？"],
      lines: [
        "听见猫的笑声了吗？",
        "它只喜欢白[縺薙]瑰。",
        "[縺ｭ縺]只喜欢[逋繧]。",
        "猫走了。笑声还在。",
        "你把[逋ｽ縺]涂成了[襍､]。",
        "是你说，白色太寂寞了。",
      ],
      reply: ["这朵红玫瑰，你要收下吗？", "红心在你手里。", "剩下的那张牌，背面是你。"],
      murmur: "它说花园里从未养过猫。",
      note: "花园里还有一只看不见的猫。",
    },
  ];

  const levels = ["100", "085", "067", "045", "021", "006", "000"];
  const beats = [0, 2600, 2600, 2700, 2700, 2800, 4200];
  const slowBeats = [0, 3600, 3600, 3900, 3900, 4200, 5400];
  const names = ["", "爱丽丝", "爱丽[縺]", "[繧｢繝ｪ]", "[縺ゅ]", "[繝]亚", "奈亚"];
  // A few discrete exposures at the end of a line. Randomness affects only
  // their registration and rhythm, never the order or length of the dialogue.
  function planCut(n) {
    const kind = n === 1 ? "guest" : n === 3 ? "reveal" : n === 6 ? "return" : "";
    if (!kind) return null;
    const main = n === 3;
    const roll = (lo, hi) => lo + Math.random() * (hi - lo);
    const ms = main ? roll(300, 420) : n === 1 ? roll(180, 250) : roll(210, 290);
    const strength = (Math.random() < 0.5 ? -1 : 1) * roll(0.82, 1.16);
    const center = roll(-2.2, 2.2);
    // Two disjoint sets of horizontal strips reuse the *current* plate. No
    // screenshot, canvas readback, copied text or per-frame page measurement.
    const strips = (rows) => {
      const points = rows.map(([top, height]) => {
        const start = center + top + roll(-0.5, 0.5);
        const y = start.toFixed(2) + "%";
        const end = (start + height * roll(0.85, 1.13)).toFixed(2) + "%";
        return "0 " + y + ",100% " + y + ",100% " + end + ",0 " + end;
      });
      return "polygon(" + points.join(",") + ")";
    };
    return {
      kind,
      duration: Math.round(ms * (opts.slow ? 1 : 0.8)),
      stops: main ? [roll(0.22, 0.32), roll(0.46, 0.54), roll(0.71, 0.8), 1] : [roll(0.32, 0.44), 0.71, 1],
      strength: strength * (main ? 1 : 0.61),
      front: strips(main ? [[23, 1.4], [36, 4.4], [53, 1], [68, 1.8]] : [[37, 1.2], [43, 3.6]]),
      back: strips(main ? [[30, 2.1], [42, 1.3], [47, 0.9], [62, 2.1]] : [[49, 1.1]]),
      faint: !main && Math.random() < 0.25,
    };
  }
  function encoded(s) {
    try {
      return new TextDecoder("shift_jis")
        .decode(new TextEncoder().encode(s))
        .replace(/[\uFFFD\uE000-\uF8FF]/gu, "");
    } catch {
      return "繧｢繝ｪ繧ｹ縺薙ｌ縺ｯ繝翫う繧｢";
    }
  }
  function inkParts(el, line) {
    el.replaceChildren();
    for (const part of line.split(/(\[[^\]]+\])/g)) {
      if (!part) continue;
      if (part.startsWith("[")) {
        const stain = document.createElement("span");
        stain.className = "corrupt";
        stain.textContent = part.slice(1, -1);
        stain.dataset.echo = stain.textContent;
        el.append(stain);
      } else el.append(document.createTextNode(part));
    }
  }
  // The sticky header and footer stay on screen after the illustration
  // scrolls away. Capture the current page's identity once, including PJAX.
  function makeIdentity() {
    const brand = $("[data-brand-name]"),
      author = $(".profile-name"),
      icon = $("link[rel=icon]"),
      brandName = brand.textContent,
      authorName = author?.textContent,
      favicon = icon.getAttribute("href");
    let changed = false;
    return (late) => {
      if (changed === late) return;
      changed = late;
      root.classList.toggle("faceless", late);
      brand.textContent = late ? "奈亚的茶会" : brandName;
      if (author) author.textContent = late ? "奈亚" : authorName;
      icon.setAttribute("href", late ? asset("pix1.png") : favicon);
    };
  }
  function makeBook(scene) {
    const outer = scene.parentElement;
    const loadedTitle = outer.dataset.title;
    const lists = JSON.parse(outer.dataset.backgrounds);
    const lines = JSON.parse(outer.dataset.subtitles).filter(Boolean);
    const within = (q) => scene.querySelector(q);
    if (!lines.length) lines.push(within("#words").textContent);
    const slots = Array.from(scene.querySelectorAll(".landscape"));
    const heading = within("#hero-title"),
      line = within("#words"),
      speech = within("[data-dialogue]"),
      toggle = within("[data-mirror]"),
      pause = within("[data-pause]"),
      replay = within("[data-act=replay]"),
      voice = within("#voice");
    const identity = makeIdentity();
    const stage = within(".stage");
    let cut = null;
    function clearCut() {
      if (!root.hasAttribute("data-cut")) return;
      delete root.dataset.cut;
      for (const key of ["--rift-a", "--rift-b", "--rift-x", "--rift-ink"]) scene.style.removeProperty(key);
    }
    function expose(i) {
      const main = cut.kind === "reveal";
      const amount = cut.strength * [1, -0.53, 0.32, -0.15][i] * (cut.faint ? 0.48 : 1);
      if (!root.hasAttribute("data-cut")) {
        scene.style.setProperty("--rift-a", cut.front);
        scene.style.setProperty("--rift-b", cut.back);
        root.dataset.cut = cut.kind;
      }
      scene.style.setProperty("--rift-x", amount.toFixed(3));
      scene.style.setProperty("--rift-ink", main ? [0.11, 0.2, 0.32, 0.45][i] : cut.faint ? 0.02 : 0.07);
    }
    const record = new AbortController(),
      listen = (el, kind, cb, options = {}) =>
        el?.addEventListener(kind, cb, { ...options, signal: record.signal });
    let index = 0,
      slot = -1,
      intent = 0,
      spoken = 0,
      greeting = 0,
      version = 0,
      clock = 0,
      beatEnds = 0,
      remaining = 0,
      typing = 0,
      paused = false,
      autoRun = false,
      returning = false;
    let active = true,
      visible = true,
      hover = false,
      focus = false,
      loading = false,
      spot = null,
      borrowed = false;
    const pictures = () => night() && (opts.album || borrowed);
    // A saved carousel pause belongs to the site banners, never to the book.
    const playing = () => (pictures() ? !paused : opts.play);
    const chapter = () => story[index % story.length];
    const gallery = () => lists[phone.matches ? 1 : 0];
    const total = () => (pictures() ? story.length : gallery().length);
    const normal = () =>
      pictures() ? chapter().speech[spoken % chapter().speech.length] : lines[greeting % lines.length];
    const still = () => quiet() || zen();
    const picture = (n, mirror) =>
      asset((phone.matches ? "pocket" : "art") + n + (mirror ? "1" : "0") + ".webp" + (n === 2 && mirror ? "?v=2" : ""));
    const setName = (b, t) => {
      b.title = t;
      b.setAttribute("aria-label", t);
    };
    const lost = within("#lostname");
    lost.dataset.ink = lost.textContent = encoded("アリス");
    const echoes = Array.from(scene.querySelectorAll(".echoes span"));
    const changing = () => phase > 0 && phase < 6;
    const pageEffect = () => looping() || (changing() && opts.ink && !paused);
    // Mixed Latin/CJK titles and punctuation wrap differently in MirrorInk.
    // Reserve their original space so the reader's scroll anchor stays put.
    let reserved = [],
      measuredWidth = 0;
    function reserveLines(on) {
      for (const el of reserved) {
        el.style.removeProperty("--sen-height");
        el.classList.remove("sen-measured");
      }
      reserved = [];
      if (!on || !night()) return;
      measuredWidth = root.clientWidth;
      const blocks = document.querySelectorAll(
        "#post-list-wrap :is(.post-card-title, .post-desc, .grid-meta, .post-meta, .tag-cloud), " +
          ".profile-bio, .sidebar-left .card:not(.profile-card, .custom-widget) > div, .footer > div",
      );
      const heights = Array.from(blocks, (el) => el.getBoundingClientRect().height);
      blocks.forEach((el, i) => {
        if (!heights[i]) return;
        el.style.setProperty("--sen-height", heights[i] + "px");
        el.classList.add("sen-measured");
        reserved.push(el);
      });
    }
    // A mobile toolbar hiding while scrolling only changes the height.
    function releaseLines() {
      if (reserved.length) reserveLines(false);
    }
    listen(window, "resize", () => {
      if (reserved.length && root.clientWidth !== measuredWidth) releaseLines();
    });
    for (const button of [$("#btn-view"), $("#menu-view")]) listen(button, "click", releaseLines);
    const duration = () => (opts.slow ? slowBeats : beats)[phase];
    function controls() {
      const count = total();
      within("#scene-title").textContent = pictures() ? chapter().name : "站点轮播";
      within("#number").textContent = String(index + 1).padStart(2, "0");
      within("#total").textContent = String(count).padStart(2, "0");
      within("[data-slide-position]").textContent = count ? index + 1 + " / " + count : "";
      within(".line span").style.width = (count ? ((index + 1) * 100) / count : 0) + "%";
      for (const q of ["[data-next]", "[data-prev]", ".numbers"]) within(q).hidden = count <= 1;
      within(".paging").hidden = count <= 1 && (still() || lines.length <= 1);
      const running = playing();
      pause.hidden = still() || (phase === 6 && !looping());
      within("[data-action=play]").hidden = running;
      within("[data-action=pause]").hidden = !running;
      setName(pause, (running ? "暂停" : "继续") + (phase || looping() ? "演出" : "轮播"));
      replay.hidden = !phase || still();
      toggle.setAttribute("aria-pressed", String(phase > 0));
      within("#mirror-label").textContent = phase ? "返回茶会" : "窥视镜中";
      setName(toggle, phase ? "返回茶会，Esc" : "窥视镜中");
      within("#value").textContent = levels[phase];
      scene.classList.toggle("resting", !phase && !running);
      scene.classList.toggle("paused", paused);
      const held = document.hidden || zen() || modal() || loading;
      scene.classList.toggle("sleeping", !visible || held);
      root.classList.toggle("sen-held", !!phase && (paused || held));
      const label = pictures() ? chapter().name : "站点轮播";
      scene.setAttribute(
        "aria-label",
        label + (count ? "，第 " + (index + 1) + " 张，共 " + count + " 张" : ""),
      );
    }
    function say(who, text, type = false, script = false) {
      clearTimeout(typing);
      line.scrollTop = 0;
      const rendered = script ? text.replace(/[\[\]]/g, "") : text;
      if (script) inkParts(within("#who"), who);
      else within("#who").textContent = who;
      const spokenText = who.replace(/[\[\]]/g, "") + "说，" + rendered;
      const what = changing() ? "下一幕" : "下一句";
      speech.title = rendered + " · " + what;
      speech.setAttribute("aria-label", spokenText + "。" + what);
      scene.classList.toggle("wide-line", text.length > 28);
      if (type && !night() && !still() && opts.play && !document.hidden && text.length > 1) {
        const letters =
          typeof Intl.Segmenter === "function"
            ? Array.from(
                new Intl.Segmenter("zh", { granularity: "grapheme" }).segment(text),
                (v) => v.segment,
              )
            : Array.from(text);
        let n = 0;
        const next = () => {
          line.textContent = letters.slice(0, ++n).join("");
          if (n < letters.length) typing = setTimeout(next, Math.min(110, 4300 / letters.length));
        };
        next();
      } else if (script) inkParts(line, text);
      else line.textContent = text;
    }
    function draw(n, type = false) {
      clearCut();
      phase = n;
      cut = still() ? null : planCut(n);
      beatEnds = 0;
      remaining = duration();
      scene.dataset.phase = String(n);
      root.dataset.phase = String(n);
      scene.classList.toggle("through", !!n);
      scene.classList.toggle("absent", n >= 2);
      scene.classList.toggle("scramble", n === 3);
      identity(n >= 4);
      heading.setAttribute("aria-label", night() ? (n >= 4 ? "奈亚的茶会" : "爱丽丝的茶会") : loadedTitle);
      within(".english").textContent = n >= 4 ? "Who is Alice?" : loadedTitle;
      scene.classList.toggle("lengthy", loadedTitle.length > 24);
      if (n) {
        const text = chapter().lines[n - 1];
        say(names[n], text, false, true);
        if (!autoRun)
          voice.textContent =
            (n === 2 ? chapter().detail : n === 4 ? "镜中人失去了脸。" : "") +
            text.replace(/\[[^\]]+\]/g, "…");
        const rows = [chapter().murmur, "镜子里还有一个座位", "请把我的名字还给我", chapter().lines[5]];
        echoes.forEach((e, i) => {
          const v = encoded(rows[i]),
            a = Math.max(0, Math.min(n - 2, 3));
          e.textContent = n === 6 && i === 1 ? chapter().murmur : (v + v).slice(a, a + (i % 2 ? 10 : 13));
          e.dataset.fill = e.textContent;
        });
      } else say("爱丽丝", normal(), type);
      controls();
      paintInk();
      window.dispatchEvent(new Event("tea:motion"));
    }
    function blockedHere() {
      return (
        !active ||
        loading ||
        document.hidden ||
        (!visible && !pageEffect()) ||
        still() ||
        modal() ||
        !playing()
      );
    }
    // Dialogue and fracture share a single deadline. Late timers skip stale
    // exposures, including after a slow frame, pause, hidden tab or resize.
    function stopClock() {
      clearTimeout(clock);
      clearCut();
      if (beatEnds) remaining = Math.max(0, beatEnds - performance.now());
      beatEnds = 0;
    }
    function tick() {
      if (blockedHere()) return stopClock();
      const left = beatEnds - performance.now();
      if (left <= 0) {
        if (phase === 6) return exit();
        draw(phase + 1);
        schedule();
        return;
      }
      let wait = left;
      if (cut) {
        const elapsed = cut.duration - left;
        if (elapsed < 0) wait = -elapsed;
        else {
          const i = cut.stops.findIndex((end) => elapsed < end * cut.duration);
          expose(i);
          wait = cut.stops[i] * cut.duration - elapsed;
        }
      }
      clock = setTimeout(tick, Math.ceil(wait));
    }
    function schedule() {
      stopClock();
      if (!active) return;
      // A manual last line normally waits for a second click. Its button
      // can't be reached below the book, so return the page to Alice there.
      if (phase === 6 && !looping() && !visible) return exit(false);
      controls();
      if (blockedHere()) return;
      if (phase) {
        // Clicking through a line makes it user-initiated for narration, but
        // the last line must still return to the loop when autoplay is on.
        if (phase === 6 && !looping()) return;
        beatEnds = performance.now() + remaining;
        tick();
        return;
      }
      if (!looping() && (hover || focus)) return;
      const perform = looping() && !returning;
      const ms = returning
        ? 3000
        : perform
          ? 4000
          : night()
            ? 22000
            : Math.max(15000, Array.from(normal()).length * 330 + 4200);
      clock = setTimeout(() => {
        if (blockedHere()) return;
        if (perform) begin(true);
        else {
          greeting = (greeting + 1) % lines.length;
          turn(1, false);
        }
      }, ms);
    }
    function startImage(url, priority = slot === -1 ? "high" : "auto") {
      const img = new Image();
      img.alt = "";
      img.decoding = "async";
      img.referrerPolicy = "no-referrer";
      img.fetchPriority = priority;
      img.className = "scene-art";
      img.src = url;
      return img;
    }
    // Prepare each alternate illustration while the original is on screen.
    // A missing decoration never blocks the clock or replaces a working image.
    function decorate(el, src, property, task = version) {
      if (!el) return;
      startImage(src, "auto")
        .decode()
        .then(() => {
          if (active && (task === null || task === version)) el.style.setProperty(property, 'url("' + src + '")');
        })
        .catch(() => {});
    }
    function preparePlate(book) {
      stage.style.removeProperty("--plate");
      stage.style.removeProperty("--reflection");
      if (!book) return;
      stage.style.setProperty("--plate", 'url("' + picture(index, false) + '")');
      decorate(stage, picture(index, true), "--reflection");
    }
    // The flowers outlive a page turn. Only the reflection belongs to one plate.
    if (night()) {
      decorate(scene, asset("orn-white.webp"), "--ivory-rose", null);
      decorate($("#mp-cover"), asset("rose-withered.webp"), "--black-rose", null);
    }
    async function swap(next, direction = 1, resize = false, then = null) {
      const task = ++version;
      stopClock();
      loading = true;
      if (phase) controls();
      const book = pictures();
      const count = total(),
        limit = Math.max(1, count);
      let target = ((next % limit) + limit) % limit;
      intent = target;
      let img = null,
        ok = false;
      const obsolete = () => !active || task !== version || !scene.isConnected;
      const initial = slot === -1 || resize;
      if (initial) {
        index = target;
        scene.classList.toggle("classic", !book);
        scene.dataset.side = chapter().side;
        root.dataset.plate = String(book ? index : 0);
        if (!phase) draw(0, !resize);
      }
      for (let i = 0; i < count; i++) {
        const url = book ? picture(target, false) : gallery()[target];
        img = startImage(url);
        try {
          await img.decode();
          ok = true;
          break;
        } catch {
          if (obsolete()) return;
          target = (target + (direction < 0 ? -1 : 1) + limit) % limit;
        }
      }
      if (obsolete()) return;
      loading = false;
      index = intent = target;
      scene.classList.toggle("classic", !book);
      scene.classList.toggle("art-free", !ok);
      root.dataset.plate = String(book ? index : 0);
      scene.dataset.side = chapter().side;
      const old = slot;
      slot = slot === 0 ? 1 : 0;
      const layer = slots[slot];
      if (initial) layer.style.transition = "none";
      layer.classList.toggle("classic-pic", !book);
      layer.replaceChildren();
      if (ok) {
        const p = document.createElement("picture");
        p.className = "hero-slide current";
        p.append(img);
        layer.append(p);
      }
      if (old !== -1) {
        slots[old].classList.remove("visible");
        slots[old].querySelector(".current")?.classList.remove("current");
      }
      layer.classList.add("visible");
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (!obsolete()) layer.style.removeProperty("transition");
        }),
      );
      preparePlate(book && ok);
      if (!phase && (!initial || target !== next)) draw(0, !initial);
      controls();
      if (then) then();
      else schedule();
    }
    let savedIndex = 0;
    function begin(automatic = false) {
      if (!night() || zen() || !active) return;
      if (!pictures()) {
        savedIndex = index;
        borrowed = true;
        swap(index % story.length, 1, false, () => begin(false));
        return;
      }
      if (preview) clearPreview();
      // Give the local character map the entire first beat to load.
      if (opts.ink && !still()) document.fonts?.load("16px MirrorInk").catch(() => {});
      returning = false;
      autoRun = automatic;
      paused = false;
      spoken = 0;
      draw(still() ? 6 : 1);
      schedule();
    }
    function exit(resume = true) {
      stopClock();
      autoRun = false;
      returning = resume && !!phase && looping();
      paused = false;
      spoken = 0;
      if (phase) draw(0);
      if (borrowed) {
        borrowed = false;
        swap(savedIndex);
        return;
      }
      if (resume) schedule();
    }
    function turn(d, manual = true) {
      const mirror = phase && !autoRun,
        wasPaused = paused;
      if (phase) {
        autoRun = false;
        draw(0);
      }
      if (manual && !pictures()) {
        set("play", false);
        settings();
      }
      returning = false;
      spoken = 0;
      swap(
        intent + d,
        d,
        false,
        mirror
          ? () => {
              begin(false);
              paused = wasPaused;
              schedule();
            }
          : null,
      );
    }
    function speak() {
      if (phase) {
        autoRun = false;
        if (phase < 6) {
          draw(phase + 1);
          schedule();
          return;
        }
        const r = chapter().reply;
        say("奈亚", r[spoken++ % r.length]);
      } else {
        if (pictures()) spoken++;
        else greeting = (greeting + 1) % lines.length;
        say("爱丽丝", normal(), true);
      }
      voice.textContent = speech.getAttribute("aria-label");
      schedule();
    }
    listen(toggle, "click", () => {
      if (phase) exit();
      else begin();
    });
    listen(replay, "click", () => begin());
    listen(speech, "click", speak);
    listen(pause, "click", () => {
      if (pictures()) paused = !paused;
      else {
        set("play", !opts.play);
        hover = focus = false;
        if (!opts.play) say("爱丽丝", normal());
      }
      settings();
      schedule();
    });
    listen(within("[data-next]"), "click", () => turn(1));
    listen(within("[data-prev]"), "click", () => turn(-1));
    listen(speech, "pointerenter", (e) => {
      if (e.pointerType === "mouse") {
        hover = true;
        if (!looping() && !phase) schedule();
      }
    });
    listen(speech, "pointerleave", () => {
      hover = false;
      if (!looping() && !phase) schedule();
    });
    listen(scene, "focusin", (e) => {
      if (e.target.matches(":focus-visible")) {
        focus = true;
        if (!looping() && !phase) schedule();
      }
    });
    listen(scene, "focusout", (e) => {
      if (!scene.contains(e.relatedTarget)) {
        focus = false;
        if (!looping() && !phase) schedule();
      }
    });
    listen(document, "keydown", (e) => {
      if (
        e.defaultPrevented ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        usingPanel() ||
        e.target.closest(".music-fab") ||
        zen() ||
        !visible ||
        e.target.closest("input,textarea,select,[contenteditable],audio,video")
      )
        return;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        turn(e.key === "ArrowLeft" ? -1 : 1);
      }
    });
    listen(
      scene,
      "touchstart",
      (e) => {
        const p = e.touches[0];
        spot = e.touches.length === 1 && !e.target.closest("button") ? [p.clientX, p.clientY] : null;
      },
      { passive: true },
    );
    listen(
      scene,
      "touchcancel",
      () => {
        spot = null;
      },
      { passive: true },
    );
    listen(
      scene,
      "touchend",
      (e) => {
        if (!spot) return;
        const p = e.changedTouches[0],
          dx = p.clientX - spot[0],
          dy = p.clientY - spot[1];
        spot = null;
        if (Math.abs(dx) > 52 && Math.abs(dx) > 1.65 * Math.abs(dy)) turn(dx < 0 ? 1 : -1);
      },
      { passive: true },
    );
    listen(phone, "change", () => swap(pictures() ? index : 0, 1, true));
    const observer =
      "IntersectionObserver" in window
        ? new IntersectionObserver(([e]) => {
            if (!active || visible === e.isIntersecting) return;
            visible = e.isIntersecting;
            // Night effects belong to the entire page. Don't touch its
            // current timer, even if the hero repeatedly crosses the fold.
            if (pageEffect()) {
              scene.classList.toggle("sleeping", !visible || document.hidden || zen() || modal() || loading);
              return;
            }
            if (!visible && phase) exit(false);
            schedule();
          })
        : null;
    observer?.observe(scene);
    // The navbar also removes absent classes on every focus/click. Only
    // suspend when a blocking surface actually opens or closes.
    let covered = modal();
    const panels = new MutationObserver(() => {
      const now = modal();
      if (covered === now) return;
      covered = now;
      schedule();
    });
    for (const q of ["#search-modal", "#lightbox", "#nav-links"])
      if ($(q)) panels.observe($(q), { attributes: true, attributeFilter: ["class"] });
    listen(document, "visibilitychange", () => {
      if (document.hidden && !phase) say("爱丽丝", normal());
      schedule();
    });
    const refreshMotion = () => {
      if (still()) {
        if ((phase && (looping() || autoRun)) || zen()) exit(false);
        else if (phase) draw(6);
        else say("爱丽丝", normal());
      }
      schedule();
    };

    let previous = still();
    const motionObserver = new MutationObserver(() => {
      const now = still();
      if (previous !== now) {
        previous = now;
        refreshMotion();
        settings();
        paintInk();
      }
    });
    for (const node of [root, document.body])
      motionObserver.observe(node, { attributes: true, attributeFilter: ["class"] });
    swap(0);
    return {
      reserveLines,
      speedChange() {
        stopClock();
        cut = still() ? null : planCut(phase);
        remaining = duration();
        schedule();
      },
      exit,
      paused: () => paused,
      autoChange() {
        returning = paused = false;
        if (looping() && preview) clearPreview();
        if (phase && !opts.automatic) exit();
        else schedule();
      },
      dispose() {
        active = false;
        releaseLines();
        version++;
        stopClock();
        clearTimeout(typing);
        record.abort();
        observer?.disconnect();
        panels.disconnect();
        motionObserver.disconnect();
        identity(false);
        for (const el of slots) {
          el.style.removeProperty("transition");
          el.classList.remove("visible");
          el.replaceChildren();
        }
        scene.classList.remove("through", "absent", "scramble", "paused");
        scene.dataset.phase = "0";
        preparePlate(false);
        scene.style.removeProperty("--ivory-rose");
        $("#mp-cover")?.style.removeProperty("--black-rose");
      },
    };
  }
  let mountedNight;
  function mount() {
    mountedNight = night();
    controller?.dispose();
    reader?.dispose();
    reader = null;
    controller = null;
    phase = 0;
    clearPreview();
    root.classList.remove("faceless", "sen-held");
    delete root.dataset.phase;
    delete root.dataset.plate;
    const scene = $(".book-page #scene");
    if (scene) controller = makeBook(scene);
    else if (article() && night() && typeof createReadingInk === "function")
      reader = createReadingInk({
        enabled: () => opts.reading && !quiet() && !zen() && !modal() && !preview && !document.hidden,
        slow: () => opts.slow,
        identity: makeIdentity(),
        showInk,
      });
    window.dispatchEvent(new Event("tea:motion"));
    settings();
  }
  window.addEventListener("tea:page", mount);
  window.addEventListener("tea:theme", () => {
    if (night() !== mountedNight) mount();
  });
  window.addEventListener("tea:motion", () => {
    if (zen()) clearPreview();
    settings();
  });
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key !== "Escape" || usingPanel()) return;
      if (phase || preview || reader?.running()) skip();
    },
    true,
  );
  mount();
})();
