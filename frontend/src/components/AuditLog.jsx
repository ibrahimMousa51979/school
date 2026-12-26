import { useEffect, useState } from "react";
import { ShieldCheck, Activity, Clock } from "lucide-react";
import api from "../api/axiosClient.js";

const actionLabels = {
  ar: { create: "إنشاء", update: "تعديل", delete: "حذف", login: "تسجيل دخول", payment: "دفع" },
  en: { create: "Create", update: "Update", delete: "Delete", login: "Login", payment: "Payment" },
};

export default function AuditLog({ currentUser }) {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const lang = String(localStorage.getItem("school_lang") || "ar").toLowerCase().startsWith("ar") ? "ar" : "en";
  const role = String(currentUser?.role || "").toLowerCase();

  const allowed = ["admin", "school_admin", "vice_principal", "accountant", "accounting_manager"].includes(role);

  useEffect(() => {
    if (!allowed) { setLoading(false); return; }
    let active = true;
    api.get("/school/audit-logs?limit=200")
      .then((r) => { if (active) setLogs(r.data.auditLogs || []); setLoading(false); })
      .catch((err) => { if (active) { setError(err.response?.data?.message || "Unable to load audit logs."); setLoading(false); } });
    return () => { active = false; };
  }, [allowed]);

  if (!allowed) {
    return (
      <section style={{ padding: 40, textAlign: "center", color: "#6a7e8c" }}>
        <ShieldCheck size={48} style={{ opacity: 0.4, marginBottom: 16 }} />
        <p>{lang === "ar" ? "غير مصرح لك بعرض سجل التعديلات." : "You are not authorized to view audit logs."}</p>
      </section>
    );
  }
  if (loading) return <p>جارٍ تحميل سجل التعديلات...</p>;
  if (error) return <p role="alert" style={{ color: "#b91c1c" }}>{error}</p>;

  return (
    <section style={{ display: "grid", gap: "16px", padding: 20 }}>
      <header style={{ display: "flex", alignItems: "center", gap: 8, borderBottom: "1px solid #e2e8f0", paddingBottom: 10 }}>
        <Activity size={20} color="#176b49" />
        <h2 style={{ margin: 0 }}>{lang === "ar" ? "سجل التعديلات والمراجعة (Audit Log)" : "Audit Log"}</h2>
      </header>

      {error && <p role="alert" style={{ color: "#b91c1c", fontSize: "0.9rem" }}>{error}</p>}

      {logs.length === 0 && (
        <p style={{ color: "#6a7e8c", textAlign: "center" }}>{lang === "ar" ? "لا توجد سجلات تعديل." : "No audit records."}</p>
      )}

      <div style={{ overflowX: "auto" }}>
        <table style={{ borderCollapse: "collapse", width: "100%" }}>
          <thead>
            <tr>
              <th style={{ textAlign: "right", padding: 8, borderBottom: "1px solid #e2e8f0" }}>User</th>
              <th style={{ textAlign: "right", padding: 8, borderBottom: "1px solid #e2e8f0" }}>Action</th>
              <th style={{ textAlign: "right", padding: 8, borderBottom: "1px solid #e2e8f0" }}>Entity</th>
              <th style={{ textAlign: "right", padding: 8, borderBottom: "1px solid #e2e8f0" }}>Entity ID</th>
              <th style={{ textAlign: "right", padding: 8, borderBottom: "1px solid #e2e8f0" }}>Timestamp</th>
              <th style={{ textAlign: "right", padding: 8, borderBottom: "1px solid #e2e8f0" }}>IP Address</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((log) => (
              <tr key={log._id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                <td style={{ padding: 8 }}>{log.user?.name || "-"} ({log.user?.employeeId || "-"})</td>
                <td style={{ padding: 8 }}>{actionLabels[lang][log.action] || log.action}</td>
                <td style={{ padding: 8 }}>{log.entity}</td>
                <td style={{ padding: 8, fontFamily: "monospace", fontSize: "0.8rem" }}>{log.entityId}</td>
                <td style={{ padding: 8 }}>{new Date(log.timestamp).toLocaleString()}</td>
                <td style={{ padding: 8 }}>{log.ipAddress || "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}