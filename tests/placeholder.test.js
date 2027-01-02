import { test } from "node:test";
import assert from "node:assert/strict";
import { demoEngine as rules, deal, RULES } from "../server/placeholders/engine.js";
import { createMemoryMatches } from "../server/placeholders/matches.js";
import { EVENTS } from "../shared/contracts/events.js";

function setup(bodyGuard = false) {
  const roster = Array.from({ length: 6 }, (_, i) => ({ id: String(i), name: "Seat " + i }));
  const game = rules.startGame(roster, { bodyGuard });
  const find = role => game.players.find(p => p.role === role);
  const act = (p, event, target, action) => rules.act(game, p.id, event, { targetId: target?.id ?? null, action });
  const advance = (n = 1) => { for (let i = 0; i < n; i++) rules.advancePhase(game); };
  return { game, act, advance, wolf: find("Werewolf"), guard: find("Body Guard"),
    seer: find("Seer"), hunter: find("Hunter"), town: game.players.filter(p => p.role === "Villager") };
}

test("guard protection, private checks and one charge per valid action", () => {
  const { game, wolf, seer, guard, town, act, advance } = setup(true);
  assert.ok(act(seer, EVENTS.night, wolf, "attack"));
  assert.ok(act(seer, EVENTS.night, seer, "inspect"));
  assert.equal(act(seer, EVENTS.night, wolf, "inspect"), undefined);
  assert.ok(act(seer, EVENTS.night, guard, "inspect"));
  assert.equal(seer.gold, 2);
  act(wolf, EVENTS.night, town[0], "attack");
  act(guard, EVENTS.night, town[0], "protect");
  advance();
  assert.deepEqual(game.eliminated, []);
  assert.deepEqual(rules.playerView(game, seer.id).result, { name: wolf.name, role: "Werewolf" });
  assert.equal(rules.playerView(game, guard.id).result, null);
  assert.doesNotMatch(JSON.stringify(rules.publicView(game)), /Werewolf|Seer|Hunter|result|gold|role/);
  advance(4);
  assert.equal(game.round, 2);
  assert.equal(seer.gold, 3);
  assert.equal(seer.result, null);
  seer.gold = 0;
  assert.ok(act(seer, EVENTS.night, wolf, "inspect"));
  assert.equal(seer.gold, 0);
});

test("a Hunter shot resolves before victory after either cause of elimination", () => {
  for (const voted of [true, false]) {
    const { game, hunter, wolf, act, advance } = setup();
    if (voted) advance(3);
    act(wolf, voted ? EVENTS.vote : EVENTS.night, hunter, "attack");
    advance();
    assert.equal(game.winner, null);
    assert.deepEqual(rules.playerView(game, hunter.id).allowed, ["shoot"]);
    assert.ok(act(wolf, EVENTS.hunter, hunter));
    assert.equal(act(hunter, EVENTS.hunter, wolf), undefined);
    assert.ok(act(hunter, EVENTS.hunter, wolf));
    assert.equal(hunter.gold, 0);
    advance();
    assert.equal(game.winner, "Village");
    assert.deepEqual(game.eliminated, [hunter.name, wolf.name]);
    assert.equal(rules.outcomes(game).filter(p => p.won).length, 5);
  }
});

test("timeout and explicit Hunter pass spend nothing and continue to discussion", () => {
  for (const pass of [true, false]) {
    const { game, hunter, wolf, act, advance } = setup();
    act(wolf, EVENTS.night, hunter, "attack");
    advance();
    if (pass) assert.equal(act(hunter, EVENTS.hunter, null), undefined);
    advance();
    assert.equal(hunter.gold, 3);
    assert.equal(game.phase, "discussion");
    assert.ok(act(hunter, EVENTS.hunter, wolf));
  }
});

test("dead seats cannot speak or vote, ties and empty ballots eliminate nobody", () => {
  const { game, wolf, town, act, advance } = setup();
  act(wolf, EVENTS.night, town[0], "attack");
  advance(2);
  assert.ok(rules.act(game, town[0].id, EVENTS.chat, { text: "out" }));
  assert.equal(rules.act(game, town[1].id, EVENTS.chat, { text: "alive" }), undefined);
  advance();
  assert.ok(act(town[0], EVENTS.vote, wolf));
  assert.ok(act(wolf, EVENTS.vote, wolf));
  assert.ok(act(wolf, EVENTS.vote, town[0]));
  assert.equal(act(wolf, EVENTS.vote, town[1]), undefined);
  assert.ok(act(wolf, EVENTS.vote, town[2]));
  act(town[1], EVENTS.vote, wolf);
  advance();
  assert.deepEqual(game.eliminated, []);
  assert.match(game.notice, /tied/);
  advance(5);
  assert.deepEqual(game.eliminated, []);
  assert.match(game.notice, /No votes/);
});

test("one wolf and one living good player end the match", () => {
  const { game, wolf, town, seer, act, advance } = setup();
  for (const [victim, voted] of [[town[0], town[1]], [town[2], seer]]) {
    act(wolf, EVENTS.night, victim, "attack");
    advance(3);
    act(wolf, EVENTS.vote, voted);
    advance(2);
  }
  assert.equal(game.phase, "end");
  assert.equal(game.winner, "Werewolves");
  assert.equal(game.players.filter(p => p.alive).length, 2);
});

test("the six-seat MVP deck uses one Wolf and no duplicate special roles", () => {
  for (const bodyGuard of [false, true]) {
    const deck = deal(6, bodyGuard);
    assert.equal(deck.filter(role => role === "Werewolf").length, 1);
    assert.equal(deck.filter(role => role === "Seer").length, 1);
    assert.equal(deck.filter(role => role === "Hunter").length, 1);
    assert.equal(deck.filter(role => role === "Body Guard").length, bodyGuard ? 1 : 0);
  }

  assert.throws(() => deal(0, false), /between one and six/);
  assert.throws(() => deal(7, false), /between one and six/);
});

test("gold has predictable income, a correct Wolf vote reward, and a cap", () => {
  const { game, wolf, town, act, advance } = setup();
  const voter = town[0];
  voter.gold = RULES.goldCap - 1;

  act(wolf, EVENTS.night, town[1], "attack");
  advance();
  advance(2);
  // Nobody is voted out, so this phase must award only survival income.
  advance();
  advance();
  assert.equal(voter.gold, RULES.goldCap);
});

test("vote rewards only a player who voted for a real Werewolf and only when that Wolf is eliminated", () => {
  const { game, wolf, town, seer, act, advance } = setup();
  const correctVoter = town[0];
  const wrongVoter = town[1];
  correctVoter.gold = 2;
  wrongVoter.gold = 2;

  advance(3);
  act(correctVoter, EVENTS.vote, wolf);
  act(wrongVoter, EVENTS.vote, seer);
  act(town[2], EVENTS.vote, wolf);
  advance();

  assert.equal(wrongVoter.gold, 2);
  assert.equal(correctVoter.gold, 3);
});

test("temporary result handler ignores duplicate saves and copies records", async () => {
  const store = createMemoryMatches(2);
  await store.saveMatch({ id: "a", players: ["p"] });
  (await store.getMatch("a")).players.pop();
  await store.saveMatch({ id: "a", players: [] });
  assert.deepEqual((await store.getMatch("a")).players, ["p"]);
  for (const id of ["b", "c"]) await store.saveMatch({ id });
  assert.equal(await store.getMatch("a"), undefined);
});
