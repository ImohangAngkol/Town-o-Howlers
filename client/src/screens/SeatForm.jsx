import { useEffect, useRef, useState } from "react";
import InlineError from "../ui/InlineError.jsx";
import Panel from "../ui/Panel.jsx";
import Plank from "../ui/Plank.jsx";

const NAME_MAX = 20;
const CODE_LENGTH = 6;

function checkFields(name, code) {
  const length = [...name.trim()].length;
  if (length < 1 || length > NAME_MAX) {
    return { field: "name", message: `Use a name between 1 and ${NAME_MAX} characters.` };
  }
  if (code !== undefined && code.length !== CODE_LENGTH) {
    return { field: "code", message: "Enter the six-character code from the host." };
  }
  return null;
}

export default function SeatForm({ joining, invite = "", busy, error, onEnter, onBack }) {
  const [name, setName] = useState("");
  const [code, setCode] = useState(invite);
  const [problem, setProblem] = useState(null);
  const nameInput = useRef(null);
  const codeInput = useRef(null);

  // On a phone, focusing a field would open the keyboard over the form.
  useEffect(() => {
    if (window.matchMedia?.("(pointer: fine)").matches) nameInput.current.focus();
  }, []);

  function focusField(field) {
    (field === "code" ? codeInput : nameInput).current?.focus();
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const cleanCode = joining ? code.trim() : undefined;
    const found = checkFields(name, cleanCode);
    setProblem(found);
    if (found) return focusField(found.field);
    const result = await onEnter({ name, code: cleanCode });
    // 404: no such room. Other refusals are mostly about the name.
    if (!result.ok && result.status) focusField(result.status === 404 ? "code" : "name");
  }

  const title = joining ? "Join Room" : "Create Room";
  return (
    <Panel title={title} onBack={onBack} backDisabled={busy} status="corner">
      <form className="seat-form" onSubmit={submit} noValidate>
        <label className="field">
          <span>Player name</span>
          <input
            ref={nameInput}
            className="field__input"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Your nickname"
            autoComplete="nickname"
            readOnly={busy}
            aria-invalid={problem?.field === "name"}
            aria-describedby="seat-error"
          />
        </label>
        {joining && (
          <label className="field">
            <span>Room code</span>
            <input
              ref={codeInput}
              className="field__input field__input--code"
              value={code}
              onChange={(event) => setCode(event.target.value.toUpperCase())}
              placeholder="6 characters"
              maxLength={CODE_LENGTH}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck="false"
              readOnly={busy}
              aria-invalid={problem?.field === "code"}
              aria-describedby="seat-error"
            />
          </label>
        )}
        <InlineError id="seat-error">{problem?.message ?? error}</InlineError>
        <Plank type="submit" disabled={busy}>
          {busy ? "Connecting" : title}
        </Plank>
      </form>
      <p className="panel__hint panel__hint--after">
        {joining
          ? "Enter the six-character code from the host."
          : "Playing solo? You can fill the other seats with bots."}
      </p>
    </Panel>
  );
}
