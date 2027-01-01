"""Capture the real OptiMile UI with fictional test routes, never real deliveries.

Optional --basemap points to a local Cairo basemap JSON from an authorized
deployment. Its roads are used as a bidirectional visual test graph with
fictional speeds and delivery data; these screenshots are not model evaluation,
actual delivery estimates, or an assertion of road-network accuracy.
"""
from __future__ import annotations

import argparse
import json
import math
import os
from pathlib import Path

import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

from scripts.check_product_ui import settings_toggle, fixture_server, PNG
from src.localization.schema import Depot, RouteManifest, Stop


def visual_fixture(basemap, count):
    """Choose fictional locations on the largest connected visual road graph."""
    points, index, edges = [], {}, {}

    def node(point):
        key = tuple(point)
        if key not in index:
            index[key] = len(points)
            points.append(key)
        return index[key]

    def inside(point):
        return 30.03 <= point[0] <= 30.09 and 31.22 <= point[1] <= 31.30

    for lines in basemap["roads"].values():
        for line in lines:
            for a, b in zip(line, line[1:]):
                if not (inside(a) and inside(b)):
                    continue
                u, v = node(a), node(b)
                if u == v:
                    continue
                meters = 111000 * math.hypot(
                    a[0] - b[0], (a[1] - b[1]) * math.cos(math.radians(a[0]))
                )
                # Test-only synthetic speed, deliberately not real route data.
                seconds = max(1, meters / 5.5)
                edges[u, v] = min(edges.get((u, v), math.inf), seconds)
                edges[v, u] = min(edges.get((v, u), math.inf), seconds)
    if not edges:
        raise ValueError("The basemap has no usable Cairo test roads")
    coords = np.array(points)
    pairs = np.array(list(edges))
    seconds = np.array(list(edges.values()))
    graph = coo_matrix((seconds, (pairs[:, 0], pairs[:, 1])), shape=(len(coords), len(coords))).tocsr()
    _, labels = connected_components(graph, directed=False)
    keep = np.flatnonzero(labels == np.argmax(np.bincount(labels)))
    if len(keep) <= count:
        raise ValueError("The test graph has too few connected points")
    remap = np.full(len(coords), -1)
    remap[keep] = np.arange(len(keep))
    mask = (remap[pairs[:, 0]] >= 0) & (remap[pairs[:, 1]] >= 0)
    pairs, seconds, coords = remap[pairs[mask]], seconds[mask], coords[keep]
    graph = {"coords": coords, "rows": pairs[:, 0], "cols": pairs[:, 1], "base_seconds": seconds}
    rng = np.random.default_rng(20261231)
    depot_idx = int(np.argmin(np.linalg.norm(coords - [30.055, 31.247], axis=1)))
    dist = np.linalg.norm(coords - coords[depot_idx], axis=1)
    selected = [depot_idx]
    for _ in range(count):
        candidates = np.flatnonzero(dist >= .003)
        i = int(rng.choice(candidates)) if len(candidates) else int(np.argmax(dist))
        selected.append(i)
        dist = np.minimum(dist, np.linalg.norm(coords - coords[i], axis=1))
    depot = Depot("CAI", *map(float, coords[selected[0]]), "Cairo")
    stops = tuple(Stop(f"DEL-{n:03d}", *map(float, coords[i]), int(rng.integers(1, 4)),
                       1000, 1000, "Cairo", False)
                  for n, i in enumerate(selected[1:], 1))
    manifest = RouteManifest(f"ui-fixture-{count}", depot, stops, "simulation", "test",
                             departure_date="2026-12-31", departure_time="08:00")
    return graph, manifest


