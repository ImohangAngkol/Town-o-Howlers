import { EVENTS } from "../../../shared/contracts/events.js";

// One row per action the server can allow on a seat. `self` lets a player pick their own seat.
// `named` sends the action name with the target. `pass` adds a button that sends no target.
export const ACTIONS = {
  attack: { prompt: "Choose your prey", label: "Attack", event: EVENTS.night, named: true },
  inspect: { prompt: "Whose card will you inspect?", label: "Inspect · 1 gold", event: EVENTS.night, named: true },
  protect: { prompt: "Who will you protect?", label: "Protect", event: EVENTS.night, named: true, self: true },
  shoot: { prompt: "Choose your final target", label: "Shoot · 3 gold", event: EVENTS.hunter, pass: "Pass" },
  vote: { prompt: "Who should leave the village?", label: "Cast vote", event: EVENTS.vote },
};
