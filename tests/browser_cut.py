"""Check the last frame before each cut and the very first one after it."""

from datetime import datetime, timedelta, timezone

from playwright.sync_api import sync_playwright

ORIGIN = "http://127.0.0.1:41783/"


def exercise(browser, width):
    context = browser.new_context(
        user_agent="AliceBlog-Local-UI-Tests",
        locale="zh-CN",
        color_scheme="dark",
        viewport={"width": width, "height": 844},
        has_touch=width < 769,
    )
    context.route(
        "**/*",
        lambda r: r.continue_() if r.request.url.startswith(ORIGIN) else r.abort(),
    )
    page = context.new_page()
    page.set_default_timeout(5000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    start = datetime(2026, 1, 1, tzinfo=timezone.utc)
    page.clock.install(time=start)
    page.clock.pause_at(start + timedelta(seconds=2))
    page.goto(ORIGIN)
    page.wait_for_selector('#scene[style*="--ivory-rose"] .stage[style*="--reflection"]')
    page.evaluate('document.fonts.load("16px MirrorInk")')
    jump = page.clock.fast_forward

    def click(q):
        page.locator(q).first.evaluate("el => el.click()")

    def check(phase, cut=None, ink=True):
        s = page.evaluate("""() => {
          const h=document.documentElement, el=s=>document.querySelector(s),
            css=s=>getComputedStyle(el(s));
          return {
            phase: +h.dataset.phase, cut:h.dataset.cut || null,
            guest: +css('.guest').opacity,
            faces: ['.host','.mini-face .shadow','.brand .sen-shadow',
              '.sen-portrait .sen-shadow','.footer .sen-shadow'].map(s=>+css(s).opacity),
            eye: css('.mirror-gaze').visibility,
            rose: css('.flourish').content,
            title: el('[data-brand-name]').textContent,
            ink: h.classList.contains('inked'),
            strips: css('.rift').clipPath,
            x: el('#scene').style.getPropertyValue('--rift-x'),
            crop: [css('.visible .scene-art').objectPosition,css('.host').backgroundPosition],
            fits: h.scrollWidth <= innerWidth,
          };
        }""")
        assert s["phase"] == phase and s["cut"] == cut, s
        assert s["guest"] == int(phase >= 2), s
        assert s["faces"] == [int(phase >= 4)] * 5, s
        assert s["eye"] == ("visible" if phase in (4, 5) else "hidden"), s
        assert ("orn-white" in s["rose"]) == (phase < 4), s
        assert s["title"] == ("奈亚的茶会" if phase >= 4 else "爱丽丝的茶会"), s
        assert s["ink"] == (ink and phase in (4, 5)), s
        assert s["strips"].startswith("polygon") == bool(cut), s
        assert bool(s["x"]) == bool(cut), s
        assert s["fits"] and s["crop"][0] == s["crop"][1], s
        return s

    check(0)
    jump(4000)
    jump(3450)
    check(1, "guest")
    jump(149)
    check(1, "guest")
    jump(1)
    check(2)
    jump(3600)
    jump(3479)
    check(3)
    jump(130)
    before = check(3, "reveal")
    click("[data-pause]")
    jump(30000)
    check(3)
    click("[data-pause]")
    assert check(3, "reveal")["x"] == before["x"]
    jump(290)
    check(3, "reveal")
    jump(1)
    check(4)
    jump(3900)
    check(5)
    jump(4200)
    check(6)
    jump(5399)
    check(6, "return")
    jump(1)
    check(0)
    print(f"PASS {width}: exact cut boundaries, portraits, eye, flowers and pause")

    # Force the two ends of the allowed range without flaky probability checks.
    cuts = []
    for roll, duration in [(0, 300), (0.999, 420)]:
        page.evaluate("v => { Math.random = () => v; }", roll)
        click("#mirror")
        click("[data-dialogue]")
        click("[data-dialogue]")
        jump(3900 - duration - 1)
        check(3)
        jump(1)
        cuts.append(check(3, "reveal"))
        page.keyboard.press("Escape")
        check(0)
    assert cuts[0]["strips"] != cuts[1]["strips"]
    assert float(cuts[0]["x"]) * float(cuts[1]["x"]) < 0
    print(f"PASS {width}: 300 and 420 ms limits, varied offsets and Escape cleanup")

    click("#book-ink")
    click("#mirror")
    click("[data-dialogue]")
    click("[data-dialogue]")
    jump(3600)
    check(3, "reveal")
    click("#btn-search")
    jump(7000)
    check(3)
    page.keyboard.press("Escape")
    jump(300)
    check(4, ink=False)
    click("#mirror")
    click("#mirror")
    jump(3500)
    check(1, "guest")
    click("#btn-dark")
    jump(6000)
    assert page.evaluate("!document.documentElement.matches('.dark,.faceless,.inked,[data-cut]')")
    click("#btn-dark")
    page.wait_for_selector('#scene .stage[style*="--reflection"]')
    click("#mirror")
    jump(3500)
    check(1, "guest")
    click(".post-card-title a")
    page.wait_for_selector("body.is-article-page")
    jump(500)
    assert page.evaluate("!document.documentElement.matches('[data-cut],[data-plate],.faceless')")
    assert not errors, errors
    print(f"PASS {width}: opt-out, modal, day change and navigation during cuts")
    context.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        for size in (1440, 1024, 800, 390):
            exercise(b, size)
        b.close()
