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
            page.wait_for_timeout(10800)
            expect(counter).to_have_text("1 / 4", timeout=500)
            expect(counter).to_have_text("2 / 4", timeout=4800)
            page.click("[data-pause]")
            page.click("[data-next]")
            expect(counter).to_have_text("3 / 4")
            page.click("[data-mirror]")
            expect(page.locator(".through.disturbed")).to_be_visible()
            page.wait_for_timeout(2150)
            expect(page.locator(".through.disturbed")).to_be_visible()
            expect(speech).to_have_text("你在找谁？")
            page.click("[data-dialogue]")
            expect(speech).to_have_text("镜子里还有一个空位。")
            page.click("#btn-dark")
            expect(speech).to_have_text("镜子里还有一个空位。")
            page.click("#btn-fx")
            expect(speech).to_have_text("镜子里还有一个空位。")
            expect(page.locator("[data-mirror]")).to_have_attribute(
                "aria-pressed", "true"
            )
            page.keyboard.press("Escape")
            expect(page.locator(".through")).to_have_count(0)
            expect(counter).to_have_text("3 / 4")
            page.click("#rail-fx")
            page.wait_for_timeout(12600)
            expect(counter).to_have_text("3 / 4", timeout=500)
            page.reload()
            expect(page.locator("[data-pause]")).to_have_attribute(
                "aria-label", "继续轮播"
            )
            page.emulate_media(reduced_motion="reduce")
            expect(page.locator("#btn-fx")).to_be_disabled()
            expect(page.locator("#wonderland-canvas")).to_be_hidden()
            page.click("[data-mirror]")
            expect(speech).to_have_text("你在找谁？")
            expect(page.locator(".disturbed")).to_have_count(0)
            page.keyboard.press("Escape")
            page.emulate_media(reduced_motion="no-preference")
            print(
                "PASS slow rotation, 3.36 s mirror dialogue, pause, theme change, escape, reduced motion and persistence"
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
                    "document.querySelector('.hero-tools').getBoundingClientRect().top-document.querySelector('.hero-line span').getBoundingClientRect().bottom"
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
