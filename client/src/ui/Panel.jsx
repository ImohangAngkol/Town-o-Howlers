import { useEffect, useRef } from "react";
import BackArrow from "./BackArrow.jsx";

// Page frame over the painting. The heading takes focus so that a screen change
// is read out and keyboard users start at the top.
// `onBack` adds the small "Back to Menu" link at the top of the board.
export default function Panel({ title, onBack, backDisabled, children }) {
  const heading = useRef(null);
  useEffect(() => heading.current.focus({ preventScroll: true }), []);
  return (
    <div className="page page--side">
      <main className="column">
        <img className="column__logo" src="/title.svg" width="620" height="320" alt="" />
        <div className="panel wood">
          {onBack && (
            <button type="button" className="text-link panel__back" disabled={backDisabled} onClick={onBack}>
              <BackArrow />
              Back to Menu
            </button>
          )}
          <h1 className="panel__title" ref={heading} tabIndex={-1}>
            {title}
          </h1>
          {children}
        </div>
      </main>
    </div>
  );
}
