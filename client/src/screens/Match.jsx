import { useContext, useState } from "react";
import { CARDS } from "../../../shared/contracts/cards.js";
import PhaseHeader from "../match/PhaseHeader.jsx";
import PrivateCard from "../match/PrivateCard.jsx";
import Turn from "../match/Turn.jsx";
import ConfirmButton from "../ui/ConfirmButton.jsx";
import InlineError from "../ui/InlineError.jsx";
import { StatusContext } from "../ui/StatusContext.js";
import End from "./End.jsx";

// The Hide choice lasts for the whole match. Everything else is redone each turn.
export default function Match({ room, player: me, online, error, onSend, onLeave }) {
  const [covered, setCovered] = useState(false);
  const connection = useContext(StatusContext);
  const over = room.phase === "end";
  const Table = over ? End : Turn;

  return (
    <div className="page page--match">
      <main className="match wood">
        <PhaseHeader room={room} />
        <div className="match__body">
          <PrivateCard key={`card-${room.turnId}`} role={me.role} covered={covered} onCoveredChange={setCovered}>
            <p className="private-card__gold">{me.gold} gold</p>
            <p className="private-card__hint">{CARDS[me.role]?.hint}</p>
            {me.result && (
              <p className="private-card__result">
                Private check · {me.result.name} is the {me.result.role}.
              </p>
            )}
          </PrivateCard>
          {room.notice && <p className="match__notice">{room.notice}</p>}
          <Table key={`turn-${room.turnId}`} room={room} player={me} covered={covered} online={online} onSend={onSend} />
        </div>
        <InlineError>{error}</InlineError>
        <div className="match__foot">
          <ConfirmButton
            label={over ? "Leave Room" : "Leave Match"}
            question={over ? "Leave this room?" : "Leave this match? A bot takes your seat."}
            confirmLabel="Leave"
            cancelLabel="Stay"
            onConfirm={onLeave}
          />
          {connection}
        </div>
      </main>
      <footer className="menu__credit">
        Art by <b>Abby</b>
      </footer>
    </div>
  );
}
