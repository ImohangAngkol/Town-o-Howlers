import { io } from "socket.io-client";
import { CAPACITY, EVENTS } from "../../../shared/contracts/events.js";
import { createMatchView } from "./match.js";
import { setCard, showDeck } from "./cards.js";

const $ = id => document.getElementById(id);
const key = "howlers-seat";
const invite = new URLSearchParams(location.search).get("room");
let joining = false;
let socket, room, me;
let opener = $("createMode");
const match = createMatchView(send);

function show(page) {
  const isMenu = page === "menu";
  $("menu").hidden = !isMenu;
  $("pages").hidden = isMenu;
  const seated = page === "lobby" || page === "match";
  $("back").hidden = seated;
  $("leave").hidden = !seated;
  for (const id of ["welcome", "guide", "cards", "settings", "lobby", "match"]) {
    $(id).hidden = page !== id;
  }
  if (page === "cards") showDeck();
  $("error").textContent = "";
  if (isMenu) opener.focus({ preventScroll: true });
  else if (!seated) $("back").focus({ preventScroll: true });
}

function status(text, online) {
  $("status").textContent = text;
  $("status").classList.toggle("online", online);
}

function mode(join) {
  joining = join;
  opener = $(join ? "joinMode" : "createMode");
  show("welcome");
  $("codeField").hidden = !join;
  $("code").disabled = !join;
  $("code").required = join;
  $("formTitle").textContent = $("submit").textContent = join ? "Join Room" : "Create Room";
  $("hint").textContent = join ? "Enter the six-character code from the host."
    : "Playing solo? You can fill the other seats with bots.";
  if (matchMedia("(pointer: fine)").matches) $("name").focus();
}

function updateClock() {
  if (!room?.endsAt) return;
  const remaining = Math.max(0, Math.ceil((room.endsAt - Date.now()) / 1000));
  $(room.matchId ? "countdown" : "clock").textContent = `0:${String(remaining).padStart(2, "0")}`;
}

function render() {
  if (!room || !me) return;
  if (room.matchId) {
    if ($("match").hidden) show("match");
    match.render(room, me, socket.connected);
    updateClock();
    return;
  }
  if (!$("match").hidden) match.clear();
  const host = me.id === room.hostId;
  const testing = room.phase === "preview";
  const ready = room.players.length >= 2 && room.players.every(p => p.connected);
  if ($("lobby").hidden) show("lobby");
  $("roomCode").textContent = room.code;
  $("guest").href = "/?room=" + room.code;
  $("guest").hidden = testing || room.players.length === CAPACITY;
  $("preview").hidden = !testing;
  setCard($("previewCard"), testing ? me.role : null);
  $("card").textContent = me.role ?? "";
  updateClock();
  $("count").textContent = `${room.players.length} / ${CAPACITY}`;
  $("roster").replaceChildren(...room.players.map(player => {
    const item = document.createElement("li");
    const name = document.createElement("span");
    const tag = document.createElement("small");
    name.textContent = player.name + (player.id === me.id ? " (you)" : "");
    tag.textContent = !player.connected ? "Reconnecting" : player.id === room.hostId ? "Host" : "";
    item.append(name, tag);
    item.classList.toggle("away", !player.connected);
    return item;
  }));
  $("guard").checked = room.bodyGuard;
  $("guard").disabled = !host || !socket.connected;
  $("option").hidden = testing;
  const full = room.players.length === CAPACITY;
  $("start").hidden = testing || !host;
  $("start").disabled = !socket.connected || room.players.some(p => !p.connected);
  $("start").textContent = full ? "Start Game" : "Play with Bots";
  $("soloOptions").hidden = testing || !host || room.players.length !== 1;
  $("test").hidden = !host || (!testing && room.players.length < 2);
  $("test").disabled = !socket.connected || (!ready && !testing);
  $("test").textContent = testing ? "End test" : "Test private roles";
  const empty = CAPACITY - room.players.length;
  let help = host ? (full ? "All six players are ready." :
    `Invite friends or fill ${empty} open ${empty === 1 ? "seat" : "seats"} with practice bots.`)
    : "Waiting for the host to start.";
  if (room.players.some(p => !p.connected)) help = "Waiting for a player to reconnect.";
  if (testing) help = "Role test only. Cards clear when the timer ends.";
  $("help").textContent = help;
}

