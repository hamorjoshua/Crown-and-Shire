"""Check the mobile interface in Chromium, optionally updating the after screenshots."""

import argparse
import json
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


UI = Path(__file__).resolve().parents[1] / "docs" / "ui"
GEOMETRY = """() => {
  if (document.documentElement.scrollWidth > innerWidth) return 'Page exceeds viewport';
  for (const button of document.querySelectorAll('button')) {
    if (!button.getClientRects().length) continue;
    const box = button.getBoundingClientRect();
    const card = button.closest('.panel, .status-strip, .site-header');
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
  for (const date of document.querySelectorAll('.season-date')) {
    if (date.getClientRects().length > 1) return 'Forecast date split across lines';
  }
  const title = document.querySelector('.petition-intro h3');
  if (title) {
    const header = title.parentElement;
    const style = getComputedStyle(header);
    const space = header.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    if (title.getBoundingClientRect().width < space - 2) return 'Hearing title lost width to the rule link';
  }
  return '';
}"""


def check_widths(page, name):
    for width in range(360, 431):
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
    for card in page.locator(".panel").all():
        links = card.get_by_role("button", name="How this works", exact=True)
        assert links.count() <= 1 and links.count() == card.locator(".panel-header").get_by_role(
            "button", name="How this works", exact=True).count()
    if screenshots:
        path = UI / "after" / save / f"{name}.png"
        path.parent.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=path, full_page=True)


def check_hearing(page):
    for option in page.locator('[data-action="rule"]').all():
        lines = option.locator(".directive-outlook").all_text_contents()
        assert lines
        for line in lines:
            for change in line.split(" · "):
                if " → " in change:
                    before, after = change.split(" → ")
                    assert before.split()[-1] != after.strip(), line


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
    check_view(page, save, "realm", ".attention-panel", screenshots)
    attention = page.locator(".attention-panel button")
    assert attention.count() <= 4
    if save == "stewarded":
        expect(attention.first).to_have_text("3 petitions · next ruling due in 3 seasons")
    if save == "mid":
        expect(attention.first).to_have_text("6 petitions · 2 must be ruled on this season")
        for section in ("forecast", "works", "reeve"):
            page.locator(f'[data-action="attention-group"][data-value="{section}"]').click()
            check_widths(page, "Ledger for " + section)
            page.locator(f'.shire-ledger button[data-section="{section}"]').first.click()
            if section == "works":
                expect(page.locator("#works > .disclosure > button")).to_have_attribute("aria-expanded", "true")
            expect(page.locator("#" + section)).to_be_focused()
            tab(page, "realm")
        page.get_by_role("button", name="Map", exact=True).click()

    # Start from a fresh visit so disclosure state in the screenshots is reproducible.
    page.reload()
    page.locator('.map-pin[data-value="reedmere"]').click()
    check_view(page, save, "shire", ".shire-panel", screenshots)
    works_toggle = page.locator('button[data-value="works-reedmere"]')
    works_toggle.click()
    check_view(page, save, "shire-works", ".shire-panel", screenshots)
    works_toggle.click()
    if save == "mid":
        assert page.evaluate("document.documentElement.scrollHeight") <= 1400  # Previously 2334px.
        expect(page.locator("#reeve li:visible")).to_have_count(3)
        page.locator('#reeve [data-action="expand"]').click()
        assert page.locator("#reeve li:visible").count() > 3

    for shire in state["shires"]:
        page.locator('button[data-value="shire-picker"]').click()
        page.locator(f'.shire-picker button[data-value="{shire["id"]}"]').click()
        for prefix in ("actions", "works", "work"):
            closed = page.locator(f'button[data-value^="{prefix}-{shire["id"]}"][aria-expanded="false"]:visible')
            while closed.count():
                closed.first.click()
        check_widths(page, f'{save}/{shire["id"]} works and actions')

    tab(page, "petitions")
    for entry in page.locator(".docket-item").all():
        entry.click()
        check_hearing(page)
    dispute = next((p for p in state["petitions"] if p.get("other")), state["petitions"][0])
    page.locator(f'.docket-item[data-value="{dispute["id"]}"]').click()
    if save == "mid":
        for option in page.locator('[data-action="rule"]').all():
            assert ("may refuse to enforce" in option.inner_text()) == (
                option.get_attribute("data-value") in ("claimant", "settle"))
    check_view(page, save, "petitions", ".docket-panel", screenshots)

    tab(page, "council")
    check_view(page, save, "council", ".council-panel", screenshots)
    page.locator('button[data-value="council-picker"]').click()
    check_widths(page, "Open shire picker")
    page.locator('.shire-picker button[data-value="greenholt"]').click()
    expect(page.locator(".shire-panel h2")).to_have_text("Greenholt")
    tab(page, "chronicle")
    check_view(page, save, "chronicle", ".chronicle-panel", screenshots)
    page.get_by_role("button", name="Rules", exact=True).click()
    check_view(page, save, "reference", ".reference-panel", screenshots)
    page.get_by_role("button", name="Settings", exact=True).click()
    check_view(page, save, "settings", ".settings-panel", screenshots)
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
        for fixture in ("new", "mid", "stewarded"):
            run(browser, fixture, args.url, args.screenshots)
        browser.close()
