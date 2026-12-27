import { randomBytes, randomInt, randomUUID } from "node:crypto";
import { CAPACITY, EVENTS } from "../../shared/contracts/events.js";

const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export class LobbyError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function cleanName(input) {
  if (typeof input !== "string" || /[\p{Cc}\p{Cf}]/u.test(input)) {
    throw new LobbyError("Enter a player name.");
  }
  const name = input.trim().normalize("NFC").replace(/\s+/gu, " ");
  if (!name || [...name].length > 20) {
    throw new LobbyError("Use a name between 1 and 20 characters.");
  }
  return name;
}

function roomCode() {
  return Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join("");
}

// Temporary cards for checking delivery. Ronie's game engine owns the actual deal.
function previewCards(count, bodyGuard) {
  const cards = ["Werewolf", "Seer", "Hunter", "Villager", "Villager",
    bodyGuard ? "Body Guard" : "Villager"].slice(0, count);
  for (let i = cards.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

// Whitelist every public field. Sessions, sockets and cards stay on the server.
function publicState(room) {
  return {
    code: room.code,
    hostId: room.hostId,
    players: room.seats.map(({ id, name, socket }) => ({
      id, name, alive: true, connected: Boolean(socket),
    })),
    bodyGuard: room.bodyGuard,
    round: 0,
    phase: room.preview ? "preview" : "lobby",
    turnId: room.preview?.id ?? null,
    endsAt: room.preview?.endsAt ?? null,
    eliminated: [],
    winner: null,
  };
}

function publish(room) {
  const state = publicState(room);
  for (const seat of room.seats) {
    if (!seat.socket) continue;
    seat.socket.emit(EVENTS.room, state);
    seat.socket.emit(EVENTS.player, {
      id: seat.id,
      role: room.preview?.cards.get(seat.id) ?? null,
      gold: room.preview ? 3 : 0,
      allowed: [],
      result: null,
    });
  }
}

function clearPreview(room) {
  clearTimeout(room.preview?.timer);
  room.preview = null;
}

export function createLobby({ previewMs = 30_000, graceMs = 120_000 } = {}) {
  const rooms = new Map();
  const sessions = new Map();

  function leave(room, seat) {
    if (!sessions.delete(seat.token)) return;
    clearTimeout(seat.expiry);
    room.seats = room.seats.filter(other => other !== seat);
    clearPreview(room);
    if (!room.seats.length) {
      rooms.delete(room.code);
      return;
    }
    if (room.hostId === seat.id) {
      room.hostId = (room.seats.find(other => other.socket) ?? room.seats[0]).id;
    }
    publish(room);
  }

  function reserve(room, seat) {
    clearTimeout(seat.expiry);
    seat.expiry = setTimeout(() => leave(room, seat), graceMs).unref();
  }

  function addSeat(room, name) {
    if (room.preview) throw new LobbyError("Wait for the role test to finish.", 409);
    if (room.seats.length >= CAPACITY) throw new LobbyError("This room is full.", 409);
    if (room.seats.some(seat => seat.name.toLowerCase() === name.toLowerCase())) {
      throw new LobbyError("That name is taken in this room.", 409);
    }
    const seat = { id: randomUUID(), name, token: randomBytes(32).toString("hex"), socket: null };
    room.hostId ??= seat.id;
    room.seats.push(seat);
    sessions.set(seat.token, { room, seat });
    reserve(room, seat);
    publish(room);
    return { code: room.code, playerId: seat.id, token: seat.token };
  }

  function create(input) {
    const name = cleanName(input);
    let code = roomCode();
    while (rooms.has(code)) code = roomCode();
    const room = { code, seats: [], bodyGuard: false, preview: null };
    rooms.set(code, room);
    return addSeat(room, name);
  }

  function join(code, input) {
    const room = rooms.get(code.toUpperCase());
    if (!room) throw new LobbyError("Room not found. Check the six-character code.", 404);
    return addSeat(room, cleanName(input));
  }

  function connect(socket, { room, seat }) {
    clearTimeout(seat.expiry);
    const previous = seat.socket;
    seat.socket = socket;
    previous?.disconnect(true);

    socket.on("disconnect", () => {
      if (seat.socket !== socket || !sessions.has(seat.token)) return;
      seat.socket = null;
      reserve(room, seat);
      publish(room);
    });

    function handle(event, execute) {
      socket.on(event, (data, reply) => {
        if (typeof data === "function") reply = data;
        const ack = typeof reply === "function" ? reply : () => {};
        if (socket !== seat.socket || !sessions.has(seat.token)) {
          return ack({ ok: false, error: "Session expired." });
        }
        if (event !== EVENTS.leave && room.hostId !== seat.id) {
          return ack({ ok: false, error: "Only the host can do that." });
        }
        const error = execute(data);
        if (error) return ack({ ok: false, error });
        ack({ ok: true });
        if (event === EVENTS.leave) socket.disconnect(true);
        else publish(room);
      });
    }

    handle(EVENTS.leave, () => leave(room, seat));
    handle(EVENTS.settings, data => {
      if (room.preview) return "Settings are locked until the test ends.";
      if (typeof data?.bodyGuard !== "boolean") return "Choose on or off for Body Guard.";
      room.bodyGuard = data.bodyGuard;
    });
    handle(EVENTS.preview, () => {
      if (room.preview) return "A role test is already running.";
      if (room.seats.length < 2 || room.seats.some(other => !other.socket)) {
        return "Connect at least two players and wait for all seats to be online.";
      }
      const cards = previewCards(room.seats.length, room.bodyGuard);
      room.preview = {
        id: randomUUID(),
        cards: new Map(room.seats.map((other, i) => [other.id, cards[i]])),
        endsAt: Date.now() + previewMs,
        timer: setTimeout(() => {
          clearPreview(room);
          publish(room);
        }, previewMs).unref(),
      };
    });
    handle(EVENTS.stopPreview, () => clearPreview(room));
    publish(room);
  }

  function close() {
    for (const room of rooms.values()) {
      clearPreview(room);
      for (const seat of room.seats) clearTimeout(seat.expiry);
    }
    sessions.clear();
    rooms.clear();
  }

  return { create, join, lookup: token => sessions.get(token), connect, close };
}
