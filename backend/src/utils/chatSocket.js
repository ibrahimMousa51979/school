import { createServer } from "node:http";
import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import { userModel } from "../../models/user/user.model.js";
import { schoolChatRoomModel } from "../../models/school/schoolChatRoom.model.js";
import { schoolChatMessageModel } from "../../models/school/schoolChatMessage.model.js";

let ioInstance = null;

export function initChatSocket(httpServer) {
  if (ioInstance) return ioInstance;

  const io = new Server(httpServer, {
    cors: {
      origin: process.env.FRONTEND_URL?.split(",") || ["http://localhost:5174"],
      methods: ["GET", "POST"],
      credentials: true,
    },
    pingTimeout: 60000,
    pingInterval: 25000,
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token || socket.handshake.query.token;
      if (!token) return next(new Error("Authentication required"));
      if (!process.env.JWT_SECRET) return next(new Error("Authentication not configured"));
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      const user = await userModel.findById(payload.sub).select("-password");
      if (!user) return next(new Error("User not found"));
      if (Number(payload.ver || 0) !== Number(user.tokenVersion || 0)) return next(new Error("Token revoked"));
      socket.user = user;
      next();
    } catch (err) {
      next(new Error("Invalid token"));
    }
  });

  io.on("connection", (socket) => {
    const user = socket.user;

    socket.on("join_room", async (roomId) => {
      const room = await schoolChatRoomModel.findOne({ _id: roomId, members: user._id, isActive: true }).select("_id").catch(() => null);
      if (!room) { socket.emit("message_error", { error: "Cannot join this room." }); return; }
      socket.join(roomId);
      socket.to(roomId).emit("user_joined", { roomId, user: { id: user._id, name: user.name, role: user.role } });
    });

    socket.on("leave_room", (roomId) => {
      socket.leave(roomId);
      socket.to(roomId).emit("user_left", { roomId, user: { id: user._id, name: user.name } });
    });

    socket.on("send_message", async (data) => {
      try {
        const { roomId, content, messageType = "text", attachmentUrl, attachmentName } = data || {};
        const room = await schoolChatRoomModel.findOne({ _id: roomId, isActive: true });
        if (!room || !room.members.includes(user._id)) {
          socket.emit("message_error", { error: "Cannot send to this room." });
          return;
        }

        const message = await schoolChatMessageModel.create({
          room: roomId,
          sender: user._id,
          content: content || "",
          messageType,
          attachmentUrl: attachmentUrl || "",
          attachmentName: attachmentName || "",
          readBy: [user._id],
        });
        await message.populate("sender", "name email employeeId role phone jobTitle");

        await schoolChatRoomModel.findByIdAndUpdate(roomId, { lastMessageAt: new Date() });

        io.to(roomId).emit("new_message", { message });
      } catch (err) {
        socket.emit("message_error", { error: err.message || "Failed to send message." });
      }
    });

    socket.on("typing", async ({ roomId, isTyping } = {}) => {
      const room = await schoolChatRoomModel.findOne({ _id: roomId, members: user._id, isActive: true }).select("_id").catch(() => null);
      if (!room) return;
      socket.to(roomId).emit("user_typing", { roomId, user: { id: user._id, name: user.name }, isTyping });
    });

    socket.on("mark_read", async (roomId) => {
      try {
        const room = await schoolChatRoomModel.findOne({ _id: roomId, members: user._id, isActive: true }).select("_id").catch(() => null);
        if (!room) return;
        await schoolChatMessageModel.updateMany(
          { room: roomId, readBy: { $ne: user._id }, isDeleted: false },
          { $addToSet: { readBy: user._id } }
        );
        io.to(roomId).emit("messages_read", { roomId, user: user._id });
      } catch (err) {
        // ignore
      }
    });

    socket.on("disconnect", () => {
      // cleanup handled by socket.io
    });
  });

  ioInstance = io;
  return io;
}

export function getIO() {
  if (!ioInstance) throw new Error("Chat socket not initialized");
  return ioInstance;
}
