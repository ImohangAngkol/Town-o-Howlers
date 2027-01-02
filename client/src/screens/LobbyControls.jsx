import { useState } from "react";
import { CARDS } from "../../../shared/contracts/cards.js";
import { CAPACITY, EVENTS } from "../../../shared/contracts/events.js";
import Plank from "../ui/Plank.jsx";

const ROLES = ["", ...Object.keys(CARDS)];

function helpText(room, isHost) {
  if (room.players.some((player) => !player.connected)) return "Waiting for a player to reconnect.";
  if (room.phase === "preview") return "Role test only. Cards clear when the timer ends.";
  if (!isHost) return "Waiting for the host to start.";
  const empty = CAPACITY - room.players.length;
  if (!empty) return "All six players are ready.";
  return `Invite friends or fill ${empty} open ${empty === 1 ? "seat" : "seats"} with practice bots.`;
}

// Guests see the Body Guard setting but cannot change it. The server checks every command again.
export default function LobbyControls({ room, isHost, online, onSend }) {
  const [role, setRole] = useState("");
  const [starting, setStarting] = useState(false);
  const solo = room.players.length === 1;
  const full = room.players.length === CAPACITY;
  const testing = room.phase === "preview";
  const locked = !online || testing;
  const everyoneHere = room.players.every((player) => player.connected);
  // The Body Guard can only be picked while the card is in the deck.
  const chosen = role === "Body Guard" && !room.bodyGuard ? "" : role;

  function setBodyGuard(bodyGuard) {
    if (!bodyGuard && role === "Body Guard") setRole("");
    onSend(EVENTS.settings, { bodyGuard });
  }

  function pickRole(next) {
    setRole(next);
    if (next === "Body Guard" && !room.bodyGuard) onSend(EVENTS.settings, { bodyGuard: true });
  }

  async function start() {
    setStarting(true);
    await onSend(EVENTS.start, { fillBots: !full, ...(solo && chosen && { role: chosen }) });
    setStarting(false);
  }

  return (
    <>
      <label className="switch">
        <span>Include the Body Guard</span>
        <input
          type="checkbox"
          role="switch"
          checked={room.bodyGuard}
          disabled={!isHost || locked}
          onChange={(event) => setBodyGuard(event.target.checked)}
        />
      </label>
      {isHost && solo && (
        <label className="roles">
          Practice role
          <select value={chosen} disabled={locked} onChange={(event) => pickRole(event.target.value)}>
            {ROLES.map((name) => (
              <option key={name} value={name}>
                {name || "Random"}
              </option>
            ))}
          </select>
        </label>
      )}
      {isHost && !testing && (
        <Plank disabled={locked || !everyoneHere || starting} onClick={start}>
          {full ? "Start Game" : "Play with Bots"}
        </Plank>
      )}
      <p className="panel__hint panel__hint--after">{helpText(room, isHost)}</p>
      {isHost && (testing || room.players.length > 1) && (
        <Plank
          disabled={!online || (!testing && !everyoneHere)}
          onClick={() => onSend(testing ? EVENTS.stopPreview : EVENTS.preview)}
        >
          {testing ? "End test" : "Test private roles"}
        </Plank>
      )}
    </>
  );
}
