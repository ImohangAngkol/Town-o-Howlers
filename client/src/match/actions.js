import { EVENTS } from "../../../shared/contracts/events.js";

// One row per action the server can allow. `self` lets a player pick their own seat.
export const ACTIONS = {
  attack: { prompt: "Choose your prey", label: "Attack", event: EVENTS.night },
  inspect: { prompt: "Whose card will you inspect?", label: "Inspect · 1 gold", event: EVENTS.night },
  protect: { prompt: "Who will you protect?", label: "Protect", event: EVENTS.night, self: true },
};
