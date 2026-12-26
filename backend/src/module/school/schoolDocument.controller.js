import { schoolDocumentModel } from "../../../models/school/schoolDocument.model.js";
import { schoolAuditLogModel } from "../../../models/school/schoolAuditLog.model.js";

function badRequest(message) {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
}

function handleError(res, error, fallback) {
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

export const listDocuments = async (req, res) => {
  try {
    const { category, student, limit = 100 } = req.query || {};
    const filter = {};

    if (category) filter.category = category;
    if (student) filter.student = student;

    const documents = await schoolDocumentModel.find(filter)
      .populate("student", "admissionNumber firstName lastName")
      .populate("uploadedBy", "name email employeeId role")
      .sort({ createdAt: -1 })
      .limit(Number(limit));

    return res.json({ documents });
  } catch (error) {
    return handleError(res, error, "Unable to load documents.");
  }
};

export const createDocument = async (req, res) => {
  try {
    const {
      title, titleAr, category = "other", fileUrl, fileName, fileSize = 0,
      mimeType = "", student, isPublic = false, audience = ["all"],
    } = req.body || {};

    if (!title || !fileUrl || !fileName) throw badRequest("Title, file URL, and file name are required.");

    const document = await schoolDocumentModel.create({
      title,
      titleAr: titleAr || "",
      category,
      fileUrl,
      fileName,
      fileSize: Number(fileSize) || 0,
      mimeType,
      student: student || null,
      uploadedBy: req.user._id,
      isPublic,
      audience: Array.isArray(audience) ? audience : [audience],
    });

    await logAudit(req, "create", "Document", document._id, document.toObject());

    await document.populate("uploadedBy", "name email employeeId role");

    return res.status(201).json({ message: "Document uploaded.", document });
  } catch (error) {
    return handleError(res, error, "Unable to upload document.");
  }
};

export const updateDocument = async (req, res) => {
  try {
    const document = await schoolDocumentModel.findById(req.params.id);
    if (!document) return res.status(404).json({ message: "Document not found." });

    const allowed = ["title", "titleAr", "category", "fileName", "isPublic", "audience", "student"];
    const changes = {};
    for (const field of allowed) {
      if (req.body[field] !== undefined) {
        changes[field] = { before: document[field], after: req.body[field] };
        document[field] = req.body[field];
      }
    }

    await document.save();
    await logAudit(req, "update", "Document", document._id, changes);

    return res.json({ message: "Document updated.", document });
  } catch (error) {
    return handleError(res, error, "Unable to update document.");
  }
};

export const deleteDocument = async (req, res) => {
  try {
    const document = await schoolDocumentModel.findByIdAndDelete(req.params.id);
    if (!document) return res.status(404).json({ message: "Document not found." });

    await logAudit(req, "delete", "Document", document._id, document.toObject());

    return res.json({ message: "Document deleted." });
  } catch (error) {
    return handleError(res, error, "Unable to delete document.");
  }
};

export const incrementAccess = async (req, res) => {
  try {
    const document = await schoolDocumentModel.findByIdAndUpdate(
      req.params.id,
      { $inc: { accessCount: 1 } },
      { new: true }
    );
    if (!document) return res.status(404).json({ message: "Document not found." });

    return res.json({ accessCount: document.accessCount });
  } catch (error) {
    return handleError(res, error, "Unable to update access count.");
  }
};