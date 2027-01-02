import { io } from "socket.io-client";
import { EVENTS } from "../../../shared/contracts/events.js";
import { isServerOnline, reserveSeat } from "./seatApi.js";

export const SEAT_KEY = "howlers-seat";
const ACK_MS = 3500;
const TURN_EVENTS = new Set([
  EVENTS.night,
  EVENTS.hunter,
  EVENTS.chat,
  EVENTS.vote,
  EVENTS.advance,
  EVENTS.retry,
  EVENTS.rematch,
]);

// status: idle (no seat), entering (asking for one), connecting, online, reconnecting.
// serverOnline: null until the first check. seatLost: the seat ended without the player leaving.
const EMPTY = {
  status: "idle",
  serverOnline: null,
  room: null,
  player: null,
  error: "",
  seatLost: false,
};

// Owns the tab's only socket. It lives outside React because a second connection
// with the same token makes the server drop the first.
export function createSessionStore({
  request = (...args) => fetch(...args),
  openSocket = (token) => io({ auth: { token }, autoConnect: false }),
  storage = sessionStorage,
} = {}) {
  const listeners = new Set();
  let snapshot = EMPTY;
  let socket = null;
  let latestRoom = null;
  let leaving = false;

  function update(changes) {
    snapshot = { ...snapshot, ...changes };
    for (const listener of listeners) listener();
  }

  function endSeat(error = "") {
    socket?.off();
    socket?.disconnect();
    socket = null;
    latestRoom = null;
    leaving = false;
    storage.removeItem(SEAT_KEY);
    update({ ...EMPTY, serverOnline: snapshot.serverOnline, error, seatLost: Boolean(error) });
  }

  function connect(token) {
    storage.setItem(SEAT_KEY, token);
    socket = openSocket(token);
    update({ status: "connecting", error: "", seatLost: false });
    const current = socket;

    current.on("connect", () => update({ status: "online", serverOnline: true, error: "" }));
    // The public state comes first. Showing it only with the private view
    // keeps a new phase from appearing with the previous card.
    current.on(EVENTS.room, (room) => {
      latestRoom = room;
    });
    current.on(EVENTS.player, (player) => {
      if (!latestRoom) return;
      const newTurn = latestRoom.turnId !== snapshot.room?.turnId;
      update({ room: latestRoom, player, error: newTurn ? "" : snapshot.error });
    });
    current.on("disconnect", () => {
      if (leaving) endSeat();
      else if (current.active) update({ status: "reconnecting" });
      else endSeat("Your seat is no longer active in this tab.");
    });
    current.on("connect_error", (error) => {
      if (current.active) return update({ status: "reconnecting" });
      // Refused by the server itself, so it is running.
      update({ serverOnline: true });
      endSeat(error.message);
    });
    current.connect();
  }

  async function checkServer() {
    const serverOnline = await isServerOnline(request);
    if (!socket) update({ serverOnline });
  }

  function start() {
    if (socket) return;
    const token = storage.getItem(SEAT_KEY);
    if (token) connect(token);
    else checkServer();
  }

  async function enter({ name, code }) {
    if (snapshot.status !== "idle") return { ok: false, status: 0 };
    update({ status: "entering", error: "" });
    const seat = await reserveSeat(request, { name, code });
    if (seat.ok) {
      connect(seat.token);
      return { ok: true };
    }
    update({ status: "idle", serverOnline: seat.status !== 0, error: seat.error });
    return { ok: false, status: seat.status };
  }

  // Resolves to true once the server accepts the command.
  async function send(event, payload = {}) {
    const current = socket;
    if (!current?.connected) return false;
    const turnId = snapshot.room?.turnId;
    update({ error: "" });
    let error;
    try {
      const body = TURN_EVENTS.has(event) ? { ...payload, turnId } : payload;
      const ack = await current.timeout(ACK_MS).emitWithAck(event, body);
      if (ack?.ok) return true;
      error = ack?.error ?? "The server refused that.";
    } catch {
      error = "The server did not reply. Try again.";
    }
    if (socket === current && snapshot.room?.turnId === turnId) update({ error });
    return false;
  }

  async function leave() {
    const current = socket;
    if (!current || leaving) return;
    leaving = true;
    const left = !current.connected || (await send(EVENTS.leave));
    if (socket !== current) return;
    if (left) endSeat();
    else leaving = false;
  }

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => snapshot,
    start,
    checkServer,
    enter,
    send,
    leave,
    dismiss: () => update({ error: "", seatLost: false }),
  };
}
