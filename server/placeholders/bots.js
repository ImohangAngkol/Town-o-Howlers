import { randomInt, randomUUID } from "node:crypto";
import { CAPACITY, EVENTS } from "../../shared/contracts/events.js";

export function fillSeats(seats) {
  const roster = seats.map(({ id, name }) => ({ id, name, bot: false }));
  for (const name of ["Briar", "Rowan", "Ash", "Hazel", "Moss", "Fern", "Flint", "Ivy"]) {
    if (roster.length === CAPACITY) break;
    if (!roster.some(p => p.name.toLowerCase() === name.toLowerCase())) {
      roster.push({ id: randomUUID(), name, bot: true });
    }
  }
  return roster;
}

// Practice bots use the same permissions as people and never read other cards.
export function botMoves(engine, game, retired) {
  const { players } = engine.publicView(game);
  for (const bot of players.filter(p => p.bot || retired.has(p.id))) {
    const [action] = engine.playerView(game, bot.id).allowed;
    if (!action || action === "chat") continue;
    const targets = players.filter(p => p.alive && (p.id !== bot.id || action === "protect"));
    if (!targets.length) continue;
    const event = action === "vote" ? EVENTS.vote : action === "shoot" ? EVENTS.hunter : EVENTS.night;
    const targetId = targets[randomInt(targets.length)].id;
    engine.act(game, bot.id, event, { action, targetId });
  }
}
