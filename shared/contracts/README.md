# Lobby and match API for Andrew and Julz

All paths use the same origin. [events.js](events.js) exports the names the test client uses. [example.json](example.json) is a sample of the two messages received by one player. For a mock countdown, replace the sample deadline with `Date.now() + 30000`. The sample contains no usable session token.

## 1. Reserve a seat

Send JSON with `Content-Type: application/json`. A player name must be unique in the room after trimming and ignoring case, and have 1 to 20 characters.

| Request | Body | Success |
| --- | --- | --- |
| `GET /health` | None | 200 with `{"ok":true}` |
| `POST /rooms` | `{"name":"Andrew"}` | 201, first player becomes host |
| `POST /rooms/:code/join` | `{"name":"Julz"}` | 201, room code is case insensitive |

Both seat requests return `{ code, playerId, token }`. Send only the code to another player. Every seat receives its own token. Store it in that tab's `sessionStorage` and reuse it on refresh. Keep it out of URLs, logs, public rosters and Git. A new connection using the same token replaces the previous connection. A dropped connection reserves the seat for two minutes. Leaving revokes it immediately.

Errors return `{ error }`. Expect 400 for invalid input, 404 for unknown room codes and 409 for duplicate names, full rooms or a preview or match already in progress.

## 2. Connect the browser

In the React client install `socket.io-client` v4. For a join request use `/rooms/` followed by the code and `/join`. Each browser calls exactly one seat endpoint before opening the socket.

```js
import { io } from "socket.io-client";

export async function enterRoom(name, code) {
  const path = code ? `/rooms/${encodeURIComponent(code)}/join` : "/rooms";
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  sessionStorage.setItem("howlers-seat", data.token);
  return io({ auth: { token: data.token }, autoConnect: false });
}
```

Register handlers for `room:state`, `player:state` and `connect_error` before calling `socket.connect()`. Reuse a single socket and remove event listeners on unmount. On reload read the stored token and connect directly. A rejected token means the seat has expired, so clear it and let the guest rejoin.

## 3. Render the two views

| Server event | Audience | Fields |
| --- | --- | --- |
| `room:state` | Everyone in this room | `code, hostId, players, bodyGuard, round, phase, turnId, endsAt, eliminated, winner`. Matches add `matchId, practice, solo, notice, chat, saveStatus`. |
| `player:state` | Just this seat | `id, role, gold, allowed, result`. Matches add `choice`. |
| `chat:message` | Everyone in the match | `id, playerId, name, text` |

The server sends public updates followed by the corresponding private view. It also sends private updates alone after night actions, Hunter decisions and ballots. Render after receiving `player:state`. Compare `player.id` with `room.hostId` for host controls. Public player records contain `id, name, alive, connected` and, during matches, `bot`.

Use `room.chat` as the discussion log. It holds the latest 50 messages and clears on a phase change. If you also listen for `chat:message`, deduplicate by message ID. The private `result` is a Seer's `{ name, role }` or null. A submitted `choice` is `{ action, targetId }` or null.

Phases run from `night` through `morning`, `discussion`, `voting` and `verdict`. After morning or verdict the server can change the phase to `end` with a winner of `Village` or `Werewolves`. The lobby and end screen have no deadline. Otherwise display `Math.max(0, Math.ceil((endsAt - Date.now()) / 1000))`. Only the server ends the phase.

## 4. Send commands

Use `await socket.timeout(3500).emitWithAck(event, payload)` and handle `{ ok: true }` or `{ ok: false, error }`. The server determines the actor from the token.

| Event | Payload | Who can send it |
| --- | --- | --- |
| `room:settings` | `{ bodyGuard: true }` or `{ bodyGuard: false }` | Host in the lobby |
| `preview:start` | `{}` | Host with 2 to 6 seats, all connected |
| `preview:stop` | `{}` | Host |
| `game:start` | `{}` for six people or `{ fillBots: true }` for fewer | Host with every reserved seat connected. Solo only, add an optional `role` such as `"Seer"`. Enable Body Guard before selecting that role. |
| `night:act` | `{ turnId, action, targetId }` | Player with `attack`, `inspect` or `protect` in `allowed` |
| `hunter:act` | `{ turnId, targetId }` | Hunter with `shoot` in `allowed`. Use null to pass. |
| `chat:send` | `{ turnId, text }` | Living players during discussion, up to 200 characters |
| `vote:cast` | `{ turnId, targetId }` | Living players during voting, once per player |
| `practice:advance` | `{ turnId }` | Solo host can skip the rest of the current timer |
| `game:retrySave` | `{ turnId }` | Host when `saveStatus` is `failed` |
| `game:rematch` | `{ turnId }` | Host after the game ends. Returns people to the lobby and clears bots. Start again for a fresh match ID. |
| `room:leave` | `{}` | Any guest. Clear the saved token and disconnect. |

Use the latest `room.turnId` in each turn command. Targets are living player IDs. Only the Body Guard can choose their own ID. Each phase has a new turn ID, even on a rematch. Ignore stale controls as soon as a new phase arrives.

The separate card preview expires after 30 seconds or when a player leaves. When a player leaves an active match or their two-minute reconnection window expires, a bot takes over until the match ends. If the host leaves, the next connected guest becomes host. The last person leaving closes the room.

## 5. Connect Vite during development

Merge this `server` block into Julz's Vite config so REST and Socket.IO both reach the backend. Keep any existing React plugins.

```js
server: {
  proxy: {
    "/rooms": "http://127.0.0.1:3000",
    "/health": "http://127.0.0.1:3000",
    "/contracts": "http://127.0.0.1:3000",
    "/socket.io": { target: "http://127.0.0.1:3000", ws: true },
  },
},
```
