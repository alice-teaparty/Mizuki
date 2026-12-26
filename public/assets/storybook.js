// Public homepage only. Compact pages and the editor keep their own gallery.
(() => {
  "use strict";
  const root = document.documentElement;
  const $ = (q) => document.querySelector(q);
  const night = () => root.classList.contains("dark");
  const quiet = () => root.classList.contains("still");
  const phone = matchMedia("(max-width: 768px)");
  const blocked = () =>
    !!$(".search-modal.open,.lightbox.open,.hue-popover.open,.mobile-open,.music-fab:not(.collapsed)");
  const zen = () => document.body.classList.contains("zen-mode");
  const prefs = {
    automatic: "alice_sen_auto",
    ink: "alice_sen_full",
    slow: "alice_sen_slow",
    album: "alice_sen_album",
    play: "alice_slides",
  };
  const opts = Object.fromEntries(
    Object.entries(prefs).map(([key, name]) => [
      key,
      teaStore.getItem(name) === null ? !["ink", "slow"].includes(key) : teaStore.getItem(name) === "1",
    ]),
  );
  const buttons = {
    automatic: $("#book-auto"),
    ink: $("#book-ink"),
    slow: $("#book-slow"),
    album: $("#book-gallery"),
  };
  const restore = $("#restore-ink");
  const article = () => document.body.classList.contains("is-article-page");
  let controller = null,
    readInk = false,
    preview = 0,
    phase = 0;
  function set(key, v) {
    opts[key] = v;
    teaStore.setItem(prefs[key], v ? "1" : "0");
  }
  function showInk(active) {
    const visible = active && !zen();
    root.classList.toggle("inked", visible);
    restore.hidden = !visible;
  }
  function clearPreview() {
    clearTimeout(preview);
    preview = 0;
    readInk = false;
    showInk(false);
  }
  function paintInk() {
    const on = article() ? readInk : opts.ink && (preview !== 0 || (phase >= 2 && phase <= 5));
    showInk(on);
  }
  function settings() {
    for (const [key, b] of Object.entries(buttons))
      b.setAttribute("aria-pressed", String(key === "ink" && article() ? readInk : opts[key]));
    buttons.automatic.disabled = quiet();
    buttons.slow.disabled = quiet();
    buttons.ink.disabled = zen();
    $("#book-hint").textContent = zen()
      ? "专注阅读时暂停演出和乱码。"
      : article()
        ? "阅读时自动恢复原文。可单独打开本页乱码，离开文章后复原。"
        : quiet()
          ? "已减弱动态，仍可手动切换场景和文字。"
          : !night()
            ? "白天沿用站点轮播。全页乱码可预览，夜间会跟随镜中演出。"
            : !opts.album
              ? "正在使用站点轮播。开启夜间绘本可看三组插画和镜中演出。"
              : !opts.play
                ? "轮播已暂停，可手动入镜。点播放键恢复自动轮播。"
                : opts.automatic
                  ? "首页会自动入镜。全页乱码跟随演出，按 Esc 即可退出。"
                  : "点「窥视镜中」开始。关闭夜间绘本可用站点轮播。";
  }
  function endInk() {
    if (!article()) set("ink", false);
    clearPreview();
    settings();
  }
  function closePanel() {
    $("#hue-popover").classList.remove("open");
    $("#btn-hue").setAttribute("aria-expanded", "false");
    $("#btn-hue").focus({ preventScroll: true });
  }
  buttons.ink.onclick = () => {
    if (zen()) return;
    if (article()) readInk = !readInk;
    else set("ink", !opts.ink);
    if (article() ? readInk : opts.ink) {
      closePanel();
      if (!article()) {
        clearTimeout(preview);
        preview = setTimeout(
          () => {
            preview = 0;
            paintInk();
          },
          opts.slow ? 9400 : 6200,
        );
      }
    } else clearPreview();
    paintInk();
    settings();
  };
  restore.onclick = () => {
    endInk();
    controller?.exit();
    $("#btn-hue").focus({ preventScroll: true });
  };
  buttons.automatic.onclick = () => {
    set("automatic", !opts.automatic);
    controller?.autoChange();
    settings();
  };
  buttons.album.onclick = () => {
    set("album", !opts.album);
    mount();
  };
  buttons.slow.onclick = () => {
    set("slow", !opts.slow);
    root.classList.toggle("slow", opts.slow);
    controller?.schedule();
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
  const delay = [0, 2600, 2600, 2700, 2700, 2800, 5200];
  const names = ["", "爱丽丝", "爱丽[縺]", "[繧｢繝ｪ]", "[縺ゅ]", "[繝]亚", "奈亚"];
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
    const brand = $("[data-brand-name]"),
      portrait = $(".profile-avatar"),
      author = $(".profile-name"),
      pixel = $(".navbar .brand img.night-only"),
      icon = $("link[rel=icon]");
    const brandName = brand.textContent,
      authorName = author?.textContent,
      avatar = portrait?.getAttribute("src"),
      favicon = icon.getAttribute("href");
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
      typing = 0,
      paused = false,
      autoRun = false,
      returning = false;
    let active = true,
      visible = true,
      hover = false,
      focus = false,
      fresh = true,
      loading = false,
      spot = null,
      borrowed = false;
    const pictures = () => night() && (opts.album || borrowed);
    const chapter = () => story[index % story.length];
    const gallery = () => lists[phone.matches ? 1 : 0];
    const total = () => (pictures() ? story.length : gallery().length);
    const normal = () =>
      pictures() ? chapter().speech[spoken % chapter().speech.length] : lines[greeting % lines.length];
    const still = () => quiet() || zen();
    const picture = (n, mirror) =>
      asset((phone.matches ? "pocket" : "art") + n + (mirror ? "1" : "0") + ".webp");
    const setName = (b, t) => {
      b.title = t;
      b.setAttribute("aria-label", t);
    };
    const attr = (el, key, val) => {
      if (el && val != null && el.getAttribute(key) !== val) el.setAttribute(key, val);
    };
    const lost = within("#lostname");
    lost.dataset.ink = lost.textContent = encoded("アリス");
    const echoes = Array.from(scene.querySelectorAll(".echoes span"));
    const changing = () => phase > 0 && phase < 6;
    function controls() {
      const count = total();
      within("#scene-title").textContent = pictures() ? chapter().name : "站点轮播";
      within("#number").textContent = String(index + 1).padStart(2, "0");
      within("#total").textContent = String(count).padStart(2, "0");
      within("[data-slide-position]").textContent = count ? index + 1 + " / " + count : "";
      within(".line span").style.width = (count ? ((index + 1) * 100) / count : 0) + "%";
      for (const q of ["[data-next]", "[data-prev]", ".numbers"]) within(q).hidden = count <= 1;
      within(".paging").hidden = count <= 1 && (still() || lines.length <= 1);
      const playing = phase ? !paused : opts.play;
      pause.hidden = still() || (phase === 6 && !autoRun);
      within("[data-action=play]").hidden = playing;
      within("[data-action=pause]").hidden = !playing;
      setName(pause, (playing ? "暂停" : "继续") + (phase ? "演出" : "轮播"));
      replay.hidden = !phase || still();
      toggle.setAttribute("aria-pressed", String(phase > 0));
      within("#mirror-label").textContent = phase ? "返回茶会" : "窥视镜中";
      setName(toggle, phase ? "返回茶会，Esc" : "窥视镜中");
      within("#value").textContent = levels[phase];
      scene.classList.toggle("resting", !phase && !opts.play);
      scene.classList.toggle("paused", paused);
      scene.classList.toggle("sleeping", !visible || document.hidden || zen());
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
    function identity(late) {
      root.classList.toggle("faceless", late);
      brand.textContent = late ? "奈亚的茶会" : brandName;
      if (author) author.textContent = late ? "奈亚" : authorName;
      attr(portrait, "src", late ? asset("face1.png") : avatar);
      attr(portrait, "alt", late ? "奈亚" : authorName);
      attr(pixel, "src", asset(late ? "pix1.png" : "pix0.png"));
      attr(icon, "href", late ? asset("pix1.png") : favicon);
    }
    function draw(n, type = false) {
      phase = n;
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
      return document.hidden || !visible || still() || blocked() || !active || loading;
    }
    function schedule() {
      clearTimeout(clock);
      controls();
      if (blockedHere()) return;
      if (phase) {
        if (paused || (phase === 6 && !autoRun)) return;
        clock = setTimeout(
          () => {
            if (blockedHere()) return;
            if (phase === 6) {
              exit(false);
              returning = true;
              schedule();
              return;
            }
            draw(phase + 1);
            schedule();
          },
          delay[phase] * (opts.slow ? 1.55 : 1),
        );
        return;
      }
      if (!opts.play || hover || focus) return;
      const perform = pictures() && opts.automatic && !returning;
      const ms = returning
        ? 3300
        : perform && fresh
          ? 10500
          : night()
            ? 22000
            : Math.max(15000, Array.from(normal()).length * 330 + 4200);
      clock = setTimeout(() => {
        if (blockedHere()) return;
        fresh = false;
        if (perform) begin(true);
        else {
          greeting = (greeting + 1) % lines.length;
          turn(1, false);
        }
      }, ms);
    }
    function startImage(url) {
      const img = new Image();
      img.alt = "";
      img.decoding = "async";
      img.referrerPolicy = "no-referrer";
      img.fetchPriority = slot === -1 ? "high" : "auto";
      img.className = "scene-art";
      img.src = url;
      return img;
    }
    function mirrorArt() {
      const src = pictures() ? picture(index, true) : "";
      for (const layer of scene.querySelectorAll(".shadow-state"))
        layer.style.backgroundImage = src ? 'url("' + src + '")' : "none";
    }
    async function swap(next, direction = 1, resize = false, then = null) {
      const task = ++version;
      clearTimeout(clock);
      loading = true;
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
      scene.classList.add("clear-imprint");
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
          if (!obsolete()) {
            layer.style.removeProperty("transition");
            scene.classList.remove("clear-imprint");
          }
        }),
      );
      if (phase) mirrorArt();
      else if (!initial || target !== next) draw(0, !initial);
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
      fresh = false;
      returning = false;
      autoRun = automatic;
      paused = false;
      spoken = 0;
      mirrorArt();
      draw(still() ? 6 : 1);
      schedule();
    }
    function exit(resume = true) {
      clearTimeout(clock);
      autoRun = false;
      returning = false;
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
        paused = false;
        draw(0);
      }
      if (manual) {
        fresh = false;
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
      if (phase) paused = !paused;
      else {
        set("play", !opts.play);
        hover = focus = false;
        if (!opts.play) say("爱丽丝", normal());
        settings();
      }
      schedule();
    });
    listen(within("[data-next]"), "click", () => turn(1));
    listen(within("[data-prev]"), "click", () => turn(-1));
    listen(speech, "pointerenter", (e) => {
      if (e.pointerType === "mouse") {
        hover = true;
        schedule();
      }
    });
    listen(speech, "pointerleave", () => {
      hover = false;
      schedule();
    });
    listen(scene, "focusin", (e) => {
      if (e.target.matches(":focus-visible")) {
        focus = true;
        schedule();
      }
    });
    listen(scene, "focusout", (e) => {
      if (!scene.contains(e.relatedTarget)) {
        focus = false;
        schedule();
      }
    });
    listen(document, "keydown", (e) => {
      if (
        e.defaultPrevented ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        blocked() ||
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
            if (visible === e.isIntersecting) return;
            visible = e.isIntersecting;
            if (!visible && phase) exit(false);
            schedule();
          })
        : null;
    observer?.observe(scene);
    const panels = new MutationObserver(schedule);
    for (const q of ["#hue-popover", "#search-modal", "#lightbox", "#nav-links", "#music-fab"])
      if ($(q)) panels.observe($(q), { attributes: true, attributeFilter: ["class"] });
    listen(document, "visibilitychange", () => {
      if (document.hidden && !phase) say("爱丽丝", normal());
      schedule();
    });
    const refreshMotion = () => {
      if (still()) {
        if ((phase && autoRun) || zen()) exit(false);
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
      schedule,
      exit,
      autoChange() {
        if (autoRun && !opts.automatic) exit();
        else schedule();
      },
      dispose() {
        active = false;
        version++;
        clearTimeout(clock);
        clearTimeout(typing);
        record.abort();
        observer?.disconnect();
        panels.disconnect();
        motionObserver.disconnect();
        if (scene.isConnected) identity(false);
        else attr(icon, "href", favicon);
        for (const el of slots) {
          el.style.removeProperty("transition");
          el.classList.remove("visible");
          el.replaceChildren();
        }
        scene.classList.remove("through", "absent", "scramble", "paused", "clear-imprint");
        scene.dataset.phase = "0";
        for (const layer of scene.querySelectorAll(".shadow-state")) layer.style.backgroundImage = "none";
      },
    };
  }
  function mount() {
    controller?.dispose();
    controller = null;
    phase = 0;
    clearPreview();
    root.classList.remove("faceless");
    delete root.dataset.phase;
    delete root.dataset.plate;
    const scene = $(".book-page #scene");
    if (scene) controller = makeBook(scene);
    window.dispatchEvent(new Event("tea:motion"));
    settings();
  }
  window.addEventListener("tea:page", mount);
  window.addEventListener("tea:theme", mount);
  window.addEventListener("tea:motion", () => {
    if (zen()) clearPreview();
    settings();
  });
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key !== "Escape" || blocked()) return;
      if (root.classList.contains("inked")) endInk();
      if (phase) controller?.exit();
    },
    true,
  );
  mount();
})();
