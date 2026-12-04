"""Capture the review photographs, transparent plate sheet and the two-action film."""

import argparse
from io import BytesIO
from pathlib import Path
import subprocess
import tempfile

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright
from check import PATH, art_ready

ROOT = Path(__file__).resolve().parents[2]
TABLE = ROOT / "docs/ui/table"
REVIEW = TABLE / "review"
PHONE = {"width": 390, "height": 844}


def webp(path, raw):
    image = Image.open(BytesIO(raw)).convert("RGB")
    image.save(REVIEW / (path + ".webp"), quality=90, method=4)
    return image


def cutouts():
    assets = TABLE / "assets"
    names = [
        "wheel",
        "chequer",
        "counter",
        "royal-wax",
        "letter",
        "folded",
        "book",
        "roll",
        "ribbon",
        "slate",
        "mat",
        "timber",
        "court",
        "fair",
        "road",
        "terraces",
        "kiln",
        "granary",
        "market",
        "drainage",
    ]
    cell, height = 345, 300
    canvas = Image.new("RGB", (cell * 4, height * ((len(names) + 3) // 4)), "#b8b1a3")
    draw = ImageDraw.Draw(canvas)
    font = ImageFont.truetype(str(ROOT / "docs/art/source/Almendra-Regular.ttf"), 31)
    for i, name in enumerate(names):
        plate = Image.open(assets / (name + ".webp")).convert("RGBA")
        alpha = np.asarray(plate)[:, :, 3]
        assert np.all(alpha[[0, -1], :] == 0) and np.all(alpha[:, [0, -1]] == 0), name
        assert (alpha > 247).any() and (alpha == 0).any(), name
        x, y = i % 4 * cell, i // 4 * height
        for r in range(0, 240, 20):
            for c in range(0, 320, 20):
                draw.rectangle(
                    (x + 12 + c, y + 8 + r, x + 31 + c, y + 27 + r),
                    fill="#a39c8d" if (r + c) % 40 else "#bab3a6",
                )
        plate.thumbnail((300, 224), Image.Resampling.LANCZOS)
        canvas.paste(plate, (x + (cell - plate.width) // 2, y + 12 + (224 - plate.height) // 2), plate)
        draw.text((x + 16, y + 248), name.replace("-", " "), font=font, fill="#30251e")
    canvas.save(REVIEW / "cutouts.webp", quality=89)


def board_marks(page, url):
    marks = []
    for token in page.locator(".map-piece").all():
        marks.append(
            (token.get_attribute("data-val"), Image.open(BytesIO(token.screenshot())).convert("RGB"))
        )
    tile = page.locator(".weather-tile")
    marks.append(("weather", Image.open(BytesIO(tile.screenshot())).convert("RGB")))
    # The stewarded court has removed its tolls. Photograph a charged road
    # in the opening court rather than painting an illustrative knot.
    opening = page.context.new_page()
    opening.goto(url + "?save=new")
    art_ready(opening)
    route = opening.locator(".cords .knot").first
    route.evaluate('e=>e.scrollIntoView({block:"center"})')
    box = route.bounding_box()
    clip = {
        "x": max(0, box["x"] + box["width"] / 2 - 40),
        "y": box["y"] + box["height"] / 2 - 22,
        "width": 80,
        "height": 44,
    }
    marks.append(("toll", Image.open(BytesIO(opening.screenshot(clip=clip))).convert("RGB")))
    opening.close()
    gallery("board-marks", marks, 3)


def capture(browser, url):
    page = browser.new_page(
        viewport=PHONE, device_scale_factor=3, is_mobile=True, has_touch=True, reduced_motion="reduce"
    )
    page.goto(url)
    art_ready(page)
    webp("phone", page.screenshot())
    # Place the fixed rail at the foot of the full-length photograph so it
    # cannot obscure the letters halfway down the otherwise static image.
    rail = page.add_style_tag(content="#edge{position:absolute;top:calc(var(--height) - 62px);bottom:auto}")
    page.evaluate("document.body.style.setProperty('--height',document.documentElement.scrollHeight+'px')")
    Image.open(BytesIO(page.screenshot(full_page=True))).convert("RGB").save(
        REVIEW / "full-table.jpg", quality=91, subsampling=0
    )
    rail.evaluate("e=>e.remove()")
    cover = page.add_style_tag(content="#edge{visibility:hidden}")

    def shot(name, selector):
        el = page.locator(selector).first
        el.scroll_into_view_if_needed()
        page.wait_for_timeout(55)
        return webp(name, el.screenshot())

    for name, selector in {
        "board": "#board",
        "steward": "#steward",
        "exchequer": "#exchequer",
        "docket": "#docket",
        "dispute": ".accounts",
        "docket-slip": ".docket-slip",
        "decrees": ".decisions",
        "lifted-token": ".local-title",
        "ledger": ".local-ledger",
        "reeve-roll": ".bound-roll",
        "charter": "#charter",
        "works-order": ".work-order",
        "chronicle": "#chronicle-book",
        "custom-book": "#custom-book",
        "slate": ".slate",
    }.items():
        shot(name, selector)
    board_marks(page, url)
    # Photograph all the large plans at their rendered resolution, without resampling.
    plans = []
    for el in page.locator('[data-act="plan"]').all():
        name = el.get_attribute("data-val")
        if el.get_attribute("aria-expanded") != "true":
            el.click()
        image = Image.open(BytesIO(page.locator(".plan-plate").screenshot())).convert("RGB")
        plans.append((name, image))
    gallery("plans", plans, 3)
    cover.evaluate("e=>e.remove()")
    edges = []
    for place in ["realm", "petitions", "council", "chronicle"]:
        page.locator('[data-place="' + place + '"]').click()
        page.wait_for_timeout(110)
        assert page.locator('[aria-current="page"]').get_attribute("data-place") == place
        edges.append(
            (
                place,
                Image.open(
                    BytesIO(page.screenshot(clip={"x": 0, "y": 769, "width": 390, "height": 75}))
                ).convert("RGB"),
            )
        )
    gallery("table-edge", edges, 1)
    page.goto(url + "?save=mid")
    art_ready(page)
    cover = page.add_style_tag(content="#edge{visibility:hidden}")
    shot("claimant-board", "#board")
    page.locator(".map-piece:has(.on-edge)").first.click()
    shot("claimant-token", ".local-title")
    page.goto(url + "?save=new")
    art_ready(page)
    cover = page.add_style_tag(content="#edge{visibility:hidden}")
    page.locator('[data-act="letter"]').first.click()
    shot("open-letter", ".accounts")
    page.locator('[data-act="rule"]:enabled').first.click()
    shot("sealed-decree", "#decrees")
    controls = []
    for label, speed in [("paused", 0), ("live 1×", 1), ("live 4×", 4), ("live 10×", 10)]:
        if speed:
            page.locator('[data-act="step"]').click()
            page.locator(f'[data-act="speed"][data-val="{speed}"]').click()
        el = page.locator("#season")
        controls.append((label, Image.open(BytesIO(el.screenshot())).convert("RGB")))
    gallery("calendar", controls, 2)
    page.close()


def gallery(name, images, columns):
    font = ImageFont.truetype(str(ROOT / "docs/art/source/Almendra-Regular.ttf"), 39)
    w = max(im.width for _, im in images)
    h = max(im.height for _, im in images)
    canvas = Image.new(
        "RGB", ((w + 18) * columns, (h + 68) * ((len(images) + columns - 1) // columns)), "#292117"
    )
    draw = ImageDraw.Draw(canvas)
    for i, (label, im) in enumerate(images):
        x = i % columns * (w + 18) + 9
        y = i // columns * (h + 68)
        canvas.paste(im, (x + (w - im.width) // 2, y))
        draw.text((x, y + h + 4), label, font=font, fill="#f7e7c6")
    canvas.save(REVIEW / (name + ".webp"), quality=91)


def film(browser, url):
    with tempfile.TemporaryDirectory() as temp:
        ctx = browser.new_context(
            viewport=PHONE,
            device_scale_factor=3,
            has_touch=True,
            is_mobile=True,
            record_video_dir=temp,
            record_video_size=PHONE,
        )
        page = ctx.new_page()
        page.goto(url + "?save=new")
        art_ready(page)
        page.locator('[data-act="letter"]').first.click()
        decision = page.locator('[data-act="rule"]:enabled').first
        decision.evaluate("e=>e.scrollIntoView({block:'center'})")
        page.wait_for_timeout(900)
        decision.click()
        page.wait_for_timeout(1350)
        page.locator('[data-place="realm"]').click()
        page.wait_for_timeout(650)
        page.locator('[data-act="step"]').click()
        page.wait_for_timeout(1300)
        ctx.close()
        video = page.video.path()
        subprocess.run(
            [
                "ffmpeg",
                "-loglevel",
                "error",
                "-y",
                "-i",
                str(video),
                "-vf",
                "setsar=1",
                "-c:v",
                "libx264",
                "-preset",
                "medium",
                "-crf",
                "19",
                "-pix_fmt",
                "yuv420p",
                "-movflags",
                "+faststart",
                str(REVIEW / "ruling-and-season.mp4"),
            ],
            check=True,
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://localhost:3000")
    parser.add_argument("--chromium")
    parser.add_argument("--film-only", action="store_true")
    args = parser.parse_args()
    REVIEW.mkdir(exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=args.chromium)
        url = args.url.rstrip("/") + PATH
        if not args.film_only:
            cutouts()
            capture(browser, url)
        film(browser, url)
        browser.close()
