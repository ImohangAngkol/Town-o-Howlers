import { useEffect, useRef, useState } from "react";
import Plank from "./Plank.jsx";

// Two steps: the first press asks, the second one acts.
export default function ConfirmButton({ label, question, confirmLabel, cancelLabel, onConfirm }) {
  const [step, setStep] = useState("closed");
  const opener = useRef(null);
  const cancel = useRef(null);
  const wasOpen = useRef(false);

  useEffect(() => {
    if (step === "asking") cancel.current.focus();
    if (step === "closed" && wasOpen.current) opener.current.focus();
    wasOpen.current = step !== "closed";
  }, [step]);

  async function confirm() {
    setStep("working");
    await onConfirm();
    setStep("closed");
  }

  if (step === "closed") {
    return (
      <button type="button" className="text-link confirm__open" ref={opener} onClick={() => setStep("asking")}>
        {label}
      </button>
    );
  }
  return (
    <div className="confirm" role="group" aria-label={question}>
      <p className="confirm__question">{question}</p>
      <div className="confirm__choices">
        <Plank ref={cancel} disabled={step === "working"} onClick={() => setStep("closed")}>
          {cancelLabel}
        </Plank>
        <Plank disabled={step === "working"} onClick={confirm}>
          {confirmLabel}
        </Plank>
      </div>
    </div>
  );
}
