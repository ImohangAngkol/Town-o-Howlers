import { useState } from "react";
import Menu from "./screens/Menu.jsx";
import Scene from "./ui/Scene.jsx";

export default function App() {
  const [notice, setNotice] = useState("");
  return (
    <>
      <Scene />
      <Menu notice={notice} onSelect={(label) => setNotice(`${label} is not built yet.`)} />
    </>
  );
}
