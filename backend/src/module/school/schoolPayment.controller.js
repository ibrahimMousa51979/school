import { schoolPaymentModel } from "../../../models/school/schoolPayment.model.js";
import { schoolInvoiceModel } from "../../../models/school/schoolInvoice.model.js";
import { schoolAuditLogModel } from "../../../models/school/schoolAuditLog.model.js";
import { schoolGuardianModel } from "../../../models/school/schoolGuardian.model.js";

const FINANCE_ROLES = ["admin", "school_admin", "vice_principal", "accountant", "accounting_manager"];
async function canPayInvoice(req, invoice) {
  if (FINANCE_ROLES.includes(req.user.role)) return true;
  if (req.user.role !== "parent") return false;
  return Boolean(await schoolGuardianModel.exists({ user: req.user._id, students: invoice.student }));
}
async function applyToInvoice(invoiceId, amount) {
  const invoice = await schoolInvoiceModel.findById(invoiceId);
  if (!invoice) return;
  invoice.paidAmount = Number((invoice.paidAmount + amount).toFixed(2));
  invoice.status = invoice.paidAmount >= invoice.amount ? "paid" : "part_paid";
  await invoice.save();
}

function badRequest(message) {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
}

function handleError(res, error, fallback) {
  if (error?.code === 11000) return res.status(409).json({ message: "Duplicate payment reference." });
  return res.status(error.statusCode || 500).json({ message: error.statusCode ? error.message : fallback });
}

async function logAudit(req, action, entity, entityId, changes = {}) {
  try {
    await schoolAuditLogModel.create({
      user: req.user._id,
      action,
      entity,
      entityId,
      changes,
      ipAddress: req.ip || req.socket?.remoteAddress || "",
      userAgent: req.headers["user-agent"] || "",
    });
  } catch (e) {
    // ignore
  }
}

export const createPaymentIntent = async (req, res) => {
  try {
    const { invoiceId, amount, paymentMethod = "online_card", idempotencyKey } = req.body || {};
    if (!invoiceId || !amount || Number(amount) <= 0) throw badRequest("Invoice and valid amount are required.");

    const invoice = await schoolInvoiceModel.findById(invoiceId);
    if (!invoice) return res.status(404).json({ message: "Invoice not found." });
    if (!(await canPayInvoice(req, invoice))) return res.status(403).json({ message: "You cannot pay this invoice." });
    const outstanding = Number((invoice.amount - invoice.paidAmount).toFixed(2));
    if (invoice.status === "cancelled" || outstanding <= 0) throw badRequest("This invoice has no outstanding balance.");
    if (Number(amount) > outstanding) throw badRequest("Amount cannot exceed the outstanding balance.");

    const existingPending = await schoolPaymentModel.findOne({
      invoice: invoiceId,
      status: { $in: ["pending", "completed"] },
    });
    if (existingPending) throw badRequest("There is already a pending or completed payment for this invoice.");

    const payment = await schoolPaymentModel.create({
      invoice: invoiceId,
      student: invoice.student,
      payer: req.user._id,
      amount: Number(amount),
      currency: invoice.currency || "AED",
      method: paymentMethod,
      status: "pending",
      idempotencyKey: idempotencyKey || `pay_${Date.now()}_${req.user._id}`,
    });

    await logAudit(req, "create", "Payment", payment._id, payment.toObject());

    // No card gateway is configured yet: this only records a pending
    // payment. A finance user confirms it after checking the bank/gateway.
    const clientSecret = null;

    return res.status(201).json({
      message: "Payment intent created.",
      payment,
      clientSecret,
      requiresAction: false,
    });
  } catch (error) {
    return handleError(res, error, "Unable to create payment intent.");
  }
};

export const confirmPayment = async (req, res) => {
  try {
    const { paymentId, transactionReference, gatewayResponse } = req.body || {};
    if (!paymentId || !transactionReference) throw badRequest("Payment ID and transaction reference are required.");

    const payment = await schoolPaymentModel.findById(paymentId);
    if (!payment) return res.status(404).json({ message: "Payment not found." });
    if (!FINANCE_ROLES.includes(req.user.role)) return res.status(403).json({ message: "Only finance staff can confirm payments." });
    if (payment.status !== "pending") throw badRequest("Payment is not in pending state.");

    payment.status = "completed";
    payment.transactionReference = transactionReference;
    payment.gatewayResponse = gatewayResponse || {};
    payment.verifiedBy = req.user._id;
    payment.verifiedAt = new Date();
    await payment.save();
    await applyToInvoice(payment.invoice, payment.amount);

    await logAudit(req, "confirm", "Payment", payment._id, { status: "completed" });

    return res.json({ message: "Payment confirmed successfully.", payment });
  } catch (error) {
    return handleError(res, error, "Unable to confirm payment.");
  }
};

