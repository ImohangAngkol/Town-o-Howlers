import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import { createSessionStore } from "./session/sessionStore.js";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/scene.css";
import "./styles/menu.css";
import "./styles/pages.css";
import "./styles/cards.css";
import "./styles/match.css";

const session = createSessionStore();
session.start();

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App session={session} />
  </StrictMode>,
);
