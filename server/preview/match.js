// Julz can replace this temporary renderer with React using the same two views.
import { EVENTS } from "/contracts/events.js";

const $ = id => document.getElementById(id);
const tips = {
  Werewolf: "Hunt at night. Win when you match the village in numbers.",
  Seer: "Inspect one player's role each night for 1 gold. Only you see the result.",
  Hunter: "When eliminated, spend 3 gold for one final shot or pass.",
  "Body Guard": "Protect one player each night. You may protect yourself.",
  Villager: "Compare stories and vote out the wolf. You have no night action.",
};
const actions = {
  attack: ["Choose your prey", "Attack", EVENTS.night],
  inspect: ["Whose card will you inspect?", "Inspect · 1 gold", EVENTS.night],
  protect: ["Who will you protect?", "Protect", EVENTS.night],
  shoot: ["Choose your final target", "Shoot · 3 gold", EVENTS.hunter],
  vote: ["Who should leave the village?", "Cast vote", EVENTS.vote],
};
const phases = {
  night: "Night", morning: "Morning", discussion: "Discussion",
  voting: "Voting", verdict: "Verdict",
};

export function createMatchView(send) {
  let room, me, online, selected, hidden = false;
  function clear() {
    room = me = selected = null;
    hidden = false;
    $("messages").replaceChildren();
    $("seats").replaceChildren();
    for (const id of ["roleName", "balance", "initial", "roleHint", "privateResult", "actionState"]) {
      $(id).textContent = "";
    }
    $("chatText").value = "";
  }

  function drawCard() {
    $("conceal").textContent = hidden ? "Show" : "Hide";
    $("roleFace").classList.toggle("covered", hidden);
    $("initial").textContent = hidden ? "?" : me.role.charAt(0);
    $("roleName").textContent = hidden ? "Hidden" : me.role;
    $("balance").textContent = hidden ? "" : `${me.gold} gold`;
    $("roleHint").textContent = hidden ? "Your private card is covered." : tips[me.role];
    $("privateResult").hidden = hidden || !me.result;
    $("privateResult").textContent = !hidden && me.result
      ? `Private check · ${me.result.name} is the ${me.result.role}.` : "";
  }

  function drawSeats(action) {
    const entry = actions[action];
    const canChoose = online && Boolean(entry);
    $("seats").replaceChildren(...room.players.map(p => {
      const button = document.createElement("button");
      button.className = "seat";
      button.disabled = !canChoose || !p.alive || (p.id === me.id && action !== "protect");
      button.classList.toggle("lost", !p.alive);
      const label = document.createElement("strong");
      label.textContent = p.name;
      const tag = document.createElement("small");
      tag.textContent = [p.id === me.id ? "You" : p.bot ? "Bot" : "Player",
        !p.alive ? "Out" : !p.connected ? "Offline" : ""].filter(Boolean).join(" · ");
      button.append(label, tag);
      button.setAttribute("aria-pressed", Boolean(entry) && p.id === selected);
      button.onclick = () => {
        selected = p.id;
        for (const seat of $("seats").children) seat.setAttribute("aria-pressed", seat === button);
        $("act").disabled = false;
        $("actionState").textContent = `Selected · ${p.name}`;
      };
      return button;
    }));
    $("decision").hidden = !entry;
    $("act").disabled = !canChoose || !selected;
    $("act").textContent = entry?.[1] ?? "";
    $("pass").hidden = action !== "shoot";
    $("pass").disabled = !online;
  }

  function drawChat(action) {
    const visible = room.phase === "discussion";
    $("discussion").hidden = !visible;
    $("compose").hidden = action !== "chat";
    $("sendChat").disabled = !online;
    if (!visible) return;
    const log = $("messages");
    const atBottom = log.scrollHeight - log.clientHeight - log.scrollTop < 40;
    log.replaceChildren(...room.chat.map(message => {
      const line = document.createElement("p");
      const sender = document.createElement("strong");
      sender.textContent = message.name + (room.players.find(p => p.id === message.playerId)?.bot ? " (bot)" : "");
      line.append(sender, "  ", message.text);
      return line;
    }));
    if (!room.chat.length) log.textContent = "The village is quiet. Who do you suspect?";
    if (atBottom) log.scrollTop = log.scrollHeight;
  }

  function render(state, privateView, connected) {
    if (room?.turnId !== state.turnId) {
      selected = null;
      $("error").textContent = "";
      $("chatText").value = "";
      $("messages").replaceChildren();
    }
    room = state;
    me = privateView;
    online = connected;
    const isHost = room.hostId === me.id;
    const mine = room.players.find(p => p.id === me.id);
    const done = room.phase === "end";
    const covered = hidden && ["night", "morning", "verdict"].includes(room.phase);
    const action = covered ? null : me.allowed[0];
    const living = room.players.filter(p => p.alive).length;
    $("matchInfo").textContent = `${room.practice ? "Practice" : "Match"} · ${room.code} · ${living} alive`;
    $("phase").textContent = done ? (room.winner === "Village" ? "Village wins" : "Werewolves win")
      : `${phases[room.phase]} · Round ${room.round}`;
    $("countdown").hidden = done;
    $("notice").textContent = room.notice;
    $("prompt").textContent = actions[action]?.[0] ?? (room.phase === "discussion" ? "Village chat" : "The village");
    drawCard();
    drawSeats(action);
    drawChat(action);
    let hint = "";
    if (!online) hint = "Reconnecting…";
    else if (done) hint = isHost ? "" : "Waiting for the host to reopen the lobby.";
    else if (covered) hint = "Show your card to see any private actions.";
    else if (me.choice) {
      const target = room.players.find(p => p.id === me.choice.targetId);
      hint = target ? `Choice locked · ${target.name}` : "You passed.";
    } else if (!mine.alive && !action) hint = "You are out. You can still watch the match.";
    else if (room.phase === "night" && !action) hint = "Rest until morning. No night action is available.";
    else if (action === "shoot") hint = "Take one shot before time runs out, or pass.";
    else if (!action) hint = "Waiting for the next phase…";
    $("actionState").textContent = hint;
    $("next").hidden = !room.solo || !isHost || done;
    $("next").disabled = !online;
    $("finished").hidden = !done;
    $("rematch").hidden = !isHost;
    $("rematch").disabled = !online;
    $("retrySave").hidden = !isHost || room.saveStatus !== "failed";
    $("saveState").textContent = ({
      saved: "Result saved in temporary server memory.",
      failed: "The result could not be saved.",
      saving: "Saving result…",
    })[room.saveStatus] ?? "";
  }

  function command(event, data = {}) {
    return send(event, { ...data, turnId: room.turnId });
  }
  $("conceal").onclick = () => {
    hidden = !hidden;
    render(room, me, online);
  };
  $("act").onclick = async () => {
    const [action] = me.allowed;
    if (!selected || !actions[action]) return;
    $("act").disabled = true;
    await command(actions[action][2], { action, targetId: selected });
  };
  $("pass").onclick = () => command(EVENTS.hunter, { targetId: null });
  $("compose").onsubmit = async event => {
    event.preventDefault();
    const field = $("chatText");
    const text = field.value.trim();
    if (text && await command(EVENTS.chat, { text }) && field.value.trim() === text) field.value = "";
  };
  $("next").onclick = () => command(EVENTS.advance);
  $("retrySave").onclick = () => command(EVENTS.retry);
  $("rematch").onclick = () => command(EVENTS.rematch);
  return { render, clear };
}
