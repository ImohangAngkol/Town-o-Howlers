function note(player, meId) {
  const notes = [player.id === meId ? "You" : player.bot ? "Bot" : "Player"];
  if (!player.alive) notes.push("Out");
  else if (player.connected === false) notes.push("Offline");
  return notes.join(" · ");
}

// Every seat in the match. With no `canPick`, the seats are only a list of who is in.
export default function SeatGrid({ players, meId, canPick, selected, onPick }) {
  return (
    <ul className="seats">
      {players.map((player) => {
        const pickable = Boolean(canPick?.(player));
        const chosen = pickable && player.id === selected;
        return (
          <li key={player.id}>
            <button
              type="button"
              className={player.alive ? "seat" : "seat seat--out"}
              disabled={!pickable}
              aria-pressed={chosen}
              onClick={() => onPick(player.id)}
            >
              <strong>{player.name}</strong>
              <small>
                {note(player, meId)}
                {chosen && " · Selected"}
              </small>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
