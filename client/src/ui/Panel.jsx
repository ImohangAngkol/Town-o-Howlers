import { useContext, useEffect, useRef } from "react";
import BackArrow from "./BackArrow.jsx";
import { StatusContext } from "./StatusContext.js";

// Page frame over the painting. The heading takes focus so that a screen change
// is read out and keyboard users start at the top.
// `onBack` adds the small "Back to Menu" link at the top of the board.
// `quietTitle` keeps the heading for screen readers where the preview shows none.
// `status` places the connection label in the top corner or under the content.
export default function Panel({ title, onBack, backDisabled, status, quietTitle, children }) {
  const heading = useRef(null);
  const connection = useContext(StatusContext);
  useEffect(() => heading.current.focus({ preventScroll: true }), []);
  return (
    <div className="page page--side">
      <main className="column">
        <img className="column__logo" src="/title.svg" width="620" height="320" alt="" />
        <div className="panel wood">
          {status === "corner" && <div className="panel__status">{connection}</div>}
          {onBack && (
            <button type="button" className="text-link panel__back" disabled={backDisabled} onClick={onBack}>
              <BackArrow />
              Back to Menu
            </button>
          )}
          <h1 className={quietTitle ? "panel__title panel__title--quiet" : "panel__title"} ref={heading} tabIndex={-1}>
            {title}
          </h1>
          {children}
          {status === "bottom" && connection}
        </div>
      </main>
      <footer className="menu__credit">
        Art by <b>Abby</b>
      </footer>
    </div>
  );
}
