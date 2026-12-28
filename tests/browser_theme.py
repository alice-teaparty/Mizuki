"""Optional browser tests for tests/fixture.mjs --serve. Loopback traffic only."""

from __future__ import annotations

import re

from playwright.sync_api import expect, sync_playwright

ORIGIN = "http://127.0.0.1:41783"
HEADERS = {"Authorization": "Bearer local-fixture-only"}


def run():
    errors = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)
        context = browser.new_context(
            locale="zh-CN",
            color_scheme="light",
            user_agent="AliceBlog-Local-UI-Tests",
            viewport={"width": 1440, "height": 930},
        )
        context.route(
            "**/*",
            lambda r: (
                r.continue_()
                if r.request.url.startswith((ORIGIN + "/", "data:", "blob:"))
                else r.abort()
            ),
        )
        page = context.new_page()
        page.set_default_timeout(5800)
        page.on("pageerror", lambda err: errors.append(str(err)))
        root = page.locator("html")
        speech = page.locator("[data-line]")
        counter = page.locator("[data-slide-position]")

        def center(q):
            return page.locator(q).first.evaluate(
                "e=>{const r=e.getBoundingClientRect();return Math.abs(r.x+r.width/2-innerWidth/2)}"
            )

        def pick(hue):
            if not page.is_visible("#hue-popover.open"):
                page.click("#btn-hue")
            page.click(f"[data-hue='{hue}']")
            expect(page.locator("#hue-val")).to_have_text(f"{hue}°")
            page.keyboard.press("Escape")
            return page.locator(".filter-pill.active").first.evaluate(
                "e=>getComputedStyle(e).backgroundColor"
            )

        def settings(values):
            res = context.request.put(
                ORIGIN + "/api/v1/settings", headers=HEADERS, data=values
            )
            assert res.ok, res.text()

        raw = context.request.get(ORIGIN + "/api/v1/settings", headers=HEADERS).json()
        saved = {
            k: raw[k] for k in ["desktop_banners", "mobile_banners", "home_subtitles"]
        }
        try:
            settings(
                {
                    "home_subtitles": [
                        "停一停，等爱丽丝把这句话讲完。",
                        "再喝一杯红茶吧。",
                    ]
                }
            )
            page.goto(ORIGIN)
            page.mouse.move(0, 0)
            text = speech.inner_text()
            assert 0 < len(text) < len("停一停，等爱丽丝把这句话讲完。"), text
            expect(speech).to_have_text("停一停，等爱丽丝把这句话讲完。")
            assert page.locator(".nav-actions .icon-btn:visible").count() == 9
            assert page.locator(".float-rail-btn:visible").count() == 5
            assert page.locator(".filter-pill:visible").count() >= 7
            assert center("#hero-title") < 1
            assert center(".main-col") < 1
            assert page.locator("#wonderland-canvas").is_visible()
            for index in (1, 2):
                palette = {pick(n) for n in (265, 345, 232, 42, 318)}
                assert len(palette) == 5, palette
                pick(345 if index == 1 else 232)
                page.click("#btn-dark")
            expect(page.locator("#hue-val")).to_have_text("345°")
            page.reload()
            page.click("#btn-dark")
            expect(page.locator("#hue-val")).to_have_text("232°")
            page.click("#btn-hue")
            page.click("#hue-reset")
            expect(page.locator("#hue-val")).to_have_text("18°")
            page.click("#theme-auto")
            expect(root).not_to_have_class(re.compile(r"\bdark\b"))
            page.emulate_media(color_scheme="dark")
            expect(root).to_have_class(re.compile(r"\bdark\b"))
            page.emulate_media(color_scheme="light")
            page.keyboard.press("Escape")
            expect(page.locator("#hue-val")).to_have_text("345°")
            print(
                "PASS original controls, typewriter, 5 visible colors, independent day/night preferences and automatic mode"
            )
            page.reload()
            page.mouse.move(2, 88)
            expect(counter).to_have_text("1 / 4")
            expect(page.locator(".tea-crest")).to_be_visible()
            page.wait_for_timeout(12300)
            expect(counter).to_have_text("1 / 4", timeout=500)
            expect(counter).to_have_text("2 / 4", timeout=6000)
            page.click("[data-pause]")
            page.click("[data-next]")
            expect(counter).to_have_text("3 / 4")
            page.reload()
            expect(page.locator("[data-pause]")).to_have_attribute(
                "aria-label", "继续轮播"
            )
            page.mouse.move(2, 88)
            page.click("#btn-dark")
            scene = page.locator("#scene")
            expect(counter).to_have_text("1 / 3")
            expect(speech).to_have_text("你来啦。白兔先生刚刚坐下。")
            for key in ("auto", "ink", "slow", "gallery", "reading"):
                expect(page.locator("#book-" + key)).to_have_attribute(
                    "aria-pressed", "true"
                )
            page.click("#btn-hue")
            ink = re.compile(r"inked")
            expect(scene).to_have_attribute("data-phase", "1", timeout=5800)
            expect(speech).to_have_text("你也看见他了，对吧？")
            expect(scene).to_have_attribute("data-phase", "2", timeout=5000)
            expect(root).not_to_have_class(ink)
            expect(page.locator("#words .corrupt")).to_have_count(1)
            expect(scene).to_have_attribute("data-phase", "4", timeout=9200)
            expect(root).to_have_class(ink)
            assert "MirrorInk" not in page.locator("#book-auto").evaluate(
                "el => getComputedStyle(el).fontFamily"
            )
            page.keyboard.press(
                "Escape"
            )  # Close the palette without skipping the scene.
            expect(page.locator("#restore-ink")).to_be_visible()
            assert "MirrorInk" in page.locator(".filter-pill").first.evaluate(
                "el => getComputedStyle(el).fontFamily"
            )
            expect(page.locator("[data-brand-name]")).to_have_text("奈亚的茶会")
            expect(scene).to_have_attribute("data-phase", "6", timeout=9900)
            expect(root).not_to_have_class(ink)
            expect(speech).to_have_text("爱丽丝？那是你的名字呀。")
            expect(scene).to_have_attribute("data-phase", "0", timeout=7500)
            expect(counter).to_have_text("2 / 3", timeout=5500)
            expect(root).to_have_class(ink, timeout=17800)
            page.click("#restore-ink")
            expect(root).not_to_have_class(ink)
            expect(page.locator("#book-ink")).to_have_attribute("aria-pressed", "true")
            print(
                "PASS day rotation, persistent pause, automatic night scene, full-page ink and automatic recovery"
            )
            page.click("#btn-hue")
            page.click("#book-auto")
            page.keyboard.press("Escape")
            page.click("[data-mirror]")
            page.wait_for_timeout(3100)
            expect(scene).to_have_attribute("data-phase", "1", timeout=300)
            expect(scene).to_have_attribute("data-phase", "2", timeout=2500)
            page.click("[data-pause]")
            page.click("[data-dialogue]")
            expect(scene).to_have_attribute("data-phase", "3")
            expect(root).not_to_have_class(ink)
            page.click("[data-dialogue]")
            expect(scene).to_have_attribute("data-phase", "4")
            expect(root).to_have_class(ink)
            page.keyboard.press("Escape")
            expect(scene).to_have_attribute("data-phase", "0")
            expect(root).not_to_have_class(ink)
            page.click("#btn-hue")
            expect(page.locator("#book-ink")).to_have_attribute("aria-pressed", "true")
            page.click("#book-ink")
            page.click("#book-gallery")
            expect(counter).to_have_text("1 / 4")
            page.keyboard.press("Escape")
            page.click("[data-next]")
            expect(counter).to_have_text("2 / 4")
            page.click("[data-mirror]")
            expect(scene).to_have_attribute("data-phase", "1")
            page.keyboard.press("Escape")
            expect(counter).to_have_text("2 / 4")
            page.reload()
            for key, value in [
                ("slow", "true"),
                ("auto", "false"),
                ("gallery", "false"),
                ("ink", "false"),
            ]:
                expect(page.locator("#book-" + key)).to_have_attribute(
                    "aria-pressed", value
                )
            page.emulate_media(reduced_motion="reduce")
            expect(page.locator("#btn-fx")).to_be_disabled()
            expect(page.locator("#wonderland-canvas")).to_be_hidden()
            page.click("[data-mirror]")
            expect(scene).to_have_attribute("data-phase", "6")
            expect(speech).to_have_text("爱丽丝？那是你的名字呀。")
            page.keyboard.press("Escape")
            page.emulate_media(reduced_motion="no-preference")
            page.click("#btn-dark")
            print(
                "PASS slow mode, manual controls, Escape, optional night carousel, stored settings and reduced motion"
            )
            settings(
                {
                    "desktop_banners": [
                        "/assets/banner-d1.webp",
                        "/assets/nonexistent.webp",
                        "/assets/banner-d3.webp",
                    ],
                    "mobile_banners": ["/assets/banner-m2.webp"],
                    "home_subtitles": [
                        "想再陪你坐一会儿。" + "这是一句很长的茶会台词。" * 6
                    ],
                }
            )
            page.goto(ORIGIN)
            page.click("[data-next]")
            expect(counter).to_have_text("3 / 3")
            for w, h in (
                (1920, 920),
                (1440, 900),
                (1024, 768),
                (844, 390),
                (769, 850),
                (768, 1024),
                (390, 844),
                (320, 690),
            ):
                page.set_viewport_size({"width": w, "height": h})
                page.wait_for_timeout(150)
                assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
                assert center("#hero-title") < 1
                clearance = page.evaluate(
                    "document.querySelector('#scene .controls').getBoundingClientRect().top-document.querySelector('#scene .storyline').getBoundingClientRect().bottom"
                )
                assert clearance >= 0, (w, h, clearance)
                if w <= 768:
                    expect(page.locator("[data-next]")).to_be_hidden()
                    expect(page.locator(".hero-slide.current img")).to_have_attribute(
                        "src", "/assets/banner-m2.webp"
                    )
            print(
                "PASS failed image skipped, different list lengths, long dialogue at 8 sizes"
            )
            page.set_viewport_size({"width": 1440, "height": 920})
            page.evaluate("window.testPjax = true")
            page.locator(".post-card-title a").first.click()
            expect(page.locator("body")).to_have_class(re.compile("is-article-page"))
            assert page.evaluate("window.testPjax")
            page.click("#btn-hue")
            page.click("#book-preview")
            expect(root).to_have_class(ink)
            assert "MirrorInk" in page.locator(".prose p").first.evaluate(
                "el=>getComputedStyle(el).fontFamily"
            )
            page.click("#rail-zen")
            expect(root).not_to_have_class(ink)
            page.click("#rail-zen")
            page.click("#btn-hue")
            page.click("#book-preview")
            expect(root).to_have_class(ink)
            page.click(".brand")
            expect(scene).to_be_visible()
            expect(root).not_to_have_class(ink)
            assert page.evaluate("window.testPjax")
            print("PASS PJAX, article-only ink, focus mode and reset on navigation")
            page.goto(ORIGIN + "/posts/tea-0")
            for w in [320, 390, 768, 1024, 1440, 1920]:
                page.set_viewport_size({"width": w, "height": 918})
                for q in (".main-col", ".article-card", ".prose"):
                    assert center(q) <= 1, (q, w, center(q))
                assert (
                    page.locator(".article-card").first.bounding_box()["width"] <= 860
                )
            page.locator(".toc-card summary").click()
            assert center(".prose") <= 1
            print("PASS centered article and expanded contents at 6 sizes")
            assert not errors, errors
        finally:
            settings(saved)
            browser.close()


if __name__ == "__main__":
    run()
