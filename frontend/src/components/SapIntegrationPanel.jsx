import { useCallback, useEffect, useMemo, useState } from "react";
import api from "../api/axiosClient";

export default function SapIntegrationPanel({ transactions = [], onRefresh }) {
  const [status, setStatus] = useState(null);
  const [selected, setSelected] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const exportsById = useMemo(() => new Map((status?.exports || []).map((item) => [item.transactionId, item])), [status]);
  const loadStatus = useCallback(async () => {
    try { const { data } = await api.get("/school/sap/status"); setStatus(data); setError(""); }
    catch (e) { setError(e.response?.data?.message || "Could not load SAP status."); }
  }, []);
  useEffect(() => { void loadStatus(); }, [loadStatus]);
  async function testConnection() {
    setBusy(true); setError(""); setNotice("");
    try { const { data } = await api.post("/school/sap/test"); setNotice(data.message || "SAP connection succeeded."); await loadStatus(); }
    catch (e) { setError(e.response?.data?.message || "SAP connection failed."); }
    finally { setBusy(false); }
  }
  async function exportSelected() {
    setBusy(true); setError(""); setNotice("");
    try {
      const { data } = await api.post("/school/sap/export-transactions", { transactionIds: selected });
      setNotice(`Export completed: ${data.synced} sent, ${data.failed} failed.`);
      setSelected([]);
      await Promise.all([loadStatus(), onRefresh?.()]);
      const failures = (data.results || []).filter((item) => item.status === "failed");
      if (failures.length) setError(failures.map((item) => `${item.reference || item.transactionId}: ${item.message}`).join(" | "));
    } catch (e) { setError(e.response?.data?.message || "Could not export transactions to SAP."); }
    finally { setBusy(false); }
  }
  const pending = transactions.filter((item) => item.status === "posted" && exportsById.get(item._id)?.status !== "synced");
  const toggle = (id) => setSelected((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  return <section className="form-card" style={{ display: "grid", gap: 12 }}>
    <div><h3 style={{ margin: "0 0 6px" }}>SAP Business One</h3><p style={{ margin: 0 }}>Connect through SAP Business One Service Layer and export selected school finance transactions as balanced journal entries.</p></div>
    <p style={{ margin: 0 }}>Configuration: <strong>{status?.configured ? "Ready" : "Not configured"}</strong> | Successfully exported: {status?.syncedCount ?? 0}</p>
    {!status?.configured && <div><p>To enable SAP, add these values to the school backend .env file, then restart the backend:</p><code>{(status?.missingSettings || ["SAP_SERVICE_LAYER_URL", "SAP_COMPANY_DB", "SAP_USERNAME", "SAP_PASSWORD", "SAP_CLEARING_ACCOUNT_CODE", "SAP_INCOME_ACCOUNT_CODE", "SAP_EXPENSE_ACCOUNT_CODE"]).join(", ")}</code><p>Keep the SAP password on the server. Confirm account codes with the school's accountant before exporting.</p></div>}
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
      <button type="button" className="btn btn-secondary" disabled={busy || !status?.configured} onClick={testConnection}>{busy ? "Please wait..." : "Test SAP connection"}</button>
      <button type="button" className="btn" disabled={busy || !selected.length || !status?.configured} onClick={exportSelected}>Export selected ({selected.length})</button>
    </div>
    {error && <p role="alert" style={{ color: "#b91c1c" }}>{error}</p>}
    {notice && <p role="status" style={{ color: "#15803d" }}>{notice}</p>}
    <div style={{ overflowX: "auto" }}><table style={{ borderCollapse: "collapse", width: "100%" }}>
      <thead><tr>{["Select", "Reference", "Date", "Type", "Description", "Amount", "SAP status"].map((label) => <th key={label} style={{ textAlign: "left", padding: 8, borderBottom: "1px solid #cbd5e1" }}>{label}</th>)}</tr></thead>
      <tbody>{transactions.map((tx) => {
        const state = exportsById.get(tx._id), done = state?.status === "synced";
        return <tr key={tx._id}><td style={{ padding: 8 }}><input type="checkbox" aria-label={`Select ${tx.reference}`} checked={selected.includes(tx._id)} disabled={busy || done || tx.status !== "posted"} onChange={() => toggle(tx._id)} /></td>
          <td style={{ padding: 8 }}>{tx.reference}</td><td style={{ padding: 8 }}>{new Date(tx.date).toLocaleDateString()}</td><td style={{ padding: 8 }}>{tx.kind}</td>
          <td style={{ padding: 8 }}>{tx.category} | {tx.description}</td><td style={{ padding: 8 }}>{tx.currency} {tx.amount}</td>
          <td style={{ padding: 8 }}>{done ? `Exported${state.sapEntryNumber ? ` (#${state.sapEntryNumber})` : ""}` : state?.status === "failed" ? "Failed (can retry)" : "Not exported"}</td></tr>;
      })}</tbody>
    </table></div>
    {!pending.length && <p>There are no unexported posted transactions.</p>}
  </section>;
}
