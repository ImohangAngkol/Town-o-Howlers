import { StrictMode } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, expect, test, vi } from "vitest";
import { CARDS } from "../../shared/contracts/cards.js";
import { EVENTS } from "../../shared/contracts/events.js";
import App from "./App.jsx";
import PrivateCard from "./match/PrivateCard.jsx";
import { createSessionStore, SEAT_KEY } from "./session/sessionStore.js";
import { createFakeSocket, jsonResponse, lobbyState, playerState } from "./testing/fakeSocket.js";
import CardArt from "./ui/CardArt.jsx";

// jsdom has no modal dialogs.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    if (!this.open) return;
    this.open = false;
    // Browsers fire this later, not inside close().
    queueMicrotask(() => this.dispatchEvent(new Event("close")));
  };
});
afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.useRealTimers();
});

const ROLES = Object.keys(CARDS);
const click = (name) => act(async () => fireEvent.click(screen.getByRole("button", { name })));
const button = (name) => screen.queryByRole("button", { name });

async function open({ saved = true } = {}) {
  if (saved) sessionStorage.setItem(SEAT_KEY, "secret");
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
  await act(async () => {});
  const seat = (room, player) =>
    act(() => {
      socket.open();
      socket.receive(EVENTS.room, room);
      socket.receive(EVENTS.player, player);
    });
  return { ...view, socket, seat };
}

const testing = () => lobbyState({ phase: "preview", turnId: "t1", endsAt: Date.now() + 30_000 });

test("Role Cards shows every card, and one at a time large", async () => {
  await open({ saved: false });
  await click("Role Cards");
  expect(screen.getAllByRole("listitem")).toHaveLength(ROLES.length);
  await click("Enlarge Seer card");
  const dialog = screen.getByRole("dialog");
  expect(dialog.textContent).toContain(CARDS.Seer.hint);
  expect(dialog.textContent).toContain("Art placeholder");
  await click("Close card");
  expect(screen.queryByRole("dialog")).toBeNull();
  await click("Menu");
  expect(document.activeElement.textContent).toBe("Role Cards");
});

test("a picture that fails to load becomes a placeholder", () => {
  const { container } = render(<CardArt role="Villager" />);
  expect(container.querySelector("img").getAttribute("src")).toBe(`/images/${CARDS.Villager.image}`);
  fireEvent.error(container.querySelector("img"));
  expect(container.querySelector("img")).toBeNull();
  expect(container.textContent).toBe("VArt placeholder");
});

test.each(ROLES)("a covered %s card leaves no trace of the role", async (role) => {
  const { container } = render(<PrivateCard role={role} />);
  await click(`Enlarge ${role} card`);
  await click("Hide card");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(container.innerHTML).toContain("Card back placeholder");
  for (const name of ROLES) {
    expect(container.innerHTML).not.toContain(name);
    expect(container.innerHTML).not.toContain(CARDS[name].image ?? name);
  }
  await click("Show card");
  expect(button(`Enlarge ${role} card`)).toBeTruthy();
});

test("the host starts and ends a role test", async () => {
  const { socket, seat } = await open();
  seat(lobbyState(), playerState());
  await click("Test private roles");
  seat(testing(), playerState({ role: "Hunter", gold: 3 }));
  expect(button("Play with Bots")).toBeNull();
  await click("End test");
  expect(socket.sent.map(({ event }) => event)).toEqual([EVENTS.preview, EVENTS.stopPreview]);
});

test("the test shows the card for 30 seconds and clears it with the server", async () => {
  vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
  const { container, seat } = await open();
  seat(testing(), playerState({ role: "Werewolf", gold: 3 }));
  expect(screen.getByRole("timer").textContent).toBe("0:30");
  act(() => vi.advanceTimersByTime(23_000));
  expect(screen.getByRole("timer").textContent).toBe("0:07");
  expect(document.title + window.location.href).not.toMatch(/Werewolf|secret/);
  await click("Enlarge Werewolf card");
  seat(lobbyState(), playerState());
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(container.innerHTML).not.toMatch(/Werewolf|secret/);
});

test("a guest sees their own card but cannot end the test", async () => {
  const { seat } = await open();
  seat(testing(), playerState({ id: "p2", role: "Body Guard", gold: 3 }));
  expect(button("Enlarge Body Guard card")).toBeTruthy();
  expect(button("End test")).toBeNull();
});
