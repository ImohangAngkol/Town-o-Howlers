import { StrictMode } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, expect, test } from "vitest";
import { EVENTS } from "../../shared/contracts/events.js";
import App from "./App.jsx";
import { createSessionStore, SEAT_KEY } from "./session/sessionStore.js";
import { createFakeSocket, jsonResponse, lobbyState, playerState } from "./testing/fakeSocket.js";

// jsdom has no modal dialogs.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
afterEach(() => {
  cleanup();
  sessionStorage.clear();
});

const click = (name) => act(async () => fireEvent.click(screen.getByRole("button", { name })));
const button = (name) => screen.queryByRole("button", { name });
const seat = (name) => screen.getByRole("button", { name: new RegExp(`^${name}`) });
const hint = () => document.querySelector(".action-bar__hint").textContent;

const night = (changes = {}) =>
  lobbyState({
    matchId: "m1",
    phase: "night",
    round: 1,
    turnId: "t1",
    endsAt: Date.now() + 30_000,
    notice: "Night falls over the village.",
    ...changes,
  });

const card = (role, allowed = [], changes = {}) => playerState({ role, gold: 3, allowed, choice: null, ...changes });

async function open(room, player) {
  sessionStorage.setItem(SEAT_KEY, "secret");
  const socket = createFakeSocket();
  const session = createSessionStore({
    request: async () => jsonResponse(200, { ok: true }),
    openSocket: () => socket,
  });
  session.start();
  const view = render(
    <StrictMode>
      <App session={session} />
    </StrictMode>,
  );
  const receive = (nextRoom, nextPlayer) =>
    act(async () => {
      socket.open();
      socket.receive(EVENTS.room, nextRoom);
      socket.receive(EVENTS.player, nextPlayer);
    });
  await receive(room, player);
  return { ...view, socket, receive };
}

test("a match shows the phase, round, countdown and notice", async () => {
  await open(night(), card("Villager"));
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Night · Round 1");
  expect(screen.getByRole("timer").textContent).toMatch(/^0:(30|29)$/);
  expect(screen.getByText("Night falls over the village.")).toBeTruthy();
});

test.each([
  ["Werewolf", "attack", "Attack", false],
  ["Seer", "inspect", "Inspect · 1 gold", false],
  ["Body Guard", "protect", "Protect", true],
])("%s picks a seat and sends %s with the turn ID", async (role, action, label, self) => {
  const { socket } = await open(night(), card(role, [action]));
  expect(button(label).disabled).toBe(true);
  expect(seat("Andrew").disabled).toBe(!self);
  await click(/^Julz/);
  expect(seat("Julz").getAttribute("aria-pressed")).toBe("true");
  await click(label);
  expect(socket.sent).toEqual([{ event: EVENTS.night, payload: { action, targetId: "p2", turnId: "t1" }, ms: 3500 }]);
});

test.each(["Villager", "Hunter"])("%s has no night action", async (role) => {
  await open(night(), card(role));
  expect(hint()).toBe("Rest until morning. No night action is available.");
  expect(seat("Julz").disabled).toBe(true);
});

test("a locked choice and an eliminated player are shown", async () => {
  const { receive } = await open(night(), card("Werewolf", [], { choice: { action: "attack", targetId: "p2" } }));
  expect(hint()).toBe("Choice locked · Julz");
  const players = [
    { id: "p1", name: "Andrew", alive: false },
    { id: "p2", name: "Julz", alive: true, bot: true },
  ];
  await receive(night({ turnId: "t2", players }), card("Werewolf"));
  expect(hint()).toBe("You are out. You can still watch the match.");
  expect(seat("Andrew").textContent).toContain("You · Out");
});

test("hiding the card hides the role, gold, private result and night action", async () => {
  const result = { name: "Julz", role: "Werewolf" };
  const { container, receive } = await open(night(), card("Seer", ["inspect"], { result }));
  expect(container.textContent).toContain("Private check · Julz is the Werewolf.");
  await click(/^Julz/);
  await click("Hide card");
  expect(container.innerHTML).not.toMatch(/Seer|Werewolf|inspect|gold|Private check|Selected/i);
  expect(button(/^Inspect/)).toBeNull();
  expect(seat("Julz").disabled).toBe(true);
  expect(hint()).toBe("Show your card to see any private actions.");
  // The next turn keeps the card covered.
  await receive(night({ turnId: "t2" }), card("Seer", ["inspect"], { result }));
  expect(container.innerHTML).not.toMatch(/Seer|Werewolf|inspect/i);
  await click("Show card");
  expect(button(/^Inspect/)).toBeTruthy();
});

