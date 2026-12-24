const http = require("http");
const { Server } = require("socket.io");

const server = http.createServer((req, res) => {
  res.writeHead(200);
  res.end("OK");
});

const io = new Server(server, { cors: { origin: "*" } });
const players = new Map();

io.on("connection", (socket) => {
  const room = String(socket.handshake.query.room || "oda1").slice(0, 24);
  socket.join(room);

  socket.on("state", (d) => {
    if (!d) return;
    players.set(socket.id, { ...d, room, t: Date.now() });
    socket.to(room).emit("peer", { id: socket.id, ...d });
  });

  socket.on("disconnect", () => {
    players.delete(socket.id);
    socket.to(room).emit("leave", socket.id);
  });
});

server.listen(process.env.PORT || 3000);
