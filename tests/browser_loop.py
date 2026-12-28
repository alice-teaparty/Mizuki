"""Regression tests for the story clock. Run against the local fixture only."""

import re
from datetime import datetime, timedelta, timezone

from playwright.sync_api import expect, sync_playwright

ORIGIN = "http://127.0.0.1:41783/"


def exercise(browser, width):
    context = browser.new_context(
        locale="zh-CN",
        user_agent="AliceBlog-Local-UI-Tests",
        color_scheme="dark",
        viewport={"width": width, "height": 844},
        has_touch=width < 600,
    )
    context.route(
        "**/*",
        lambda r: r.continue_() if r.request.url.startswith(ORIGIN) else r.abort(),
    )
    page = context.new_page()
    page.set_default_timeout(3500)
    errors, requests = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: requests.append(r.url))
    t = datetime(2026, 1, 1, tzinfo=timezone.utc)
    page.clock.install(time=t)
    page.clock.pause_at(t + timedelta(seconds=2))
    page.add_init_script("""if (!localStorage.alice_sen_cycle) {
      localStorage.alice_slides = '0'; // a previously paused daytime carousel
      localStorage.alice_sen_full = '0'; // Escape on 3.1.0
    }""")

    def click(q):
        # Native click dispatch keeps the JS clock frozen while images decode.
        page.locator(q).evaluate("button => button.click()")

    def expect_scene(phase, number, ink=False):
        expect(page.locator("#scene")).to_have_attribute("data-phase", str(phase))
        expect(page.locator("#number")).to_have_text(f"{number:02}")
        assert (
            page.evaluate("document.documentElement.classList.contains('inked')") == ink
        )
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")

    def ready():
        page.wait_for_selector("#scene .landscape.visible img")
        expect_scene(0, 1)

    def advance(ms, phase, number, ink=False):
        page.clock.fast_forward(ms)
        expect_scene(phase, number, ink)

    def all_switches(value):
        expect(
            page.locator(f'.story-settings button[aria-pressed="{value}"]')
        ).to_have_count(5)

    page.goto(ORIGIN)
    ready()
    all_switches("true")
    requests.clear()
    # Hover, keyboard focus, palette changes, and unrelated class mutations
    # must not silently stop the night clock or reset the countdown.
    page.locator("[data-dialogue]").dispatch_event(
        "pointerenter", {"pointerType": "mouse"}
    )
    page.locator("[data-dialogue]").focus()
    click("#btn-hue")
    advance(3200, 0, 1)
    click("#hue-reset")
    click("[data-hue='265']")
    for i in (1, 2, 3):
        advance(810 if i == 1 else 4010, 1, i)
        advance(3610, 2, i)
        advance(3610, 3, i)
        advance(3910, 4, i, True)
        advance(3910, 5, i, True)
        advance(4210, 6, i)
        advance(5410, 0, i)
        advance(3010, 0, i % 3 + 1)
    assert all(url.startswith(ORIGIN + "assets/") for url in requests), requests
    page.keyboard.press("Escape")
    print(
        f"PASS {width}: three complete loops, wrap, palette, legacy pause, static assets only"
    )

    for i in range(3):
        click("[data-next]")
        expect_scene(0, 2)
        click("#btn-dark")
        ready()
        expect(page.locator("[data-pause]")).to_have_attribute("aria-label", "继续轮播")
        advance(25000, 0, 1)
        click("#btn-dark")
        ready()
        advance(4010, 1, 1)
        advance(3610, 2, 1)
    page.keyboard.press("Escape")
    expect_scene(0, 1)
    all_switches("true")
    advance(3010, 0, 2)
    advance(4010, 1, 2)
    advance(3610, 2, 2)
    advance(3610, 3, 2)
    advance(3910, 4, 2, True)
    click("#restore-ink")
    all_switches("true")
    advance(3010, 0, 3)
    click("[data-pause]")
    advance(60000, 0, 3)
    click("[data-pause]")
    advance(4010, 1, 3)
    for _ in range(5):
        click("[data-dialogue]")
    expect_scene(6, 3)
    advance(5410, 0, 3)
    advance(3010, 0, 1)
    print(
        f"PASS {width}: day/night restarts, Escape, restore, pause/resume, final dialogue"
    )

    click("#btn-hue")
    click("#book-ink")
    click("#book-slow")
    advance(4010, 1, 1)
    advance(2610, 2, 1)
    click("#book-auto")
    advance(60000, 0, 1)
    click("#book-gallery")
    click("#book-reading")
    ready()
    page.reload()
    ready()
    all_switches("false")
    click("#btn-hue")
    for key in ("gallery", "auto", "slow", "ink", "reading"):
        click("#book-" + key)
    ready()
    all_switches("true")
    advance(4010, 1, 1)
    advance(3610, 2, 1)
    advance(3610, 3, 1)
    advance(3910, 4, 1, True)
    click("#book-ink")
    expect_scene(4, 1)
    click("#book-ink")
    expect_scene(4, 1, True)
    click("#book-auto")
    expect_scene(0, 1)
    click("#book-auto")
    advance(4010, 1, 1)
    advance(3610, 2, 1)
    advance(3610, 3, 1)
    advance(3910, 4, 1, True)
    page.emulate_media(reduced_motion="reduce")
    expect(page.locator("#btn-fx")).to_be_disabled()
    advance(60000, 0, 1)
    expect(page.locator("#mirror-veil")).to_be_hidden()
    page.emulate_media(reduced_motion="no-preference")
    expect(page.locator("#btn-fx")).to_be_enabled()
    advance(4010, 1, 1)
    click("#btn-fx")
    advance(60000, 0, 1)
    click("#btn-fx")
    advance(4010, 1, 1)
    advance(3610, 2, 1)
    advance(3610, 3, 1)
    advance(3910, 4, 1, True)
    click("#rail-zen")
    advance(60000, 0, 1)
    click("#rail-zen")
    expect(page.locator("#scene")).to_be_visible()
    page.wait_for_selector("#scene:not(.sleeping)")
    advance(4010, 1, 1)
    advance(3610, 2, 1)
    page.evaluate("window.scrollTo({top: 1100, behavior: 'instant'})")
    page.wait_for_selector("#scene.sleeping")
    expect_scene(2, 1)
    advance(3610, 3, 1)
    advance(3910, 4, 1, True)
    expect(page.locator("[data-brand-name]")).to_have_text("奈亚的茶会")
    assert page.evaluate("document.documentElement.classList.contains('faceless')")
    assert not page.evaluate("document.documentElement.classList.contains('sen-held')")
    advance(3910, 5, 1, True)
    advance(4210, 6, 1)
    advance(5410, 0, 1)
    expect(page.locator("[data-brand-name]")).to_have_text("爱丽丝的茶会")
    advance(3010, 0, 2)
    advance(4010, 1, 2)
    advance(3610, 2, 2)
    advance(3610, 3, 2)
    advance(3910, 4, 2, True)
    assert page.evaluate("window.scrollY > 900")
    print(f"PASS {width}: full cycle with the banner off screen, ink active on return")
    page.evaluate("window.scrollTo({top: 0, behavior: 'instant'})")
    page.wait_for_selector("#scene:not(.sleeping)")
    expect_scene(4, 2, True)
    click("[data-prev]")
    expect_scene(0, 1)
    advance(4010, 1, 1)
    advance(3610, 2, 1)
    advance(2650, 2, 1)
    click("#btn-search")
    expect(page.locator("#search-modal")).to_have_class(re.compile(r"\bopen\b"))
    advance(30000, 2, 1)
    page.keyboard.press("Escape")
    advance(800, 2, 1)
    advance(200, 3, 1)
    advance(2200, 3, 1)
    click("[data-pause]")
    advance(30000, 3, 1)
    click("[data-pause]")
    advance(1800, 4, 1, True)
    page.keyboard.press("Escape")
    expect_scene(0, 1)
    # Opening another page mid-sequence must discard its timer and ink.
    click("#mirror")
    for _ in range(3):
        click("[data-dialogue]")
    expect_scene(4, 1, True)
    page.evaluate("window.pjaxTest = true")
    click(".post-card-title a >> nth=0")
    page.wait_for_selector("body.is-article-page")
    page.clock.fast_forward(40000)
    assert page.evaluate(
        "window.pjaxTest && !document.documentElement.classList.contains('inked')"
    )
    assert not page.locator("#scene").count()
    click(".brand")
    ready()
    advance(4010, 1, 1)
    advance(3610, 2, 1)
    click("#book-auto")
    click("#mirror")
    advance(3610, 2, 1)
    page.evaluate("window.scrollTo({top:1100,behavior:'instant'})")
    page.wait_for_selector("#scene.sleeping")
    advance(3610, 3, 1)
    advance(3910, 4, 1, True)
    advance(3910, 5, 1, True)
    advance(4210, 0, 1)
    expect(page.locator("[data-brand-name]")).to_have_text("爱丽丝的茶会")
    advance(60000, 0, 1)
    page.evaluate("window.scrollTo({top:0,behavior:'instant'})")
    page.wait_for_selector("#scene:not(.sleeping)")
    # An optional flower can fail without breaking the illustration or clock.
    page.route("**/sen-orn-white.webp", lambda r: r.abort())
    page.reload()
    ready()
    click("#mirror")
    for _ in range(3):
        click("[data-dialogue]")
    expect_scene(4, 1, True)
    expect(page.locator("#scene .host")).to_have_css("opacity", "1")
    expect(page.locator("#scene .flourish")).to_have_css("content", "normal")
    assert page.locator("#scene .flourish").evaluate("e => e.naturalWidth > 0")
    print(f"PASS {width}: manual ink ends off screen, portrait survives a missing ornament")
    page.keyboard.press("Escape")
    # Long mixed titles can gain a line on desktop and lose one on phones.
    page.locator(".post-card-title a").first.evaluate(
        "el => { el.textContent='红茶与玻璃窗 Tea party 2026！'.repeat(12); }"
    )
    page.evaluate("document.fonts.load('16px MirrorInk')")
    page.evaluate(
        "window.scrollTo({top:document.body.scrollHeight,behavior:'instant'})"
    )
    page.wait_for_selector("#scene.sleeping")
    position = "() => [scrollY, document.documentElement.scrollHeight]"
    baseline = page.evaluate(position)
    click("#book-auto")
    advance(4010, 1, 1)
    advance(3610, 2, 1)
    advance(3610, 3, 1)
    advance(3910, 4, 1, True)
    assert page.evaluate(position) == baseline
    assert page.locator(".sen-measured").count() > 0
    page.set_viewport_size({"width": width, "height": 765})
    page.wait_for_timeout(80)
    assert page.locator(".sen-measured").count() > 0
    page.set_viewport_size({"width": width + 25, "height": 765})
    page.wait_for_selector(".sen-measured", state="detached")
    page.keyboard.press("Escape")
    expect_scene(0, 1)
    print(f"PASS {width}: footer anchor, long titles and resize cleanup")
    assert not errors, errors
    print(
        f"PASS {width}: modal and pause resume on time, article navigation discards timers"
    )
    print(
        f"PASS {width}: independent switches, reload, reduced motion, focus, scroll and return"
    )
    context.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        for width in (1440, 390):
            exercise(browser, width)
        browser.close()
