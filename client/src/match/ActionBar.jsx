import Plank from "../ui/Plank.jsx";

// The one button for this turn's action, and a line saying where the player stands.
export default function ActionBar({ label, disabled, onAct, hint }) {
  return (
    <div className="action-bar">
      {label && (
        <Plank disabled={disabled} onClick={onAct}>
          {label}
        </Plank>
      )}
      <p className="action-bar__hint" role="status">
        {hint}
      </p>
    </div>
  );
}
