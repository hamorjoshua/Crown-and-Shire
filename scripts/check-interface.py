"""Check the mobile interface in Chromium, optionally updating the after screenshots."""

import argparse
import json
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


UI = Path(__file__).resolve().parents[1] / "docs" / "ui"
PHONE_WIDTHS = (360, 390, 430)
GEOMETRY = """() => {
  if (document.documentElement.scrollWidth > document.documentElement.clientWidth) return 'Page exceeds viewport';
  for (const register of document.querySelectorAll('.land-table')) {
    const inset = parseFloat(getComputedStyle(register.parentElement).paddingRight);
    if (register.getBoundingClientRect().right > register.parentElement.getBoundingClientRect().right - inset + 1) {
      return 'Land register exceeds panel inset';
    }
  }
  for (const header of document.querySelectorAll('.panel-header')) {
    const box = header.getBoundingClientRect();
    const children = [...header.children].filter(child => child.getClientRects().length);
    for (const child of children) {
      const region = child.getBoundingClientRect();
      if (region.left < box.left + 23 || region.right > box.right - 23) return 'Tight heading inset: ' + header.textContent.trim();
    }
    for (const [side, horizontal, vertical] of [['::before', 'left', 'top'], ['::after', 'right', 'bottom']]) {
      const corner = getComputedStyle(header, side);
      const inset = parseFloat(corner[horizontal]);
      if (inset < 4 || parseFloat(corner[vertical]) < 4) return 'Corner too close to frame: ' + header.textContent.trim();
      const clearance = inset + parseFloat(corner.width) + 8;
      if (children.some(child => Math.abs(box[horizontal] - child.getBoundingClientRect()[horizontal]) < clearance - 1)) {
        return 'Corner too close to heading content: ' + header.textContent.trim();
      }
    }
  }
  for (const button of document.querySelectorAll('button')) {
    if (!button.getClientRects().length) continue;
    const box = button.getBoundingClientRect();
    const card = button.closest('.panel, .masthead, .site-header');
    const container = card?.getBoundingClientRect();
    const label = button.textContent.trim() || button.getAttribute('aria-label');
    if (box.width < 44 || box.height < 44) return 'Small target: ' + label;
    if (container && (box.right > container.right + 1 || box.left < container.left - 1))
      return 'Outside card: ' + label;
    if (button.scrollWidth > button.clientWidth + 1) return 'Overflow inside button: ' + label;
    const range = document.createRange();
    range.selectNodeContents(button);
    for (const content of range.getClientRects()) {
      if (content.width && (content.left < box.left - 1 || content.right > box.right + 1))
        return 'Clipped button contents: ' + label;
    }
  }
  const pins = [...document.querySelectorAll('.map-pin')].map(pin => pin.getBoundingClientRect());
  for (const label of document.querySelectorAll('.pin-label')) {
    const map = label.closest('.realm-map').getBoundingClientRect();
    const box = label.getBoundingClientRect();
    if (box.left < map.left + 15 || box.right > map.right - 15) return 'Map label too close to frame';
  }
  for (const [i, a] of pins.entries()) {
    if (pins.slice(i + 1).some(b => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom))
      return 'Map targets overlap';
  }
  const receipts = document.querySelector('#receipts:not([hidden])');
  const nav = document.querySelector('.main-nav');
  if (receipts && getComputedStyle(nav).position === 'fixed'
    && receipts.getBoundingClientRect().bottom > nav.getBoundingClientRect().top - 7) return 'Receipts too close to navigation';
  return '';
}"""


def check_widths(page, name, widths=range(360, 431)):
    page.locator("img.woodcut, img.block-print").evaluate_all("plates => Promise.all(plates.map(plate => plate.decode()))")
    for width in widths:
        page.set_viewport_size({"width": width, "height": 844})
        problem = page.evaluate(GEOMETRY)
        assert not problem, f"{name} at {width}px: {problem}"
    page.set_viewport_size({"width": 390, "height": 844})


def tab(page, name):
    page.locator(f'.main-nav [data-value="{name}"]').click()


def check_view(page, save, name, selector, screenshots):
    page.evaluate("window.scrollTo(0, 0)")
    page.evaluate("document.fonts.ready")
    check_widths(page, f"{save}/{name}")
    assert 0 <= page.locator(selector).bounding_box()["y"] < 844
    expect(page.get_by_role("button", name="How this works", exact=True)).to_have_count(0)
    if screenshots:
        path = UI / "after" / save / f"{name}.png"
        path.parent.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=path, full_page=True)


