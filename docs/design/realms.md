# Realms: the campaign

Crown & Shire becomes a campaign of three realms, played in a fixed order. A reign spends 25 years in each realm, then moves on to the next. It never goes back. Each realm is self-contained: its own six shires, reeves, map, works, weather and art. Nothing is shared between realms except what the Crown carries forward. Each realm is harder than the last, and its setting explains why.

The model is Counterintel's city postings (`hamorjoshua/counter-intel`, `docs/design/city-postings.md`): you don't switch between realms; you are moved on. Trucks and Stuff's regions, which stay open side by side, are the pattern this deliberately avoids.

For how to build a realm, see [Adding a realm](adding-a-realm.md).

## The realms

1. **The vale** (`src/realms/vale/`). The game as it stands: six shires around the seat at Kingsbridge, green and temperate. Open.
2. **The north** (`src/realms/north/`). Another ring of villages, snowbound like Alaska. It has a recognisable spring, summer, autumn and winter, but every one of them is snowy. Scarcity is the theme:
   - a short growing year, almost all of it in summer and none in winter;
   - roads that snow narrows, and that blizzards close outright;
   - less to trade, and less of it able to move.

   One thing gets easier: with no rain, damp never rots the stores, so storing grain is the north's strength. A skeleton exists with starting mechanics and the Alderwater's layout: a lake whose crossings the seasons open and close (see [Realm maps](realm-maps.md)). Reeves and copy are placeholders. Closed.
3. **The march** (`src/realms/march/`). A keep with a few shires inside its walls and others outside them, under invasion. It looks grim and inhospitable: ruined in places, the fields burned. War brings its own problems:
   - raids on the outer shires;
   - smoke and fighting that cut the roads;
   - lower yields everywhere.

   Ideas still to design:
   - refugees crowding inside the walls;
   - defence costs;
   - outer shires that can fall.

   A skeleton exists with the Rook March's layout, a ring broken by the river with two crossings (see [Realm maps](realm-maps.md)), and one working example rule: raids on the outer shires. Reeves and copy are placeholders. Closed.

The calendar runs on from one realm to the next (the vale from 1284, the north from 1309, the march from 1334). A reign changing realms every 25 years also explains why reeves never visibly age.

## How a reign ends

`reignEnding(state)` in `src/campaign.js` decides. There are two endings.

### The term is served

After 100 seasons (25 years, `REIGN.seasons`), the reign is complete.

- Seasons stop, and the end-of-reign dialog opens over the page.
- If the next realm is open, its button moves the Crown there:
  1. the campaign record is updated;
  2. the page reloads into the new realm, which starts from its own opening with the carried terms.
- If the next realm is not open yet, the reign carries on where it is (`state.extended`), and the dialog says so. This is the current state: only the vale is open.
- When the last realm's term is served, the campaign is over. For now the reign also carries on there. A proper ending is still to design (see below).

### The Crown is deposed

A season that **closes** with no legitimacy deposes the Crown.

- `advanceSeason` marks it as `state.deposed`.
- Legitimacy can touch zero during a season, through a costly ruling, and recover by the close. Only the close counts.
- A save that loads already at zero gets a warning and one more season, rather than an instant fall.

Deposition restarts the current realm from its opening, on the same terms the Crown first brought into it. The fall is recorded in the campaign (`depositions`). It does not send the player back to the first realm.

The page warns when legitimacy is below 15 (`REIGN.warnBelow`).

## What carries forward

Silver and legitimacy, scaled so that neither a hoard nor a collapse decides the next realm before it begins:

- **Silver** carries in full, up to 150 (`REIGN.silverCap`).
- **Legitimacy** starts halfway between the closing figure and 65 (`legitimacyAnchor`, `legitimacyShare`). A reign that closes at 95 opens the next realm at 80; one that limps in at 5 opens at 35.

Everything else stays behind: shires, works, the chronicle, the reeves' memories.

## Saves

- **The campaign record:** stored under `crown-and-shire-campaign-v1`. It holds:
  - the current realm;
  - what was carried into it;
  - each realm left behind, as its closing report (`closed`);
  - each deposition (`depositions`).
- **Each realm's save:** kept under its pack's `saveKey`. The vale keeps the original `crown-and-shire-v1`, so existing games carry on untouched. A save records its realm (`state.realm`), and a save from a different realm is refused as it loads. Saves from before realms existed count as the vale's.
- **Previews:** a preview (`?realm=north`) saves under its own key, with a `-preview` suffix. It never writes the campaign record.

## Open questions

- **Idle play and deposition.** Left untended at live speed, the vale's petitions go unheard, and a season closes at zero legitimacy around season 31. That is about 12 minutes at 1×, and sooner at 4× or 10×. Untended, the north reaches zero around season 20 and the march around season 15. Before deposition existed this cost nothing. Now an idle player is deposed. The options:
  - pause the calendar automatically when legitimacy is low;
  - let unanswered petitions settle locally instead of costing legitimacy while nobody is playing;
  - accept it.
- **The closing chronicle.** The end-of-reign dialog is placeholder copy. It should become a closing page in the manner of Counterintel's closing report:
  - how each shire ended;
  - the works built;
  - the hardest seasons;
  - the reeves' standing;
  - what the Crown carried on.

  The data is in the realm's save when the dialog opens, and the report should be kept in `campaign.closed`.
- **The end of the campaign.** What the player sees after the march's term.
- **Balance.** The north's and march's numbers are first guesses, and too harsh: a balance strategy that answers every petition with relief and arbitration ends the vale's reign at 77 legitimacy, but the north's and the march's at 0. The balance script runs any realm with `CROWN_REALM=<id>` (see Adding a realm).
- **The march's war.** Which shires lie inside the walls, how raids escalate, and whether outer shires can be lost. Each of these is a rule in the march's pack (see Adding a realm, "Rules of its own").
