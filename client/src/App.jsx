import { useState } from "react";
import Connecting from "./screens/Connecting.jsx";
import HowToPlay from "./screens/HowToPlay.jsx";
import Lobby from "./screens/Lobby.jsx";
import Match from "./screens/Match.jsx";
import Menu from "./screens/Menu.jsx";
import RoleCards from "./screens/RoleCards.jsx";
import SeatForm from "./screens/SeatForm.jsx";
import { useSession } from "./session/useSession.js";
import ConnectionStatus from "./ui/ConnectionStatus.jsx";
import Scene from "./ui/Scene.jsx";

const PAGES = ["Create Room", "Join Room", "How to Play", "Role Cards"];

function inviteCode() {
  return (new URLSearchParams(window.location.search).get("room") ?? "").toUpperCase().slice(0, 6);
}

export default function App({ session }) {
  const { status, serverOnline, room, player, error, seatLost } = useSession(session);
  const [invite, setInvite] = useState(inviteCode);
  const [page, setPage] = useState(invite ? "Join Room" : "Menu");
  const [opener, setOpener] = useState(null);
  const [notice, setNotice] = useState("");

  function toMenu() {
    if (invite) {
      window.history.replaceState(null, "", window.location.pathname);
      setInvite("");
    }
    setNotice("");
    setPage("Menu");
  }

  function select(label) {
    setOpener(label);
    if (!PAGES.includes(label)) return setNotice(`${label} is not built yet.`);
    session.dismiss();
    session.checkServer();
    setPage(label);
  }

  // The menu is set first so it is what appears once the seat is gone.
  function leave() {
    toMenu();
    return session.leave();
  }

  function screen() {
    if (room) {
      const Seated = room.matchId ? Match : Lobby;
      return (
        <Seated
          room={room}
          player={player}
          online={status === "online"}
          error={error}
          onSend={session.send}
          onLeave={leave}
        />
      );
    }
    if (status !== "idle" && status !== "entering") {
      return <Connecting retrying={status === "reconnecting"} onLeave={leave} />;
    }
    if (page === "Menu" && !seatLost) return <Menu notice={notice} opener={opener} onSelect={select} />;
    if (page === "How to Play" && !seatLost) return <HowToPlay onBack={toMenu} />;
    if (page === "Role Cards" && !seatLost) return <RoleCards onBack={toMenu} />;
    const joining = seatLost || page === "Join Room";
    return (
      <SeatForm
        joining={joining}
        invite={invite}
        busy={status === "entering"}
        error={error}
        onEnter={session.enter}
        onBack={() => {
          session.dismiss();
          toMenu();
        }}
      />
    );
  }

  // The same order as screen(): the match and the gallery are the only darkened pages.
  function shade() {
    if (room) return room.matchId ? "match" : undefined;
    return status === "idle" && !seatLost && page === "Role Cards" ? "cards" : undefined;
  }

  return (
    <>
      <Scene shade={shade()} />
      <ConnectionStatus status={status} serverOnline={serverOnline} />
      {screen()}
    </>
  );
}
