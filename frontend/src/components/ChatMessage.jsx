import { useState } from "react";
import { Check, CheckDouble, Clock } from "lucide-react";

export default function ChatMessage({ message, me, lang = "ar" }) {
  const [status, setStatus] = useState(message.readBy?.includes(me) ? "read" : "sent");
  const isMine = String(message.sender?._id || message.sender) === String(me);
  const isSystem = message.messageType === "system";
  const time = message.createdAt ? new Date(message.createdAt).toLocaleTimeString([lang === "ar" ? "ar-AE" : "en-US"], { hour: "2-digit", minute: "2-digit" }) : "";

  return (
    <div style={{
      display: "flex", alignItems: isMine ? "flex-end" : "flex-start",
      marginBlock: 6, animation: "fadeIn 0.3s ease",
    }}>
      {!isMine && <div style={{
        width: 30, height: 30, borderRadius: "50%", background: "#e7eef2",
        display: "grid", placeItems: "center", fontWeight: 700, color: "#176b49",
        fontSize: "0.8rem", marginInlineEnd: 8, flex: "0 0 auto",
      }}>
        {String(message.sender?.name || message.sender || "U").charAt(0).toUpperCase()}
      </div>}

      <div style={{
        maxWidth: "70%", padding: "10px 14px", borderRadius: 12,
        background: isMine ? "#dcfce7" : "#ffffff",
        color: isMine ? "#14532d" : "#17364b",
        border: `1px solid ${isMine ? "#16a34a" : "#e2e8f0"}`,
        boxShadow: isMine ? "0 2px 8px #16a34a22" : "0 2px 8px #0000000a",
        position: "relative", wordWrap: "break-word",
      }}>
        {message.content && <div style={{ whiteSpace: "pre-wrap", fontSize: "0.95rem", lineHeight: 1.5 }}>{message.content}</div>}
        {(message.attachmentUrl || message.attachmentName) && <div style={{ marginTop: 8, fontSize: "0.85rem", color: "#577080" }}>
          📎 {message.attachmentName || "Attachment"}
        </div>}
        <div style={{
          display: "flex", alignItems: "center", gap: 6, marginTop: 8,
          justifyContent: isMine ? "flex-end" : "flex-start",
        }}>
          <span style={{ fontSize: "0.72rem", color: isMine ? "#15803d" : "#6a7e8c" }}>{time}</span>
          {isMine && status === "read" && <CheckDouble size={12} color="#16a34a" />}
          {isMine && status === "sent" && <Check size={12} color="#6a7e8c" />}
          {isMine && status === "pending" && <Clock size={12} color="#6a7e8c" />}
        </div>
      </div>

      {isMine && !isSystem && <div style={{
        width: 30, height: 30, borderRadius: "50%", background: "#e7eef2",
        display: "grid", placeItems: "center", fontWeight: 700, color: "#176b49",
        fontSize: "0.8rem", marginInlineStart: 8, flex: "0 0 auto",
      }}>
        {String(typeof me === "object" ? (me.name || "U") : "U").charAt(0).toUpperCase()}
      </div>}
    </div>
  );
}