test("a new turn clears the selection, the error and the open card", async () => {
  const { socket, receive } = await open(night(), card("Werewolf", ["attack"]));
  socket.reply = async () => ({ ok: false, error: "Choose a valid living target." });
  await click(/^Julz/);
  await click("Attack");
  expect(screen.getByRole("alert").textContent).toBe("Choose a valid living target.");
  await click("Enlarge Werewolf card");
  expect(screen.getByRole("dialog")).toBeTruthy();

  await receive(night({ turnId: "t2", round: 2 }), card("Werewolf", ["attack"]));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByRole("alert").textContent).toBe("");
  expect(seat("Julz").getAttribute("aria-pressed")).toBe("false");
  expect(button("Attack").disabled).toBe(true);
});

test("a late refusal from a stale turn is not shown on the new one", async () => {
  const { socket, receive } = await open(night(), card("Werewolf", ["attack"]));
  let answer;
  socket.reply = () => new Promise((resolve) => (answer = resolve));
  await click(/^Julz/);
  await click("Attack");
  expect(seat("Julz").disabled).toBe(true);
  await receive(night({ turnId: "t2", round: 2 }), card("Werewolf", ["attack"]));
  await act(async () => answer({ ok: false, error: "That turn has ended." }));
  expect(screen.getByRole("alert").textContent).toBe("");
  expect(seat("Julz").disabled).toBe(false);
});

const day = (phase, changes = {}) => night({ phase, turnId: phase, chat: [], ...changes });

test("living players chat, the log comes from the room and a new turn clears the box", async () => {
  const players = [
    { id: "p1", name: "Andrew", alive: true },
    { id: "p2", name: "Julz", alive: true, bot: true },
  ];
  const chat = [{ id: "c1", playerId: "p2", name: "Julz", text: "It was not me." }];
  const { socket, receive, container } = await open(day("discussion", { players, chat }), card("Seer", ["chat"]));
  expect(screen.getByRole("log").textContent).toContain("Julz (bot) It was not me.");
  await click("Hide card");
  const box = () => screen.getByRole("textbox", { name: "Message" });
  await act(async () => fireEvent.change(box(), { target: { value: "  hello  " } }));
  await click("Send");
  expect(socket.sent).toEqual([{ event: EVENTS.chat, payload: { text: "hello", turnId: "discussion" }, ms: 3500 }]);
  expect(box().value).toBe("");
  expect(container.innerHTML).not.toMatch(/Seer/);

  await act(async () => fireEvent.change(box(), { target: { value: "unsent" } }));
  await receive(day("discussion", { turnId: "t9" }), card("Seer", ["chat"]));
  expect(box().value).toBe("");
});

test("a refused message stays in the box, and a player who is out cannot write", async () => {
  const { socket, receive } = await open(day("discussion"), card("Villager", ["chat"]));
  socket.reply = async () => ({ ok: false, error: "Slow down." });
  await act(async () => fireEvent.change(screen.getByRole("textbox"), { target: { value: "hi" } }));
  await click("Send");
  expect(screen.getByRole("textbox").value).toBe("hi");
  expect(screen.getByRole("alert").textContent).toBe("Slow down.");
  await receive(day("discussion", { turnId: "t9" }), card("Villager"));
  expect(screen.queryByRole("textbox")).toBeNull();
});

test("a covered card does not block voting, and the vote locks", async () => {
  const { socket, receive } = await open(day("voting"), card("Werewolf", ["vote"]));
  await click("Hide card");
  expect(seat("Andrew").disabled).toBe(true);
  await click(/^Julz/);
  await click("Cast vote");
  expect(socket.sent).toEqual([{ event: EVENTS.vote, payload: { targetId: "p2", turnId: "voting" }, ms: 3500 }]);
  await receive(day("voting"), card("Werewolf", [], { choice: { action: "vote", targetId: "p2" } }));
  expect(hint()).toBe("Choice locked · Julz");
});

