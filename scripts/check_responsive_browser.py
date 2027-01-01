"""Check product layout, theme, language and focus at practical viewport sizes.

Uses the local fixture, never the live traffic API or an actual driver link.
Run: OPTIMILE_TEST_CHROMIUM=/path/to/chromium python -m scripts.check_responsive_browser
"""
from __future__ import annotations
import os
from argparse import ArgumentParser
from pathlib import Path
from scripts.check_product_ui import settings_toggle, fixture_server, PNG


DIMENSIONS = [(320, 700), (568, 320), (740, 360), (844, 390), (375, 812), (390, 844), (580, 900), (768, 1024), (1024, 768), (1366, 768), (1440, 900), (1920, 1080)]


def verify_layout(page, role, width, height):
    page.set_viewport_size({"width": width, "height": height})
    page.wait_for_timeout(120)
    report = page.evaluate("""role=>{
      const toolbar = document.querySelector('.map-card-heading');
      const controls = toolbar.querySelector('.map-tools');
      const heading = toolbar.querySelector('h2');
      const map = document.querySelector(role==='driver'?'#driver-map':'#map');
      const bar = document.querySelector('.topbar');
      const logo=document.querySelector(".brand-logo").getBoundingClientRect();
      const brand=document.querySelector(".brand").getBoundingClientRect();
      // Identical transparent content bounds in both approved logo files.
      const visible={left:logo.x+logo.width*83/800,right:logo.x+logo.width*717/800,
        top:logo.y+logo.height*58/450,bottom:logo.y+logo.height*332/450};
      const logoClipped=visible.left<brand.left-0.5||visible.right>brand.right+0.5||
        visible.top<brand.top-0.5||visible.bottom>brand.bottom+0.5;
      const r = controls.getBoundingClientRect();
      const t = toolbar.getBoundingClientRect();
      const h = heading.getBoundingClientRect();
      return {
        overflow: document.documentElement.scrollWidth > innerWidth + 1,
        toolbarClipped: r.left<t.left-1 || r.right>t.right+1 || r.bottom>t.bottom+1,
        headingClipped: h.left<t.left-1 || h.right>t.right+1,
        mapHeight: map.clientHeight,
        headerWidth: bar.scrollWidth,
        logoClipped
      };
    }""", role)
    assert not report["overflow"], (role, width, height, report)
    assert not report["toolbarClipped"], (role, width, height, report)
    assert not report["headingClipped"], (role, width, height, report)
    assert report["mapHeight"] >= 250, (role, width, height, report)
    assert report["headerWidth"] <= width + 1, (role, width, height, report)
    assert not report["logoClipped"], (role, width, height, report)
    ratios=page.evaluate("""()=>{
      const css=getComputedStyle(document.documentElement);
      const color=n=>css.getPropertyValue(n).trim();
      const lum=h=>{
        const v=h.replace('#','');
        return [0,2,4].map((i)=>parseInt(v.slice(i,i+2),16)/255)
          .map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4)
          .reduce((s,x,i)=>s+x*[.2126,.7152,.0722][i],0);
      };
      const ratio=(a,b)=>{const x=lum(color(a)),y=lum(color(b));
        return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
      return [ratio('--text','--surface'), ratio('--muted','--surface'),
        ratio('--field-text','--field'),ratio('--accent-ink','--accent-soft')];
    }""")
    assert all(ratio>=4.5 for ratio in ratios), (role, width, height, ratios)


