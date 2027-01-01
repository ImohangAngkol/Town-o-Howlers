import Plank from "../ui/Plank.jsx";

// The button for this turn's action, an optional pass, and a line saying where the player stands.
export default function ActionBar({ label, disabled, onAct, passLabel, passDisabled, onPass, hint }) {
  return (
    <div className="action-bar">
      {label && (
        <Plank disabled={disabled} onClick={onAct}>
          {label}
        </Plank>
      )}
      {passLabel && (
        <button type="button" className="action-bar__second" disabled={passDisabled} onClick={onPass}>
          {passLabel}
        </button>
      )}
      <p className="action-bar__hint" role="status">
        {hint}
      </p>
    </div>
  );
}
