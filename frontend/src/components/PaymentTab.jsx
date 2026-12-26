import { useEffect, useState } from "react";
import api from "../api/axiosClient";

// Parent payments: list own payments and record a pending payment against
// an invoice. No card gateway is connected yet, so finance staff confirm
// the payment after checking the bank transfer / receipt.
export default function PaymentTab() {
  const [payments, setPayments] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [invoiceId, setInvoiceId] = useState("");
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () => {
    Promise.all([
      api.get("/school/payments/my-payments"),
      api.get("/school/parent/invoices"),
    ])
      .then(([mine, inv]) => {
        setPayments(mine.data.payments || []);
        const open = (inv.data.invoices || []).filter(
          (i) => i.status !== "paid" && i.status !== "cancelled",
        );
        setInvoices(open);
        if (open.length && !invoiceId) setInvoiceId(open[0]._id);
      })
      .catch((err) => setError(err.response?.data?.message || "Unable to load payments."));
  };

  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await api.post("/school/payments/create-intent", {
        invoiceId,
        amount: Number(amount),
        paymentMethod: "bank_transfer",
      });
      setNotice("تم تسجيل الدفعة كقيد الانتظار. ستؤكدها الحسابات بعد مراجعة التحويل.");
      setAmount("");
      load();
    } catch (err) {
      setError(err.response?.data?.message || "تعذر تسجيل الدفعة.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section>
      <h3>الدفع / Payments</h3>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {invoices.length ? (
        <form onSubmit={submit}>
          <label>
            الفاتورة
            <select value={invoiceId} onChange={(e) => setInvoiceId(e.target.value)} required>
              {invoices.map((i) => (
                <option key={i._id} value={i._id}>
                  {i.invoiceNumber} — {i.description} — المتبقي {i.amount - i.paidAmount} {i.currency}
                </option>
              ))}
            </select>
          </label>
          <label>
            المبلغ
            <input type="number" min="0.01" step="0.01" required value={amount}
              onChange={(e) => setAmount(e.target.value)} />
          </label>
          <button type="submit" disabled={busy}>{busy ? "..." : "تسجيل دفعة"}</button>
        </form>
      ) : (
        <p>لا توجد فواتير مستحقة.</p>
      )}
      <h4>دفعاتي</h4>
      {payments.length ? (
        <ul>
          {payments.map((p) => (
            <li key={p._id}>
              {p.invoice?.invoiceNumber || ""} · {p.amount} {p.currency} · {p.method} · {p.status}
            </li>
          ))}
        </ul>
      ) : (
        <p>لا توجد دفعات بعد.</p>
      )}
    </section>
  );
}
