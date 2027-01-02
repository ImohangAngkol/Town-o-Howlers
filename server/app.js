import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import express from "express";
import { Server } from "socket.io";
import { createLobby, LobbyError } from "./rooms/lobby.js";
import { CARDS } from "../shared/contracts/cards.js";

export function createApp(options = {}) {
  const app = express();
  const http = createServer(app);
  const lobby = createLobby(options);
  const io = new Server(http, { maxHttpBufferSize: 16_384 });

  app.disable("x-powered-by");
  app.use(express.json({ limit: "4kb" }));
  app.get("/health", (req, res) => res.json({ ok: true }));
  app.use("/rooms", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  app.post("/rooms", (req, res) => {
    res.status(201).json(lobby.create(req.body?.name));
  });
  app.post("/rooms/:code/join", (req, res) => {
    res.status(201).json(lobby.join(req.params.code, req.body?.name));
  });

  io.use((socket, next) => {
    const session = lobby.lookup(socket.handshake.auth?.token);
    if (!session) return next(new Error("Session expired. Join the room again."));
    socket.data.session = session;
    next();
  });
  io.on("connection", socket => lobby.connect(socket, socket.data.session));

  // Abby's other source drawings in images/ stay private.
  const cardImages = Object.values(CARDS).map(card => card.image).filter(Boolean);
  for (const filename of ["menu.png", ...cardImages]) {
    const path = fileURLToPath(new URL(`../images/${filename}`, import.meta.url));
    app.get(`/images/${filename}`, (req, res) => res.sendFile(path));
  }
  app.use("/contracts", express.static(fileURLToPath(new URL("../shared/contracts/", import.meta.url))));
  app.use(express.static(fileURLToPath(new URL("../client/dist/", import.meta.url))));
  app.use((err, req, res, next) => {
    if (err instanceof LobbyError) return res.status(err.status).json({ error: err.message });
    if (err.status >= 400 && err.status < 500) {
      return res.status(err.status).json({ error: "Invalid request. Send a small JSON object." });
    }
    console.error(err);
    res.status(500).json({ error: "Unexpected server error." });
  });

  return {
    http,
    async close() {
      lobby.close();
      await io.close();
    },
  };
}
