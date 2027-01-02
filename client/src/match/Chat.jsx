import { useEffect, useRef, useState } from "react";
import { EVENTS } from "../../../shared/contracts/events.js";

// The discussion log comes from the server. Give it the turn ID as its `key`
// so a new turn starts with an empty message box.
export default function Chat({ messages, players, canWrite, online, onSend }) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const log = useRef(null);
  const field = useRef(null);
  const atBottom = useRef(true);

  // Follows new messages unless the player has scrolled up to read.
  useEffect(() => {
    if (atBottom.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages]);

  function onScroll() {
    const { scrollHeight, clientHeight, scrollTop } = log.current;
    atBottom.current = scrollHeight - clientHeight - scrollTop < 40;
  }

  async function submit(event) {
    event.preventDefault();
    const message = text.trim();
    if (!message) return field.current.focus();
    if (sending || !online) return;
    setSending(true);
    const sent = await onSend(EVENTS.chat, { text: message });
    setSending(false);
    // Anything typed while waiting is kept.
    if (sent) setText((current) => (current.trim() === message ? "" : current));
  }

  return (
    <div className="chat">
      <div className="chat__log" role="log" aria-label="Village chat" tabIndex={0} ref={log} onScroll={onScroll}>
        {messages.map((message) => (
          <p key={message.id}>
            <strong>
              {message.name}
              {players.find((player) => player.id === message.playerId)?.bot && " (bot)"}
            </strong>{" "}
            {message.text}
          </p>
        ))}
        {!messages.length && <p className="chat__empty">The village is quiet. Who do you suspect?</p>}
      </div>
      {canWrite && (
        <form className="chat__form" onSubmit={submit}>
          <input
            ref={field}
            type="text"
            aria-label="Message"
            placeholder="Say something to the village"
            maxLength={200}
            autoComplete="off"
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          <button type="submit" className="chat__send" disabled={!online || sending}>
            Send
          </button>
        </form>
      )}
    </div>
  );
}
