import { useId, useLayoutEffect, useRef } from "react";
import { CARDS } from "../../../shared/contracts/cards.js";
import CardArt from "./CardArt.jsx";

// Large view of one card. The native dialog traps the focus, closes on Escape
// and gives the focus back to the card that opened it.
export default function CardViewer({ role, onClose }) {
  const dialog = useRef(null);
  const title = useId();

  // A layout effect closes the dialog while it is still on the page.
  useLayoutEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="card-viewer"
      aria-labelledby={title}
      // StrictMode closes and reopens it, and the late close event must not count.
      onClose={(event) => !event.currentTarget.open && onClose()}
      onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
    >
      <div className="card-viewer__body">
        <button type="button" className="card-viewer__close" aria-label="Close card" onClick={() => dialog.current.close()}>
          <svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="2" aria-hidden="true">
            <path d="M5 5l14 14M19 5L5 19" />
          </svg>
        </button>
        <div className="card-viewer__card">
          <CardArt role={role} />
        </div>
        <h2 id={title}>{role}</h2>
        <p>{CARDS[role]?.hint}</p>
      </div>
    </dialog>
  );
}
