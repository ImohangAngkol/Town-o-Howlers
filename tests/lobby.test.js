import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { io } from "socket.io-client";
import { createApp } from "../server/app.js";
import { CARDS } from "../shared/contracts/cards.js";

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
  const script = html.match(/src="(\/assets\/[^"]+\.js)"/)?.[1];
  assert.ok(script, "the page is the built Vite client");
  assert.equal((await fetch(url + script)).status, 200);
  assert.ok(html.includes("/images/menu.png"));
  const response = await fetch(url + "/images/menu.png");
  assert.equal(response.headers.get("content-type"), "image/png");
  const painting = await readFile(new URL("../images/menu.png", import.meta.url));
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), painting);
  assert.equal((await fetch(url + "/title.svg")).status, 200);
  assert.equal((await fetch(url + "/plank.svg")).status, 200);
});

test("role cards serve only published artwork and keep the original PNGs intact", async t => {
  const { url } = await setup(t);
  assert.equal(CARDS.Villager.image, "card_villager.png");
  assert.equal(CARDS.Werewolf.image, "card_werewolf.png");
  for (const { image, hint } of Object.values(CARDS)) {
    assert.ok(hint);
    if (!image) continue;
    const response = await fetch(url + "/images/" + image);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /^image\//);
    const original = await readFile(new URL("../images/" + image, import.meta.url));
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), original);
  }
  assert.equal((await fetch(url + "/images/")).status, 404);
  assert.equal((await fetch(url + "/images/unpublished.png")).status, 404);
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

test("solo practice fills only free seats and restores a private choice on refresh", async t => {
  const { create, open, join } = await setup(t);
  const host = await open(await create("Briar"));
  assert.equal((await host.send("game:start")).ok, false);
  assert.equal((await host.send("game:start", { fillBots: true, role: "Body Guard" })).ok, false);
  assert.ok((await host.send("game:start", { fillBots: true, role: "Seer" })).ok);
  await waitFor(() => host.room.phase === "night");
  const { code, players, turnId, endsAt } = host.room;
  assert.equal(new Set(players.map(p => p.name)).size, 6);
  assert.equal(players.filter(p => p.bot).length, 5);
  assert.equal(host.me.role, "Seer");
  await join(code, "Late", 409);
  const target = players[1];
  const move = { turnId, action: "inspect", targetId: target.id };
  assert.ok((await host.send("night:act", move)).ok);
  host.socket.disconnect();
  const back = await open(host.session);
  assert.equal(back.me.gold, 2);
  assert.equal(back.me.choice.targetId, target.id);
  assert.equal(back.room.endsAt, endsAt);
  assert.equal((await back.send("night:act", move)).ok, false);
  assert.ok((await back.send("practice:advance", { turnId })).ok);
  await waitFor(() => back.room.phase === "morning" && back.me.result);
  assert.equal(back.me.result.name, target.name);
  assert.equal((await back.send("practice:advance", { turnId })).ok, false);
  assert.equal((await back.send("game:rematch", { turnId: back.room.turnId })).ok, false);
});

test("two humans cannot choose roles or skip timers, and a bot fills a vacated seat", async t => {
  const { create, join, open } = await setup(t);
  const host = await open(await create());
  const guest = await open(await join(host.room.code, "Julz"));
  assert.equal((await guest.send("game:start", { fillBots: true })).ok, false);
  assert.equal((await host.send("game:start", { fillBots: true, role: "Hunter" })).ok, false);
  assert.ok((await host.send("game:start", { fillBots: true })).ok);
  await waitFor(() => guest.room.matchId && host.room.matchId);
  assert.equal(host.room.players.filter(p => p.bot).length, 4);
  assert.equal((await host.send("practice:advance", { turnId: host.room.turnId })).ok, false);
  assert.ok((await host.send("room:leave")).ok);
  await waitFor(() => guest.room.hostId === guest.me.id);
  assert.equal(guest.room.players.filter(p => p.bot).length, 5);
  assert.equal(guest.room.matchId, host.room.matchId);
});

