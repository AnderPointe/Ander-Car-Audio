"""Additional guest regression checks and unmasked light/dark screenshot evidence."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from browser_support import launch_chromium, OUT

URL = "http://localhost:3123/studio/local"
output = Path(OUT)
errors = []

def capture(page, surface, device, theme):
    folder = output / device / theme
    folder.mkdir(parents=True, exist_ok=True)
    page.screenshot(path=str(folder / (surface + ".png")), animations="disabled")

def watch(page):
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)

with sync_playwright() as p:
    browser = launch_chromium(p)
    for device, width, height in [("desktop", 1440, 900), ("tablet", 820, 1180), ("mobile", 390, 844)]:
        context = browser.new_context(viewport={"width": width, "height": height}, device_scale_factor=1)
        page = context.new_page()
        watch(page)
        for surface, selector in [("dashboard", ".dash"), ("manufacturers", ".brand-library")]:
            page.goto(URL + "/" + surface, wait_until="domcontentloaded")
            root = page.locator(selector)
            expect(root).to_be_visible(timeout=20000)
            if surface == "dashboard":
                expect(page.locator("[data-testid=dash-grid]")).to_be_visible()
                expect(page.locator("[data-garage-viewport] canvas")).to_be_visible(timeout=20000)
                page.wait_for_function("() => !!document.querySelector('[data-garage-viewport]')?.getAttribute('data-camera')", timeout=20000)
            else:
                expect(page.get_by_role("article")).to_have_count(61)
            for theme in ["light", "dark"]:
                if root.get_attribute("data-theme") != theme:
                    page.get_by_role("button", name="Switch to " + theme + " theme").click()
                expect(root).to_have_attribute("data-theme", theme)
                assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
                capture(page, surface, device, theme)
                print("PASS  " + device + " " + surface + " " + theme + " screenshot and layout")
            page.reload(wait_until="domcontentloaded")
            expect(page.locator(selector)).to_have_attribute("data-theme", "dark")
            print("PASS  " + device + " " + surface + " theme persists")
        page.get_by_role("button", name="Subwoofers", exact=True).click()
        page.get_by_label("Search manufacturers").fill("Sundown")
        expect(page.get_by_role("article")).to_have_count(1)
        page.get_by_role("button", name="Exclusive", exact=True).click()
        page.get_by_role("button", name="Prefer Sundown Audio").click()
        page.reload(wait_until="domcontentloaded")
        expect(page.get_by_role("button", name="Exclusive", exact=True)).to_have_attribute("aria-pressed", "true")
        page.get_by_role("button", name="Subwoofers", exact=True).click()
        expect(page.get_by_role("button", name="Remove preference for Sundown Audio")).to_have_attribute("aria-pressed", "true")
        print("PASS  " + device + " exclusive category preference persists")
        page.get_by_role("button", name="Clear category preferences").click()
        page.reload(wait_until="domcontentloaded")
        page.get_by_role("button", name="Subwoofers", exact=True).click()
        expect(page.get_by_text("Category override", exact=True)).to_be_visible()
        expect(page.get_by_role("button", name="Prefer Sundown Audio")).to_have_attribute("aria-pressed", "false")
        print("PASS  " + device + " explicit empty override persists")
        if device == "desktop":
            page.goto(URL + "/enclosure", wait_until="domcontentloaded")
            width_input = page.locator("#ctl-box-width")
            expect(width_input).to_be_visible()
            width_input.fill("40")
            width_input.press("Tab")
            page.reload(wait_until="domcontentloaded")
            expect(width_input).to_have_value("40")
            expect(page.locator("canvas").first).to_be_visible(timeout=20000)
            print("PASS  enclosure dimension persists and canvas mounts")
        context.close()
    # Screenshot evidence at the remaining required resolutions (reference desktop, Full HD, ultrawide),
    # both themes, for the dashboard and the manufacturer library.
    for device, width, height in [("reference", 1408, 1056), ("fhd", 1920, 1080), ("ultrawide", 5120, 1440)]:
        context = browser.new_context(viewport={"width": width, "height": height}, device_scale_factor=1)
        page = context.new_page()
        watch(page)
        for surface, selector in [("dashboard", ".dash"), ("manufacturers", ".brand-library")]:
            page.goto(URL + "/" + surface, wait_until="domcontentloaded")
            root = page.locator(selector)
            expect(root).to_be_visible(timeout=20000)
            if surface == "dashboard":
                page.wait_for_function("() => !!document.querySelector('[data-garage-viewport]')?.getAttribute('data-camera')", timeout=30000)
            else:
                expect(page.get_by_role("article")).to_have_count(61)
            for theme in ["light", "dark"]:
                if root.get_attribute("data-theme") != theme:
                    page.get_by_role("button", name="Switch to " + theme + " theme").click()
                expect(root).to_have_attribute("data-theme", theme)
                assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
                capture(page, surface, device, theme)
                print("PASS  " + device + " " + surface + " " + theme + " screenshot and layout")
        context.close()
    browser.close()
assert not errors, errors
print("PASS  no unexpected console or page errors")
