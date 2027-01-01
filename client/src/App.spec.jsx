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

const heading = () => screen.getByRole("heading", { level: 1 }).textContent;

test("shows the title and the five menu buttons over the painting", async () => {
  const { container } = await open();
  expect(heading()).toBe("Town o Howlers");
  const labels = screen.getAllByRole("button").map((button) => button.textContent);
  expect(labels).toEqual(["Create Room", "Join Room", "How to Play", "Role Cards", "Settings"]);
  expect(container.querySelector("img").getAttribute("src")).toBe("/images/menu.png");
  expect(screen.getByText("Server online")).toBeTruthy();
});

test("says so when a screen is not built yet", async () => {
  await open();
  await press("Role Cards");
  expect(screen.getByText("Role Cards is not built yet.")).toBeTruthy();
});

test("creating a room leads to the lobby on one connection", async () => {
  await open();
  await press("Create Room");
  fill("Your name", "Andrew");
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
  expect(document.activeElement).toBe(screen.getByLabelText("Your name"));
  expect(request.mock.calls.every(([path]) => path === "/health")).toBe(true);
});

test("an unknown room shows the server's message and focuses the code", async () => {
  await open();
  await press("Join Room");
  fill("Room code", "zzzzzz");
  fill("Your name", "Julz");
  request.mockResolvedValue(jsonResponse(404, { error: "Room not found. Check the six-character code." }));
  await press("Join Room");
  expect(request.mock.lastCall[0]).toBe("/rooms/ZZZZZZ/join");
  expect(screen.getByRole("alert").textContent).toMatch(/Room not found/);
  expect(document.activeElement).toBe(screen.getByLabelText("Room code"));
  expect(screen.getByLabelText("Your name").value).toBe("Julz");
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

test("the lobby never prints private cards or the token", async () => {
  sessionStorage.setItem(SEAT_KEY, "secret");
  const { container } = await open();
  seat(lobbyState({ phase: "preview", turnId: "t1" }), playerState({ role: "Werewolf", gold: 3 }));
  expect(container.innerHTML).not.toMatch(/Werewolf|secret/);
});