test("six clients play through a timed match, retry a failed save and start again", async t => {
  const attempts = [];
  const store = {
    async saveMatch(summary) {
      attempts.push(structuredClone(summary));
      if (attempts.length === 1) throw new Error("Database offline");
    },
    async getMatch(id) { return attempts.find(row => row.id === id); },
  };
  const { create, join, open } = await setup(t, {
    store, phaseMs: { night: 1100, morning: 250, discussion: 1000, voting: 1000, verdict: 250 },
  });
  const host = await open(await create());
  const players = [host];
  for (const name of ["Julz", "Robert", "Abby", "Ronie", "Guest"]) {
    players.push(await open(await join(host.room.code, name)));
  }
  const allIn = phase => waitFor(() => players.every(p => p.room.phase === phase));
  assert.ok((await host.send("room:settings", { bodyGuard: true })).ok);
  assert.ok((await host.send("game:start")).ok);
  await allIn("night");
  const { turnId, matchId } = host.room;
  assert.ok(matchId);
  assert.equal(host.room.practice, false);
  assert.ok(players.every(p => p.room.endsAt === host.room.endsAt));
  const wolf = players.find(p => p.me.role === "Werewolf");
  const seer = players.find(p => p.me.role === "Seer");
  const victim = players.find(p => p.me.role === "Villager");
  const inspect = { turnId, action: "inspect", targetId: wolf.me.id };
  assert.equal((await victim.send("night:act", inspect)).ok, false);
  assert.ok((await wolf.send("night:act", { turnId, action: "attack", targetId: victim.me.id })).ok);
  assert.ok((await seer.send("night:act", inspect)).ok);
  assert.equal((await seer.send("night:act", inspect)).ok, false);
  await allIn("discussion");
  assert.equal(seer.me.result.role, "Werewolf");
  assert.ok(players.every(p => p === seer || p.me.result === null));
  const chat = { turnId: host.room.turnId, text: "I checked a card." };
  assert.equal((await victim.send("chat:send", chat)).ok, false);
  assert.ok((await seer.send("chat:send", chat)).ok);
  await waitFor(() => players.every(p => p.room.chat[0]?.playerId === seer.me.id));
  await allIn("voting");
  assert.deepEqual(host.room.chat, []);
  const ballot = { turnId: host.room.turnId, targetId: wolf.me.id };
  assert.equal((await seer.send("vote:cast", { ...ballot, turnId })).ok, false);
  assert.ok((await seer.send("vote:cast", ballot)).ok);
  assert.equal((await seer.send("vote:cast", ballot)).ok, false);
  await allIn("end");
  await waitFor(() => host.room.saveStatus === "failed");
  assert.equal(host.room.winner, "Village");
  assert.ok(players.every(p => p.room.endsAt === null));
  for (const state of host.updates) {
    assert.doesNotMatch(JSON.stringify(state), /"(role|gold|choice|result|targetId|token)":/);
  }
  const end = { turnId: host.room.turnId };
  assert.equal((await players[1].send("game:retrySave", end)).ok, false);
  assert.ok((await host.send("game:retrySave", end)).ok);
  await waitFor(() => host.room.saveStatus === "saved");
  assert.equal(attempts.length, 2);
  assert.deepEqual(attempts[0], attempts[1]);
  assert.equal(attempts[0].players.length, 6);
  assert.equal(attempts[0].id, matchId);
  assert.equal((await players[1].send("game:rematch", end)).ok, false);
  assert.ok((await host.send("game:rematch", end)).ok);
  await allIn("lobby");
  assert.ok(players.every(p => p.me.role === null && p.me.result === null));
  assert.ok((await host.send("game:start")).ok);
  await allIn("night");
  assert.notEqual(host.room.matchId, matchId);
  assert.notEqual(host.room.turnId, turnId);
});
