import { useEffect, useLayoutEffect, useRef } from "react";
import { drawScene } from "./fire.js";
import { MOTION, usePreference, WATCHER } from "./preferences.js";

// Abby's village painting behind every page, with fire, eyes and mist over it.
// `shade` darkens it for the match or the card gallery.
export default function Scene({ shade }) {
  const motion = usePreference(MOTION);
  const watcher = usePreference(WATCHER);
  const canvas = useRef(null);
  const elapsed = useRef(0);

  // Before paint, so a still page never starts its entrance animations.
  useLayoutEffect(() => {
    document.documentElement.classList.toggle("still", !motion);
  }, [motion]);

  useEffect(() => {
    const context = canvas.current.getContext("2d");
    if (!context) return undefined;
    let frame;
    let last = 0;

    function animate(now) {
      if (now - last >= 30) {
        elapsed.current += Math.min(65, now - last) / 1000;
        last = now;
        drawScene(context, elapsed.current, watcher);
      }
      frame = requestAnimationFrame(animate);
    }

    function refresh() {
      cancelAnimationFrame(frame);
      if (document.hidden) return;
      if (motion) frame = requestAnimationFrame(animate);
      else drawScene(context, 0, false);
    }

    document.addEventListener("visibilitychange", refresh);
    refresh();
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [motion, watcher]);

  return (
    <div className={shade ? `scene scene--${shade}` : "scene"} aria-hidden="true">
      <div className="scene__village">
        <img src="/images/menu.png" width="1900" height="1080" alt="" />
        <canvas ref={canvas} width="1900" height="1080" />
      </div>
      <div className="scene__mist" />
    </div>
  );
}
