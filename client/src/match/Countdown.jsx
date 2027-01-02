import { useEffect, useState } from "react";

const secondsLeft = (endsAt) => Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));

// Shows the time to the server's deadline. Only the server ends anything.
// Give it a new `key` when the deadline changes.
export default function Countdown({ endsAt }) {
  const [left, setLeft] = useState(() => secondsLeft(endsAt));

  useEffect(() => {
    const timer = setInterval(() => setLeft(secondsLeft(endsAt)), 250);
    return () => clearInterval(timer);
  }, [endsAt]);

  return (
    <span className="countdown" role="timer">
      {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
    </span>
  );
}
