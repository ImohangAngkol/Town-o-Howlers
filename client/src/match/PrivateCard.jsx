import { useState } from "react";
import CardArt from "../ui/CardArt.jsx";
import CardViewer from "../ui/CardViewer.jsx";

// This seat's own card. While covered it renders nothing that names the role,
// and drops its children, which hold the other private details. Pass `covered`
// and `onCoveredChange` to keep the choice outside the card.
export default function PrivateCard({ role, covered: held, onCoveredChange, children }) {
  const [own, setOwn] = useState(false);
  const covered = held ?? own;
  const setCovered = onCoveredChange ?? setOwn;
  const [enlarged, setEnlarged] = useState(false);

  return (
    <div className="private-card">
      {covered ? (
        <span className="private-card__face" role="img" aria-label="Hidden card">
          <CardArt covered />
        </span>
      ) : (
        <button
          type="button"
          className="card-button private-card__face"
          aria-label={`Enlarge ${role} card`}
          aria-haspopup="dialog"
          onClick={() => setEnlarged(true)}
        >
          <CardArt role={role} />
        </button>
      )}
      <div className="private-card__text">
        <span className="private-card__label">Your private role</span>
        <strong>{covered ? "Covered" : role}</strong>
        <button
          type="button"
          className="private-card__toggle"
          onClick={() => {
            setEnlarged(false);
            setCovered(!covered);
          }}
        >
          {covered ? "Show card" : "Hide card"}
        </button>
      </div>
      {!covered && children && <div className="private-card__details">{children}</div>}
      {enlarged && !covered && <CardViewer role={role} onClose={() => setEnlarged(false)} />}
    </div>
  );
}
