import Panel from "../ui/Panel.jsx";
import Plank from "../ui/Plank.jsx";

// Shown while a seat is held but the server has not sent the room yet.
export default function Connecting({ retrying, onLeave }) {
  return (
    <Panel title="Taking your seat" status="corner">
      <p className="panel__hint">
        {retrying ? "The server is not answering. Still trying to reach your room." : "Connecting to your room."}
      </p>
      <Plank onClick={onLeave}>Give Up Seat</Plank>
    </Panel>
  );
}
