# Town o Howlers

**Play a six-seat match with one to six people.** Andrew's server runs the lobby, private messages, shared clock and match flow. The current rules, bots, game screen and result storage are temporary so the team can test together while building the final versions.

## Run it on Windows

Open a terminal in the folder containing `package.json`. Use Node.js 22 or newer. On a fresh copy install the server and client dependencies once with `npm.cmd run setup`. Then run the server. This builds the React client in `client/` first and serves it.

```powershell
npm.cmd start
```

Open [the local lobby](http://127.0.0.1:3000). If you already have it running, go straight to the link. Press Ctrl+C in the server terminal to stop it. For live reload while editing, run `npm.cmd run dev` in one terminal and `npm.cmd run dev:client` in another, then open [the Vite client](http://localhost:5173). Restarting the server clears the rooms. Restart `npm.cmd start` to rebuild after client changes.

## Play your first round

1. Select **Create Room**, enter a nickname and create the room.
2. Set **Practice role** to **Seer** and select **Play with Bots**. Five bots join you. They choose legal targets at random and use a scripted chat prompt.
3. Select a bot and press **Inspect · 1 gold**, then **Next phase**. In the morning only you see the inspected role. **Hide** covers your card and private actions.
4. Continue through discussion, voting and the verdict. If you are eliminated you can still watch. Solo practice lets you skip any timer. Skipping before you act forfeits that action.
5. When a side wins, select **Return to Lobby**. Try another role or invite people. The server keeps up to 100 results in memory and loses them on restart.

## Test with other players

Use **Open guest tab** in the lobby to join under another name on this computer. Each tab needs a different seat. Refresh to reconnect to the same seat. With two to five people, **Play with Bots** fills the remaining seats. With six, use **Start Game**. Role selection and timer skipping are solo only.

For a quick connection check, use **Test private roles** with two to six players. This separate 30-second test returns everyone to the lobby automatically. Try refreshing one tab and checking its role and countdown.

The server listens on this computer only by default. The localhost link works here. Running separate copies on two laptops creates two independent servers. A teammate can test independently with their own copy. To test together later, all browsers will need to reach the same server.

Run all automated checks with `npm.cmd test`. They start temporary servers on separate ports. For macOS or Linux use `npm` in place of `npm.cmd`.

## Andrew's code tour

| Start here | What to look for |
| --- | --- |
| [server/index.js](server/index.js) | Starts the HTTP server. `HOST` defaults to `127.0.0.1` and `PORT` defaults to `3000`. |
| [server/app.js](server/app.js) | Receives a name and optional room code through Express. Checks the private session before opening Socket.IO. |
| [server/rooms/lobby.js](server/rooms/lobby.js) | Reserves seats, handles host controls, reconnects guests and runs the short card preview. |
| [server/rooms/match.js](server/rooms/match.js) | Checks turn IDs, runs phase timers, separates private data and saves the result. |
| [shared/contracts](shared/contracts/README.md) | Request shapes, sample data, event names and the Vite proxy for Julz. |
| [tests/lobby.test.js](tests/lobby.test.js) | HTTP and Socket.IO tests cover solo practice, a timed six-player match, failed saves, retries and rematches. |

## Replacing the placeholders

| Owner | Current stand-in | Next handoff |
| --- | --- | --- |
| Andrew | [Match controller](server/rooms/match.js) uses defaults in `server/placeholders/` | Pass either replacement to `createApp({ engine, store })` in [server/index.js](server/index.js). Each can be integrated independently. Run the tests after each change. |
| Ronie | [Temporary rules](server/placeholders/engine.js) and [rule tests](tests/placeholder.test.js) | Implement the engine in `server/engine/`. Keep `startGame`, `act`, `advancePhase`, `publicView`, `playerView` and `outcomes`. Actions and phase changes update the game in place. Return an error string for a rejected action. |
| Robert | [Memory store](server/placeholders/matches.js) | Implement async `saveMatch(summary)` and `getMatch(id)` in `server/db/` using PostgreSQL. Save six outcomes in one transaction. Test duplicate saves and a read after restart. Run the multiplayer tests for QA. |
| Julz | [Lobby client](server/preview/lobby.js) and [game screen](server/preview/match.js) | Build the React screens in `client/` using the [API guide](shared/contracts/README.md). Keep private information on the correct player's screen. |
| Abby | Labeled card spaces in [the preview](server/preview/index.html) | Draw the characters, cards, portraits, backgrounds and icons. Give Julz the screen layouts and exports for integration. |

The result passed to Robert contains `{ id, roomCode, endedAt, winningFaction, players }`. Each player has `{ seatId, won, eliminatedRound }`. Use the match ID as the unique key. Every retry sends the same summary.

## Artwork handoff

Select **Role Cards** from the main menu to browse the five roles. Click or tap a card to enlarge it. Abby's [Villager](images/card_villager.png) and [Werewolf](images/card_werewolf.png) cards appear in the gallery, the private lobby test and the corresponding player's hand. Seer, Hunter and Body Guard have labeled placeholders. **Hide** uses the same neutral back for every role.

When Abby finishes another card, put its export in `images/`, add its filename as the role's `image` field in [cards.js](shared/contracts/cards.js) and restart the server. Julz can reuse this list in React. The server only serves the menu and listed cards from that directory.

Abby painted the main menu background in [images/menu.png](images/menu.png). The matching title and menu controls live in `server/preview/`. [scene.js](server/preview/scene.js) draws the three fires, sparks and watching eyes on a separate canvas in the painting's original 1900 × 1080 coordinates. Keep the PNG and canvas aligned when changing the layout. Settings lets players turn off motion or hide the eyes.
