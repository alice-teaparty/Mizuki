"""Night reading regression tests. Use the loopback fixture, never live posts."""

from datetime import datetime, timedelta, timezone

from playwright.sync_api import expect, sync_playwright

ORIGIN = "http://127.0.0.1:41783/"


def exercise(browser, width):
    context = browser.new_context(
        locale="zh-CN",
        color_scheme="dark",
        user_agent="AliceBlog-Local-UI-Tests",
        viewport={"width": width, "height": 844},
        has_touch=width < 600,
    )
    context.route(
        "**/*",
        lambda r: r.continue_() if r.request.url.startswith(ORIGIN) else r.abort(),
    )
    page = context.new_page()
    page.set_default_timeout(4200)
    errors, requests = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: requests.append(r.url))
    t = datetime(2026, 1, 1, tzinfo=timezone.utc)
    page.clock.install(time=t)
    page.clock.pause_at(t + timedelta(seconds=2))
    root = page.locator("html")
    prose = page.locator("article .prose")
    reader = page.locator("#book-reading")
    marks = page.locator(".reading-imprint span")

    def click(q):
        page.locator(q).first.evaluate("el => el.click()")

    def check(phase=None):
        assert root.get_attribute("data-phase") == (str(phase) if phase else None), (
            phase,
            root.get_attribute("data-phase"),
            root.get_attribute("class"),
            errors,
        )
        classes = root.get_attribute("class").split()
        assert ("reading-cycle" in classes) == bool(phase)
        assert ("inked" in classes) == (phase in [2, 4, 5])
        assert ("faceless" in classes) == (phase == 4)
        if not phase:
            expect(marks).to_have_count(0)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")

    def tick(ms, phase=None):
        page.clock.fast_forward(ms)
        check(phase)

    def begin(wait=6210):
        # Network requests run in real time while the JS clock is frozen.
        page.evaluate("document.fonts.ready")
        tick(wait, 1)
        tick(2110, 2)

    def settle():
        # Let native intersections and the next requestAnimationFrame run.
        page.wait_for_timeout(75)
        page.clock.run_for(50)

    def geometry():
        return page.evaluate("""() => [scrollY,document.documentElement.scrollHeight,
            document.querySelector('article .prose').getBoundingClientRect().height]""")

    def sample():
        return sorted(marks.evaluate_all("els => els.map(el => el.dataset.glyphs)"))

    def usable():
        assert page.evaluate("""() => {
          const rect = q => document.querySelector(q).getBoundingClientRect();
          const r = rect('#restore-ink'), body = rect('article .prose');
          if (!document.elementFromPoint(r.x + 8, r.y + r.height/2)?.closest('#restore-ink')) return false;
          if (innerWidth > 1100) return r.right < body.left;
          const nav = rect('.navbar'), links = rect('.nav-links'), tools = rect('.nav-actions');
          return r.left >= rect('.brand .sen-pixel').right && r.right < tools.left
            && (!links.width || r.right < links.left) && r.bottom <= nav.bottom;
        }"""), page.viewport_size

    page.goto(ORIGIN + "posts/tea-0")
    page.wait_for_selector("article .reading-imprint", state="attached")
    page.evaluate("document.fonts.ready")
    expect(reader).to_have_attribute("aria-pressed", "true")
    expect(page.locator("#book-ink")).to_have_text("首页乱码")
    icon = page.locator("link[rel=icon]")
    original_icon = icon.get_attribute("href")
    prose.evaluate("""el => {
        el.insertAdjacentHTML('afterbegin',
          '<p id="probe">怀表停了。<a href="#probe">旧书</a>夹着<code>code</code>和一枝花。</p>');
        el.insertAdjacentHTML('beforeend','<p>猫在书架上打盹，没人知道它梦见了什么。</p>'.repeat(70));
        window.scrollBy({top:el.getBoundingClientRect().top - 98, behavior:'instant'});
    }""")
    settle()
    requests.clear()
    layout = geometry()
    # Returning keyboard focus to a sticky control can scroll the article.
    click("#btn-hue")
    page.keyboard.press("Escape")
    settle()
    assert geometry() == layout
    original = prose.inner_html()
    for n in (1, 2):
        begin(6210 if n == 1 else 22010)
        assert marks.count() >= 4
        assert geometry() == layout
        assert prose.inner_html() == original
        assert page.evaluate("""() => {
            const l = document.querySelector('.reading-imprint');
            return l.inert && !l.textContent && l.getAttribute('aria-hidden')==='true'
              && getComputedStyle(l).pointerEvents==='none'
              && Array.from(document.querySelectorAll('#probe a,#probe code')).every(el =>
                Array.from(el.getClientRects()).every(a => Array.from(l.children).every(row=>{
                  const r=row.getBoundingClientRect();
                  return r.right<=a.left+1 || r.left>=a.right-1 || r.top>=a.bottom-1 || r.bottom<=a.top+1;
                })));
        }""")
        if n == 1:
            first = sample()
        else:
            assert first != sample()
        tick(3410, 4)
        usable()
        expect(icon).to_have_attribute("href", "/assets/sen-pix1.png")
        expect(page.locator("[data-brand-name]")).to_have_text("奈亚的茶会")
        assert geometry() == layout
        tick(3610, 5)
        expect(icon).to_have_attribute("href", original_icon)
        tick(3410)
        assert geometry() == layout and original == prose.inner_html()
    assert all(url.startswith(ORIGIN + "assets/") for url in requests), requests
    print(
        f"PASS {width}: two waves, changing ink and face, stable layout, links and code, static assets only"
    )

    begin(22010)
    tick(3410, 4)
    page.evaluate("window.scrollBy({top:1750,behavior:'instant'})")
    settle()
    assert page.evaluate("""Array.from(document.querySelectorAll('.reading-imprint span')).some(el => {
        const r=el.getBoundingClientRect();return r.top>=80 && r.bottom<=innerHeight;
    })""")
    assert marks.count() < 50
    for w in (320, 390, 768, 844, 1024, 1100, 1440, width):
        page.set_viewport_size({"width": w, "height": 844})
        settle()
        check(4)
        usable()
        assert marks.count()
    prose.evaluate("""el => {
        el.insertAdjacentHTML('beforeend','<p id="late">玻璃窗后有一片新的玫瑰园。</p>');
        el.lastChild.scrollIntoView({block:'center',behavior:'instant'});
    }""")
    settle()
    assert page.locator("#late").evaluate("""el => {
        const a=el.getBoundingClientRect();
        return Array.from(document.querySelectorAll('.reading-imprint span')).some(row=>{
            const r=row.getBoundingClientRect(); return r.top>=a.top && r.bottom<=a.bottom;
        });
    }""")
    layout = geometry()
    click("#restore-ink")
    check()
    assert geometry() == layout
    tick(21000)
    begin(1010)
    page.keyboard.press("Escape")
    check()
    expect(reader).to_have_attribute("aria-pressed", "true")
    tick(21000)
    begin(1010)
    print(
        f"PASS {width}: reflow, scroll, late paragraphs, restore and Escape skip only one cycle"
    )

    # Inspect the exact selected string without writing to the OS clipboard.
    late = page.locator("#late")
    late.evaluate("""el => {
        const r=document.createRange();r.selectNodeContents(el);
        const s=getSelection();s.removeAllRanges();s.addRange(r);
    }""")
    page.wait_for_selector("html:not(.reading-cycle)")
    tick(70000)
    assert page.evaluate("getSelection().toString()") == late.inner_text()
    page.evaluate("getSelection().removeAllRanges()")
    settle()
    begin()
    box = page.locator("textarea[name=content]")
    box.fill("测试中的草稿，不发送。")
    tick(70000)
    assert box.input_value() == "测试中的草稿，不发送。"
    box.blur()
    begin()
    click("#btn-search")
    page.wait_for_selector("#search-modal.open")
    tick(60000)
    page.keyboard.press("Escape")
    begin()
    click("[data-lightbox]")
    page.wait_for_selector("#lightbox.open")
    tick(60000)
    page.keyboard.press("Escape")
    begin()
    click("#rail-zen")
    tick(60000)
    click("#rail-zen")
    begin()
    click("#btn-fx")
    tick(60000)
    click("#btn-fx")
    begin()
    for setting in ["reduced_motion", "forced_colors"]:
        page.emulate_media(
            **{setting: "reduce" if setting == "reduced_motion" else "active"}
        )
        page.wait_for_selector("html:not(.reading-cycle)")
        tick(60000)
        page.emulate_media(
            **{setting: "no-preference" if setting == "reduced_motion" else "none"}
        )
        settle()
        begin()
    print(
        f"PASS {width}: selection, comment draft, search, lightbox, focus, motion and high contrast"
    )

    click("#btn-hue")
    click("#book-ink")
    click("#book-auto")
    click("#book-gallery")
    tick(3410, 4)
    expect(page.locator("#book-preview")).to_be_visible()
    click("#book-preview")
    assert page.evaluate(
        "document.documentElement.matches('.inked:not(.reading-cycle):not(.faceless)')"
    )
    expect(marks).to_have_count(0)
    page.clock.fast_forward(9300)
    assert page.evaluate(
        "document.documentElement.matches('.inked:not(.reading-cycle)')"
    )
    tick(110)
    begin()
    click("#btn-hue")
    click("#book-reading")
    tick(60000)
    page.reload()
    tick(60000)
    expect(reader).to_have_attribute("aria-pressed", "false")
    assert page.evaluate("localStorage.alice_sen_reading==='0'")
    click("#btn-hue")
    click("#book-reading")
    page.keyboard.press("Escape")
    begin()
    click("#btn-dark")
    tick(60000)
    expect(page.locator(".reading-imprint")).to_have_count(0)
    click("#btn-dark")
    begin()
    click("#btn-hue")
    click("#book-slow")
    page.keyboard.press("Escape")
    tick(4610, 1)
    tick(1510, 2)
    tick(2410, 4)
    tick(2710, 5)
    tick(2410)
    tick(18010, 1)
    print(
        f"PASS {width}: independent palette, manual preview, opt-out reload, day/night, standard speed"
    )

    click("#book-slow")
    for key in ["auto", "gallery", "ink"]:
        click("#book-" + key)
    begin()
    tick(3410, 4)
    page.evaluate("window.sameDocument = true")
    click(".brand")
    page.wait_for_selector("#scene .landscape.visible img")
    expect(page.locator(".reading-imprint")).to_have_count(0)
    expect(icon).to_have_attribute("href", original_icon)
    expect(page.locator("[data-brand-name]")).to_have_text("爱丽丝的茶会")
    page.clock.fast_forward(4010)
    page.clock.fast_forward(3610)
    page.wait_for_selector('html[data-phase="2"]:not(.inked, .reading-cycle)')
    page.clock.fast_forward(3610)
    page.clock.fast_forward(3910)
    page.wait_for_selector('html.inked[data-phase="4"]:not(.reading-cycle)')
    click(".post-card-title a")
    page.wait_for_selector(".reading-imprint", state="attached")
    check()
    begin()
    expect(page.locator(".reading-imprint")).to_have_count(1)
    assert page.evaluate("window.sameDocument")
    print(
        f"PASS {width}: PJAX resets identity, clears the previous clock and remounts one reader"
    )
    page.route("**/sen-MirrorInk.woff2", lambda r: r.abort())
    page.reload()
    page.evaluate("document.fonts.ready")
    tick(6210)
    tick(2110)
    tick(3410)
    tick(22010)
    expect(page.locator("#restore-ink")).to_be_hidden()
    assert not errors, errors
    print(f"PASS {width}: a blocked decorative font leaves the original text visible")
    context.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        for width in (1440, 390):
            exercise(browser, width)
        browser.close()
