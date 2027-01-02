import { useEffect, useState } from "react";

const COPIED_MS = 2000;

export default function RoomInvite({ code }) {
  const [copy, setCopy] = useState("");
  const link = `${window.location.origin}/?room=${code}`;

  useEffect(() => {
    if (copy !== "done") return undefined;
    const timer = setTimeout(() => setCopy(""), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copy]);

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
      setCopy("done");
    } catch {
      // No clipboard over plain http on another device, or permission refused.
      setCopy("failed");
    }
  }

  return (
    <div className="invite">
      <div className="invite__code">
        <p className="lobby__code">
          Room code <strong>{code}</strong>
        </p>
        <button type="button" className="invite__copy" aria-label="Copy room code" onClick={copyCode}>
        <svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.8" aria-hidden="true">
          <rect x="8" y="8" width="13" height="13" rx="2" />
          <path d="M4 16H3V3h13v1" />
        </svg>
        </button>
      </div>
      {/* noopener: a tab opened with it would inherit this tab's seat token. */}
      <a className="text-link invite__link" href={link} target="_blank" rel="noopener noreferrer">
        Open guest tab
      </a>
      <p className="invite__status" role="status">
        {copy === "done" && "Code copied."}
        {copy === "failed" && `Copy this room code by hand: ${code}`}
      </p>
    </div>
  );
}
