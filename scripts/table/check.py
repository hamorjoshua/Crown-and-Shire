"""Exercise the standalone table in Chromium, including motion and painted text."""

import argparse
from io import BytesIO
import re

import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright

PATH = "/docs/ui/table/specimen.html"
GEOMETRY = """() => {
  const failures = [];
  if (document.documentElement.scrollWidth > innerWidth) failures.push('page overflows');
  const bounds = el => el.getBoundingClientRect();
  for (const el of document.querySelectorAll('a,button')) {
    const b = bounds(el);
    const name = el.textContent.trim().slice(0,45) || el.ariaLabel;
    if (Math.min(b.width,b.height) < 43.99) failures.push('small target '+name);
    const parent = el.closest('article, .map-painting, .steward-note, #season, section, nav, header');
    if (!parent) continue;
    const outer=bounds(parent);
    if (b.left < outer.left-.6 || b.right > outer.right+.6 || el.scrollWidth > el.clientWidth+1)
      failures.push('control exceeds its surface '+name);
  }
  const pieces=[...document.querySelectorAll('.map-piece,.weather-tile')];
  for (const [i,el] of pieces.entries()) for (const other of pieces.slice(i+1)){
    const a=bounds(el), b=bounds(other);
    if (a.left<b.right && a.right>b.left && a.top<b.bottom && a.bottom>b.top) failures.push('overlap '+el.textContent+' / '+other.textContent);
  }
  const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  while(walker.nextNode()){
    const n=walker.currentNode, el=n.parentElement;
    if(!n.textContent.trim() || !el.getClientRects().length || el.closest('script, style')) continue;
    if(parseFloat(getComputedStyle(el).fontSize)<(el.closest('.letter-page p')?15:13))
      failures.push('small text '+n.textContent);
  }
  for (const image of document.querySelectorAll('img.plate')) {
    const css=getComputedStyle(image);
    if(css.objectFit!=='contain' && css.objectFit!=='cover')failures.push('distorted plate '+image.src);
  }
  for (const selector of ['.accounting button','.letters button','.policy-row button','.work-list button','.rule-tabs button','#edge a']) {
    const controls=[...document.querySelectorAll(selector)];
    for(const [i,el] of controls.entries())for(const other of controls.slice(i+1)){
      const a=bounds(el), b=bounds(other);
      if(a.left<b.right-.5 && a.right>b.left+.5 && a.top<b.bottom-.5 && a.bottom>b.top+.5)failures.push('overlapping controls '+el.textContent+' / '+other.textContent);
    }
  }
  return failures;
}"""
TEXT_RECTS = """() => {
  const text=[], walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  while(walker.nextNode()){
    const node=walker.currentNode, el=node.parentElement, name=node.textContent.trim();
    if(!name || el.closest('script,style,.visually-hidden,svg'))continue;
    const range=document.createRange(); range.selectNodeContents(node);
    const cs=getComputedStyle(el);
    for (const b of range.getClientRects()) if(b.width && b.height) text.push({
      name, context:el.tagName+"."+el.className, color:cs.color, large:parseFloat(cs.fontSize)>=24 || (parseFloat(cs.fontSize)>=18.67 && Number(cs.fontWeight)>=700),
      rect:[b.left+scrollX,b.top+scrollY,b.right+scrollX,b.bottom+scrollY]
    });
  }
  return text;
}"""


def art_ready(page):
    """Scroll each section into preload range just as a reader would."""
    for section in page.locator("main > section").all():
        section.evaluate("el => el.scrollIntoView()")
        page.wait_for_timeout(40)
    page.evaluate("""async () => {
      const images=[...document.images]; images.forEach(i=>i.loading='eager');
      await Promise.all(images.map(i=>i.decode())); await document.fonts.ready;
      scrollTo(0,0);
    }""")
    page.wait_for_timeout(120)


def luminance(rgb):
    c = rgb.astype(float) / 255
    linear = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    return linear @ [0.2126, 0.7152, 0.0722]


