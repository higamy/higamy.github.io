# Script Library submissions

Scripts in this folder are prepared for the official in-game Tribal Wars Script Library. Everything here has to follow the rules below. Game mechanics and page layouts are documented in `TW/CLAUDE.md`.

## Where the rules come from

| Source | Status | Read on |
|---|---|---|
| [Game rules](https://www.tribalwars.net/en-dk/page/rules), §6 (Bots & Scripts) and §7 (Script Rules) | In force | 24 Dec 2026 |
| [Script Library - Submission Guidelines](https://forum.tribalwars.net/index.php?threads/script-library-submission-guidelines.294116/) (Community Manager, Mar 2026) | In force, the most specific | 24 Dec 2026 |
| [Script Approval Process](https://forum.tribalwars.net/index.php?threads/script-approval-process-outdated.293236/) | Marked outdated; useful as good practice | 24 Dec 2026 |

The wording below is a summary. Re-read the first two pages before each submission, because they can change. The team may also reject a script that follows every rule, or allow an exception.

## Hard rules

### Actions and requests
- **One action per click.** The only exceptions are renaming commands, villages and report titles.
- **Nothing happens by itself.** No request is sent, and no event on the account is reacted to, without the player doing something directly.
- **Few requests.** Too many server requests is a reason for rejection.
- **World data at most once an hour** (for example the public village and player lists). Cache it in `localStorage`.

### Never touch
- **Attacks, support and troops.** Do not send them, make them take fewer clicks, or focus or click the Attack, Support or Send button on the rally point or confirmation page.
- **Premium Exchange.** No interaction at all.
- **Loot Assistant** (Farm Assistant). Only with specific approval from the team.
- **Bot check.** Do not bypass it, tamper with it, or use an alarm for it.
- **Premium features.** Do not simulate or replicate them. Using a feature the player already has is different, but must be declared (see below).

### Technical
- **No third-party requests.** No outside scripts, stylesheets, fonts, images or servers.
- **No cookies.** Use `localStorage`.
- **No obfuscation or minifying.** The source must be readable.
- **Not a userscript.** Tampermonkey, Greasemonkey and browser extensions are forbidden.

### Submission requirements
- **A clear, meaningful description.** Vague or empty ones are refused.
- **Hosted in the Script Library.** The whole code is pasted in, so each script must be one self-contained file.
- **A settings interface** for anything specific to the player (coordinates, amounts, groups). Editing the code is not acceptable.
- **Say if Premium is needed,** and for which feature.
- **Follow the rules of every market** the script will be offered on.
- **Rights.** The submitter grants InnoGames a broad, permanent licence and warrants that they are legally able to. Do not submit code written by someone else without their permission. The full text is on the guidelines page.

## Good practice from the outdated page
- At most 5 actions per second, so at least 200 ms between them. Our scripts use 250 ms.
- Never send player or tribe names or IDs to an outside server.
- Do not test unapproved scripts on live worlds. Use the beta server.
- Comment the code well, and make sure the reviewer can run it. Screenshots help.

## How we apply this (our reading, not the official wording)
- **One press sends at most one request that changes something.** A read to confirm the result may follow it.
- **Opening a script reads nothing.** Reading game pages starts when the player presses a button.
- **Stop on any failure.** No retry. Say what stopped and ask the player to refresh. If a bot check page comes back, stop like any other failure: no sound, no notification, nothing that reacts to it.
- **Holding Enter is a grey area.** A held key repeats, so one press can send many requests. The approved Resource Balancer works this way, but the outdated page forbids it for Farm Assistant scripts. Mention it openly in the submission.
- **Images:** use inline SVG or the game's own images, never another site.
- **Help in every script (Will's rule).** What it does, how to use it, the settings, what happens if it stops, and what it needs. The UI kit refuses to start without help text, adds it as the last tab, and opens it from the title bar.
- **Logo:** `../Assets/higamyLogo.webp` is the full-size original. Scripts carry a 72 x 72 copy inside the code as a data URI (`LOGO` in `templates/index.html`; the build puts it in), with a comment saying what it is. The licence and the rights declaration cover the logo too, so only submit it if higamy has the rights to the artwork.

## How to submit
1. Join the [public beta](https://www.tribalwars.works/) and its world Beta 1 - Scripts (zz1).
2. Test the final single file there.
3. Submit it through the in-game Script Library interface on zz1.
4. Updates go the same way. Each version is reviewed again.

## Checklist before submitting
- [ ] One file, readable, with no `getScript`, `import`, `eval` or outside URL
- [ ] No cookies, no Premium Exchange, no troop or rally point code, no Loot Assistant
- [ ] Every request that changes something needs its own press
- [ ] Nothing is requested on opening
- [ ] At least 200 ms between requests, and a stop on any failure
- [ ] All player settings are in the interface and are remembered
- [ ] Premium need stated in the interface and the description
- [ ] Header comment filled in (name, version, date, author, description, change log)
- [ ] All code is ours, or its licence or author allows it, with credit
- [ ] Tested on zz1

## How the scripts are built
Will chose template B, the parchment window: it floats over any game page, so it does not depend on the page's layout. The four options are still in `templates/index.html`.

| Folder | What is in it |
|---|---|
| `kit/ui.js` | The window: tabs, Help, fields, buttons, tables, village map, the send button (`onPress`) |
| `kit/game.js` | Requests (one queue, 250 ms apart, stop on failure), reading game pages, remembered settings, the mint and group rows |
| `src/` | One main file per script, plus its planning code (`*.core.js`), which never touches the page |
| `submit/` | **Generated.** One self-contained file per script to paste in, and a description next to it |

- Edit `kit/` and `src/`, never `submit/*.js`. Then run `node build.js`: it replaces each `// @include` line with that file, writes `submit/`, and checks the result against the rules (outside addresses, `eval`, cookies, timers that repeat, forbidden screens, header).
- A new script goes in `src/` and in the `SCRIPTS` list in `build.js`.
- For a new version, change the version in the header comment and in the `higamyUI` call, and add a change log line. The build fails if the two versions differ.
- Settings are kept per world and player as `higamy_<world>_<player id>_<script>_...`. The chosen mints, the village list, world settings and mine levels are shared by all scripts.

## The scripts

### Fast Pull (from `../Unapproved/mintSends.js`)
One list of mint villages and groups, and a choice between two modes:
- **Pre-mint** (`planPreMint`): fills the villages nearest the mints up to a warehouse limit. The furthest villages are paired with the nearest room, then each sender gets the receivers closest to it. A send must bring resources at least 4 fields nearer (2 in `mintSends.js`): same coins, fewer requests.
- **Minting now** (`planMintNow`): pulls only into the mint villages (Will's rule). Villages that cannot carry everything load what the mint will be shortest of when they arrive, and nothing is sent that the mint could neither use nor store.

Simulated on the saved villages, coins compared with the pulls of `mintSends.js` without forwarding and without a pre-mint:

| Case | Old pre-mint and pulls | Fast Pull |
|---|---|---|
| 24 h, 300% packs, hourly pre-mint waves | +7.3% | +14.2% |
| 8 h, 100% packs, 3 waves | +12.3% | +22.0% |
| 4 h, no packs, 1 wave | +12.4% | +19.1% |
| 24 h, no packs, 3 waves | +0.4% | +0.3% |

Pulling only into the mints costs nothing worth having: against forwarding through nearer villages it makes between 0.9% fewer and 2.4% more coins, with far fewer requests.

It is not based on `optiMintMulti.js`, because that is a patched copy of secundum's optiMint2 and would need their permission.

### Delivery Planner (from `../Unapproved/deliveryPlanner.js`)
Same network planning. Changed for the library: reads nothing on opening, checks the route list every 10 routes instead of every route (27 reads instead of 250 for 250 routes), puts your own group back after every step, and plans with the market and warehouse levels the villages really have unless the player ticks "market 25 and warehouse 30".

## Tests
Outside the repo, because they hold Will's villages: `C:\Users\wshig\Documents\Will\Code\Web\TW\Deliveries\tests`.
- `sh run_library_tests.sh [fastpull|planner]`: runs the files in `submit/` against a fake game (about a minute). Run `node build.js` first.
- `node fast_pull_core_test.js`: random worlds against the planning code. `node sim_fast_pull.js 0..3`: the simulations above.
- `node make_library_page.js library_mock.html`: a page to look at the scripts in a browser. Do this after changing the kit, since the tests cannot see the layout.

Neither script has been run in the real game yet. Still to check there: the layout of the transports page (`mode=trader&type=inc`), and drawing on the real game map.