def capture(output, basemap_file, count=30, vehicles=3, width=1440, height=900):
    from playwright.sync_api import sync_playwright

    dest = Path(output)
    dest.mkdir(parents=True, exist_ok=True)
    if basemap_file:
        basemap = json.loads(Path(basemap_file).read_text(encoding="utf-8"))
        graph, manifest = visual_fixture(basemap, count)
    else:
        basemap, graph, manifest = None, None, None
        count, vehicles = 2, 2
    errors = []

    def snap(page, filename, full=False):
        page.evaluate("window.scrollTo({top:0,behavior:'instant'})")
        page.wait_for_timeout(350)
        page.screenshot(path=str(dest / filename), full_page=full, animations="disabled")

    with fixture_server(graph, manifest, basemap) as address, sync_playwright() as p:
        options = {"headless": True}
        if executable := os.environ.get("OPTIMILE_TEST_CHROMIUM"):
            options.update(executable_path=executable, args=["--no-sandbox"])
        browser = p.chromium.launch(**options)
        ctx = browser.new_context(viewport={"width": width, "height": height}, reduced_motion="reduce")
        driver_ctx = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True,
                                         has_touch=True, reduced_motion="reduce")
        page = ctx.new_page()
        driver = driver_ctx.new_page()
        for tab in (page, driver):
            tab.on("pageerror", lambda err: errors.append(str(err)))
            tab.route("https://tile.openstreetmap.org/**",
                      lambda r: r.fulfill(status=200, content_type="image/png", body=PNG))
        try:
            page.goto(address + "/?workspace=classic")
            page.wait_for_function("document.querySelector('#map-wrap').dataset.routeState==='preview' && !document.querySelector('#run').disabled", timeout=90000)
            page.locator("#offline-map").click()
            page.locator("#vehicles").fill(str(vehicles))
            page.locator("#fleet-options summary").click()
            page.locator("#capacity").fill(str(math.ceil(count / vehicles)))
            page.locator("#fleet-options summary").click()
            snap(page, "01-planner.png")
            page.set_viewport_size({"width":390,"height":844})
            page.wait_for_timeout(250)
            page.locator("#fit").click()
            snap(page,"10-planner-mobile.png",full=True)
            page.set_viewport_size({"width":width,"height":height})
            page.wait_for_timeout(250)
            page.locator("#fit").click()
            page.locator("#run").click()
            page.wait_for_function("!document.querySelector('#dynamic-start').hidden && !document.querySelector('#dynamic-start').disabled", timeout=120000)
            assert page.locator("#metric-stops").inner_text() == str(count)
            page.wait_for_function("document.querySelector('#map-wrap').dataset.routeState==='complete'", timeout=90000)
            snap(page, "02-optimized.png")
            page.locator("#dynamic-start").click()
            page.wait_for_function("!document.querySelector('#dynamic-controls').hidden && !document.querySelector('#fleet-shortcut').disabled", timeout=90000)
            snap(page, "03-dispatcher-dark.png")
            settings_toggle(page, "#theme")
            snap(page, "04-dispatcher-light.png")
            settings_toggle(page, "#theme")
            settings_toggle(page, "#language")
            snap(page, "05-dispatcher-arabic.png")
            settings_toggle(page, "#language")
            page.locator("#dynamic-vehicle").select_option("Vehicle 1")
            assert page.locator("#dynamic-table tr:not([hidden])").count() == int(page.locator("#metric-stops").inner_text())
            snap(page, "06-vehicle-selected.png")
            page.set_viewport_size({"width":390,"height":844})
            page.wait_for_timeout(250)
            page.locator("#fit").click()
            snap(page,"11-selected-mobile.png",full=int(page.locator("#metric-stops").inner_text())<=30)
            page.locator("#dynamic-vehicle").select_option("")
            snap(page,"12-dispatcher-mobile.png",full=count<=30)
            page.set_viewport_size({"width":width,"height":height})
            page.wait_for_timeout(250)
            page.locator("#fit").click()
            page.locator("#dynamic-panel").scroll_into_view_if_needed()
            page.locator("#dynamic-panel").screenshot(path=str(dest / "07-deliveries.png"))
            page.locator("#fleet-shortcut").click()
            row = page.locator('.fleet-link-row[data-vehicle="Vehicle 1"]')
            row.get_by_text("Create driver link", exact=True).click()
            row.locator(".fleet-link-preview").wait_for(state="visible")
            # Never include the private capability in any screenshot.
            driver.goto(row.locator(".fleet-link-url").input_value())
            driver.wait_for_function("!document.querySelector('#driver-content').hidden")
            driver.locator("#driver-offline").click()
            snap(driver, "08-driver-mobile.png", full=int(driver.locator("#driver-pending").inner_text())<=30)
            driver.set_viewport_size({"width": width, "height": height})
            driver.wait_for_timeout(250)
            driver.locator("#driver-fit").click()
            snap(driver, "09-driver-desktop.png")
            assert not errors, errors
            print(f"PASS: captured actual workspace with {count} fictional stops / {vehicles} vehicles.")
        finally:
            browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True)
    parser.add_argument("--basemap", default=None)
    parser.add_argument("--stops", type=int, default=30, choices=range(6, 101))
    parser.add_argument("--vehicles", type=int, default=3, choices=range(1, 7))
    parser.add_argument("--width", type=int, default=1440)
    parser.add_argument("--height", type=int, default=900)
    args = parser.parse_args()
    capture(args.output, args.basemap, args.stops, args.vehicles, args.width, args.height)
