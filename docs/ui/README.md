# Interface milestone screenshots

Playwright captured full pages in Chromium with a 390 × 844 viewport, touch enabled, and reduced motion. The before captures use `main` at `d0f6830`. Each comparison uses the same saved state on both revisions, with live seasons and away work paused.

| View | Opening realm | Season 40, unanswered hearings | Season 40, active court |
| --- | --- | --- | --- |
| Realm | [Before](before/new/realm.png) · [After](after/new/realm.png) | [Before](before/mid/realm.png) · [After](after/mid/realm.png) | [Before](before/stewarded/realm.png) · [After](after/stewarded/realm.png) |
| Petitions | [Before](before/new/petitions.png) · [After](after/new/petitions.png) | [Before](before/mid/petitions.png) · [After](after/mid/petitions.png) | [Before](before/stewarded/petitions.png) · [After](after/stewarded/petitions.png) |
| Council | [Before](before/new/council.png) · [After](after/new/council.png) | [Before](before/mid/council.png) · [After](after/mid/council.png) | [Before](before/stewarded/council.png) · [After](after/stewarded/council.png) |
| Chronicle | [Before](before/new/chronicle.png) · [After](after/new/chronicle.png) | [Before](before/mid/chronicle.png) · [After](after/mid/chronicle.png) | [Before](before/stewarded/chronicle.png) · [After](after/stewarded/chronicle.png) |
| Reedmere | [Before](before/new/shire-in-council.png) · [After](after/new/shire.png) | [Before](before/mid/shire-in-council.png) · [After](after/mid/shire.png) | [Before](before/stewarded/shire-in-council.png) · [After](after/stewarded/shire.png) |
| Reedmere with works open | [Before](before/new/shire-in-council.png) · [After](after/new/shire-works.png) | [Before](before/mid/shire-in-council.png) · [After](after/mid/shire-works.png) | [Before](before/stewarded/shire-in-council.png) · [After](after/stewarded/shire-works.png) |
| Reference | [After](after/new/reference.png) | [After](after/mid/reference.png) | [After](after/stewarded/reference.png) |
| Settings | [After](after/new/settings.png) | [After](after/mid/settings.png) | [After](after/stewarded/settings.png) |

## Saved realms

- **Opening realm** uses the default weather seed. [Save](saves/new.json)
- **Unanswered hearings** uses seed 1. The Crown commissioned a Reedmere granary and a Greenholt timber yard, then advanced 40 seasons without rulings. Both works are worn. Six petitions await a ruling, including a migration dispute. [Save](saves/mid.json)
- **Active court** uses seed 21. The Crown commissioned a Reedmere granary and a Kingsbridge courthouse, repaired them at turn 27, and ruled each season while reserving 20 silver for later hearings. At season 40 it has 77 legitimacy, 53 silver and three open petitions, including a shipment dispute between Kingsbridge and Barleywick. [Save](saves/stewarded.json)

## Mobile checks

With the development server on port 3000 and Python Playwright and Chromium installed, run the checks from the repository root.

```sh
python scripts/check-interface.py --chromium /usr/bin/chromium
```

Pass `--screenshots` to refresh the after captures. Omit `--chromium` to use Playwright’s bundled Chromium.

The check sweeps every integer width from 360 through 430 px, including the expanded policy, works, and picker controls. It checks the page width, the bounds of each control against its card, the contents against the button edges, and a minimum target of 44 × 44 px. At 390 px the default Reedmere page in the unanswered-hearings save fell from 2,334 px at the initial PR revision to 1,304 px.
