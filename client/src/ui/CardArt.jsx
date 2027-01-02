import { useState } from "react";
import { CARDS } from "../../../shared/contracts/cards.js";

// The only place that turns a role into a picture. A covered card drops the role
// before anything is drawn, so it leaves no trace in text, attributes or addresses.
export default function CardArt({ role, covered = false }) {
  const shown = covered ? null : role;
  const file = CARDS[shown]?.image;
  const [missing, setMissing] = useState(null);

  return (
    <span className="card-art" data-face={shown ?? "back"}>
      {file && file !== missing ? (
        <img src={`/images/${file}`} alt={`${shown} card by Abby`} width="1200" height="1867" onError={() => setMissing(file)} />
      ) : (
        <span className="card-art__placeholder">
          <span className="card-art__initial" aria-hidden="true">
            {shown ? shown[0] : "?"}
          </span>
          <small>{shown ? "Art placeholder" : "Card back placeholder"}</small>
        </span>
      )}
    </span>
  );
}
