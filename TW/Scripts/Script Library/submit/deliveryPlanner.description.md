# Delivery Planner: text for the submission

**Name:** Delivery Planner
**Author:** higamy
**Needs:** Premium Account (Premium overviews) and Account Manager (trading routes)
**Runs on:** any game page, desktop version

## Description
Delivery Planner sets up the Account Manager's trading routes for players who mint coins. You choose your mint villages and the village group that sends to each one. The script works out which villages should send straight to the mint, and which are so far away that they should send to a closer village that forwards the resources.

You see the whole network as a list and on a map before anything is created. Each press of "Create next route" creates one trading route. Routes that already exist are skipped, and nothing is ever deleted. It also lists the coordinates of the villages that send, receive, or have no route. A Help tab explains every step and setting.

## Notes for the reviewer
- **Actions:** one press is one new trading route, sent with the same fields as the game's own "new trading route" form. There is no timer and no automatic creation.
- **Confirming:** the script reads the route list to check that routes really exist: after the first route, then after every 10, and after the last.
- **Enter key:** Enter works only while the create button is selected. If it is held down, the browser repeats the key and each repeat counts as a press, always one request after the other. This is how the approved Resource Balancer works. If you do not want this, it is one small function (`onPress`) and can be removed.
- **Requests:** running the script reads the village and group list, so the player can choose their mints: 3 read-only requests the first time, 2 after that. It changes nothing in the game. A plan makes about 5 more for two mint villages. Requests go out one at a time with at least 250 ms between them.
- **World settings** are read once per world and kept in `localStorage`. Mine levels are kept for 12 hours.
- **Failures:** after any failed request, a request that gets no answer, any page other than the expected one, or a route that does not appear in the list, everything stops until the page is refreshed. Nothing is tried again.
- **Bot check:** the code looks for words like "captcha" in the pages it reads, only to stop the way it does for any other unexpected page. It does not react to a bot check in any other way.
- **Outside requests:** none. The logo is a small image inside the code.
- **Not used:** cookies, Premium Exchange, troops, rally point, Loot Assistant.
