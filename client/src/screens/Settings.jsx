import { useState, useSyncExternalStore } from "react";
import InlineError from "../ui/InlineError.jsx";
import Panel from "../ui/Panel.jsx";
import { MOTION, setPreference, usePreference, WATCHER } from "../ui/preferences.js";

function subscribeFullscreen(listener) {
  document.addEventListener("fullscreenchange", listener);
  return () => document.removeEventListener("fullscreenchange", listener);
}

function Switch({ label, ...input }) {
  return (
    <label className="switch">
      {label}
      <input type="checkbox" {...input} />
    </label>
  );
}

export default function Settings({ onBack }) {
  const motion = usePreference(MOTION);
  const watcher = usePreference(WATCHER);
  const fullscreen = useSyncExternalStore(subscribeFullscreen, () => Boolean(document.fullscreenElement));
  const [error, setError] = useState("");

  async function toggleFullscreen(wanted) {
    setError("");
    try {
      if (wanted) await document.documentElement.requestFullscreen();
      else await document.exitFullscreen();
    } catch {
      setError("Full screen is unavailable in this browser.");
    }
  }

  return (
    <Panel title="Settings" onBack={onBack}>
      <div className="settings">
        <Switch
          label="Animated scenery"
          checked={motion}
          onChange={(event) => setPreference(MOTION, event.target.checked)}
        />
        <Switch
          label="Eyes in the dark"
          checked={watcher}
          disabled={!motion}
          onChange={(event) => setPreference(WATCHER, event.target.checked)}
        />
        {document.fullscreenEnabled && (
          <Switch
            label="Full screen"
            checked={fullscreen}
            onChange={(event) => toggleFullscreen(event.target.checked)}
          />
        )}
      </div>
      <p className="panel__hint">Turn off animated scenery for a still menu with steady torchlight.</p>
      <InlineError>{error}</InlineError>
    </Panel>
  );
}
