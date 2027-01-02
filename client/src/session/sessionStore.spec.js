import { beforeEach, expect, test, vi } from "vitest";
import { EVENTS } from "../../../shared/contracts/events.js";
import { createFakeSocket, jsonResponse, lobbyState, playerState } from "../testing/fakeSocket.js";
import { createSessionStore, SEAT_KEY } from "./sessionStore.js";

let sockets, request, store;

beforeEach(() => {
  sessionStorage.clear();
  sockets = [];
  request = vi.fn(async (path) =>
    path === "/health"
      ? jsonResponse(200, { ok: true })
      : jsonResponse(201, { code: "ABC234", playerId: "p1", token: "secret" }),
  );
  store = createSessionStore({
    request,
    openSocket: vi.fn(() => {
      const socket = createFakeSocket();
      sockets.push(socket);
      return socket;
    }),
  });
});

const now = () => store.getSnapshot();

async function sit(room = lobbyState(), player = playerState()) {
  await store.enter({ name: "Andrew" });
  const socket = sockets.at(-1);
  socket.open();
  socket.receive(EVENTS.room, room);
  socket.receive(EVENTS.player, player);
  return socket;
}

test("creating a room saves the token and opens one connection", async () => {
  expect(await store.enter({ name: "Andrew" })).toEqual({ ok: true });
  const [path, options] = request.mock.calls[0];
  expect(path).toBe("/rooms");
  expect(JSON.parse(options.body)).toEqual({ name: "Andrew" });
  expect(sessionStorage.getItem(SEAT_KEY)).toBe("secret");
  expect(sockets).toHaveLength(1);
  expect(sockets[0].connectCalls).toBe(1);
  expect(now().status).toBe("connecting");
});

test("joining puts the encoded code in the path", async () => {
  await store.enter({ name: "Julz", code: "AB/234" });
  expect(request.mock.calls[0][0]).toBe("/rooms/AB%2F234/join");
});

test("a second submit while the first is running reserves nothing", async () => {
  const first = store.enter({ name: "Andrew" });
  expect((await store.enter({ name: "Andrew" })).ok).toBe(false);
  await first;
  expect(request).toHaveBeenCalledTimes(1);
  expect(sockets).toHaveLength(1);
});

test("a refused seat shows the server's message and opens nothing", async () => {
  request.mockResolvedValue(jsonResponse(409, { error: "This room is full." }));
  expect(await store.enter({ name: "Julz", code: "ABC234" })).toEqual({ ok: false, status: 409 });
  expect(now()).toMatchObject({ status: "idle", error: "This room is full." });
  expect(sockets).toHaveLength(0);
  expect(sessionStorage.getItem(SEAT_KEY)).toBeNull();
});

test.each([
  ["no network", () => Promise.reject(new TypeError("Failed to fetch"))],
  ["a proxy error page", async () => ({ ok: false, status: 500, json: () => Promise.reject(new SyntaxError()) })],
  ["a reply without a token", async () => jsonResponse(201, {})],
])("with %s the form unlocks and says the server is unreachable", async (_, answer) => {
  request.mockImplementation(answer);
  await store.enter({ name: "Andrew" });
  expect(now()).toMatchObject({
    status: "idle",
    serverOnline: false,
    error: "Could not connect. Check that the server is running.",
  });
});

test("draws nothing until the private view arrives, then both together", async () => {
  const socket = await sit(lobbyState({ turnId: "t1" }), playerState({ role: "Villager" }));
  const before = now();
  socket.receive(EVENTS.room, lobbyState({ turnId: "t2", phase: "voting" }));
  expect(now()).toBe(before);
  socket.receive(EVENTS.player, playerState({ role: "Seer" }));
  expect(now().room.turnId).toBe("t2");
  expect(now().player.role).toBe("Seer");
});

test("a private update alone joins the current room", async () => {
  const socket = await sit();
  const { room } = now();
  socket.receive(EVENTS.player, playerState({ gold: 3 }));
  expect(now().room).toBe(room);
  expect(now().player.gold).toBe(3);
});

test("a saved token reconnects after a refresh without a new seat", () => {
  sessionStorage.setItem(SEAT_KEY, "secret");
  store.start();
  store.start();
  expect(sockets).toHaveLength(1);
  expect(request).not.toHaveBeenCalled();
});

