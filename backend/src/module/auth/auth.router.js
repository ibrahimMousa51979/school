import { Router } from "express";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { passwordResetModel } from "../../../models/user/passwordReset.model.js";
import { schoolGuardianModel } from "../../../models/school/schoolGuardian.model.js";
import { passwordResetChannelsReady, sendPasswordResetEmail, sendPasswordResetSms } from "../../utils/passwordResetDelivery.js";
import { userModel } from "../../../models/user/user.model.js";

const router = Router();
const genericResetMessage = "If an account matches those details and delivery is available, a reset code has been sent.";
const requestWindows = new Map();
function requestAllowed(key) {
  const now = Date.now();
  if (requestWindows.size > 5000) for (const [address, entry] of requestWindows) if (now - entry.startedAt > 15 * 60_000) requestWindows.delete(address);
  const entry = requestWindows.get(key);
  if (!entry || now - entry.startedAt >= 15 * 60_000) { requestWindows.set(key, { startedAt: now, count: 1 }); return true; }
  if (entry.count >= 15) return false;
  entry.count += 1;
  return true;
}
function resetCodeHash(code) { return createHmac("sha256", process.env.JWT_SECRET || "missing-server-secret").update(code).digest("hex"); }
router.post("/sign-in", async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  if (!email || !password) return res.status(400).json({ message: "Enter your email and password." });
  if (!process.env.JWT_SECRET) return res.status(500).json({ message: "Authentication is not configured." });
  const user = await userModel.findOne({ email }).select("+password");
  if (!user || !(await bcrypt.compare(password, user.password))) return res.status(401).json({ message: "Email or password is incorrect." });
  const token = jwt.sign({ sub: user._id.toString(), role: user.role, ver: user.tokenVersion || 0 }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || "12h" });
  return res.json({ token, user: { id: user._id, name: user.name, email: user.email, employeeId: user.employeeId, role: user.role, language: user.language } });
});

router.post("/forgot-password", async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const channel = String(req.body?.channel || "email").toLowerCase();
  if (!email || !["email", "sms", "both"].includes(channel)) return res.status(400).json({ message: "Enter your account email and choose a recovery method." });
  const requested = { email: channel !== "sms", sms: channel !== "email" };
  const deliveryAvailable = passwordResetChannelsReady(requested);
  const addressKey = String(req.ip || req.socket?.remoteAddress || "unknown");
  if (!requestAllowed(addressKey)) return res.json({ message: genericResetMessage, deliveryAvailable });
  try {
    const user = await userModel.findOne({ email });
    if (!user || !deliveryAvailable) return res.json({ message: genericResetMessage, deliveryAvailable });
    const existing = await passwordResetModel.findOne({ user: user._id });
    if (existing && Date.now() - existing.requestedAt.getTime() < 60_000) return res.json({ message: genericResetMessage, deliveryAvailable });
    let phone = user.phone;
    if (!phone && user.role === "parent") phone = (await schoolGuardianModel.findOne({ user: user._id }).select("phone"))?.phone;
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const reset = await passwordResetModel.findOneAndUpdate(
      { user: user._id },
      { $set: { codeHash: resetCodeHash(code), channels: [], expiresAt: new Date(Date.now() + 10 * 60_000), requestedAt: new Date(), attempts: 0 } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    const deliveries = [];
    if (requested.email) deliveries.push(["email", () => sendPasswordResetEmail(user.email, code)]);
    if (requested.sms) deliveries.push(["sms", () => sendPasswordResetSms(phone, code)]);
    const results = await Promise.allSettled(deliveries.map(([, send]) => send()));
    const deliveredChannels = deliveries.filter((_, index) => results[index].status === "fulfilled").map(([name]) => name);
    if (!deliveredChannels.length) {
      await passwordResetModel.deleteOne({ _id: reset._id });
      return res.json({ message: genericResetMessage, deliveryAvailable });
    }
    await passwordResetModel.updateOne({ _id: reset._id }, { $set: { channels: deliveredChannels } });
    return res.json({ message: genericResetMessage, deliveryAvailable: true });
  } catch (error) {
    console.error("Password reset request could not be processed:", error.message);
    return res.json({ message: genericResetMessage, deliveryAvailable });
  }
});

router.post("/reset-password", async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const code = String(req.body?.code || "").trim();
  const newPassword = String(req.body?.newPassword || "");
  if (!email || !/^\d{6}$/.test(code) || newPassword.length < 10 || newPassword.length > 128) {
    return res.status(400).json({ message: "Enter the six-digit code and a new password of 10 to 128 characters." });
  }
  const user = await userModel.findOne({ email });
  const reset = user && await passwordResetModel.findOne({ user: user._id }).select("+codeHash");
  if (!reset || reset.expiresAt <= new Date() || reset.attempts >= 5) {
    if (reset) await passwordResetModel.deleteOne({ _id: reset._id });
    return res.status(400).json({ message: "The reset code is invalid or expired. Request a new code." });
  }
  const expected = Buffer.from(reset.codeHash, "hex");
  const actual = Buffer.from(resetCodeHash(code), "hex");
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    const attempts = reset.attempts + 1;
    if (attempts >= 5) await passwordResetModel.deleteOne({ _id: reset._id });
    else await passwordResetModel.updateOne({ _id: reset._id }, { $set: { attempts } });
    return res.status(400).json({ message: attempts >= 5 ? "Too many incorrect codes. Request a new code." : "The reset code is incorrect." });
  }
  user.password = await bcrypt.hash(newPassword, 12);
  user.tokenVersion = Number(user.tokenVersion || 0) + 1;
  await user.save();
  await passwordResetModel.deleteOne({ _id: reset._id });
  return res.json({ message: "Password updated. Sign in with your new password." });
});
export default router;

