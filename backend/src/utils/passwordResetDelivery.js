const emailReady = () => Boolean(process.env.RESEND_API_KEY && process.env.PASSWORD_RESET_FROM);
const smsReady = () => Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && (process.env.TWILIO_FROM || process.env.TWILIO_MESSAGING_SERVICE_SID));
export const passwordResetChannelsReady = ({ email = false, sms = false } = {}) => (email && emailReady()) || (sms && smsReady());

export async function sendPasswordResetEmail(to, code) {
  if (!emailReady()) throw new Error("Email delivery is not configured.");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.PASSWORD_RESET_FROM,
      to: [to],
      subject: "School account password reset",
      text: `Your school password reset code is ${code}. It expires in 10 minutes. If you did not request this, ignore this message.`,
      html: `<p>Your school password reset code is:</p><p style="font-size:28px;font-weight:bold;letter-spacing:6px">${code}</p><p>It expires in 10 minutes. If you did not request this, ignore this message.</p>`,
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`Email provider returned ${response.status}.`);
}

function toE164(value) {
  const raw = String(value || "").trim().replace(/[\s().-]/g, "");
  const normalized = raw.startsWith("00") ? `+${raw.slice(2)}` : raw;
  return /^\+[1-9]\d{7,14}$/.test(normalized) ? normalized : "";
}

export async function sendPasswordResetSms(to, code) {
  if (!smsReady()) throw new Error("SMS delivery is not configured.");
  const recipient = toE164(to);
  if (!recipient) throw new Error("The account has no valid international phone number.");
  const account = encodeURIComponent(process.env.TWILIO_ACCOUNT_SID);
  const form = new URLSearchParams({ To: recipient, Body: `School password reset code: ${code}. Expires in 10 minutes.` });
  if (process.env.TWILIO_MESSAGING_SERVICE_SID) form.set("MessagingServiceSid", process.env.TWILIO_MESSAGING_SERVICE_SID);
  else form.set("From", process.env.TWILIO_FROM);
  const credentials = Buffer.from(`${process.env.TWILIO_ACCOUNT_SID}:${process.env.TWILIO_AUTH_TOKEN}`).toString("base64");
  const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${account}/Messages.json`, {
    method: "POST",
    headers: { Authorization: `Basic ${credentials}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: form,
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`SMS provider returned ${response.status}.`);
}
