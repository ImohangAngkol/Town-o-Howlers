import { useEffect, useRef, useState } from "react";
import { CARDS } from "../../../shared/contracts/cards.js";
import CardArt from "../ui/CardArt.jsx";
import CardViewer from "../ui/CardViewer.jsx";

// The public deck, as in Abby's Role Cards layouts. It knows nothing about any deal.
export default function RoleCards({ onBack }) {
  const heading = useRef(null);
  const [enlarged, setEnlarged] = useState(null);
  useEffect(() => heading.current.focus({ preventScroll: true }), []);

  return (
    <div className="deck-page">
      <button type="button" className="deck-page__back" onClick={onBack}>
        <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="2" aria-hidden="true">
          <path d="M15 5l-7 7 7 7" />
        </svg>
        Menu
      </button>
      <main className="deck-page__main">
        <h1 className="deck-page__title" ref={heading} tabIndex={-1}>
          Role Cards
        </h1>
        <p className="deck-page__hint">Choose a card to see its artwork and ability.</p>
        <ul className="deck">
          {Object.keys(CARDS).map((role) => (
            <li key={role} className={role === "Werewolf" ? "deck__card deck__card--wolf" : "deck__card"}>
              <button
                type="button"
                className="card-button"
                aria-label={`Enlarge ${role} card`}
                aria-haspopup="dialog"
                onClick={() => setEnlarged(role)}
              >
                <CardArt role={role} />
              </button>
              <span className="deck__name">{role}</span>
            </li>
          ))}
        </ul>
      </main>
      <footer className="menu__credit">
        Art by <b>Abby</b>
      </footer>
      {enlarged && <CardViewer role={enlarged} onClose={() => setEnlarged(null)} />}
    </div>
  );
}
