import { useState } from "react";
import { EVENTS } from "../../../shared/contracts/events.js";
import ActionBar from "./ActionBar.jsx";
import Chat from "./Chat.jsx";
import SeatGrid from "./SeatGrid.jsx";
import { ACTIONS } from "./actions.js";

// The phases where an action could hint at a role. Chat and voting are open to everyone.
const PRIVATE_PHASES = new Set(["night", "morning", "verdict"]);

// Everything chosen during one turn lives here. Give it the turn ID as its `key`
// so a new turn starts with nothing selected, typed or pending.
export default function Turn({ room, player: me, covered, online, onSend }) {
  const [selected, setSelected] = useState(null);
  const [sending, setSending] = useState(false);
  const [skipping, setSkipping] = useState(false);
  // A covered card shows no private action, so nothing on the table hints at the role.
  const hidden = covered && PRIVATE_PHASES.has(room.phase);
  const action = hidden ? undefined : me.allowed[0];
  const entry = ACTIONS[action];
  const mine = room.players.find((player) => player.id === me.id);
  const target = room.players.find((player) => player.id === selected);
  const talking = room.phase === "discussion";
  const canSkip = room.solo && room.hostId === me.id && room.phase !== "end";

  async function act(targetId) {
    setSending(true);
    const sent = await onSend(entry.event, entry.named ? { action, targetId } : { targetId });
    // After a yes the button stays locked until the server's update removes it.
    if (!sent) setSending(false);
  }

  async function skip() {
    setSkipping(true);
    if (!(await onSend(EVENTS.advance))) setSkipping(false);
  }

  function hint() {
    if (!online) return "Reconnecting…";
    if (room.phase === "end") return "The end screen is not built yet.";
    if (hidden) return "Show your card to see any private actions.";
    if (me.choice) {
      const chosen = room.players.find((player) => player.id === me.choice.targetId);
      return chosen ? `Choice locked · ${chosen.name}` : "You passed.";
    }
    if (entry) {
      if (target) return `Selected · ${target.name}`;
      return action === "shoot" ? "Take one shot before time runs out, or pass." : "";
    }
    if (action === "chat") return "";
    if (!mine?.alive) return "You are out. You can still watch the match.";
    if (room.phase === "night") return "Rest until morning. No night action is available.";
    return "Waiting for the next phase…";
  }

  return (
    <section className="match__table" aria-labelledby="table-title">
      <h2 id="table-title" className="match__prompt">
        {entry?.prompt ?? (talking ? "Village chat" : "The village")}
      </h2>
      {talking && (
        <Chat
          messages={room.chat ?? []}
          players={room.players}
          canWrite={action === "chat"}
          online={online}
          onSend={onSend}
        />
      )}
      <SeatGrid
        players={room.players}
        meId={me.id}
        canPick={entry && online && !sending ? (seat) => seat.alive && (entry.self || seat.id !== me.id) : undefined}
        selected={selected}
        onPick={setSelected}
      />
      <ActionBar
        label={entry?.label}
        disabled={!online || sending || !target}
        onAct={() => act(selected)}
        passLabel={entry?.pass}
        passDisabled={!online || sending}
        onPass={() => act(null)}
        hint={hint()}
      />
      {canSkip && (
        <button type="button" className="match__skip" disabled={!online || skipping} onClick={skip}>
          Skip timer
        </button>
      )}
    </section>
  );
}
