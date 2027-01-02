import { StrictMode } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { EVENTS } from "../../shared/contracts/events.js";
import App from "./App.jsx";
import { createSessionStore, SEAT_KEY } from "./session/sessionStore.js";
import { createFakeSocket, jsonResponse, lobbyState, playerState } from "./testing/fakeSocket.js";

let socket, openSocket, request;

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, "", "/");
  socket = createFakeSocket();
  openSocket = vi.fn(() => socket);
  request = vi.fn(async (path) =>
    path === "/health" ? jsonResponse(200, { ok: true }) : jsonResponse(201, { token: "secret" }),
  );
});
afterEach(cleanup);

async function open() {
  const session = createSessionStore({ request, openSocket });
  session.start();
  const view = render(
    <StrictMode>
      <App session={session} />
    </StrictMode>,
  );
  await act(async () => {});
  return view;
}

async function press(name) {
  await act(async () => fireEvent.click(screen.getByRole("button", { name })));
}

function fill(label, value) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function seat(room = lobbyState(), player = playerState()) {
  act(() => {
    socket.open();
    socket.receive(EVENTS.room, room);
    socket.receive(EVENTS.player, player);
  });
}

// The menu's heading is the title art, so its name is the image's alt text.
const heading = () => {
  const element = screen.getByRole("heading", { level: 1 });
  return element.textContent || element.querySelector("img")?.alt;
};

test("shows the title and the five menu buttons over the painting", async () => {
  const { container } = await open();
  expect(heading()).toBe("Town o Howlers");
  const labels = screen.getAllByRole("button").map((button) => button.textContent);
  expect(labels).toEqual(["Create Room", "Join Room", "How to Play", "Role Cards", "Settings"]);
  expect(container.querySelector("img").getAttribute("src")).toBe("/images/menu.png");
  // As in the preview, the menu carries no connection label; the forms do.
  expect(screen.queryByText("Server online")).toBeNull();
  await press("Create Room");
  expect(screen.getByText("Server online")).toBeTruthy();
});

test("keeps the scenery switches and stills the page", async () => {
  await open();
  await press("Settings");
  const motion = screen.getByLabelText("Animated scenery");
  const eyes = screen.getByLabelText("Eyes in the dark");
  expect(motion.checked).toBe(true);
  expect(screen.queryByLabelText("Full screen")).toBeNull();

  fireEvent.click(eyes);
  expect(localStorage.getItem("howlers-watcher")).toBe("false");
  fireEvent.click(motion);
  expect(localStorage.getItem("howlers-motion")).toBe("false");
  expect(document.documentElement.classList.contains("still")).toBe(true);
  expect(eyes.disabled).toBe(true);

  await press("Back to Menu");
  await press("Settings");
  expect(screen.getByLabelText("Animated scenery").checked).toBe(false);
});

test("shows an inline error when full screen is refused", async () => {
  Object.defineProperty(document, "fullscreenEnabled", { value: true, configurable: true });
  document.documentElement.requestFullscreen = vi.fn(() => Promise.reject(new Error("blocked")));
  try {
    await open();
    await press("Settings");
    await act(async () => fireEvent.click(screen.getByLabelText("Full screen")));
    expect(screen.getByRole("alert").textContent).toBe("Full screen is unavailable in this browser.");
    expect(screen.getByLabelText("Full screen").checked).toBe(false);
  } finally {
    delete document.fullscreenEnabled;
    delete document.documentElement.requestFullscreen;
  }
});

test("creating a room leads to the lobby on one connection", async () => {
  await open();
  await press("Create Room");
  fill("Player name", "Andrew");
  await press("Create Room");
  seat();
  expect(heading()).toBe("Lobby");
  expect(screen.getByText("ABC234")).toBeTruthy();
  const seats = screen.getAllByRole("listitem").map((item) => item.textContent);
  expect(seats).toEqual(["Andrew (you)Host", "Julz"]);
  expect(openSocket).toHaveBeenCalledTimes(1);
  expect(socket.connectCalls).toBe(1);
});

test("an empty name is refused here and gets the focus", async () => {
  await open();
  await press("Create Room");
  await press("Create Room");
  expect(screen.getByRole("alert").textContent).toBe("Use a name between 1 and 20 characters.");
  expect(document.activeElement).toBe(screen.getByLabelText("Player name"));
  expect(request.mock.calls.every(([path]) => path === "/health")).toBe(true);
});

test("an unknown room shows the server's message and focuses the code", async () => {
  await open();
  await press("Join Room");
  fill("Room code", "zzzzzz");
  fill("Player name", "Julz");
  request.mockResolvedValue(jsonResponse(404, { error: "Room not found. Check the six-character code." }));
  await press("Join Room");
  expect(request.mock.lastCall[0]).toBe("/rooms/ZZZZZZ/join");
  expect(screen.getByRole("alert").textContent).toMatch(/Room not found/);
  expect(document.activeElement).toBe(screen.getByLabelText("Room code"));
  expect(screen.getByLabelText("Player name").value).toBe("Julz");
});

test("an invite link opens Join with the code filled in", async () => {
  window.history.replaceState(null, "", "/?room=abc234");
  await open();
  expect(heading()).toBe("Join Room");
  expect(screen.getByLabelText("Room code").value).toBe("ABC234");
  await press("Back to Menu");
  expect(window.location.search).toBe("");
  expect(heading()).toBe("Town o Howlers");
});

test("closing a form returns the focus to the button that opened it", async () => {
  await open();
  await press("Join Room");
  await press("Back to Menu");
  expect(document.activeElement.textContent).toBe("Join Room");
});

