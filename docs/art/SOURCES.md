# Council table art and sound

The board uses the repository’s original [realm painting](../../public/realm.webp), introduced by [29422d6](https://github.com/hamorjoshua/Crown-and-Shire/commit/29422d6). Its original production files and artist credit are absent from that commit. The specimen reuses the painting at its existing aspect ratio, cropping the landscape at narrow widths.

## Painted objects

OpenAI ImageGen produced five original gouache-style sheets for this specimen. The camera looks straight down. The light comes from the upper left. The complete inputs and unaltered outputs are paired below. Fresh generations can vary. Extracting the committed paintings reproduces the shipped plates.

| Original painting | Exact prompt | Use |
| --- | --- | --- |
| [Instruments](source/instruments.png) | [Instruments prompt](source/instruments.prompt.txt) | Brass calendar, exchequer cloth, lifted wooden shire counter and royal wax impression |
| [Documents](source/documents.png) | [Documents prompt](source/documents.prompt.txt) | Open and tied letters, bound volume, reeve’s roll and a sample of the clear writing surface |
| [Fittings](source/fittings.png) | [Fittings prompt](source/fittings.prompt.txt) | Stitched ribbon, slate and map cloth. The blank wax study stays on the source sheet. |
| [Plans](source/plans.png) | [Plans prompt](source/plans.prompt.txt) | Nine overhead plans for the works named in the game |
| [Oak](source/oak.png) | [Oak prompt](source/oak.prompt.txt) | Table and near rail |

Run `python scripts/table/plates.py` from the repository with Pillow, NumPy and SciPy installed. The [extractor](../../scripts/table/plates.py) identifies separate painted shapes from the original alpha channels, keeps their original proportions, adds clear margins and encodes WebP. The 20 object plates keep their alpha. The oak and small vellum texture cover continuous surfaces. The section observer and native image loading defer the lower table’s artwork.

The plan sheet shows floor outlines, fields and roads from above. The [cutout sheet](../ui/table/review/cutouts.webp) puts every separate plate on a checkerboard so a reviewer can inspect its edges. The plate check verifies transparent outer pixels and an opaque interior. The [object photographs](../ui/table/README.md) show the mounted pieces at phone resolution.

## Marks and typography

- The existing shire, weather, court and navigation signs use the project’s Lucide icons as single-ink stamps. Lucide uses the ISC license with portions derived from Feather under MIT. [Lucide license](https://github.com/lucide-icons/lucide/blob/main/LICENSE)
- The route cords, toll knots, grain sacks, denomination counters, threshold notches, pointer and strain marks are live CSS or SVG marks positioned by the specimen from current state. The shire seals use the same shire signs. The script draws the contact-sheet labels with the bundled display face.
- Almendra Regular by Ana Sanfelippo supplies headings and decree names. The original font and its SIL Open Font License 1.1 are committed together. [Font](source/Almendra-Regular.ttf) · [License](source/Almendra-OFL.txt) · [Upstream](https://github.com/google/fonts/tree/main/ofl/almendra)
- Fraunces supplies the readable text and figures. The specimen reuses the project’s installed Fontsource package. Fraunces is distributed under the SIL Open Font License 1.1. [Upstream and license](https://github.com/undercasetype/Fraunces)

## Sound

The seal, paper slide, counting counters and page turn are synthesized in the [specimen module](../ui/table/specimen.js). Each uses a short decaying noise buffer, a low-pass filter and a quiet low-frequency transient. The filter frequency, decay and gain define the four sounds. Sound starts muted and the steward’s slate enables it. The recording uses that default.
