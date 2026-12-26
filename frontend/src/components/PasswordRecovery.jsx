import { useState } from "react";
import api from "../api/axiosClient.js";

export default function PasswordRecovery({ language = "ar", email: initialEmail = "", onBack, onComplete }) {
  const isArabic = String(language || "ar").toLowerCase().startsWith("ar");
  const [step, setStep] = useState("request");
  const [email, setEmail] = useState(initialEmail);
  const [channel, setChannel] = useState("email");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function requestCode(event) {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      const { data } = await api.post("/auth/forgot-password", { email, channel });
      if (!data.deliveryAvailable) {
        setError(isArabic ? "خدمة إرسال البريد أو الرسائل النصية لم تُفعَّل بعد. تواصل مع إدارة المدرسة." : "Password recovery delivery is not configured yet. Contact the school administrator.");
        return;
      }
      setStep("reset");
      setNotice(isArabic ? "إذا كان البريد مرتبطًا بحساب، فسيصلك رمز التحقق عبر الوسيلة المختارة. تفقّد مجلد الرسائل غير المرغوب فيها أيضًا." : "If this email belongs to an account, a verification code will be sent using the selected method. Check spam as well.");
    } catch (e) {
      setError(e.response?.data?.message || (isArabic ? "تعذّر طلب رمز الاستعادة." : "Could not request a reset code."));
    } finally { setBusy(false); }
  }

  async function resetPassword(event) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    if (password.length < 10 || password.length > 128) {
      setError(isArabic ? "كلمة المرور الجديدة يجب أن تكون من 10 إلى 128 حرفًا." : "The new password must be 10 to 128 characters.");
      setBusy(false); return;
    }
    if (password !== confirmPassword) {
      setError(isArabic ? "كلمتا المرور غير متطابقتين." : "The passwords do not match.");
      setBusy(false); return;
    }
    try {
      await api.post("/auth/reset-password", { email, code, newPassword: password });
      onComplete(email);
    } catch (e) {
      setError(e.response?.data?.message || (isArabic ? "تعذّر تغيير كلمة المرور." : "Could not reset the password."));
    } finally { setBusy(false); }
  }

  return <section>
    <h2>{isArabic ? "استعادة كلمة المرور" : "Reset password"}</h2>
    <p>{isArabic ? "اختر طريقة استلام رمز التحقق." : "Choose where to receive your verification code."}</p>
    {step === "request" ? <form onSubmit={requestCode} style={{ display: "grid", gap: 12 }}>
      <label>{isArabic ? "البريد الإلكتروني للحساب" : "Account email"}<input type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
      <label>{isArabic ? "إرسال الرمز عبر" : "Send code by"}<select value={channel} onChange={(event) => setChannel(event.target.value)}><option value="email">{isArabic ? "البريد الإلكتروني" : "Email"}</option><option value="sms">{isArabic ? "رسالة نصية (SMS)" : "SMS"}</option><option value="both">{isArabic ? "البريد والرسائل النصية" : "Email and SMS"}</option></select></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" disabled={busy}>{busy ? (isArabic ? "جارٍ الإرسال..." : "Sending...") : (isArabic ? "إرسال رمز التحقق" : "Send verification code")}</button>
    </form> : <form onSubmit={resetPassword} style={{ display: "grid", gap: 12 }}>
      <label>{isArabic ? "رمز التحقق المكوّن من 6 أرقام" : "6-digit verification code"}<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} /></label>
      <label>{isArabic ? "كلمة المرور الجديدة (10 أحرف على الأقل)" : "New password (at least 10 characters)"}<input type="password" autoComplete="new-password" minLength={10} maxLength={128} required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
      <label>{isArabic ? "تأكيد كلمة المرور" : "Confirm password"}<input type="password" autoComplete="new-password" minLength={10} maxLength={128} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} /></label>
      {notice && <p role="status">{notice}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" disabled={busy}>{busy ? (isArabic ? "جارٍ الحفظ..." : "Saving...") : (isArabic ? "تغيير كلمة المرور" : "Reset password")}</button>
      <button type="button" onClick={() => { setStep("request"); setError(""); setNotice(""); }} disabled={busy}>{isArabic ? "إرسال رمز جديد" : "Send a new code"}</button>
    </form>}
    {step === "request" && notice && <p role="status">{notice}</p>}
    <button type="button" onClick={onBack} disabled={busy} style={{ marginTop: 12 }}>{isArabic ? "العودة إلى تسجيل الدخول" : "Back to sign in"}</button>
  </section>;
}