test("a saved seat goes straight to the lobby and shows who is away", async () => {
  sessionStorage.setItem(SEAT_KEY, "secret");
  await open();
  expect(heading()).toBe("Taking your seat");
  const room = lobbyState();
  room.players[1].connected = false;
  seat(room);
  expect(screen.getByText("Reconnecting")).toBeTruthy();
});

test("leaving takes two presses and ends at the menu", async () => {
  sessionStorage.setItem(SEAT_KEY, "secret");
  await open();
  seat();
  await press("Leave Room");
  expect(socket.sent).toHaveLength(0);
  await press("Stay");
  expect(document.activeElement.textContent).toBe("Leave Room");
  await press("Leave Room");
  await press("Leave");
  expect(socket.sent.map(({ event }) => event)).toEqual([EVENTS.leave]);
  expect(heading()).toBe("Town o Howlers");
});

test("a lost seat opens Join with the reason", async () => {
  sessionStorage.setItem(SEAT_KEY, "secret");
  await open();
  seat();
  act(() => socket.drop("io server disconnect"));
  expect(heading()).toBe("Join Room");
  expect(screen.getByRole("alert").textContent).toMatch(/no longer active/);
});

test("the lobby never prints the token, or a role outside a test", async () => {
  sessionStorage.setItem(SEAT_KEY, "secret");
  const { container } = await open();
  seat(lobbyState(), playerState({ role: "Werewolf", gold: 3 }));
  expect(container.innerHTML).not.toMatch(/Werewolf|secret/);
});

const solo = () => lobbyState({ players: [{ id: "p1", name: "Andrew", alive: true, connected: true }] });

async function openLobby(room, player) {
  sessionStorage.setItem(SEAT_KEY, "secret");
  await open();
  seat(room, player);
}

const button = (name) => screen.queryByRole("button", { name });
const bodyGuard = () => screen.getByRole("switch", { name: "Include the Body Guard" });
const commands = () => socket.sent.map(({ event, payload }) => [event, payload]);

test("How to Play shows the rules and gives the focus back", async () => {
  await open();
  await press("How to Play");
  expect(heading()).toBe("How to Play");
  expect(screen.getByText("Find the wolf.")).toBeTruthy();
  expect(screen.getByText(/A tied vote eliminates nobody/)).toBeTruthy();
  await press("Back to Menu");
  expect(document.activeElement.textContent).toBe("How to Play");
});

test("the invite link names the room and does not hand over the seat", async () => {
  await openLobby();
  const link = screen.getByRole("link");
  expect(link.getAttribute("href")).toBe(`${window.location.origin}/?room=ABC234`);
  expect(link.getAttribute("rel")).toContain("noopener");
});

test("copying the code says so, or shows it to copy by hand", async () => {
  const writeText = vi.fn(async () => {});
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  await openLobby();
  await press("Copy room code");
  expect(writeText).toHaveBeenCalledWith("ABC234");
  expect(screen.getByText("Code copied.")).toBeTruthy();
  writeText.mockRejectedValue(new Error("refused"));
  await press("Copy room code");
  expect(screen.getByText("Copy this room code by hand: ABC234")).toBeTruthy();
});

test("the host switches the Body Guard and starts with bots", async () => {
  await openLobby();
  await act(async () => fireEvent.click(bodyGuard()));
  await press("Play with Bots");
  expect(commands()).toEqual([
    [EVENTS.settings, { bodyGuard: true }],
    [EVENTS.start, { fillBots: true }],
  ]);
  expect(screen.queryByRole("radio")).toBeNull();
});

test("a guest sees the setting locked and no start button", async () => {
  await openLobby(lobbyState({ bodyGuard: true }), playerState({ id: "p2" }));
  expect(bodyGuard().disabled).toBe(true);
  expect(bodyGuard().checked).toBe(true);
  expect(button("Play with Bots")).toBeNull();
  expect(button("Start Game")).toBeNull();
  expect(screen.getByText("Waiting for the host to start.")).toBeTruthy();
});

test("a solo host picks a role, and Body Guard turns its card on", async () => {
  await openLobby(solo());
  expect(screen.getByRole("radio", { name: "Random" }).checked).toBe(true);
  await act(async () => fireEvent.click(screen.getByRole("radio", { name: "Body Guard" })));
  seat({ ...solo(), bodyGuard: true });
  expect(screen.getByRole("radio", { name: "Body Guard" }).checked).toBe(true);
  await press("Play with Bots");
  expect(commands()).toEqual([
    [EVENTS.settings, { bodyGuard: true }],
    [EVENTS.start, { fillBots: true, role: "Body Guard" }],
  ]);
});

test("six seats start a full game, and nobody starts while one is away", async () => {
  const players = Array.from({ length: 6 }, (_, i) => ({ id: `p${i + 1}`, name: `P${i}`, alive: true, connected: true }));
  await openLobby(lobbyState({ players }));
  await press("Start Game");
  expect(commands()).toEqual([[EVENTS.start, { fillBots: false }]]);
  seat(lobbyState({ players: players.map((p, i) => (i === 5 ? { ...p, connected: false } : p)) }));
  expect(button("Start Game").disabled).toBe(true);
  expect(screen.getByText("Waiting for a player to reconnect.")).toBeTruthy();
});

test("a refused command shows the server's message, and controls lock when offline", async () => {
  await openLobby();
  socket.reply = async () => ({ ok: false, error: "Only the host can do that." });
  await press("Play with Bots");
  expect(screen.getByRole("alert").textContent).toBe("Only the host can do that.");
  act(() => socket.drop());
  expect(button("Play with Bots").disabled).toBe(true);
  expect(bodyGuard().disabled).toBe(true);
});