def check(screenshots=None):
    from playwright.sync_api import sync_playwright
    with fixture_server() as address, sync_playwright() as p:
        args = {"headless": True}
        if os.environ.get("OPTIMILE_TEST_CHROMIUM"):
            args.update(executable_path=os.environ["OPTIMILE_TEST_CHROMIUM"], args=["--no-sandbox"])
        browser = p.chromium.launch(**args)
        ctx = browser.new_context(viewport={"width":1440,"height":900}, reduced_motion="reduce")
        driver_ctx = browser.new_context(viewport={"width":1440,"height":900}, reduced_motion="reduce")
        page = ctx.new_page()
        driver = driver_ctx.new_page()
        errors = []
        for tab in (page, driver):
            tab.on("pageerror", lambda error: errors.append(str(error)))
            tab.route("https://tile.openstreetmap.org/**", lambda r: r.fulfill(status=200,content_type="image/png",body=PNG))
        try:
            page.goto(address + "/?workspace=classic")
            page.wait_for_function("document.querySelector('#map-wrap').dataset.routeState==='preview' && !document.querySelector('#run').disabled")
            page.locator('#offline-map').click()
            for language in ("en", "ar"):
                if page.locator("html").get_attribute("lang") != language: settings_toggle(page, "#language")
                for theme in ("dark", "light"):
                    if page.locator("html").get_attribute("data-theme") != theme: settings_toggle(page, "#theme")
                    for width,height in DIMENSIONS:
                        verify_layout(page,"planner",width,height)
                        if screenshots and (width,height) in [(390,844),(1440,900)]:
                            page.evaluate("window.scrollTo(0,0)")
                            page.screenshot(path=str(Path(screenshots)/f"planner-{language}-{theme}-{width}.png"),full_page=True)
            if page.locator("html").get_attribute("lang") != "en": settings_toggle(page, "#language")
            page.set_viewport_size({"width":1440,"height":900})
            page.locator("#vehicles").fill("2")
            page.locator("#fleet-options summary").click()
            page.locator("#capacity").fill("1")
            page.wait_for_function("!document.querySelector('#run').disabled")
            page.locator("#run").click()
            page.wait_for_function("!document.querySelector('#dynamic-start').hidden && !document.querySelector('#dynamic-start').disabled")
            page.locator("#dynamic-start").click()
            page.wait_for_function("!document.querySelector('#dynamic-controls').hidden && !document.querySelector('#fleet-shortcut').disabled")
            for language in ("en","ar"):
                if page.locator("html").get_attribute("lang") != language: settings_toggle(page, "#language")
                for theme in ("dark","light"):
                    if page.locator("html").get_attribute("data-theme") != theme: settings_toggle(page, "#theme")
                    for width,height in DIMENSIONS: verify_layout(page,"dispatcher",width,height)
            if page.locator("html").get_attribute("lang") != "en": settings_toggle(page, "#language")
            page.locator("#fleet-shortcut").click()
            row=page.locator('.fleet-link-row[data-vehicle="Vehicle 1"]')
            row.get_by_text("Create driver link",exact=True).click()
            row.locator(".fleet-link-preview").wait_for(state="visible")
            driver.goto(row.locator(".fleet-link-url").input_value())
            driver.wait_for_function("!document.querySelector('#driver-content').hidden")
            driver.locator("#driver-offline").click()
            for language in ("en","ar"):
                if driver.locator("html").get_attribute("lang") != language: settings_toggle(driver, "#language")
                for theme in ("dark","light"):
                    if driver.locator("html").get_attribute("data-theme") != theme: settings_toggle(driver, "#driver-theme")
                    for width,height in DIMENSIONS:
                        verify_layout(driver,"driver",width,height)
                        if screenshots and (width,height) in [(390,844),(1440,900)]:
                            driver.evaluate("window.scrollTo(0,0)")
                            driver.screenshot(path=str(Path(screenshots)/f"driver-{language}-{theme}-{width}.png"),full_page=True)
            assert not errors,errors
            print(f"PASS: {len(DIMENSIONS)*2*2*3} viewport/language/theme/role combinations; map, toolbar and navigation remain in bounds.")
        finally:
            browser.close()


if __name__=="__main__":
    parser=ArgumentParser()
    parser.add_argument("--screenshots")
    ns=parser.parse_args()
    if ns.screenshots: Path(ns.screenshots).mkdir(parents=True,exist_ok=True)
    check(ns.screenshots)
