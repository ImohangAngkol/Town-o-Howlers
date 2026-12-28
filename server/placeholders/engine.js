// Ronie's replacement point. All match data stays here on the server.
// Only publicView and playerView are sent to browsers.
import { randomInt } from "node:crypto";
import { CAPACITY, EVENTS } from "../../shared/contracts/events.js";

const nightAction = { Werewolf: "attack", Seer: "inspect", "Body Guard": "protect" };

export function deal(count, bodyGuard) {
  const deck = ["Werewolf", "Seer", "Hunter", "Villager", "Villager",
    bodyGuard ? "Body Guard" : "Villager"].slice(0, count);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function startGame(roster, { bodyGuard, practiceRole }) {
  if (roster.length !== CAPACITY) throw new Error("A match needs six seats.");
  const deck = deal(CAPACITY, bodyGuard);
  if (practiceRole) {
    const index = deck.indexOf(practiceRole);
    if (index < 0 || !roster.slice(1).every(p => p.bot)) throw new Error("Invalid practice role.");
    [deck[0], deck[index]] = [deck[index], deck[0]];
  }
  return {
    players: roster.map(({ id, name, bot }, i) => ({
      id, name, bot: Boolean(bot), alive: true, role: deck[i], gold: 3,
      eliminatedRound: null, result: null,
    })),
    phase: "night", round: 1, moves: new Map(), eliminated: [], winner: null,
    hunter: null, notice: "Night falls over the village.",
  };
}

function allowed(game, p) {
  if (game.moves.has(p.id)) return [];
  if (p.id === game.hunter && p.gold >= 3) return ["shoot"];
  if (!p.alive) return [];
  if (game.phase === "discussion") return ["chat"];
  if (game.phase === "voting") return ["vote"];
  if (game.phase !== "night" || (p.role === "Seer" && p.gold < 1)) return [];
  const action = nightAction[p.role];
  return action ? [action] : [];
}

function act(game, actorId, event, data) {
  const actor = game.players.find(p => p.id === actorId);
  if (!actor) return "Unknown seat.";
  const [action] = allowed(game, actor);
  if (!action) return "You cannot act now or have already acted.";
  if (action === "chat") {
    if (event !== EVENTS.chat) return "Discussion is open for messages only.";
    if (typeof data.text !== "string" || !data.text.trim() || data.text.length > 200) {
      return "Enter a message up to 200 characters.";
    }
    return;
  }
  if (action === "vote" ? event !== EVENTS.vote :
      action === "shoot" ? event !== EVENTS.hunter :
      event !== EVENTS.night || data.action !== action) return "Invalid action for this turn.";
  const target = game.players.find(p => p.id === data.targetId);
  const pass = action === "shoot" && data.targetId === null;
  if (!pass && (!target?.alive || (actor === target && action !== "protect"))) {
    return "Choose a valid living target.";
  }
  if (action === "inspect") actor.gold -= 1;
  if (action === "shoot" && !pass) actor.gold -= 3;
  game.moves.set(actorId, { action, targetId: data.targetId });
}

function eliminate(game, player) {
  player.alive = false;
  player.eliminatedRound = game.round;
  game.eliminated.push(player.name);
  if (player.role === "Hunter" && player.gold >= 3) game.hunter = player.id;
}

function resolveNight(game) {
  let attack, protection;
  game.eliminated = [];
  for (const [id, { action, targetId }] of game.moves) {
    const target = game.players.find(p => p.id === targetId);
    if (action === "protect") protection = target;
    if (action === "attack") attack = target;
    if (action === "inspect") {
      game.players.find(p => p.id === id).result = { name: target.name, role: target.role };
    }
  }
  if (attack && attack !== protection) eliminate(game, attack);
  game.notice = game.eliminated.length ? `${attack.name} was lost in the night.` : "Everyone survived the night.";
  game.phase = "morning";
}

function resolveVote(game) {
  game.eliminated = [];
  const counts = new Map();
  for (const { targetId } of game.moves.values()) {
    counts.set(targetId, (counts.get(targetId) ?? 0) + 1);
  }
  const high = Math.max(0, ...counts.values());
  const leaders = game.players.filter(p => counts.get(p.id) === high);
  if (leaders.length === 1) {
    eliminate(game, leaders[0]);
    game.notice = `${leaders[0].name} was voted out.`;
  } else {
    game.notice = high ? "The vote was tied. Nobody was removed." : "No votes were cast.";
  }
  game.phase = "verdict";
}

// Everybody sees the same morning/verdict countdown, even with no Hunter.
// This keeps the response window from revealing the eliminated player's role.
function afterElimination(game) {
  const shot = game.moves.get(game.hunter);
  game.hunter = null;
  if (shot?.targetId) {
    const victim = game.players.find(p => p.id === shot.targetId);
    eliminate(game, victim);
    game.notice += ` ${victim.name} was also eliminated.`;
  }
  const living = game.players.filter(p => p.alive);
  const wolves = living.filter(p => p.role === "Werewolf").length;
  if (wolves === 0) game.winner = "Village";
  else if (wolves >= living.length - wolves) game.winner = "Werewolves";
  if (game.winner) {
    game.phase = "end";
  } else if (game.phase === "morning") {
    game.phase = "discussion";
  } else {
    for (const p of living) p.gold++;
    for (const p of game.players) p.result = null;
    game.round++;
    game.phase = "night";
  }
}

function advancePhase(game) {
  switch (game.phase) {
    case "night": resolveNight(game); break;
    case "morning": case "verdict": afterElimination(game); break;
    case "discussion": game.phase = "voting"; break;
    case "voting": resolveVote(game); break;
    default: return;
  }
  game.moves.clear();
}

function publicView(game) {
  const { phase, round, eliminated, winner, notice } = game;
  const players = game.players.map(({ id, name, alive, bot }) => ({ id, name, alive, bot }));
  return { phase, round, eliminated: [...eliminated], winner, notice, players };
}

function playerView(game, id) {
  const p = game.players.find(player => player.id === id);
  const { role, gold, result } = p;
  return { id, role, gold, result, allowed: allowed(game, p), choice: game.moves.get(id) ?? null };
}

function outcomes(game) {
  return game.players.map(p => ({
    seatId: p.id,
    won: (p.role === "Werewolf") === (game.winner === "Werewolves"),
    eliminatedRound: p.eliminatedRound,
  }));
}

export const demoEngine = { startGame, act, advancePhase, publicView, playerView, outcomes };
