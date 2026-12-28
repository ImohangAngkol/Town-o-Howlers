// Julz can import this module from React. No server-only dependencies here.
export const CAPACITY = 6;
export const EVENTS = {
  room: "room:state",
  player: "player:state",
  settings: "room:settings",
  leave: "room:leave",
  preview: "preview:start",
  stopPreview: "preview:stop",
  start: "game:start",
  rematch: "game:rematch",
  retry: "game:retrySave",
  night: "night:act",
  hunter: "hunter:act",
  chat: "chat:send",
  message: "chat:message",
  vote: "vote:cast",
  advance: "practice:advance",
};
