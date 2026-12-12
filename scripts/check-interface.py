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
      return 'Realm ledger exceeds panel inset';
    }
    for (const cell of register.querySelectorAll('th, td')) {
      if (getComputedStyle(cell).whiteSpace !== 'nowrap' || cell.scrollWidth > cell.clientWidth + 1)
        return 'Wrapping or clipped ledger value: ' + cell.textContent;
    }
    const headings = [...register.tHead.rows[0].cells].slice(1);
    for (const heading of headings) {
      const range = document.createRange();
      range.selectNodeContents(heading);
      const edge = range.getBoundingClientRect().right;
      for (const row of register.rows) {
        const cell = row.cells[heading.cellIndex];
        range.selectNodeContents(cell.querySelector('.grain-count')?.firstChild ?? cell);
        if (getComputedStyle(cell).textAlign !== 'right' || Math.abs(range.getBoundingClientRect().right - edge) > 1)
          return 'Misaligned ledger column: ' + heading.textContent;
      }
    }
    for (const warning of register.querySelectorAll('.stock .caution')) {
      const grain = warning.closest('.grain-count').getBoundingClientRect();
      const icon = warning.getBoundingClientRect();
      const gap = icon.left - grain.right;
      if (gap < 0 || gap > 4 || icon.right > register.getBoundingClientRect().right)
        return 'Grain warning outside its margin';
    }
    const animals = register.querySelectorAll('.register-name .block-print');
    if (animals.length !== register.tBodies[0].rows.length) return 'Missing ledger miniature';
    for (const animal of animals) {
      const mark = animal.getBoundingClientRect();
      const name = animal.nextElementSibling.getBoundingClientRect();
      if (mark.right > name.left || mark.bottom <= name.top || mark.top >= name.bottom)
        return 'Misaligned ledger miniature';
    }
  }
  for (const header of document.querySelectorAll('.panel-header')) {
    const box = header.getBoundingClientRect();
    const children = [...header.children].filter(child => child.getClientRects().length);
    for (const child of children) {
      const region = child.getBoundingClientRect();
      if (region.left < box.left + 23 || region.right > box.right - 23) return 'Tight heading inset: ' + header.textContent.trim();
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
    page.locator("img.woodcut, img.block-print, img.charge, img.royal-arms").evaluate_all("plates => Promise.all(plates.map(plate => plate.decode()))")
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


def open_commissions(page):
    toggle = page.locator('[data-action="expand"][data-value="commission"]')
    if toggle.get_attribute("aria-expanded") == "false":
        toggle.tap()
    expect(toggle).to_have_attribute("aria-expanded", "true")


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
    expect(page.locator('.policy-choice[aria-current]')).to_contain_text("In force")
    expect(page.locator('.policy-choice[aria-pressed=true]')).to_contain_text("Next season")
    open_commissions(page)
    page.locator('.commission-link[data-value="reedmere"]').tap()
    page.get_by_role("button", name="Build Granary, 30 silver", exact=True).tap()
    assert saved()["silver"] == opening["silver"] - 24 + 12 - 30
    tab(page, "council")
    expect(page.locator('.commission-link')).to_have_count(0)
    reedmere_work = page.locator('.work-entry[data-value="reedmere"]')
    expect(reedmere_work).to_contain_text("Granary")
    expect(reedmere_work).to_contain_text("2 seasons left")
    season_art = page.locator(".page-title .block-print")
    almanac = {season_art.get_attribute("src")}
    for _ in range(2):
        page.get_by_role("button", name="Advance one season").tap()
        almanac.add(season_art.get_attribute("src"))
    assert len(almanac) == 3
    expect(reedmere_work).to_have_count(0)
    open_commissions(page)
    expect(page.locator('.commission-link[data-value="reedmere"]')).to_be_visible()
    expect(page.locator('.policy-choice[aria-current]')).to_contain_text("Open the roads")
    state = saved()
    reedmere = next(shire for shire in state["shires"] if shire["id"] == "reedmere")
    assert "granary" in reedmere["built"] and state["policy"] == "roads"


def check_order_press(browser, url):
    context = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True)
    page = context.new_page()
    page.clock.install(time=1_000_000)
    page.clock.pause_at(1_001_000)
    fixture = json.loads((UI / "saves/new.json").read_text())
    fixture.update(speed=1, elapsed=23999)
    page.add_init_script("localStorage.setItem('crown-and-shire-v1', " + json.dumps(json.dumps(fixture)) + ");")
    page.goto(url)
    page.locator('.shire-strip-button[data-value="greenholt"]').tap()
    price = page.get_by_role("button", name="Build Granary, 30 silver", exact=True)
    price.scroll_into_view_if_needed()
    box = price.bounding_box()
    face = price.locator(".order-face")
    resting = face.bounding_box()
    page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    page.mouse.down()
    page.mouse.move(0, 0)
    page.mouse.up()
    expect(price).to_be_enabled()
    expect(page.locator(".is-held")).to_have_count(0)

    # Crossing a season boundary must not replace the pressed control before release.
    page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    page.mouse.down()
    page.clock.run_for(1500)
    expect(face).to_have_css("background-color", "rgb(66, 87, 57)")
    assert face.bounding_box() == resting and price.bounding_box() == box
    assert page.evaluate("JSON.parse(localStorage.getItem('crown-and-shire-v1')).silver") == fixture["silver"]
    page.mouse.up()
    expect(page.locator(".is-held")).to_have_count(0)
    expect(page.locator("#works .order-progress")).to_contain_text("Building")
    state = page.evaluate("JSON.parse(localStorage.getItem('crown-and-shire-v1'))")
    assert state["turn"] == fixture["turn"] + 1
    assert next(s for s in state["shires"] if s["id"] == "greenholt")["project"]["kind"] == "granary"
    context.close()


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
    open_commissions(page)
    page.locator('.commission-link[data-value="reedmere"]').tap()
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


def masthead_layout(page):
    return page.evaluate("""() => ['h1', '.crown-accounts', '.clock-controls'].map(selector => {
      const {x, y, height} = document.querySelector(selector).getBoundingClientRect();
      return [x, y + window.scrollY, height];
    })""")


def check_ledger(page, state):
    ledger = page.get_by_role("table", name="Realm ledger")
    expect(page.locator(".realm-map + .map-key + .land-table")).to_have_count(1)
    expect(page.locator(".board-panel .panel-header, .realm-summary, .view-switch, .board-panel .watch-button")).to_have_count(0)
    expect(ledger.get_by_role("columnheader")).to_have_text(["Shire", "Commons left", "Homes", "Grain"])
    expect(ledger.locator("tbody tr")).to_have_count(len(state["shires"]))
    footer = ledger.locator("tfoot")
    bounds = footer.bounding_box()
    assert bounds["y"] + bounds["height"] <= page.locator(".main-nav").bounding_box()["y"]

    homes = capacity = commons = grain = 0
    for shire in state["shires"]:
        row = ledger.locator("tbody tr").filter(has=page.locator(f'button[data-value="{shire["id"]}"]'))
        remaining, occupied_homes, stored = row.locator("td").all_text_contents()
        occupied, available = map(int, occupied_homes.split("/"))
        assert occupied == shire["homes"] and int(stored) == shire["grain"]
        homes += occupied
        capacity += available
        commons += int(remaining) if remaining != "Strained" else 0
        grain += shire["grain"]
    expect(footer.locator("th, td")).to_have_text(["Realm", str(commons), f"{homes}/{capacity}", f"{grain:,}"])

    # The grain cell is at the far edge of the name button's touch target.
    layout = masthead_layout(page)
    reedmere = ledger.locator("tbody tr").filter(has_text="Reedmere")
    box = reedmere.locator("td").last.bounding_box()
    page.touchscreen.tap(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    expect(page.locator("h1")).to_have_text("Reedmere")
    assert masthead_layout(page) == layout, "Masthead moved when Back appeared"
    page.get_by_role("button", name="Back", exact=True).tap()
    expect(reedmere.get_by_role("button")).to_be_focused()


def check_exhausted_commons(browser, url):
    fixture = json.loads((UI / "saves/new.json").read_text())
    highfell = next(shire for shire in fixture["shires"] if shire["id"] == "highfell")
    highfell["extraPlots"] = 29
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.add_init_script("localStorage.setItem('crown-and-shire-v1', " + json.dumps(json.dumps(fixture)) + ");")
    page.goto(url)
    row = page.locator(".land-table tbody tr.strained")
    expect(row.locator("th, td")).to_have_text(["Highfell", "Strained", "51/102", "23"])
    expect(page.locator(".land-table tfoot :is(th, td)")).to_have_text(["Realm", "196", "382/599", "214"])
    check_widths(page, "Exhausted commons", (320, *PHONE_WIDTHS))
    page.close()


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
    check_ledger(page, state)
    delta = page.locator(".treasury-delta")
    if state["turn"] and state.get("summary"):
        net = state["summary"]["tax"] - state["summary"]["upkeep"]
        expect(delta).to_have_text(f"{net:+}".replace("-", "−"))
        delta.click()
        popover = page.locator("#popover-treasury")
        expect(popover).to_be_visible()
        expect(popover).to_have_text("Net silver after upkeep last season")
        assert popover.locator(".popover-content").evaluate("el => el.scrollWidth <= el.clientWidth")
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
        expect(page.locator(".docket-item", has_text="1 season left")).to_have_count(2)
        for section in ("forecast", "works", "reeve"):
            tab(page, "realm")
            group = page.locator(f'[data-action="expand"][data-value="attention-{section}"]')
            if group.count():
                group.click()
                check_widths(page, "Steward’s report for " + section)
                expect(page.locator(".land-table")).to_be_visible()
            page.locator(f'.attention-panel button[data-section="{section}"]').first.click()
            if section == "works":
                expect(page.locator("#works .order-icon")).to_have_count(5)
            expect(page.locator("#" + section)).to_be_focused()
    tab(page, "realm")
    page.get_by_role("button", name="Settings", exact=True).click()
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
        if not entry.is_visible():
            page.locator(".docket-toggle").click()
        entry.click()
        check_hearing(page)
        check_widths(page, f"{save}/hearing for {entry.get_attribute('data-value')}", PHONE_WIDTHS)
    dispute = next((p for p in state["petitions"] if p.get("other")), state["petitions"][0])
    if not page.locator(".docket-item").first.is_visible():
        page.locator(".docket-toggle").click()
    page.locator(f'.docket-item[data-value="{dispute["id"]}"]').click()
    if save == "mid":
        for option in page.locator('[data-action="rule"]').all():
            assert ("may refuse to enforce" in option.inner_text()) == (
                option.get_attribute("data-value") in ("claimant", "settle"))
    check_view(page, save, "petitions", ".petition-panel", screenshots)

    tab(page, "council")
    check_view(page, save, "council", ".council-panel", screenshots)
    for mark in page.locator(".policy-choice .charge").all():
        mark.evaluate("img => img.decode()")
        assert mark.evaluate("img => img.naturalWidth > 0")
    open_commissions(page)
    expect(page.locator(".commission-link, .work-entry")).to_have_count(len(state["shires"]))
    # Council changes to two columns at 801px. Check the picker in its narrower panel.
    for width in (800, 801, 990, 1024, 1440):
        page.set_viewport_size({"width": width, "height": 844})
        problem = page.evaluate(GEOMETRY)
        assert not problem, f"{save}/council at {width}px: {problem}"
    page.set_viewport_size({"width": 390, "height": 844})
    page.locator('.works-register [data-value="greenholt"]').click()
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
        check_order_press(browser, args.url)
        check_undo_receipts(browser, args.url)
        check_return_report(browser, args.url)
        check_exhausted_commons(browser, args.url)
        for fixture in ("new", "mid", "stewarded"):
            run(browser, fixture, args.url, args.screenshots)
        browser.close()
