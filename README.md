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

- **Realm.** See grain shipments cross the map, or choose **Watch** to follow the board and seasonal activity together. Select a shire to see its grain forecast and possible suppliers. Forecasts use the same rules as the simulation across plausible weather for the coming season.
- **Petitions.** Compare what each ruling costs, what it does this season, and what it commits the realm to later. Buying relief preserves seed for future harvests. Taking grain from a neighbor instead can close the road between the two shires. Shires sometimes settle petitions locally while the Crown waits.
- **Council.** Set a policy for the next season or spend silver on a granary, market hall, or drainage works. Inspect a shire to see its trade ties, active commitments, and completed works.
- **Chronicle.** Follow the history of trade, migration, construction, and Crown rulings. A return report summarizes what changed while you were away.

Run `npm test` for simulation checks.