export const recordManualPayment = async (req, res) => {
  try {
    const { invoiceId, studentId, amount, method = "cash", transactionReference, notes } = req.body || {};
    if (!invoiceId || !amount || Number(amount) <= 0) throw badRequest("Invoice and valid amount are required.");
    if (!["pos_terminal", "bank_transfer", "cash"].includes(method)) throw badRequest("Invalid payment method.");

    const invoice = await schoolInvoiceModel.findById(invoiceId);
    if (!invoice) return res.status(404).json({ message: "Invoice not found." });
    if (Number(amount) > Number((invoice.amount - invoice.paidAmount).toFixed(2))) throw badRequest("Amount cannot exceed the outstanding balance.");

    const payment = await schoolPaymentModel.create({
      invoice: invoiceId,
      student: invoice.student,
      payer: req.user._id,
      amount: Number(amount),
      currency: invoice.currency || "AED",
      method,
      status: method === "bank_transfer" ? "pending" : "completed",
      transactionReference: transactionReference || null,
      notes: notes || "",
      ...(method !== "bank_transfer" ? { verifiedBy: req.user._id, verifiedAt: new Date() } : {}),
    });

    await logAudit(req, "create", "Payment", payment._id, payment.toObject());

    if (method !== "bank_transfer") await applyToInvoice(invoiceId, payment.amount);

    return res.status(201).json({ message: "Payment recorded.", payment });
  } catch (error) {
    return handleError(res, error, "Unable to record manual payment.");
  }
};

export const uploadPaymentProof = async (req, res) => {
  try {
    const { id } = req.params;
    const { proofUrl } = req.body || {};
    if (!proofUrl) throw badRequest("Proof URL is required.");

    const payment = await schoolPaymentModel.findById(id);
    if (!payment) return res.status(404).json({ message: "Payment not found." });
    if (payment.method !== "bank_transfer") throw badRequest("Proof upload is only for bank transfer payments.");
    if (String(payment.payer) !== String(req.user._id) && !FINANCE_ROLES.includes(req.user.role)) return res.status(403).json({ message: "You cannot upload proof for this payment." });

    payment.proofUrl = proofUrl;
    payment.proofUploadedAt = new Date();
    await payment.save();

    await logAudit(req, "upload_proof", "Payment", payment._id, { proofUrl });

    return res.json({ message: "Payment proof uploaded. Awaiting verification.", payment });
  } catch (error) {
    return handleError(res, error, "Unable to upload proof.");
  }
};

export const verifyPayment = async (req, res) => {
  try {
    const { id } = req.params;
    const { status = "completed", notes } = req.body || {};
    if (!["completed", "failed", "cancelled"].includes(status)) throw badRequest("Invalid status.");

    const payment = await schoolPaymentModel.findById(id);
    if (!payment) return res.status(404).json({ message: "Payment not found." });
    if (payment.method !== "bank_transfer") throw badRequest("Only bank transfer payments require verification.");
    if (payment.status === "completed") throw badRequest("Payment is already completed.");

    payment.status = status;
    payment.verifiedBy = req.user._id;
    payment.verifiedAt = new Date();
    if (notes) payment.notes = notes;
    await payment.save();

    await logAudit(req, "verify", "Payment", payment._id, { status, notes });

    if (status === "completed") await applyToInvoice(payment.invoice, payment.amount);

    return res.json({ message: `Payment ${status}.`, payment });
  } catch (error) {
    return handleError(res, error, "Unable to verify payment.");
  }
};

export const listPayments = async (req, res) => {
  try {
    const { status, method, student, invoice, startDate, endDate, limit = 500 } = req.query || {};
    const filter = {};
    if (status) filter.status = status;
    if (method) filter.method = method;
    if (student) filter.student = student;
    if (invoice) filter.invoice = invoice;
    if (startDate || endDate) {
      filter.createdAt = {};
      if (startDate) filter.createdAt.$gte = new Date(startDate);
      if (endDate) filter.createdAt.$lte = new Date(endDate);
    }

    const payments = await schoolPaymentModel
      .find(filter)
      .populate("student", "admissionNumber firstName lastName")
      .populate("payer", "name email role")
      .populate("invoice", "invoiceNumber amount dueDate status")
      .populate("verifiedBy", "name employeeId")
      .sort({ createdAt: -1 })
      .limit(Math.min(Math.max(Number(limit) || 100, 1), 500));

    return res.json({ payments });
  } catch (error) {
    return handleError(res, error, "Unable to list payments.");
  }
};

export const getMyPayments = async (req, res) => {
  try {
    const { status } = req.query || {};
    const filter = { payer: req.user._id };
    if (status) filter.status = status;

    const payments = await schoolPaymentModel
      .find(filter)
      .populate("invoice", "invoiceNumber amount dueDate status description")
      .populate("student", "admissionNumber firstName lastName")
      .sort({ createdAt: -1 })
      .limit(200);

    return res.json({ payments });
  } catch (error) {
    return handleError(res, error, "Unable to load your payments.");
  }
};