function reset(message = "") {
  match.clear();
  sessionStorage.removeItem(key);
  socket?.disconnect();
  socket = room = me = null;
  $("roster").replaceChildren();
  $("card").textContent = "";
  setCard($("previewCard"), null);
  $("practiceRole").value = "";
  if (message) mode(joining);
  else show("menu");
  $("submit").disabled = false;
  $("error").textContent = message;
  status("Server online", true);
}

function connect(token) {
  sessionStorage.setItem(key, token);
  status("Connecting", false);
  $("submit").disabled = true;
  socket = io({ auth: { token } });
  socket.on("connect", () => {
    status("Connected", true);
    $("error").textContent = "";
  });
  // The server sends public state first, then the matching private view.
  // Draw both in one pass so a new phase never uses the previous card.
  socket.on(EVENTS.room, state => { room = state; });
  socket.on(EVENTS.player, state => { me = state; render(); });
  socket.on("disconnect", reason => {
    if (reason === "io server disconnect") return reset("Your seat is no longer active in this tab.");
    if (reason === "io client disconnect") return;
    status("Reconnecting", false);
    render();
  });
  socket.on("connect_error", error => {
    if (!socket.active) return reset(error.message);
    status("Reconnecting", false);
  });
}

$("createMode").onclick = () => mode(false);
$("joinMode").onclick = () => mode(true);
for (const id of ["guide", "cards", "settings"]) {
  $(id + "Mode").onclick = event => {
    opener = event.currentTarget;
    show(id);
  };
}
$("back").onclick = () => {
  if ($("submit").disabled) return;
  if (invite) history.replaceState(null, "", location.pathname);
  show("menu");
};
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !$("cardViewer").open && !$("pages").hidden && !$("back").hidden) {
    $("back").click();
  }
});
$("code").oninput = event => { event.target.value = event.target.value.toUpperCase(); };
$("enter").onsubmit = async event => {
  event.preventDefault();
  $("error").textContent = "";
  $("submit").disabled = true;
  const code = $("code").value.trim().toUpperCase();
  const path = joining ? `/rooms/${encodeURIComponent(code)}/join` : "/rooms";
  try {
    const response = await fetch(path, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: $("name").value }),
    });
    const data = await response.json();
    if (!response.ok) {
      $("error").textContent = data.error;
      $("submit").disabled = false;
      return;
    }
    connect(data.token);
  } catch {
    $("error").textContent = "Could not connect. Check that the server is running.";
    $("submit").disabled = false;
    status("Server offline", false);
  }
};

async function send(event, payload = {}) {
  $("error").textContent = "";
  try {
    const ack = await socket.timeout(3500).emitWithAck(event, payload);
    if (ack.ok) return true;
    $("error").textContent = ack.error;
  } catch {
    $("error").textContent = "The server did not reply. Try again.";
  }
  render();
  return false;
}

$("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText(room.code);
    $("roomCode").textContent = "Copied!";
    setTimeout(() => { if (room) $("roomCode").textContent = room.code; }, 1000);
  } catch {
    $("error").textContent = "Copy this room code manually: " + room.code;
  }
};
$("guard").onchange = () => {
  if (!$("guard").checked && $("practiceRole").value === "Body Guard") $("practiceRole").value = "";
  send(EVENTS.settings, { bodyGuard: $("guard").checked });
};
$("practiceRole").onchange = () => {
  if ($("practiceRole").value === "Body Guard" && !room.bodyGuard) send(EVENTS.settings, { bodyGuard: true });
};
$("start").onclick = () => send(EVENTS.start, {
  fillBots: room.players.length < CAPACITY,
  role: room.players.length === 1 ? $("practiceRole").value : "",
});
$("test").onclick = () => send(room.phase === "preview" ? EVENTS.stopPreview : EVENTS.preview);
$("leave").onclick = async () => {
  if (!socket.connected || await send(EVENTS.leave)) reset();
};

setInterval(updateClock, 250);
if (invite) {
  $("code").value = invite.toUpperCase().slice(0, 6);
  mode(true);
}
const saved = sessionStorage.getItem(key);
if (saved) connect(saved);
else {
  fetch("/health").then(response => {
    if (!socket) status(response.ok ? "Server online" : "Server offline", response.ok);
  }).catch(() => status("Server offline", false));
}
