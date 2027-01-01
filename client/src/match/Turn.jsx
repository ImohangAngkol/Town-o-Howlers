import { useState } from "react";
import ActionBar from "./ActionBar.jsx";
import SeatGrid from "./SeatGrid.jsx";
import { ACTIONS } from "./actions.js";

// Everything chosen during one turn lives here. Give it the turn ID as its `key`
// so a new turn starts with nothing selected and nothing pending.
export default function Turn({ room, player: me, covered, online, onSend }) {
  const [selected, setSelected] = useState(null);
  const [sending, setSending] = useState(false);
  // A covered card shows no action, so nothing on the table hints at the role.
  const action = covered ? undefined : me.allowed[0];
  const entry = ACTIONS[action];
  const mine = room.players.find((player) => player.id === me.id);
  const target = room.players.find((player) => player.id === selected);

  async function act() {
    setSending(true);
    const sent = await onSend(entry.event, { action, targetId: selected });
    // After a yes the button stays locked until the server's update removes it.
    if (!sent) setSending(false);
  }

  function hint() {
    if (!online) return "Reconnecting…";
    if (room.phase === "end") return "The end screen is not built yet.";
    if (covered) return "Show your card to see any private actions.";
    if (me.choice) {
      const chosen = room.players.find((player) => player.id === me.choice.targetId);
      return chosen ? `Choice locked · ${chosen.name}` : "You passed.";
    }
    if (entry) return target ? `Selected · ${target.name}` : "";
    if (!mine?.alive && !action) return "You are out. You can still watch the match.";
    if (room.phase === "night") return "Rest until morning. No night action is available.";
    return "The controls for this part of the match are not built yet.";
  }

  return (
    <section className="match__table" aria-labelledby="table-title">
      <h2 id="table-title" className="match__prompt">
        {entry?.prompt ?? "The village"}
      </h2>
      <SeatGrid
        players={room.players}
        meId={me.id}
        canPick={entry && online && !sending ? (seat) => seat.alive && (entry.self || seat.id !== me.id) : undefined}
        selected={selected}
        onPick={setSelected}
      />
      <ActionBar label={entry?.label} disabled={!online || sending || !target} onAct={act} hint={hint()} />
    </section>
  );
}