def contrast(page, menu=False):
    # Measure the substrate at the actual glyphs. Preserve box/border colors,
    # remove only the glyph fill, and exclude antialiasing from the ink sample.
    page.evaluate("scrollTo(0,0)")
    layer = page.add_style_tag(
        content="#edge{visibility:hidden}" if not menu else "#edge{visibility:visible}"
    )
    runs = page.evaluate(
        TEXT_RECTS.replace("document.body,NodeFilter", "document.querySelector('#edge'),NodeFilter")
        if menu
        else TEXT_RECTS
    )
    normal = np.asarray(Image.open(BytesIO(page.screenshot(full_page=True))).convert("RGB"), dtype=np.int16)
    hidden = page.add_style_tag(
        content="*{-webkit-text-fill-color:transparent!important;text-shadow:none!important}"
    )
    back = np.asarray(Image.open(BytesIO(page.screenshot(full_page=True))).convert("RGB"), dtype=np.int16)
    hidden.evaluate("e=>e.remove()")
    failed = []
    minimum = float("inf")
    for run in runs:
        x, y, r, b = run["rect"]
        ink = np.array([int(v) for v in re.findall(r"\d+", run["color"])[:3]])
        area = np.s_[max(0, int(y)) : int(np.ceil(b)), max(0, int(x)) : int(np.ceil(r))]
        actual, bg = normal[area], back[area]
        mask = (np.abs(actual - ink).max(axis=-1) < 24) & (np.abs(bg - actual).max(axis=-1) > 20)
        if not np.any(mask):
            continue
        fore, paper = luminance(ink), luminance(bg[mask])
        ratios = (np.maximum(fore, paper) + 0.05) / (np.minimum(fore, paper) + 0.05)
        ratio = float(np.min(ratios))
        minimum = min(minimum, ratio)
        if ratio < (3 if run["large"] else 4.5):
            failed.append(
                (
                    round(ratio, 2),
                    run["name"][:50],
                    run["context"],
                    run["color"],
                    run["rect"],
                    bg[mask][np.argmin(ratios)].tolist(),
                    np.argwhere(mask)[np.argmin(ratios)].tolist(),
                )
            )
    layer.evaluate("e=>e.remove()")
    assert not failed, failed
    return minimum


def motion(browser, url, speed, reduced):
    page = browser.new_page(
        viewport={"width": 390, "height": 844}, reduced_motion="reduce" if reduced else "no-preference"
    )
    page.add_init_script("""window.events=[]; const native=Element.prototype.animate;
      Element.prototype.animate=function(frames,opts){
        events.push([this.dataset.motion, this.dataset.stock||this.dataset.val||'', opts.duration]);
        return native.call(this,frames,opts);
      }""")
    page.clock.install(time="2025-01-01T00:00:00Z")
    page.clock.pause_at("2025-01-01T00:00:01Z")
    page.goto(url + "?save=new")
    action = lambda a, v: page.locator(f'[data-act="{a}"][data-val="{v}"]').first.evaluate("el=>el.click()")
    if speed:
        action("speed", str(speed))
    page.locator('[data-act="letter"]').first.evaluate("el=>el.click()")
    page.locator('[data-act="rule"]:enabled').first.evaluate("el=>el.click()")

    def drain():
        events = page.evaluate("events.splice(0)")
        assert len(set((kind, el) for kind, el, _ in events)) == len(events), events
        assert all(150 <= ms <= (150 if speed >= 4 else 600) for _, _, ms in events)
        assert not reduced or not events
        return set(kind for kind, _, _ in events)

    seen = drain()
    if not reduced:
        assert "seal" in seen
    for _ in range(6):
        if speed:
            page.clock.run_for(24000 // speed)
        else:
            action("step", "")
        seasonal = drain()
        if not reduced:
            assert "season" in seasonal
        seen.update(seasonal)
    action("page", "older")
    seen.update(drain())
    action("custom", "land")
    assert not drain(), "ordinary render replayed motion"
    if not reduced:
        assert {"season", "grain", "counters", "legitimacy", "seal", "paper", "page"} <= seen, seen
    page.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://localhost:3000")
    parser.add_argument("--chromium")
    args = parser.parse_args()
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=args.chromium)
        url = args.url.rstrip("/") + PATH
        for save in ["stewarded", "new", "mid"]:
            pg = b.new_page(viewport={"width": 390, "height": 844})
            errors = []
            pg.on("pageerror", lambda exc: errors.append(str(exc)))
            pg.goto(url + "?save=" + save)
            art_ready(pg)
            for width in range(360, 431):
                pg.set_viewport_size({"width": width, "height": 844})
                problems = pg.evaluate(GEOMETRY)
                assert not problems, (save, width, problems)
            pg.set_viewport_size({"width": 390, "height": 844})
            minimum = min(contrast(pg), contrast(pg, menu=True))
            if save == "stewarded":
                pg.set_viewport_size({"width": 1150, "height": 900})
                assert not pg.evaluate(GEOMETRY)
                minimum = min(minimum, contrast(pg), contrast(pg, menu=True))
            assert not errors, errors
            print(f"{save}: 71 widths, minimum measured contrast {minimum:.2f}:1", flush=True)
            pg.close()
        for speed in (0, 1, 4, 10):
            for reduced in (False, True):
                motion(b, url, speed, reduced)
            print(f"{speed}×: event counts, duration and reduced motion passed", flush=True)
        b.close()


if __name__ == "__main__":
    main()
