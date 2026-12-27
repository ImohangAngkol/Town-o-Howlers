import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { io } from "socket.io-client";
import { createApp } from "../server/app.js";

async function setup(t, options) {
  const app = createApp(options);
  const clients = [];
  t.after(async () => {
    for (const socket of clients) socket.close();
    await app.close();
  });
  app.http.listen(0, "127.0.0.1");
  await once(app.http, "listening");
  const url = `http://127.0.0.1:${app.http.address().port}`;

  async function request(path, name, expected = 201) {
    const response = await fetch(url + path, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ name }),
    });
    assert.equal(response.status, expected);
    const data = await response.json();
    if (expected === 201) {
      assert.equal(response.headers.get("cache-control"), "no-store");
      assert.deepEqual(Object.keys(data).sort(), ["code", "playerId", "token"]);
    } else assert.ok(data.error);
    return data;
  }

  function socketFor(token) {
    const socket = io(url, { auth: { token }, reconnection: false, forceNew: true });
    clients.push(socket);
    return socket;
  }

  async function open(session) {
    const socket = socketFor(session.token);
    const client = {
      socket, session, updates: [],
      send: (event, data = {}) => socket.timeout(1500).emitWithAck(event, data),
    };
    socket.on("room:state", state => {
      client.room = state;
      client.updates.push(state);
    });
    socket.on("player:state", state => { client.me = state; });
    await once(socket, "player:state", { signal: AbortSignal.timeout(2500) });
    assert.equal(client.me.id, session.playerId);
    return client;
  }

  const create = (name = "Andrew") => request("/rooms", name);
  const join = (code, name, status) => request(`/rooms/${code}/join`, name, status);
  return { create, join, open, socketFor, request, url };
}

test("the menu serves Abby's original painting and its animation assets", async t => {
  const { url } = await setup(t);
  const html = await (await fetch(url)).text();
  for (const path of ["/images/menu.png", "/title.svg", "/scene.js"]) {
    assert.ok(html.includes(path));
    const response = await fetch(url + path);
    assert.equal(response.status, 200);
    if (path === "/images/menu.png") {
      assert.equal(response.headers.get("content-type"), "image/png");
      const painting = await readFile(new URL("../images/menu.png", import.meta.url));
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), painting);
    }
  }
  assert.equal((await fetch(url + "/plank.svg")).status, 200);
});

async function waitFor(check) {
  for (let i = 0; i < 150; i++) {
    if (check()) return;
    await delay(15);
  }
  assert.fail("Timed out waiting for room update");
}

test("accept six seats and reject missing, duplicate and invalid names or codes", async t => {
  const { create, request, join } = await setup(t);
  await request("/rooms", "  ", 400);
  await request("/rooms", "a".repeat(21), 400);
  await request("/rooms", 123, 400);
  await join("BAD", "Julz", 404);
  const host = await create("  Andrew  ");
  assert.match(host.code, /^[A-Z0-9]{6}$/);
  await join(host.code, "andrew", 409);
  for (let n = 2; n <= 6; n++) {
    const seat = await join(host.code.toLowerCase(), "Player " + n);
    assert.notEqual(seat.token, host.token);
  }
  await join(host.code, "Extra", 409);
});

test("only a session token authenticates a socket, never the public seat ID", async t => {
  const { create, socketFor } = await setup(t);
  const host = await create();
  const bad = socketFor(host.playerId);
  const [err] = await once(bad, "connect_error", { signal: AbortSignal.timeout(2500) });
  assert.match(err.message, /Session expired/);
});

test("two clients see the same roster, different private cards and one deadline", async t => {
  const { create, open, join } = await setup(t);
  const host = await open(await create());
  const code = host.room.code;
  assert.equal((await host.send("preview:start")).ok, false);
  const guest = await open(await join(code, "Julz"));
  await waitFor(() => host.room.players.every(p => p.connected) && host.room.players.length === 2);
  assert.deepEqual(host.room, guest.room);
  assert.equal((await guest.send("room:settings", { bodyGuard: true })).ok, false);
  assert.equal((await host.send("room:settings", { bodyGuard: "bad" })).ok, false);
  assert.equal((await host.send("room:settings", { bodyGuard: true })).ok, true);
  assert.equal((await guest.send("preview:start", { hostId: host.me.id })).ok, false);
  assert.equal((await host.send("preview:start")).ok, true);
  await waitFor(() => guest.me.role && host.me.role);
  assert.equal(guest.room.bodyGuard, true);
  assert.equal(host.room.endsAt, guest.room.endsAt);
  assert.ok(host.room.endsAt > Date.now());
  assert.deepEqual([host.me.role, guest.me.role].sort(), ["Seer", "Werewolf"]);
  assert.equal((await host.send("preview:start")).ok, false);
  assert.equal((await guest.send("preview:stop")).ok, false);
  await join(code, "Late", 409);
  for (const room of host.updates) {
    assert.doesNotMatch(JSON.stringify(room), /token|Werewolf|Seer|role|gold|result/);
    for (const player of room.players) {
      assert.deepEqual(Object.keys(player).sort(), ["alive", "connected", "id", "name"]);
    }
  }
  const { id, role } = guest.me;
  guest.socket.disconnect();
  const refreshed = await open(guest.session);
  assert.equal(refreshed.me.id, id);
  assert.equal(refreshed.me.role, role);
  assert.equal(refreshed.room.endsAt, host.room.endsAt);
  assert.equal(refreshed.room.players.length, 2);
  assert.ok((await host.send("preview:stop")).ok);
  await waitFor(() => refreshed.me.role === null && refreshed.room.phase === "lobby");
  assert.equal(refreshed.room.endsAt, null);
});

test("six connections share one preview, reset automatically and isolate other rooms", async t => {
  const { create, join, open } = await setup(t, { previewMs: 350 });
  const host = await open(await create());
  const other = await open(await create("Other"));
  const players = [host];
  for (const name of ["Julz", "Robert", "Shifra", "Ronie", "Guest"]) {
    players.push(await open(await join(host.room.code, name)));
  }
  await host.send("room:settings", { bodyGuard: true });
  assert.ok((await host.send("preview:start")).ok);
  await waitFor(() => players.every(p => p.me.role));
  assert.equal(new Set(players.map(p => p.room.endsAt)).size, 1);
  assert.deepEqual(players.map(p => p.me.role).sort(),
    ["Body Guard", "Hunter", "Seer", "Villager", "Villager", "Werewolf"]);
  await waitFor(() => players.every(p => !p.me.role && !p.room.endsAt));
  assert.equal(other.room.players.length, 1);
  assert.ok(other.updates.every(state => state.phase === "lobby"));
});

test("leaving promotes the next player, revokes the token and closes the empty room", async t => {
  const { create, join, open, socketFor } = await setup(t);
  const host = await open(await create());
  const guest = await open(await join(host.room.code, "Bea"));
  assert.ok((await host.send("room:leave")).ok);
  await waitFor(() => guest.room.hostId === guest.me.id);
  assert.equal(guest.room.players.length, 1);
  const socket = socketFor(host.session.token);
  await once(socket, "connect_error", { signal: AbortSignal.timeout(2500) });
  assert.ok((await guest.send("room:leave")).ok);
  await join(host.room.code, "Guest", 404);
});

test("a lost connection only reserves a seat for the reconnect grace period", async t => {
  const { create, join, open } = await setup(t, { graceMs: 220 });
  const host = await open(await create());
  const guest = await open(await join(host.room.code, "Guest"));
  host.socket.close();
  await waitFor(() => guest.room.players.length === 1);
  assert.equal(guest.room.hostId, guest.me.id);
});
