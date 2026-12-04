# The council table

The specimen opens on the stewarded Spring 1294 save. The treasury holds 53 silver, legitimacy stands at 77, and the Crown has three petitions. Kingsbridge’s claim on Barleywick’s grain is open on the table. Choose a decree, then step the calendar to see the ruling and the next harvest. Actions affect an in-memory copy. Reload to return to the saved position.

Run `npm ci` and `npm run dev`, then open `/docs/ui/table/specimen.html` at the local server address. Use `?save=new` for the opening court or `?save=mid` for the court with claimant supporters.

[Object inventory](objects.md) · [Art sources, font licenses and sound](../../art/SOURCES.md)

## Review photographs

The phone viewport is 390 × 844 CSS pixels, photographed at 3×. The full-table photograph places the fixed rail at the foot so it covers no writing. Object photographs lift the rail out of the frame. The state galleries retain the original pixels from each browser capture.

| At the table | Photographs |
| --- | --- |
| Entire table | [Phone](review/phone.webp) · [Full length](review/full-table.jpg) |
| Realm | [Board](review/board.webp) · [Shire signs, grain, weather and toll](review/board-marks.webp) · [Steward’s note](review/steward.webp) |
| Treasury and seasons | [Counting cloth and legitimacy scale](review/exchequer.webp) · [Four calendar positions and speeds](review/calendar.webp) |
| Court | [Folded docket](review/docket.webp) · [Open letter](review/open-letter.webp) · [Disputed shipment](review/dispute.webp) · [Docket slip](review/docket-slip.webp) |
| Rulings | [Available decrees](review/decrees.webp) · [Sealed decree](review/sealed-decree.webp) · [Ruling and season turn, MP4](review/ruling-and-season.mp4) |
| Shire | [Lifted piece](review/lifted-token.webp) · [Ledger](review/ledger.webp) · [Reeve’s roll](review/reeve-roll.webp) · [Claimant board](review/claimant-board.webp) · [Claimant piece](review/claimant-token.webp) |
| Council | [Standing charter](review/charter.webp) · [Works order](review/works-order.webp) · [All nine plans](review/plans.webp) |
| Books and fittings | [Chronicle](review/chronicle.webp) · [Book of custom](review/custom-book.webp) · [Steward’s slate](review/slate.webp) · [Four places on the rail](review/table-edge.webp) |
| Artist’s sheets | [All 20 cutouts on a checkerboard](review/cutouts.webp) |

## Reproducing the checks

With the Vite server on port 3000, run the following from the repository root. The Python tools use Playwright, Pillow and NumPy. Plate extraction also uses SciPy. Film capture uses Playwright’s FFmpeg recorder and the system FFmpeg encoder. Use `--chromium /path/to/chromium` with any of the browser scripts to select a local browser.

```sh
npm test
npm run build
python scripts/check-interface.py
python scripts/table/check.py
python scripts/table/review.py
```

The game and specimen checks visit every integer width from 360 through 430. The specimen checks text size, painted-surface contrast, control containment, map-piece and weather overlap, and the 44 px targets. Its clock tests count events with the calendar stepped, at each live speed, and with reduced motion. The review script also checks clear borders on each exported cutout.
