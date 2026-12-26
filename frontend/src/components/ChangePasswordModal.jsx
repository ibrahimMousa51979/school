import { useState } from "react";
import { KeyRound } from "lucide-react";
import api from "../api/axiosClient.js";

// Change password while signed in. Step 1: current + new password, the
// server sends a 6-digit confirmation code to the user's email and, when
// SMS is configured and a phone number is on file, also by SMS.
// Step 2: enter the code to confirm.
export default function ChangePasswordModal({ language = "ar", onClose }) {
  const isArabic = String(language || "ar").toLowerCase().startsWith("ar");
  const t = (ar, en) => (isArabic ? ar : en);
  const [step, setStep] = useState("passwords");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [code, setCode] = useState("");
  const [delivery, setDelivery] = useState(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function requestCode(event) {
    event?.preventDefault();
    setError(""); setNotice("");
    if (newPassword.length < 10 || newPassword.length > 128) {
      setError(t("كلمة المرور الجديدة يجب أن تكون من 10 إلى 128 حرفًا.", "The new password must be 10 to 128 characters."));
      return;
    }
    if (newPassword === currentPassword) {
      setError(t("كلمة المرور الجديدة يجب أن تختلف عن الحالية.", "The new password must be different from the current one."));
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(t("كلمتا المرور الجديدتان غير متطابقتين.", "The new passwords do not match."));
      return;
    }
    setBusy(true);
    try {
      const { data } = await api.post("/auth/change-password/request", { currentPassword, newPassword });
      setDelivery(data);
      setStep("code");
      const sentTo = [];
      if (data.channels?.includes("email")) sentTo.push(t(`البريد الإلكتروني ${data.emailHint || ""}`, `email ${data.emailHint || ""}`));
      if (data.channels?.includes("sms")) sentTo.push(t(`رسالة نصية إلى الهاتف ${data.phoneHint || ""}`, `SMS to phone ${data.phoneHint || ""}`));
      setNotice(t(`أُرسل رمز التأكيد إلى ${sentTo.join(" و")}، وينتهي خلال 10 دقائق.`, `The confirmation code was sent by ${sentTo.join(" and ")} and expires in 10 minutes.`));
    } catch (e) {
      setError(e.response?.data?.message || t("تعذّر إرسال رمز التأكيد.", "Could not send the confirmation code."));
    } finally { setBusy(false); }
  }

  async function confirmCode(event) {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      const { data } = await api.post("/auth/change-password/confirm", { code });
      if (data.token) localStorage.setItem("school_token", data.token);
      setStep("done");
      setNotice(t("تم تغيير كلمة المرور بنجاح، وتم تسجيل الخروج من كل الجلسات الأخرى.", "Password changed successfully. All other sessions have been signed out."));
    } catch (e) {
      setError(e.response?.data?.message || t("تعذّر تأكيد الرمز.", "Could not confirm the code."));
    } finally { setBusy(false); }
  }

  return <div className="modal" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
    <div className="login-card" role="dialog" aria-modal="true" aria-label={t("تغيير كلمة المرور", "Change password")}>
      <button type="button" className="close" onClick={onClose} disabled={busy} aria-label={t("إغلاق", "Close")}>×</button>
      <KeyRound size={34} />
      <h2>{t("تغيير كلمة المرور", "Change password")}</h2>
      {step === "passwords" && <form onSubmit={requestCode} style={{ display: "grid", gap: 12 }}>
        <p>{t("اكتب كلمة المرور الحالية والجديدة، وسنرسل رمز تأكيد إلى بريدك الإلكتروني وهاتفك.", "Enter your current and new password. We will send a confirmation code to your email and phone.")}</p>
        <label>{t("كلمة المرور الحالية", "Current password")}<input type="password" required autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} /></label>
        <label>{t("كلمة المرور الجديدة (10 أحرف على الأقل)", "New password (at least 10 characters)")}<input type="password" required autoComplete="new-password" minLength={10} maxLength={128} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} /></label>
        <label>{t("تأكيد كلمة المرور الجديدة", "Confirm new password")}<input type="password" required autoComplete="new-password" minLength={10} maxLength={128} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? t("جارٍ الإرسال...", "Sending...") : t("إرسال رمز التأكيد", "Send confirmation code")}</button>
      </form>}
      {step === "code" && <form onSubmit={confirmCode} style={{ display: "grid", gap: 12 }}>
        {notice && <p role="status">{notice}</p>}
        {delivery && !delivery.channels?.includes("sms") && <p><small>{delivery.smsConfigured
          ? t("لم تُرسل رسالة نصية لأن رقم هاتفك غير مسجل بصيغة دولية صحيحة في حسابك. تواصل مع الإدارة لتحديثه.", "No SMS was sent because your phone number is not saved in valid international format. Ask the administration to update it.")
          : t("خدمة الرسائل النصية غير مفعّلة بعد في النظام، لذا أُرسل الرمز بالبريد الإلكتروني فقط.", "SMS is not enabled in the system yet, so the code was sent by email only.")}</small></p>}
        <label>{t("رمز التأكيد المكوّن من 6 أرقام", "6-digit confirmation code")}<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? t("جارٍ التأكيد...", "Confirming...") : t("تأكيد وتغيير كلمة المرور", "Confirm and change password")}</button>
        <button type="button" disabled={busy} onClick={() => { setCode(""); requestCode(); }}>{t("إرسال رمز جديد", "Send a new code")}</button>
      </form>}
      {step === "done" && <div style={{ display: "grid", gap: 12 }}>
        {notice && <p role="status">{notice}</p>}
        <button className="primary" onClick={onClose}>{t("تم", "Done")}</button>
      </div>}
    </div>
  </div>;
}
