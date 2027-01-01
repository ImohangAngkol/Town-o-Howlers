import { CAPACITY } from "../../../shared/contracts/events.js";
import ConfirmButton from "../ui/ConfirmButton.jsx";
import InlineError from "../ui/InlineError.jsx";
import Panel from "../ui/Panel.jsx";
import LobbyControls from "./LobbyControls.jsx";
import RoleTest from "./RoleTest.jsx";
import RoomInvite from "./RoomInvite.jsx";

function seatNote(player, hostId) {
  const notes = [];
  if (player.id === hostId) notes.push("Host");
  if (!player.connected) notes.push("Reconnecting");
  return notes.join(", ");
}

export default function Lobby({ room, player: me, online, error, onSend, onLeave }) {
  return (
    <Panel title="Lobby">
      <RoomInvite code={room.code} />
      {room.phase === "preview" && me.role && <RoleTest key={room.turnId} role={me.role} endsAt={room.endsAt} />}
      <h2 className="lobby__heading">
        Players {room.players.length} / {CAPACITY}
      </h2>
      <ul className="roster">
        {room.players.map((player) => (
          <li key={player.id} className={player.connected ? "roster__seat" : "roster__seat roster__seat--away"}>
            <span className="roster__name">
              {player.name}
              {player.id === me.id && " (you)"}
            </span>
            <span className="roster__note">{seatNote(player, room.hostId)}</span>
          </li>
        ))}
      </ul>
      {room.matchId ? (
        <p className="panel__hint">A match is running. The match screen is not built yet.</p>
      ) : (
        <LobbyControls room={room} isHost={me.id === room.hostId} online={online} onSend={onSend} />
      )}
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
