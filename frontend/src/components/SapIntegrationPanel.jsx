import { useCallback, useEffect, useMemo, useState } from "react";
import api from "../api/axiosClient";

export default function SapIntegrationPanel({ transactions = [], onRefresh }) {
  const lang = String(localStorage.getItem("school_lang") || "ar").toLowerCase().startsWith("ar") ? "ar" : "en";
  const locale = lang === "ar" ? "ar-AE" : "en-US";
  const kindLabel = (value) => ({
    income: lang === "ar" ? "إيراد" : "Income",
    expense: lang === "ar" ? "مصروف" : "Expense",
  }[value] || value);
  const [status, setStatus] = useState(null);
  const [selected, setSelected] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const exportsById = useMemo(() => new Map((status?.exports || []).map((item) => [item.transactionId, item])), [status]);
  const loadStatus = useCallback(async () => {
    try { const { data } = await api.get("/school/sap/status"); setStatus(data); setError(""); }
    catch (e) { setError(e.response?.data?.message || (lang === "ar" ? "تعذّر تحميل حالة SAP." : "Could not load SAP status.")); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { void loadStatus(); }, [loadStatus]);
  async function testConnection() {
    setBusy(true); setError(""); setNotice("");
    try { const { data } = await api.post("/school/sap/test"); setNotice(data.message || (lang === "ar" ? "نجح الاتصال بـ SAP." : "SAP connection succeeded.")); await loadStatus(); }
    catch (e) { setError(e.response?.data?.message || (lang === "ar" ? "فشل الاتصال بـ SAP." : "SAP connection failed.")); }
    finally { setBusy(false); }
  }
  async function exportSelected() {
    setBusy(true); setError(""); setNotice("");
    try {
      const { data } = await api.post("/school/sap/export-transactions", { transactionIds: selected });
      setNotice(lang === "ar" ? `اكتمل التصدير: تم إرسال ${data.synced}، وفشل ${data.failed}.` : `Export completed: ${data.synced} sent, ${data.failed} failed.`);
      setSelected([]);
      await Promise.all([loadStatus(), onRefresh?.()]);
      const failures = (data.results || []).filter((item) => item.status === "failed");
      if (failures.length) setError(failures.map((item) => `${item.reference || item.transactionId}: ${item.message}`).join(" | "));
    } catch (e) { setError(e.response?.data?.message || (lang === "ar" ? "تعذّر تصدير المعاملات إلى SAP." : "Could not export transactions to SAP.")); }
    finally { setBusy(false); }
  }
  const pending = transactions.filter((item) => item.status === "posted" && exportsById.get(item._id)?.status !== "synced");
  const toggle = (id) => setSelected((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  const headers = lang === "ar"
    ? ["تحديد", "المرجع", "التاريخ", "النوع", "الوصف", "المبلغ", "حالة SAP"]
    : ["Select", "Reference", "Date", "Type", "Description", "Amount", "SAP status"];
  return <section className="form-card" style={{ display: "grid", gap: 12 }}>
    <div><h3 style={{ margin: "0 0 6px" }}>SAP Business One</h3><p style={{ margin: 0 }}>{lang === "ar" ? "الاتصال عبر SAP Business One Service Layer وتصدير المعاملات المالية المحددة للمدرسة كقيود يومية متوازنة." : "Connect through SAP Business One Service Layer and export selected school finance transactions as balanced journal entries."}</p></div>
    <p style={{ margin: 0 }}>{lang === "ar" ? "الإعدادات:" : "Configuration:"} <strong>{status?.configured ? (lang === "ar" ? "جاهز" : "Ready") : (lang === "ar" ? "غير مُعدّ" : "Not configured")}</strong> | {lang === "ar" ? "عدد المعاملات المصدّرة بنجاح:" : "Successfully exported:"} {status?.syncedCount ?? 0}</p>
    {!status?.configured && <div><p>{lang === "ar" ? "لتفعيل SAP، أضف هذه القيم إلى ملف .env في خادم المدرسة، ثم أعد تشغيل الخادم:" : "To enable SAP, add these values to the school backend .env file, then restart the backend:"}</p><code>{(status?.missingSettings || ["SAP_SERVICE_LAYER_URL", "SAP_COMPANY_DB", "SAP_USERNAME", "SAP_PASSWORD", "SAP_CLEARING_ACCOUNT_CODE", "SAP_INCOME_ACCOUNT_CODE", "SAP_EXPENSE_ACCOUNT_CODE"]).join(", ")}</code><p>{lang === "ar" ? "احتفظ بكلمة مرور SAP على الخادم. تأكد من رموز الحسابات مع محاسب المدرسة قبل التصدير." : "Keep the SAP password on the server. Confirm account codes with the school's accountant before exporting."}</p></div>}
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
      <button type="button" className="btn btn-secondary" disabled={busy || !status?.configured} onClick={testConnection}>{busy ? (lang === "ar" ? "يرجى الانتظار..." : "Please wait...") : (lang === "ar" ? "اختبار اتصال SAP" : "Test SAP connection")}</button>
      <button type="button" className="btn" disabled={busy || !selected.length || !status?.configured} onClick={exportSelected}>{lang === "ar" ? "تصدير المحددة" : "Export selected"} ({selected.length})</button>
    </div>
    {error && <p role="alert" style={{ color: "#b91c1c" }}>{error}</p>}
    {notice && <p role="status" style={{ color: "#15803d" }}>{notice}</p>}
    <div style={{ overflowX: "auto" }}><table style={{ borderCollapse: "collapse", width: "100%" }}>
      <thead><tr>{headers.map((label) => <th key={label} style={{ textAlign: "left", padding: 8, borderBottom: "1px solid #cbd5e1" }}>{label}</th>)}</tr></thead>
      <tbody>{transactions.map((tx) => {
        const state = exportsById.get(tx._id), done = state?.status === "synced";
        return <tr key={tx._id}><td style={{ padding: 8 }}><input type="checkbox" aria-label={lang === "ar" ? `تحديد ${tx.reference}` : `Select ${tx.reference}`} checked={selected.includes(tx._id)} disabled={busy || done || tx.status !== "posted"} onChange={() => toggle(tx._id)} /></td>
          <td style={{ padding: 8 }}>{tx.reference}</td><td style={{ padding: 8 }}>{new Date(tx.date).toLocaleDateString(locale)}</td><td style={{ padding: 8 }}>{kindLabel(tx.kind)}</td>
          <td style={{ padding: 8 }}>{tx.category} | {tx.description}</td><td style={{ padding: 8 }}>{tx.currency} {tx.amount}</td>
          <td style={{ padding: 8 }}>{done ? `${lang === "ar" ? "تم التصدير" : "Exported"}${state.sapEntryNumber ? ` (#${state.sapEntryNumber})` : ""}` : state?.status === "failed" ? (lang === "ar" ? "فشل التصدير (يمكن إعادة المحاولة)" : "Failed (can retry)") : (lang === "ar" ? "لم تُصدَّر بعد" : "Not exported")}</td></tr>;
      })}</tbody>
    </table></div>
    {!pending.length && <p>{lang === "ar" ? "لا توجد معاملات مُرحّلة غير مُصدّرة." : "There are no unexported posted transactions."}</p>}
  </section>;
}
