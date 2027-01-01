import Panel from "../ui/Panel.jsx";
import Plank from "../ui/Plank.jsx";

// Rules text as in the preview client, server/preview/index.html.
export default function HowToPlay({ onBack }) {
  return (
    <Panel title="How to Play">
      <p className="rules">
        <strong>Gather the town.</strong> Start with six players or fill empty seats with practice bots. When playing
        alone you can choose a role and skip timers.
      </p>
      <p className="rules">
        <strong>Keep your role secret.</strong> At night the wolf hunts, the Seer investigates for one gold and the Body
        Guard can protect a player. An eliminated Hunter may spend three gold on a final shot.
      </p>
      <p className="rules">
        <strong>Find the wolf.</strong> Discuss the night and vote. The village wins when no wolves remain. Wolves win
        when they equal or outnumber the living villagers.
      </p>
      <p className="rules rules--note">
        Each player starts with 3 gold and earns 1 for each full round survived. A tied vote eliminates nobody. Roles
        stay hidden after elimination.
      </p>
      <Plank onClick={onBack}>Back to Menu</Plank>
    </Panel>
  );
}
