# Crown & Shire

Crown & Shire is a mobile-first medieval idle strategy game. Six shires harvest, trade, and settle their affairs as seasons pass. The Crown rules on the disputes that reach its court, sets standing policy, and commissions local works.

The game reimagines the governing premise of *Petitions of the Realm 2* with a new shire-level simulation and a touch-first interface. [Original project](https://github.com/hamorjoshua/Petitions-of-the-Realm-2)

## Play locally

Use Node.js 22.12 or newer.

```sh
npm ci
npm run dev
```

The development server prints its address. For the installable build, use `npm run build` and serve `dist/` over HTTPS or localhost. `npm run preview` serves the build locally. On supported phones, use the browser’s install or home-screen action. The production build works offline after its first full load. Saves live on the current browser and device.

## A season in the realm

At 1×, a season passes every 24 seconds. You can pause, accelerate, or step forward. When you return, the game catches up at 1× for up to eight hours. A paused game stays paused.

- **Realm.** Read shire conditions from the map or ledger. Select a shire and open its details to see how much it harvested, consumed, and traded.
- **Petitions.** See how a shortage or dispute arose, compare the costs of each ruling, and decide whether to intervene. Shires can settle some petitions on their own.
- **Council.** Set a policy for the next season or spend silver on a granary, market hall, or drainage works. Terrain, weather, trust, and tolls affect what a shire can grow or trade.
- **Chronicle.** Read the record of rulings, works, and changes in the realm.

Run `npm test` for simulation checks.