test.each(["morning", "verdict"])("a Hunter shoots or passes in the %s", async (phase) => {
  const players = [
    { id: "p1", name: "Andrew", alive: false },
    { id: "p2", name: "Julz", alive: true },
  ];
  const { socket, receive, container } = await open(day(phase, { players }), card("Hunter", ["shoot"]));
  await click(/^Julz/);
  await click("Shoot · 3 gold");
  await receive(day(phase, { players, turnId: "t9" }), card("Hunter", ["shoot"]));
  await click("Pass");
  expect(socket.sent).toEqual([
    { event: EVENTS.hunter, payload: { targetId: "p2", turnId: phase }, ms: 3500 },
    { event: EVENTS.hunter, payload: { targetId: null, turnId: "t9" }, ms: 3500 },
  ]);
  await click("Hide card");
  expect(button("Pass")).toBeNull();
  expect(container.innerHTML).not.toMatch(/Hunter|Shoot/);
});

test("only a solo host can skip the timer", async () => {
  const { socket, receive } = await open(day("morning", { solo: true }), card("Villager"));
  await click("Skip timer");
  expect(socket.sent).toEqual([{ event: EVENTS.advance, payload: { turnId: "morning" }, ms: 3500 }]);
  expect(button("Skip timer").disabled).toBe(true);
  await receive(day("discussion", { solo: true }), card("Villager", ["chat"]));
  expect(button("Skip timer").disabled).toBe(false);
  await receive(day("voting", { solo: false }), card("Villager", ["vote"]));
  expect(button("Skip timer")).toBeNull();
  await receive(day("verdict", { solo: true, hostId: "p2" }), card("Villager"));
  expect(button("Skip timer")).toBeNull();
});

const over = (changes = {}) =>
  day("end", { winner: "Village", endsAt: null, notice: "The village is safe.", saveStatus: "saved", ...changes });

test.each([
  ["Village", "Village wins"],
  ["Werewolves", "Werewolves win"],
])("the end screen names %s as the winner and keeps your own role", async (winner, title) => {
  const { container } = await open(over({ winner }), card("Seer"));
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(title);
  expect(screen.getByRole("button", { name: "Enlarge Seer card" })).toBeTruthy();
  expect(screen.queryByRole("timer")).toBeNull();
  expect(container.textContent).toContain("Result saved in temporary server memory.");
  expect(button("Retry save")).toBeNull();
  expect(button("Skip timer")).toBeNull();
  expect(seat("Julz").disabled).toBe(true);
});

test("the host retries a failed save and can retry again if it fails again", async () => {
  const { socket, receive, container } = await open(over({ saveStatus: "failed" }), card("Villager"));
  expect(container.textContent).toContain("The result could not be saved.");
  await click("Retry save");
  await receive(over({ saveStatus: "saving" }), card("Villager"));
  expect(container.textContent).toContain("Saving result…");
  expect(button("Retry save")).toBeNull();
  await receive(over({ saveStatus: "failed" }), card("Villager"));
  await click("Retry save");
  expect(socket.sent).toEqual([
    { event: EVENTS.retry, payload: { turnId: "end" }, ms: 3500 },
    { event: EVENTS.retry, payload: { turnId: "end" }, ms: 3500 },
  ]);
});

test("the host returns everyone to the lobby", async () => {
  const { socket, receive } = await open(over(), card("Villager"));
  await click("Return to Lobby");
  expect(socket.sent).toEqual([{ event: EVENTS.rematch, payload: { turnId: "end" }, ms: 3500 }]);
  expect(button("Return to Lobby").disabled).toBe(true);
  await receive(lobbyState(), playerState());
  expect(button("Return to Lobby")).toBeNull();
  expect(screen.queryByRole("heading", { name: "Match over" })).toBeNull();
  expect(screen.getByText("ABC234")).toBeTruthy();
});

test("a refused return shows why and can be tried again", async () => {
  const { socket } = await open(over(), card("Villager"));
  socket.reply = async () => ({ ok: false, error: "This turn is already over." });
  await click("Return to Lobby");
  expect(screen.getByRole("alert").textContent).toBe("This turn is already over.");
  expect(button("Return to Lobby").disabled).toBe(false);
});

test("a guest waits for the host and can still leave the room", async () => {
  await open(over({ hostId: "p2", saveStatus: "failed" }), card("Werewolf"));
  expect(button("Return to Lobby")).toBeNull();
  expect(button("Retry save")).toBeNull();
  expect(hint()).toBe("Waiting for the host to reopen the lobby.");
  expect(button("Leave Room")).toBeTruthy();
});