test("without a saved token it only checks the server", async () => {
  store.start();
  await vi.waitFor(() => expect(now().serverOnline).toBe(true));
  expect(sockets).toHaveLength(0);
});

test("a dropped connection keeps the seat and recovers", async () => {
  const socket = await sit();
  socket.drop();
  expect(now().status).toBe("reconnecting");
  expect(now().room.code).toBe("ABC234");
  socket.refuse("xhr poll error", { retrying: true });
  expect(now().status).toBe("reconnecting");
  expect(sessionStorage.getItem(SEAT_KEY)).toBe("secret");
  socket.open();
  expect(now().status).toBe("online");
});

test("a rejected token is cleared and the server's message is kept", () => {
  sessionStorage.setItem(SEAT_KEY, "old");
  store.start();
  sockets[0].refuse("Session expired. Join the room again.");
  expect(sessionStorage.getItem(SEAT_KEY)).toBeNull();
  expect(now()).toMatchObject({
    status: "idle",
    seatLost: true,
    serverOnline: true,
    error: "Session expired. Join the room again.",
  });
});

test("a seat taken over elsewhere is given up with a message", async () => {
  const socket = await sit();
  socket.drop("io server disconnect");
  expect(sessionStorage.getItem(SEAT_KEY)).toBeNull();
  expect(now()).toMatchObject({ status: "idle", seatLost: true, room: null, player: null });
  expect(now().error).toMatch(/no longer active/);
});

test("leaving clears the seat without an error, even when the server hangs up first", async () => {
  const socket = await sit();
  socket.reply = async () => {
    socket.drop("io server disconnect");
    return { ok: true };
  };
  await store.leave();
  expect(socket.sent[0].event).toBe(EVENTS.leave);
  expect(sessionStorage.getItem(SEAT_KEY)).toBeNull();
  expect(now()).toMatchObject({ status: "idle", seatLost: false, error: "", room: null });
});

test("leaving while offline gives the seat up on this side", async () => {
  const socket = await sit();
  socket.drop();
  await store.leave();
  expect(socket.sent).toHaveLength(0);
  expect(now().status).toBe("idle");
  expect(sessionStorage.getItem(SEAT_KEY)).toBeNull();
});

test("if the server does not answer a leave, the seat stays and can be left again", async () => {
  const socket = await sit();
  socket.reply = () => Promise.reject(new Error("operation has timed out"));
  await store.leave();
  expect(now()).toMatchObject({ status: "online", error: "The server did not reply. Try again." });
  socket.reply = async () => ({ ok: true });
  await store.leave();
  expect(now().status).toBe("idle");
});

test("turn commands carry the turn on screen and wait 3.5 seconds", async () => {
  const socket = await sit(lobbyState({ turnId: "t1" }));
  expect(await store.send(EVENTS.vote, { targetId: "p2" })).toBe(true);
  await store.send(EVENTS.settings, { bodyGuard: true });
  expect(socket.sent).toEqual([
    { event: EVENTS.vote, payload: { targetId: "p2", turnId: "t1" }, ms: 3500 },
    { event: EVENTS.settings, payload: { bodyGuard: true }, ms: 3500 },
  ]);
});

test("a refused command shows the error until the next turn", async () => {
  const socket = await sit(lobbyState({ turnId: "t1" }));
  socket.reply = async () => ({ ok: false, error: "Only the host can do that." });
  expect(await store.send(EVENTS.start)).toBe(false);
  expect(now().error).toBe("Only the host can do that.");
  socket.receive(EVENTS.player, playerState());
  expect(now().error).toBe("Only the host can do that.");
  socket.receive(EVENTS.room, lobbyState({ turnId: "t2" }));
  socket.receive(EVENTS.player, playerState());
  expect(now().error).toBe("");
});

test("a late failure from an earlier turn is not shown", async () => {
  const socket = await sit(lobbyState({ turnId: "t1" }));
  socket.reply = async () => {
    socket.receive(EVENTS.room, lobbyState({ turnId: "t2" }));
    socket.receive(EVENTS.player, playerState());
    return { ok: false, error: "That turn is over." };
  };
  await store.send(EVENTS.vote, { targetId: "p2" });
  expect(now().error).toBe("");
});

test("commands are not queued while disconnected", async () => {
  const socket = await sit();
  socket.drop();
  expect(await store.send(EVENTS.start)).toBe(false);
  expect(socket.sent).toHaveLength(0);
});
