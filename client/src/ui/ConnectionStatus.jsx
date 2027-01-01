const LABELS = {
  entering: "Connecting",
  connecting: "Connecting",
  online: "Connected",
  reconnecting: "Reconnecting",
};

function idleLabel(serverOnline) {
  if (serverOnline === null) return "Checking server";
  return serverOnline ? "Server online" : "Server offline";
}

export default function ConnectionStatus({ status, serverOnline }) {
  const good = status === "online" || (status === "idle" && serverOnline);
  return (
    <p className={good ? "connection connection--good" : "connection"} role="status">
      {LABELS[status] ?? idleLabel(serverOnline)}
    </p>
  );
}