def check_hearing(page):
    toggle = page.get_by_role("button", name="Compare grain forecasts")
    toggle.click()
    options = page.locator('[data-action="rule"] strong').all_text_contents()
    assert page.locator(".outlook-option > strong").all_text_contents() == options
    for forecast in page.locator(".outlook-option").all():
        lines = forecast.locator(".directive-outlook").all_text_contents()
        assert lines
        for line in lines:
            for change in line.split(" · "):
                if " → " in change:
                    before, after = change.split(" → ")
                    assert before.split()[-1] != after.strip(), line
    toggle.click()


def check_opening_decisions(page, opening):
    def saved():
        return page.evaluate("JSON.parse(localStorage.getItem('crown-and-shire-v1'))")

    tab(page, "realm")
    page.get_by_role("button", name="Hear petition").tap()
    expect(page.locator("#hearing")).to_be_focused()
    page.locator('[data-action="rule"][data-value="relief"]').tap()
    assert saved()["silver"] == opening["silver"] - 24
    expect(page.get_by_role("status")).to_contain_text("Ruling recorded")
    page.locator('[data-action="rule"][data-value="uphold"]').tap()
    greenholt = next(shire for shire in saved()["shires"] if shire["id"] == "greenholt")
    assert greenholt["tollFranchiseUntil"] == opening["turn"] + 6
    expect(page.locator(".petition-empty")).to_contain_text("The court is quiet")

    tab(page, "council")
    page.locator('[data-action="policy"][data-value="roads"]').tap()
    assert saved()["nextPolicy"] == "roads"
    page.locator('.commission-picker [data-value="reedmere"]').tap()
    page.get_by_role("button", name="Build Granary, 30 silver", exact=True).tap()
    assert saved()["silver"] == opening["silver"] - 24 + 12 - 30
    season_art = page.locator(".page-title .block-print")
    almanac = {season_art.get_attribute("src")}
    for _ in range(2):
        page.get_by_role("button", name="Advance one season").tap()
        almanac.add(season_art.get_attribute("src"))
    assert len(almanac) == 3
    state = saved()
    reedmere = next(shire for shire in state["shires"] if shire["id"] == "reedmere")
    assert "granary" in reedmere["built"] and state["policy"] == "roads"


def check_undo_receipts(browser, url):
    context = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True)
    page = context.new_page()
    page.clock.install(time=1_000_000)
    page.clock.pause_at(1_001_000)
    fixture = json.loads((UI / "saves/new.json").read_text())
    fixture.update(speed=1, elapsed=23999)
    page.add_init_script("""if (!localStorage.getItem('crown-and-shire-v1'))
      localStorage.setItem('crown-and-shire-v1', """ + json.dumps(json.dumps(fixture)) + ");")
    page.goto(url)

    def saved():
        return page.evaluate("JSON.parse(localStorage.getItem('crown-and-shire-v1'))")

    page.get_by_role("button", name="Hear petition").tap()
    assert page.locator('[data-action="rule"] > svg').count() == 0
    page.locator('[data-action="rule"][data-value="relief"]').tap()
    page.reload()
    undo_ruling = page.get_by_role("button", name="Undo Reedmere · Buy relief grain")
    expect(undo_ruling).to_be_visible()
    page.clock.run_for(200)
    assert saved()["turn"] == fixture["turn"]
    tab(page, "council")
    page.locator('[data-action="policy"][data-value="roads"]').tap()
    page.locator('.commission-picker [data-value="reedmere"]').tap()
    page.get_by_role("button", name="Build Granary, 30 silver", exact=True).tap()
    check_widths(page, "Multiple decision receipts", PHONE_WIDTHS)
    undo_ruling.tap()
    assert saved()["silver"] == fixture["silver"] - 30
    assert len(saved()["petitions"]) == len(fixture["petitions"])
    assert saved()["nextPolicy"] == "roads"
    page.get_by_role("button", name="Undo Reedmere · Granary commissioned.").tap()
    assert saved()["silver"] == fixture["silver"]
    page.clock.run_for(7999)
    undo_policy = page.get_by_role("button", name="Undo Open the roads", exact=False)
    expect(undo_policy).to_be_visible()
    page.clock.run_for(201)
    expect(undo_policy).to_have_count(0)
    assert saved()["turn"] == fixture["turn"] + 1
    assert saved()["policy"] == "roads"
    tab(page, "council")
    page.locator('[data-action="policy"][data-value="levy"]').tap()
    page.get_by_role("button", name="Advance one season").tap()
    assert saved()["policy"] == "levy"
    page.reload()
    expect(page.locator("#receipts button")).to_have_count(0)
    context.close()
    print("Undo, reload, expiry and season advance: passed", flush=True)


