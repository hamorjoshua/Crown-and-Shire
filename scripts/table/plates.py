"""Extract the connected painted objects from the original transparent art sheets."""

from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "docs/art/source"
OUT = ROOT / "docs/ui/table/assets"
SHEETS = {
    "instruments": [["wheel", "chequer"], ["counter", "royal-wax"]],
    "documents": [["letter", "folded"], ["book", "roll"]],
    "fittings": [["ribbon", "slate"], ["mat", "wax"]],
    "plans": [["granary", "kiln", "market"], ["road", "terraces", "timber"], ["court", "fair", "drainage"]],
}
for sheet, rows in SHEETS.items():
    im = Image.open(SOURCE / (sheet + ".png")).convert("RGBA")
    a = np.asarray(im)[:, :, 3]
    labs, n = ndimage.label(a > 60)
    sizes = np.bincount(labs.ravel())[1:]
    inds = np.argsort(sizes)[-sum(map(len, rows)) :] + 1
    centers = {i: ndimage.center_of_mass(a, labs, i) for i in inds}
    ordered = sorted(inds, key=lambda i: centers[i][0])
    for row in rows:
        items, ordered = ordered[: len(row)], ordered[len(row) :]
        for name, idx in zip(row, sorted(items, key=lambda i: centers[i][1])):
            if name == "wax":
                # The small reeve seals use shire ink stamps at their actual size.
                continue
            mask = ndimage.binary_fill_holes(labs == idx)
            support = ndimage.binary_dilation(mask, iterations=4)
            plate = im.copy()
            plate.putalpha(Image.fromarray(np.where(support, a, 0).astype("uint8")))
            plate = plate.crop(plate.getbbox())
            plate.thumbnail((800, 800), Image.Resampling.LANCZOS)
            padded = Image.new("RGBA", (plate.width + 8, plate.height + 8))
            padded.paste(plate, (4, 4))
            padded.save(OUT / (name + ".webp"), quality=86, method=6)
            print(name, padded.size)
oak = Image.open(SOURCE / "oak.png").convert("RGB")
oak.thumbnail((1050, 1050))
oak.save(OUT / "oak.webp", quality=78, method=6)
# A quiet piece of painted vellum repeats below variable-length text.
paper = Image.open(OUT / "letter.webp").convert("RGB")
x, y = int(paper.width * 0.36), int(paper.height * 0.33)
paper.crop((x - 48, y - 48, x + 48, y + 48)).save(OUT / "vellum.webp", quality=85)
