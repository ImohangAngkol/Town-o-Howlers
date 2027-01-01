// Stands in for a socket.io-client socket. Tests play the server's part with `receive`.
export function createFakeSocket() {
  const handlers = new Map();
  const socket = {
    connected: false,
    active: false,
    sent: [],
    connectCalls: 0,
    // Answers each command. Replace it to refuse, stall or fail.
    reply: async () => ({ ok: true }),
    on(event, handler) {
      handlers.set(event, [...(handlers.get(event) ?? []), handler]);
      return socket;
    },
    off() {
      handlers.clear();
      return socket;
    },
    connect() {
      socket.connectCalls += 1;
      socket.active = true;
      return socket;
    },
    disconnect() {
      socket.connected = false;
      socket.active = false;
      return socket;
    },
    timeout(ms) {
      return {
        emitWithAck(event, payload) {
          socket.sent.push({ event, payload, ms });
          return socket.reply(event, payload);
        },
      };
    },
    receive(event, data) {
      for (const handler of handlers.get(event) ?? []) handler(data);
    },
    open() {
      socket.connected = true;
      socket.receive("connect");
    },
    drop(reason = "transport close") {
      socket.connected = false;
      socket.active = reason !== "io server disconnect";
      socket.receive("disconnect", reason);
    },
    refuse(message, { retrying = false } = {}) {
      socket.active = retrying;
      socket.receive("connect_error", new Error(message));
    },
  };
  return socket;
}

export function lobbyState(changes = {}) {
  return {
    code: "ABC234",
    hostId: "p1",
    players: [
      { id: "p1", name: "Andrew", alive: true, connected: true },
      { id: "p2", name: "Julz", alive: true, connected: true },
    ],
    bodyGuard: false,
    round: 0,
    phase: "lobby",
    turnId: null,
    endsAt: null,
    eliminated: [],
    winner: null,
    ...changes,
  };
}

export function playerState(changes = {}) {
  return { id: "p1", role: null, gold: 0, allowed: [], result: null, ...changes };
}

export function jsonResponse(status, body) {
  return { ok: status < 400, status, json: async () => body };
}