def check_return_report(browser, url):
    context = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True)
    page = context.new_page()
    page.clock.install(time=1_000_000)
    fixture = json.loads((UI / "saves/new.json").read_text())
    fixture.update(speed=0, awayEnabled=True, savedAt=400_000)
    context.add_init_script("localStorage.setItem('crown-and-shire-v1', " + json.dumps(json.dumps(fixture)) + ");")
    page.goto(url)
    report = page.get_by_role("region", name="While you were away")
    expect(report).to_be_visible()
    check_widths(page, "Return report", PHONE_WIDTHS)
    report.get_by_role("button", name="Dismiss return report").tap()
    expect(report).to_have_count(0)
    context.close()
    print("Return report: passed", flush=True)


def run(browser, save, url, screenshots):
    context = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=1,
                                  has_touch=True, is_mobile=True, reduced_motion="reduce")
    raw = (UI / "saves" / f"{save}.json").read_text()
    state = json.loads(raw)
    context.add_init_script("localStorage.setItem('crown-and-shire-v1', " + json.dumps(raw) + ");")
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(url)
    check_view(page, save, "realm", ".board-panel", screenshots)
    expect(page.locator(".board-panel + .land-panel + .realm-business")).to_have_count(1)
    expect(page.locator(".realm-summary")).to_contain_text("grain on-hand")
    delta = page.locator(".treasury-delta")
    if state["turn"] and state.get("summary"):
        net = state["summary"]["tax"] - state["summary"]["upkeep"]
        expect(delta).to_have_text(f"{net:+}".replace("-", "−"))
        delta.click()
        expect(page.locator("#popover-treasury")).to_have_text("Net silver after upkeep last season")
        delta.click()
        expect(page.locator("#popover-treasury")).to_be_hidden()
    else:
        expect(delta).to_have_count(0)
    assert page.locator(".map-pin").count() == 6
    page.set_viewport_size({"width": 320, "height": 568})
    problem = page.evaluate(GEOMETRY)
    assert not problem, f"{save}/realm at 320px: {problem}"
    page.set_viewport_size({"width": 390, "height": 844})
    assert page.locator(".attention-list button").count() <= 3
    page.locator(".docket-count").click()
    expect(page.locator("#docket-title")).to_be_focused()
    expect(page.locator(".docket-item")).to_have_count(len(state["petitions"]))
    if save == "mid":
        expect(page.locator(".docket-item", has_text="Rule within 1 season")).to_have_count(2)
        for section in ("forecast", "works", "reeve"):
            tab(page, "realm")
            group = page.locator(f'[data-action="attention-group"][data-value="{section}"]')
            if group.count():
                group.click()
                check_widths(page, "Ledger for " + section)
                page.locator(f'.shire-ledger button[data-section="{section}"]').first.click()
            else:
                page.locator(f'.attention-panel button[data-section="{section}"]').click()
            if section == "works":
                expect(page.locator("#works .order-icon")).to_have_count(5)
            expect(page.locator("#" + section)).to_be_focused()
    tab(page, "realm")
    page.get_by_role("button", name="Map", exact=True).click()
    page.get_by_role("button", name="Watch the realm").click()
    check_widths(page, "Watch the realm")
    expect(page.locator(".watch-activity")).to_be_visible()
    page.get_by_role("button", name="Exit watch mode").click()

    # Start from a fresh visit so disclosure state in the screenshots is reproducible.
    page.reload()
    page.locator('.map-pin[data-value="reedmere"]').click()
    check_view(page, save, "shire", ".shire-panel", screenshots)
    details = page.locator('#works .order-icon[data-value="work-road"]')
    details.click()
    expect(page.locator("#popover-work-road")).to_be_visible()
    check_view(page, save, "shire-works", ".shire-panel", screenshots)
    details.click()
    expect(page.locator("#popover-work-road")).to_be_hidden()
    if save == "mid":
        expect(page.locator('.shire-detail button[aria-expanded="true"]:visible')).to_have_count(0)
        expect(page.locator("#reeve li:visible")).to_have_count(3)
        page.locator('#reeve [data-action="expand"]').click()
        assert page.locator("#reeve li:visible").count() > 3

    for shire in state["shires"]:
        page.get_by_role("button", name="Back", exact=True).click()
        page.locator(f'.map-pin[data-value="{shire["id"]}"]').click()
        expect(page.locator("#works .order-icon")).to_have_count(5)
        expect(page.locator(".royal-orders .order-icon")).to_have_count(3)
        expect(page.locator(".trust-trigger")).to_have_count(5 if shire["id"] == "kingsbridge" else 3)
        expect(page.get_by_role("button", name="Choose a shire", exact=True)).to_have_count(0)
        expect(page.get_by_role("button", name="Grain ledger", exact=True)).to_have_count(0)
        check_widths(page, f'{save}/{shire["id"]} order rows')
        trust = page.locator(".trust-trigger").first
        trust.click()
        open_popup = page.locator(".popover:visible")
        assert open_popup.inner_text().strip() in {f"{level}/5 trust" for level in range(6)}
        page.keyboard.press("Escape")
        expect(trust).to_be_focused()
        expect(open_popup).to_have_count(0)
        for order in page.locator(".order-icon").all():
            order.click()
            expect(open_popup).to_be_visible()
            check_widths(page, order.get_attribute("aria-label"), PHONE_WIDTHS)
            order.click()
            expect(open_popup).to_have_count(0)

    tab(page, "petitions")
    for entry in page.locator(".docket-item").all():
        entry.click()
        check_hearing(page)
        check_widths(page, f"{save}/hearing for {entry.get_attribute('data-value')}", PHONE_WIDTHS)
    dispute = next((p for p in state["petitions"] if p.get("other")), state["petitions"][0])
    page.locator(f'.docket-item[data-value="{dispute["id"]}"]').click()
    if save == "mid":
        for option in page.locator('[data-action="rule"]').all():
            assert ("may refuse to enforce" in option.inner_text()) == (
                option.get_attribute("data-value") in ("claimant", "settle"))
    check_view(page, save, "petitions", ".petition-panel", screenshots)

    tab(page, "council")
    check_view(page, save, "council", ".council-panel", screenshots)
    for mark in page.locator(".policy-choice .charge").all():
        # The production build can inline SVG as a quoted data URL in the mask.
        assert mark.evaluate("el => getComputedStyle(el).maskImage") != "none"
    # Council changes to two columns at 801px. Check the picker in its narrower panel.
    for width in (800, 801, 990, 1024, 1440):
        page.set_viewport_size({"width": width, "height": 844})
        problem = page.evaluate(GEOMETRY)
        assert not problem, f"{save}/council at {width}px: {problem}"
    page.set_viewport_size({"width": 390, "height": 844})
    page.locator('.shire-picker button[data-value="greenholt"]').click()
    expect(page.locator("h1")).to_have_text("Greenholt")
    expect(page.locator("#works")).to_be_focused()
    page.get_by_role("button", name="Settings", exact=True).click()
    expect(page.locator("h1")).to_have_text("Settings")
    page.get_by_role("button", name="Rules", exact=True).click()
    expect(page.locator("h1")).to_have_text("Rules of the Realm")
    for title in ("Settings", "Greenholt", "The Council"):
        page.get_by_role("button", name="Back", exact=True).click()
        expect(page.locator("h1")).to_have_text(title)
    tab(page, "chronicle")
    check_view(page, save, "chronicle", ".chronicle-panel", screenshots)
    closed = page.locator('.chronicle-panel button[data-value^="chronicle-"][aria-expanded="false"]')
    while closed.count():
        closed.first.click()
    check_widths(page, f"{save}/full Chronicle")
    page.get_by_role("button", name="Rules", exact=True).click()
    check_view(page, save, "reference", ".reference-panel", screenshots)
    for index in page.locator(".reference-index button").all():
        index.click()
        check_widths(page, f"{save}/reference for {index.inner_text()}", PHONE_WIDTHS)
    page.get_by_role("button", name="Settings", exact=True).click()
    check_view(page, save, "settings", ".settings-panel", screenshots)
    if save == "new":
        check_opening_decisions(page, state)
    assert not errors, errors
    context.close()
    print(f"{save}: passed", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://localhost:3000")
    parser.add_argument("--chromium", help="Path to an installed Chromium executable")
    parser.add_argument("--screenshots", action="store_true")
    args = parser.parse_args()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=args.chromium)
        check_undo_receipts(browser, args.url)
        check_return_report(browser, args.url)
        for fixture in ("new", "mid", "stewarded"):
            run(browser, fixture, args.url, args.screenshots)
        browser.close()
