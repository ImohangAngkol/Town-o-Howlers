import { useEffect, useRef } from "react";

// Page frame over the painting. The heading takes focus so that a screen change
// is read out and keyboard users start at the top.
export default function Panel({ title, children }) {
  const heading = useRef(null);
  useEffect(() => heading.current.focus({ preventScroll: true }), []);
  return (
    <div className="page">
      <main className="panel">
        <img className="panel__logo" src="/title.svg" width="620" height="320" alt="" />
        <h1 className="panel__title" ref={heading} tabIndex={-1}>
          {title}
        </h1>
        {children}
      </main>
    </div>
  );
}
