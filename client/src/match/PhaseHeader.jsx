import Countdown from "./Countdown.jsx";

const PHASES = {
  night: "Night",
  morning: "Morning",
  discussion: "Discussion",
  voting: "Voting",
  verdict: "Verdict",
};

function title({ phase, round, winner }) {
  if (phase === "end") return winner === "Village" ? "Village wins" : "Werewolves win";
  return `${PHASES[phase]} · Round ${round}`;
}

// The phase is announced when it changes. The countdown is not read out.
export default function PhaseHeader({ room }) {
  const living = room.players.filter((player) => player.alive).length;
  return (
    <header className="match__head">
      <div>
        <p className="match__info">
          {room.practice ? "Practice" : "Match"} · {room.code} · {living} alive
        </p>
        <h1 className="match__phase" aria-live="polite">
          {title(room)}
        </h1>
      </div>
      {room.endsAt && <Countdown key={room.turnId} endsAt={room.endsAt} />}
    </header>
  );
}
