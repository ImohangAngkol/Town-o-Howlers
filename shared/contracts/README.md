# Lobby API for Andrew and Julz

All paths use the same origin. [events.js](events.js) exports the names the test client uses. [example.json](example.json) is a sample of the two messages received by one player. For a mock countdown, replace the sample deadline with `Date.now() + 30000`. The sample contains no usable session token.

## 1. Reserve a seat

Send JSON with `Content-Type: application/json`. A player name must be unique in the room after trimming and ignoring case, and have 1 to 20 characters.

| Request | Body | Success |
| --- | --- | --- |
| `GET /health` | None | 200 with `{"ok":true}` |
| `POST /rooms` | `{"name":"Andrew"}` | 201, first player becomes host |
| `POST /rooms/:code/join` | `{"name":"Julz"}` | 201, room code is case insensitive |

Both seat requests return `{ code, playerId, token }`. Send only the code to another player. Every seat receives its own token. Store it in that tab's `sessionStorage` and reuse it on refresh. Keep it out of URLs, logs, public rosters and Git. A new connection using the same token replaces the previous connection. A dropped connection reserves the seat for two minutes. Leaving revokes it immediately.

Errors return `{ error }`. Expect 400 for invalid input, 404 for unknown room codes and 409 for duplicate names, full rooms or a test already in progress.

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
| `room:state` | Everyone in this room | `code, hostId, players, bodyGuard, round, phase, turnId, endsAt, eliminated, winner` |
| `player:state` | Just this seat | `id, role, gold, allowed, result` |

The server sends the public view and then the matching private view on every change. Compare `player.id` with `room.hostId` to display host controls. A player record in the public roster has only `id, name, alive, connected`. The lobby has no deadline. During a test, display `Math.max(0, Math.ceil((endsAt - Date.now()) / 1000))`. Only the server ends the phase.

## 4. Send commands

Use `await socket.timeout(3500).emitWithAck(event, payload)` and handle `{ ok: true }` or `{ ok: false, error }`. The server determines the actor from the token.

| Event | Payload | Who can send it |
| --- | --- | --- |
| `room:settings` | `{ bodyGuard: true }` or `{ bodyGuard: false }` | Host in the lobby |
| `preview:start` | `{}` | Host with 2 to 6 seats, all connected |
| `preview:stop` | `{}` | Host |
| `room:leave` | `{}` | Any guest. Clear the saved token and disconnect. |

The test shuffles private cards and shows sample gold. It expires after 30 seconds or when a player leaves. If the host leaves, the next connected guest becomes host. Real `game:start`, `game:rematch`, `night:act`, `hunter:act`, `chat:send` and `vote:cast` are planned. The current server does not handle them yet.

## 5. Connect Vite during development

Merge this `server` block into Julz's Vite config so REST and Socket.IO both reach the backend. Keep any existing React plugins.

```js
server: {
  proxy: {
    "/rooms": "http://127.0.0.1:3000",
    "/health": "http://127.0.0.1:3000",
    "/socket.io": { target: "http://127.0.0.1:3000", ws: true },
  },
},
```
