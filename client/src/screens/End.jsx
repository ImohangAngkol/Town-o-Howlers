import { useState } from "react";
import { EVENTS } from "../../../shared/contracts/events.js";
import SeatGrid from "../match/SeatGrid.jsx";
import Plank from "../ui/Plank.jsx";

const SAVE_TEXT = {
  saving: "Saving result…",
  saved: "Result saved in temporary server memory.",
  failed: "The result could not be saved.",
};

// Shown in place of the table once a side has won. The winner is in the phase header
// and the player's own role stays on their card.
export default function End({ room, player: me, online, onSend }) {
  const [retrying, setRetrying] = useState(false);
  const [returning, setReturning] = useState(false);
  const isHost = room.hostId === me.id;

  // A retry keeps the same turn, so the button must unlock in case it fails again.
  async function retry() {
    setRetrying(true);
    await onSend(EVENTS.retry);
    setRetrying(false);
  }

  async function rematch() {
    setReturning(true);
    // After a yes the button stays locked until the lobby arrives.
    if (!(await onSend(EVENTS.rematch))) setReturning(false);
  }

  let hint = "";
  if (!online) hint = "Reconnecting…";
  else if (!isHost) hint = "Waiting for the host to reopen the lobby.";

  return (
    <section className="match__table" aria-labelledby="table-title">
      <h2 id="table-title" className="match__prompt">
        Match over
      </h2>
      <SeatGrid players={room.players} meId={me.id} />
      <div className="action-bar">
        <p className="match__save" role="status">
          {SAVE_TEXT[room.saveStatus]}
        </p>
        {isHost && room.saveStatus === "failed" && (
          <button type="button" className="action-bar__second" disabled={!online || retrying} onClick={retry}>
            Retry save
          </button>
        )}
        {isHost && (
          <Plank disabled={!online || returning} onClick={rematch}>
            Return to Lobby
          </Plank>
        )}
        <p className="action-bar__hint" role="status">
          {hint}
        </p>
      </div>
    </section>
  );
}
