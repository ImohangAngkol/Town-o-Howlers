import { randomUUID } from "node:crypto";
import { CAPACITY, EVENTS } from "../../shared/contracts/events.js";
import { fillSeats, botMoves } from "../placeholders/bots.js";
import { demoEngine } from "../placeholders/engine.js";
import { createMemoryMatches } from "../placeholders/matches.js";

const normal = { night: 30, morning: 10, discussion: 45, voting: 20, verdict: 10 };
const quick = { night: 15, morning: 6, discussion: 20, voting: 12, verdict: 6 };

// Andrew's server owns time, input routing and persistence. Replace either
// dependency at createApp({ engine, store }) without changing the wire format.
export function createMatchController(publish, {
  engine = demoEngine, store = createMemoryMatches(), phaseMs = {},
} = {}) {
  function clear(room) {
    clearTimeout(room.match?.timer);
    room.match = null;
  }

  function publicState(room) {
    const match = room.match;
    const view = engine.publicView(match.game);
    const players = view.players.map(p => {
      const bot = p.bot || match.retired.has(p.id);
      const seat = room.seats.find(s => s.id === p.id);
      return { id: p.id, name: p.name, alive: p.alive, bot, connected: bot || Boolean(seat?.socket) };
    });
    return {
      code: room.code, hostId: room.hostId, bodyGuard: room.bodyGuard, players,
      phase: view.phase, round: view.round, eliminated: view.eliminated,
      winner: view.winner, notice: view.notice, turnId: match.turnId,
      endsAt: match.endsAt, matchId: match.id, practice: match.practice,
      solo: match.solo, chat: match.chat, saveStatus: match.saveStatus,
    };
  }

  function sendPrivate(room, seat) {
    const { role, gold, allowed, result, choice } = engine.playerView(room.match.game, seat.id);
    seat.socket.emit(EVENTS.player, { id: seat.id, role, gold, allowed, result, choice });
  }

  function publishMatch(room) {
    const state = publicState(room);
    for (const seat of room.seats) {
      if (!seat.socket) continue;
      seat.socket.emit(EVENTS.room, state);
      sendPrivate(room, seat);
    }
  }

  async function save(room, match) {
    match.saveStatus = "saving";
    try {
      const { id } = match.summary;
      await store.saveMatch(match.summary);
      const saved = await store.getMatch(id);
      if (saved?.id !== id || saved.winningFaction !== match.summary.winningFaction ||
          saved.players?.length !== CAPACITY) throw new Error("Result check failed");
      match.saveStatus = "saved";
    } catch {
      match.saveStatus = "failed";
    }
    if (room.match === match) publish(room);
  }

  function startTurn(room) {
    const match = room.match;
    const { game, practice } = match;
    const { phase, winner, players } = engine.publicView(game);
    clearTimeout(match.timer);
    match.turnId = randomUUID();
    match.chat = [];
    if (winner) {
      match.endsAt = null;
      match.summary = {
        id: match.id, roomCode: room.code, endedAt: new Date().toISOString(),
        winningFaction: winner, players: engine.outcomes(game),
      };
      void save(room, match);
      return;
    }
    if (phase === "discussion" && practice) {
      const speaker = players.find(p => p.bot && p.alive);
      if (speaker) match.chat.push({
        id: randomUUID(), playerId: speaker.id, name: speaker.name,
        text: "Who do you suspect? We need to agree before the vote.",
      });
    }
    const duration = phaseMs[phase] ?? (practice ? quick : normal)[phase] * 1000;
    const turnId = match.turnId;
    match.endsAt = Date.now() + duration;
    match.timer = setTimeout(() => {
      if (room.match !== match || match.turnId !== turnId) return;
      advance(room);
      publish(room);
    }, duration).unref();
  }

  function advance(room) {
    const { game, retired } = room.match;
    botMoves(engine, game, retired);
    engine.advancePhase(game);
    startTurn(room);
  }

  function start(room, data) {
    if (room.match || room.preview) return "Finish the current game or role test first.";
    if (room.seats.some(p => !p.socket)) return "Wait for all players to reconnect.";
    const practice = room.seats.length < CAPACITY;
    if (practice && data?.fillBots !== true) return "Connect six players or choose practice with bots.";
    const solo = room.seats.length === 1;
    const practiceRole = data?.role || null;
    if (practiceRole && (!solo || !["Werewolf", "Seer", "Hunter", "Villager", "Body Guard"].includes(practiceRole))) {
      return "Role selection is only available in solo practice.";
    }
    if (practiceRole === "Body Guard" && !room.bodyGuard) return "Enable Body Guard in the lobby first.";
    const game = engine.startGame(fillSeats(room.seats), { bodyGuard: room.bodyGuard, practiceRole });
    room.match = { id: randomUUID(), game, practice, solo, retired: new Set(), saveStatus: null };
    startTurn(room);
  }

  function command(room, seat, event, data) {
    if (event === EVENTS.start) return start(room, data);
    const match = room.match;
    if (!match) return "Start a match first.";
    if (data?.turnId !== match.turnId) return "This turn is already over.";
    if (event === EVENTS.rematch) {
      if (!match.summary) return "The match is still running.";
      clear(room);
      return;
    }
    if (event === EVENTS.retry) {
      if (match.saveStatus !== "failed") return "No failed result to retry.";
      void save(room, match);
      return;
    }
    if (match.summary || Date.now() >= match.endsAt) return "This turn is already over.";
    if (event === EVENTS.advance) {
      if (!match.solo) return "Only solo practice can skip the timer.";
      advance(room);
      return;
    }
    const error = engine.act(match.game, seat.id, event, data);
    if (error) return error;
    if (event === EVENTS.chat) {
      const message = { id: randomUUID(), playerId: seat.id, name: seat.name, text: data.text.trim() };
      match.chat.push(message);
      if (match.chat.length > 50) match.chat.shift();
      for (const guest of room.seats) guest.socket?.emit(EVENTS.message, message);
    }
  }

  return { command, publishMatch, sendPrivate, clear };
}
