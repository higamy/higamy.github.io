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
- **Running a script may read the village and group list, nothing more** (Will's decision, 24 Dec 2026). The player starts the script, so it is a direct action, but it is up to three requests from one click, and a reviewer may object. If they do, call `mints.readFirst()` from a button instead of at the end of the script.
- **Stop on any failure.** No answer counts as a failure: 20 seconds for something that changes the game, 45 seconds for reading a page. Nothing is tried again by itself. Say what stopped. The Delivery Planner stays stopped until the page is refreshed. Mint Pull's button changes to "Recalculate sends" (Will's request): a new press reads everything again and makes a new plan, and never repeats the failed request as it was. A key that was held down when it failed does not count as that press. If a bot check page comes back, stop like any other failure: no sound, no notification, nothing that reacts to it.
- **After the last send** Mint Pull's button also says "Recalculate sends" (Will's request, 30 Dec 2026), also when a plan has nothing to send. A held Enter stops there (`letGo`): it takes a new press. While a request or a recalculation is under way the button shows a turning ring (`ui.waiting`); it is not disabled, because it would lose the focus.
- **Holding Enter is a grey area.** A held key repeats, so one press can send many requests. The approved Resource Balancer works this way, but the outdated page forbids it for Farm Assistant scripts. Mention it openly in the submission.
- **Words like "captcha" in the code.** `request` in `kit/game.js` looks for them, only to stop as for any wrong page. A reviewer searching for them will find this, so the descriptions mention it.
- **Changing a game function.** Mint Pull adds a function after `TWMap.mapHandler.spawnSector` to draw on the map. This is declared in its description, and the MIT licence text of Map SDK is in the code, because the way the canvases are placed follows it.
- **Desktop only.** Both scripts refuse to start when `game_data.device` is not `desktop`.
- **Images:** use inline SVG or the game's own images, never another site.
- **No reassuring text in the window (Will's rule),** such as "Nothing is sent by itself". Keep that for the header comment and the description, which the reviewer reads.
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
- [ ] Nothing is requested on opening, except the village and group list (say so in the description)
- [ ] At least 200 ms between requests, and a stop on any failure or missing answer
- [ ] No code line much over 150 characters, apart from texts and styles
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
- Village names come from the game and can contain HTML: use `esc()` or `textContent`, always.
- Never recognise anything by its English text. Bonus villages are read from the icon class: `bonus_icon_1`, `_2`, `_3` = wood, clay, iron; `_8` = all three; `_9` = storage and merchants (checked on the saved pages).
- A village can hold a negative amount, shown as `-738` in the production overview (623 Noble, 30 Dec 2026). `toInt` drops the minus sign, so `parseProduction` reads such an amount as 0. Before that, Mint Pull asked this village for 722 clay and the game refused the whole request of 150 villages.
- Page links (`.paged-nav-item`) are also there when the list is complete. Use `otherPages(doc)`: it returns none if the selected entry beside them is "all" and not a number.
- A new script goes in `src/` and in the `SCRIPTS` list in `build.js`.
- Every class in the window starts with `hg-`. The game has styles for short names: its `.done { display: block; width: 10px; height: 10px }` squashed the sent rows of both scripts on top of each other (found by Will in the game, 29 Dec 2026). `build.js` and the tests refuse any other class.
- For a new version, change the version in the header comment and in the `higamyUI` call, and add a change log line. The build fails if the two versions differ.
- Settings are kept per world and player as `higamy_<world>_<player id>_<script>_...`. The chosen mints, the village list, world settings and mine levels are shared by all scripts.

## The scripts

### Mint Pull (from `../Unapproved/mintSends.js`; called Fast Pull at first)
One list of mint villages and groups, and a choice between two modes:
- **Minting now** (`planMintNow`, the default): every village sends straight to its mint village. With "Allow sending to intermediate villages" (off by default), villages that cannot keep up also send to a village on the way (`planRelays`).
- **Pre-mint** (`planPreMint`): fills the villages nearest the mints up to a warehouse limit. The furthest villages are paired with the nearest room, then each sender gets the receivers closest to it. A send must bring resources at least 4 fields nearer (2 in `mintSends.js`): same coins, fewer requests.

**Every send is in coin ratio, in both modes (Will's rule, 24 Dec 2026), and fills whole merchants.** So the planning counts in merchants (`coinLoad`, `loadsIn`). Do not go back to loading what the mint is shortest of. That made more coins in the simulations, but it is not what Will wants. The price of the ratio: 0.3 to 4.3% fewer coins over a mint with pre-mint waves, 12 to 14% fewer in a 4 hour mint straight from the saved stock, where the villages and both mints were very short of clay. On the saved page 82.2M is held, of which 68.5M fits the ratio. What a mint has too much of when it starts is never used up by the script.

The mint villages are always filled too in a pre-mint, so automatic minting must be off (said in the Help). While minting there is no limit for the mints: the plan counts on them making coins of what arrives. Every village that sends nothing gets a reason from the planning code (`why`), which the map shows at the pointer and the Villages tab lists.

Simulated on the saved villages (`sim_mint_pull.js`), straight to the mint, coins compared with the pulls of `mintSends.js` without forwarding and without a pre-mint:

| Case | Old pre-mint and pulls | Mint Pull |
|---|---|---|
| 24 h, 300% packs, hourly pre-mint waves | +7.3% | +11.0% |
| 8 h, 100% packs, 3 waves | +12.3% | +18.3% |
| 4 h, no packs, 1 wave | +12.4% | +14.0% |
| 24 h, no packs, 3 waves | +0.4% | 0.0% |

**Intermediate villages (`planRelays`).** Merchants that are back wait for the next run, so a trip costs a whole number of runs. How often the player runs the script therefore decides who cannot keep up and who has merchants to spare, and it is a setting (default 30 minutes).
- Rules (constants in `RELAY`): plan 150 minutes ahead (or 3 times the way of a far village, for slow worlds), at least 2 fields nearer, at most 15% longer than the straight way, count on half of the spare merchants, and an intermediate village must get at least 80% of what its merchants carry, or it is not worth a request. Planning for a whole day instead of 150 minutes gave less.
- **No village overflows, however late the script is run (Will's rule).** The limit counts what the village holds, everything on its way, and mine output until the last of it arrives. It never counts on the village sending anything away. The mints are requested first.
- Simulated (`sim_relay_pull.js`), coins compared with sending straight, end of the mint known:

| Run every | 4 h, no packs | 8 h, no packs | 4 h, 300% packs | 8 h, 300% packs |
|---|---|---|---|---|
| 15 min | +8.0% | 0.0% | +8.1% | +5.9% |
| 30 min | +7.8% | +0.8% | +6.2% | +9.0% |
| 60 min | +8.0% | +1.2% | +9.7% | +8.5% |
| 90 and 120 min | 0 | 0 | 0 | 0 |

- It takes about 8 more requests per run on average, and up to 60 in the first run with all merchants home.
- An exact solver (merchant time only, no rounding) put the best possible gain at 0% for a run every 2 hours. The method reached nearly all of what is possible at 60 minutes and more, and about two thirds or more at 15 and 30.
- Run much less often than entered, it costs coins: says 30 and runs every 120, -10%; says 60 and runs every 120, -7%; runs once and never again, -41%. Nothing overflowed in any of these.

It is not based on `optiMintMulti.js`, because that is a patched copy of secundum's optiMint2 and would need their permission.

### Delivery Planner (from `../Unapproved/deliveryPlanner.js`)
Changed for the library: reads the villages and groups when it is run, checks the route list every 10 routes instead of every route (27 reads instead of 250 for 250 routes), puts your own group back after every step, and plans with the market and warehouse levels the villages really have unless the player ticks "market 25 and warehouse 30".

Changed on 24 Dec 2026 at Will's request:
- **Fewer settings.** The route limit (250) and the check every 10 routes are constants at the top of `src/deliveryPlanner.js`. Overnight mode is gone; "Only deliver direct to mint village" (`directOnly`) plans without stops. Defaults: coin ratio, 100% packs. Settings are saved under `options`, so that old saved values do not override the new defaults.
- **Sleep per day** was a constant for a few hours and is a setting again (Fine tuning, default 8), at Will's request. On the saved villages, with stops allowed and hand emptying every 30 minutes, 0 to 10 hours changes no routes up to 300% packs, and 7 of 250 at 400%. 12 hours changes 3 at 200%, 23 at 300% and 7 at 400%. With "only direct" it never changes the routes, only the estimate.
- **Split each village's merchants into** (default 3, 1 to 20, whole numbers) is a setting since 24 Dec 2026, at Will's request; it was a constant. A delivery uses `floor(merchants / parts)` merchants. More parts: villages with few resources can still send. Fewer: full villages empty slightly faster. The planning counts that a route sends at most one delivery every 2 minutes (`fireMin`); without that, 15 or more parts were planned as if they had no limit. At 3 parts it plans exactly the same networks as before (0 to 400% packs). Simulated for a day on the saved villages, coins compared with 3 parts: with no packs 1 part -13%, 2 parts -2%, 5 parts +3%, 10 parts +5%; at 100% packs -4%, -1%, +0.6%, +1.2%; at 300% packs -2%, -0.4%, +0.4%, +0.2%, and 20 parts -1.5%. In the first hour 10 parts make 3 to 10% fewer coins than 3, and 20 parts 22 to 36% fewer. So 5 or 6 is never worse than 3 over a day. Routes that already exist keep their size: after changing this, the old ones have to be deleted in the Account Manager.
- **Current resources count.** A village's load for the day is what it holds now + packs + mine output, per resource, and only as much as fits the proportion of a delivery (`lamAt`). The more packs, the smaller the part of the current stock. The old planner ignored the stock unless Overnight was ticked.

Simulated for a day on the saved villages (`sim_routes.js`), coin ratio, coins compared with the old planning that ignored the stock:

| Packs per day | As saved (half the villages under 15% full) | Every village 90% full | Only direct, as saved |
|---|---|---|---|
| 0% and 100% | the same | the same | the same |
| 200% | the same | +0.4% | -0.3% |
| 300% | +0.4% | +0.2% | -2.8% |
| 400% | +0.4% | not run | -0.5% |

So counting the stock is right but makes little difference: up to 100% packs nearly every village keeps up on its own anyway. In equal amounts at 300% it was 0.2% worse.

### Review of 24 Dec 2026
A separate agent read the rules, the requirements and the code, and tested both scripts. What it found is fixed and tested. The faults worth remembering:
- The planner could plan all 312 villages as routes when every one of them could keep up as a stop (100% packs, emptied every 120 minutes). `planNetwork` now never returns more than `maxRoutes`.
- A read that never got an answer blocked the request queue for good.
- "All routes of this plan exist" also appeared when they existed with other amounts. It now says how many differ.

Left as it is: closing the window in the middle of a plan leaves another village group selected in the game, because putting it back would need a request after the player closed the script. The next plan puts it back.

## Tests
Outside the repo, because they hold Will's villages: `\TW\Deliveries\tests` (the `\TW\` folder outside this repo).
- `sh run_library_tests.sh [mintpull|planner|core]`: runs the files in `submit/` against a fake game, and the planning code on random worlds and the saved villages (2 to 3 minutes, seven parts at a time). Run `node build.js` first, and not while the tests run.
- `node plan_limits_test.js`: never more than 250 routes in 90 combinations of settings, no merchant left at home that could still carry a full load, and no intermediate village above the limit.
- `node sim_routes.js <packs %> <coin|equal> [every village this full, %]`: a day with a finished route network, minute by minute (the table above).
- The test helpers wait for the scripts' own request queue, not for a time without requests, so a busy computer does not make them fail.
- `node sim_parts.js <packs %> [every village this full, %]`: a day with a village's merchants split into 1 to 20 deliveries.
- `sim_relay_pull.js` (a module, `run({ core, every, really, packs, hours, know, plan })`): minting straight or through intermediate villages, also when the script is run at other times than entered.
- `node mint_pull_core_test.js`: random worlds against the planning code. `node sim_mint_pull.js 0..3`: the simulations above.
- `node make_library_page.js library_mock.html`: a page to look at the scripts in a browser. Do this after changing the kit, since the tests cannot see the layout. Open it with `?s=mintPull` or `?s=deliveryPlanner`, and add `&css=<address>` to load the game's own stylesheet. Without that the page cannot show what the game's styles do to the window. The address changes with game updates: look for `merged/game.` in the source of the world's `guest.php`.

Neither script has been run in the real game yet. Still to check there: the layout of the transports page (`mode=trader&type=inc`), and drawing on the real game map.
