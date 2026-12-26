const http = require("http");
const { Server } = require("socket.io");

const server = http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("OK");
});

const io = new Server(server, {
  cors: { origin: "*", methods: ["GET", "POST"] }
});

const rooms = new Map();

function getRoomMap(room) {
  if (!rooms.has(room)) rooms.set(room, new Map());
  return rooms.get(room);
}

io.on("connection", (socket) => {
  let currentRoom = String(socket.handshake.query.room || "oda1").trim() || "oda1";
  let clientId = String(socket.handshake.query.id || socket.id);

  socket.join(currentRoom);

  socket.on("join", (p) => {
    const nextRoom = typeof p === "string" ? p : p?.room;
    if (p && p.id) clientId = String(p.id);
    if (nextRoom) {
      socket.leave(currentRoom);
      const prevMap = rooms.get(currentRoom);
      if (prevMap) prevMap.delete(clientId);

      currentRoom = String(nextRoom).trim() || "oda1";
      socket.join(currentRoom);
    }

    const roomMap = getRoomMap(currentRoom);
    for (const [peerId, peerState] of roomMap.entries()) {
      if (peerId !== clientId) {
        socket.emit("peer", peerState);
      }
    }
  });

  socket.on("state", (d) => {
    if (!d) return;
    const room = String(d.room || currentRoom || "oda1").trim() || "oda1";
    const id = String(d.id || clientId);
    clientId = id;

    if (room !== currentRoom) {
      socket.leave(currentRoom);
      currentRoom = room;
      socket.join(currentRoom);
    }

    const payload = { ...d, id, room, t: Date.now() };
    getRoomMap(room).set(id, payload);
    socket.to(room).emit("peer", payload);
    socket.to(room).emit("state", payload);
  });

  for (const ev of ["hit", "damage", "fx_boom", "fx_dirt"]) {
    socket.on(ev, (d) => {
      if (!d) return;
      const room = String(d.room || currentRoom || "oda1").trim() || "oda1";
      const payload = { ...d, id: String(d.id || clientId), room };
      socket.to(room).emit(ev, payload);
    });
  }

  socket.on("chat", (d) => {
    if (!d || typeof d.text !== "string") return;
    const text = d.text.trim().slice(0, 140);
    if (!text) return;
    const room = String(d.room || currentRoom || "oda1").trim() || "oda1";
    const id = String(d.id || clientId);
    const name = String(d.name || `Oyuncu_${id.slice(0, 4)}`).trim().slice(0, 24) || `Oyuncu_${id.slice(0, 4)}`;
    const payload = { id, name, room, text, t: Date.now() };
    socket.to(room).emit("chat", payload);
  });

  socket.on("disconnect", () => {
    const roomMap = rooms.get(currentRoom);
    if (roomMap) roomMap.delete(clientId);
    socket.to(currentRoom).emit("leave", clientId);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log("MP listening on", PORT));
