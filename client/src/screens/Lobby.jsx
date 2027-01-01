import { CAPACITY } from "../../../shared/contracts/events.js";
import ConfirmButton from "../ui/ConfirmButton.jsx";
import InlineError from "../ui/InlineError.jsx";
import Panel from "../ui/Panel.jsx";

function seatNote(player, hostId) {
  const notes = [];
  if (player.id === hostId) notes.push("Host");
  if (!player.connected) notes.push("Reconnecting");
  return notes.join(", ");
}

export default function Lobby({ room, playerId, error, onLeave }) {
  return (
    <Panel title="Lobby">
      <p className="lobby__code">
        Room code <strong>{room.code}</strong>
      </p>
      <h2 className="lobby__heading">
        Players {room.players.length} / {CAPACITY}
      </h2>
      <ul className="roster">
        {room.players.map((player) => (
          <li key={player.id} className={player.connected ? "roster__seat" : "roster__seat roster__seat--away"}>
            <span className="roster__name">
              {player.name}
              {player.id === playerId && " (you)"}
            </span>
            <span className="roster__note">{seatNote(player, room.hostId)}</span>
          </li>
        ))}
      </ul>
      {room.matchId && <p className="panel__hint">A match is running. The match screen is not built yet.</p>}
      <InlineError>{error}</InlineError>
      <ConfirmButton
        label="Leave Room"
        question="Leave this room? You give up your seat."
        confirmLabel="Leave"
        cancelLabel="Stay"
        onConfirm={onLeave}
      />
    </Panel>
  );
}
