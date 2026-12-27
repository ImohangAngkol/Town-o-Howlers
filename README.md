# Town o Howlers

**Andrew's first milestone is a live six-seat lobby.** Two or more players can test a private role and one server-controlled 30-second countdown. This is a connection test. Real match rules, chat, voting, results and database storage are still to come.

## Run it on Windows

Open a terminal in the folder containing `package.json`. Use Node.js 22 or newer. On a fresh copy install the dependencies once with `npm.cmd ci`. Then run the server.

```powershell
npm.cmd start
```

Open [the local lobby](http://127.0.0.1:3000). If you already have it running, go straight to the link. Press Ctrl+C in the server terminal to stop it. For automatic restarts while editing, use `npm.cmd run dev` in place of the start command. Restarts clear the rooms.

## Try it by yourself

1. Select **Create Room** on the left, enter **Andrew** and create the room. The six-character code identifies your room.
2. Select **Open guest tab**. In that new tab enter **Julz** and select **Join room**. Use the link to create a fresh session instead of duplicating the existing tab.
3. Both tabs should show two players. In Andrew's tab select **Test private roles**. One player sees Werewolf and the other sees Seer. Both count down to the same deadline.
4. Refresh Julz's tab. The same player, card and countdown should return. After 30 seconds both tabs return to the lobby with no cards visible.
5. Repeat with up to six seats. The host can enable Body Guard for the six-seat test. Use **Leave room** to free a seat immediately.

The server listens on this computer only by default. The localhost link works here. Running separate copies on two laptops creates two independent servers. A teammate can test independently with their own copy. To test together later, all browsers will need to reach the same server.

Run all automated checks with `npm.cmd test`. They start temporary servers on separate ports. For macOS or Linux use `npm` in place of `npm.cmd`.

## Andrew's code tour

| Start here | What to look for |
| --- | --- |
| [server/index.js](server/index.js) | Starts the HTTP server. `HOST` defaults to `127.0.0.1` and `PORT` defaults to `3000`. |
| [server/app.js](server/app.js) | Receives a name and optional room code through Express. Checks the private session before opening Socket.IO. |
| [server/rooms/lobby.js](server/rooms/lobby.js) | `create` and `join` reserve seats. `connect` handles the host controls. `publish` separates the public roster from each private card. |
| [shared/contracts](shared/contracts/README.md) | Request shapes, sample data, event names and the Vite proxy for Julz. |
| [tests/lobby.test.js](tests/lobby.test.js) | Real HTTP and Socket.IO clients check six seats, privacy, role tests, reconnection and cleanup. |

## What each person can start now

- **Andrew** keeps ownership of the server. Next, connect a separate `game:start` event to Ronie's `startGame(roster, settings)`. Require a host and six connected seats. Give the new match a unique ID. Keep the two-player test separate.
- **Julz** builds React in `client/`. Use [the example client](server/preview/lobby.js) to connect to this API. The test page in `server/preview/` stays independent.
- **Ronie** creates `server/engine/` and tests role dealing with six plain player records and `{ bodyGuard: false }`. Return the private deal only to the server.
- **Robert** builds `server/db/` and tests `saveMatch(summary)` against PostgreSQL. The lobby runs entirely in memory while this work is in progress.
- **Abby** is the game artist. She draws the characters, card faces and backs, portraits, backgrounds, icons and other illustrations. She also designs the screen layouts. Julz implements the layouts in React and integrates her artwork.

## Artwork handoff

Abby's first set covers Villager, Werewolf, Hunter, Seer and Body Guard, plus one neutral card back. Use the same back for every hidden role. Julz can build the card component with text placeholders while Abby draws.

Abby painted the main menu background in [images/menu.png](images/menu.png). The matching title and menu controls live in `server/preview/`. [scene.js](server/preview/scene.js) draws the three fires, sparks and watching eyes on a separate canvas in the painting's original 1900 × 1080 coordinates. Keep the PNG and canvas aligned when changing the layout. Settings lets players turn off motion or hide the eyes.
