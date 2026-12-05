# AoS Companion (working title)

An Age of Sigmar 4th edition companion app: rules browser, list builder, battle companion,
damage calculator and score tracker. Unofficial; not affiliated with Games Workshop.

**Try it online:** https://sieg20.github.io/Sigmarnuts/ (rebuilt on every push to `main`).

Game data comes from the community-maintained
[opengameproject/aos-data](https://github.com/opengameproject/aos-data) (BattleScribe format).

## Run it on your computer

On Windows, double-click **`Start Realmforge.bat`** in this folder. It installs, fetches the game
data and builds the app when needed, starts it and opens http://localhost:3000. Needs Node.js
and Git.

By hand:

```bash
npm install
npm run data:fetch
npm run data:build
npm run build
npm start              # http://localhost:3000
```

For development, `npm run dev` (hot reload) and `npm test`.

See `CLAUDE.md` for the project layout and conventions, `ROADMAP.md` for the plan and
`docs/PROGRESS.md` for the current status.
