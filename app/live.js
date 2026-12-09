const { Server } = require("socket.io");
const pool = require("./db/pool");
const parseId = require("./utils/parseId");

function setupLive(server, sessionMiddleware) {
  const io = new Server(server);

  io.engine.use(sessionMiddleware);

  io.use((socket, next) => {
    if (socket.request.session?.userId) return next();
    next(new Error("Authentication required"));
  });

  // Count distinct authenticated users in a group room.
  async function broadcastPresence(room) {
    try {
      const sockets = await io.in(room).fetchSockets();

      const users = new Set(
        sockets.map((socket) => socket.data.userId)
      );

      io.to(room).emit("group:presence", {
        count: users.size,
      });
    } catch (error) {
      console.error("Presence update error:", error);
    }
  }

  io.on("connection", (socket) => {
    const userId = socket.request.session.userId;
    socket.data.userId = userId;

    socket.on("join-group", async (groupId, ack) => {
      if (typeof ack !== "function") ack = () => {};

      const id = parseId(String(groupId));

      if (id === null || id === 0) {
        return ack({
          ok: false,
          error: "Invalid group",
        });
      }

      try {
        const result = await pool.query(
          `SELECT 1
           FROM groups g
           LEFT JOIN group_members m
             ON m.group_id = g.id AND m.user_id = $2
           WHERE g.id = $1
             AND (g.is_public OR m.user_id IS NOT NULL)`,
          [id, userId]
        );

        if (result.rows.length === 0) {
          return ack({
            ok: false,
            error: "You are not a member of this group",
          });
        }

        if (!socket.connected) return;

        const room = `group:${id}`;

        await socket.join(room);

        ack({ ok: true });

        await broadcastPresence(room);
      } catch (error) {
        console.error("Socket join error:", error);

        ack({
          ok: false,
          error: "Unable to join group",
        });
      }
    });

    let previousRooms = [];

    socket.on("disconnecting", () => {
      previousRooms = [...socket.rooms].filter(
        (room) => room.startsWith("group:")
      );
    });

    socket.on("disconnect", () => {
      for (const room of previousRooms) {
        broadcastPresence(room);
      }
    });
  });

  return io;
}

module.exports = setupLive;