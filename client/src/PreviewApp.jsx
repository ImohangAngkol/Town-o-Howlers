import { useEffect } from "react";
import markup from "./preview/markup.html?raw";
import "./preview/root.css";
import "./preview/style.css";
import "./preview/match.css";
import "./preview/cards.css";

// The original screens, unchanged. React renders the markup once and the
// original modules drive it. Imports are cached, so they only run once.
export default function PreviewApp() {
  useEffect(() => {
    import("./preview/scene.js");
    import("./preview/lobby.js");
  }, []);
  return <div style={{ display: "contents" }} dangerouslySetInnerHTML={MARKUP} />;
}

const MARKUP = { __html: markup };
