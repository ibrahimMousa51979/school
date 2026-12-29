import mongoose from "mongoose";
import * as F from "../../../models/school/schoolFeatureModels.js";
import { schoolCourseModel } from "../../../models/school/schoolCourse.model.js";
import { schoolGuardianModel } from "../../../models/school/schoolGuardian.model.js";
import { schoolStudentModel } from "../../../models/school/schoolStudent.model.js";
import { schoolStageModel } from "../../../models/school/schoolStage.model.js";
import { schoolClassModel } from "../../../models/school/schoolClass.model.js";
import { schoolSubjectModel } from "../../../models/school/schoolSubject.model.js";
import { schoolFinanceTransactionModel } from "../../../models/school/schoolFinanceTransaction.model.js";
import { schoolInvoiceModel } from "../../../models/school/schoolInvoice.model.js";
import { studentAttendanceModel } from "../../../models/school/studentAttendance.model.js";
import { schoolMarkModel } from "../../../models/school/schoolMark.model.js";
import { schoolAuditLogModel } from "../../../models/school/schoolAuditLog.model.js";
import { notifySchool } from "../../../models/school/schoolNotification.model.js";
import { userModel } from "../../../models/user/user.model.js";
import { LEADER_ROLES } from "../../utils/audience.js";

// Extra free features behind one small, role-scoped CRUD engine:
// homework (+submissions/grading), library (books/loans), parent requests,
// certificates, question bank + online exams (auto-graded), payroll,
// inventory (+movements), maintenance requests, behavior points, meetings,
// games (+points), reports and a backup export. Every resource declares
// who may create/edit and how list results are scoped per role.

const TEACHERS = [...LEADER_ROLES, "teacher"];
const STAFF = [...LEADER_ROLES, "teacher", "supervisor", "floor_supervisor", "accountant", "accounting_manager", "receptionist", "security", "nurse", "transport_manager", "bus_supervisor", "driver", "cleaner", "employee", "manager", "hr"];
const FINANCE = [...LEADER_ROLES, "accountant", "accounting_manager"];

function fail(res, error, fallback) {
  const code = error.statusCode || (error.name === "ValidationError" ? 400 : 500);
  return res.status(code).json({ message: code === 500 ? fallback : error.message });
}
function bad(message) { const e = new Error(message); e.statusCode = 400; return e; }
const validId = (v) => mongoose.Types.ObjectId.isValid(String(v || ""));

async function logAudit(req, action, entity, entityId, changes = {}) {
  try {
    await schoolAuditLogModel.create({ user: req.user._id, action, entity, entityId, changes, ipAddress: req.ip || "", userAgent: req.headers["user-agent"] || "" });
  } catch { /* audit must not break the main flow */ }
}

// Students linked to the caller (parent -> children, student -> self).
async function myStudents(req) {
  if (req.user.role === "parent") {
    const guardian = await schoolGuardianModel.findOne({ user: req.user._id }).select("students");
    return schoolStudentModel.find({ _id: { $in: guardian?.students || [] } }).select("stage classroom firstName lastName admissionNumber");
  }
  if (req.user.role === "student" && req.user.studentId) {
    return schoolStudentModel.find({ _id: req.user.studentId }).select("stage classroom firstName lastName admissionNumber");
  }
  return [];
}
const isFamily = (req) => ["parent", "student"].includes(req.user.role);

// Scope: published + stage/class targeting (homework, online exams, games).
async function targetedScope(req) {
  const filter = {};
  if (!LEADER_ROLES.includes(req.user.role)) {
    filter.$or = [{ isPublished: true }];
    if (req.user.role === "teacher") filter.$or.push({ author: req.user._id });
  }
  if (isFamily(req)) {
    const students = await myStudents(req);
    const stageIds = students.map((s) => s.stage).filter(Boolean);
    const classroomIds = students.map((s) => s.classroom).filter(Boolean);
    filter.$and = [
      { $or: [{ stage: null }, { stage: { $in: stageIds } }] },
      { $or: [{ classroom: null }, { classroom: { $in: classroomIds } }] },
    ];
  }
  return filter;
}
// Scope: records about a student (family sees only their own children/self).
async function studentScope(req, field = "student") {
  if (!isFamily(req)) return {};
  const students = await myStudents(req);
  return { [field]: { $in: students.map((s) => s._id) } };
}

const POP = {
  subject: ["subject", "name nameAr nameEn code"],
  stage: ["stage", "name code"],
  classroom: ["classroom", "name section academicYear"],
  student: ["student", "firstName lastName admissionNumber classroom stage"],
  author: ["author", "name role"],
  book: ["book", "title authorName"],
  homework: ["homework", "title dueAt"],
  exam: ["exam", "title"],
  item: ["item", "name unit"],
  game: ["game", "title"],
  employee: ["employee", "name employeeId role"],
  parent: ["parent", "name role"],
  organizer: ["organizer", "name role"],
  requestedBy: ["requestedBy", "name role"],
  submittedBy: ["submittedBy", "name role"],
  takenBy: ["takenBy", "name role"],
  awardedBy: ["awardedBy", "name role"],
  questions: ["questions", "text options points subject stage"],
};

// fields: name -> type (s=string, n=number, d=date, b=bool, o=objectId,
// url=http/https link, as=array of strings, ao=array of objectIds)
const RESOURCES = {
  homework: {
    model: F.schoolHomeworkModel, entity: "SchoolHomework",
    fields: { title: "s", description: "s", subject: "o", stage: "o", classroom: "o", dueAt: "d", isPublished: "b" },
    createRoles: TEACHERS, ownerField: "author", scope: targetedScope,
    populate: ["subject", "stage", "classroom", "author"],
    notify: (doc, req) => doc.isPublished && notifySchool({ type: "general", titleAr: `واجب جديد: ${doc.title}`, titleEn: `New homework: ${doc.title}`, audience: ["all"], createdBy: req.user._id }),
  },
  "homework-submissions": {
    model: F.schoolHomeworkSubmissionModel, entity: "SchoolHomeworkSubmission",
    fields: { homework: "o", student: "o", answerText: "s", answerUrl: "url", grade: "n", maxGrade: "n", feedback: "s", status: "s" },
    createRoles: [...STAFF, "parent", "student"], ownerField: "submittedBy",
    editRoles: TEACHERS, // grading/feedback by teachers/leaders
    scope: async (req) => (isFamily(req) ? { $or: [{ submittedBy: req.user._id }, await studentScope(req)] } : {}),
    populate: ["homework", "student", "submittedBy"],
    beforeCreate: async (req, data) => {
      if (!validId(data.homework)) throw bad("Choose the homework first.");
      if (data.grade !== undefined && !TEACHERS.includes(req.user.role)) delete data.grade;
      if (data.feedback !== undefined && !TEACHERS.includes(req.user.role)) delete data.feedback;
      if (data.status !== undefined && !TEACHERS.includes(req.user.role)) delete data.status;
    },
  },
  books: {
    model: F.schoolBookModel, entity: "SchoolBook",
    fields: { title: "s", authorName: "s", category: "s", isbn: "s", copiesTotal: "n", copiesAvailable: "n", shelf: "s", coverImageUrl: "url", description: "s" },
    createRoles: [...TEACHERS, "receptionist"], editRoles: [...TEACHERS, "receptionist"],
    scope: async () => ({}), populate: [],
    beforeCreate: async (req, data) => { if (data.copiesAvailable === undefined) data.copiesAvailable = data.copiesTotal ?? 1; },
  },
  "book-loans": {
    model: F.schoolBookLoanModel, entity: "SchoolBookLoan",
    fields: { book: "o", student: "o", borrowerName: "s", borrowedAt: "d", dueAt: "d", returnedAt: "d", status: "s" },
    createRoles: [...TEACHERS, "receptionist", "supervisor"], editRoles: [...TEACHERS, "receptionist", "supervisor"],
    scope: (req) => studentScope(req), populate: ["book", "student"],
    beforeCreate: async (req, data) => {
      if (!validId(data.book)) throw bad("Choose the book first.");
      const book = await F.schoolBookModel.findById(data.book);
      if (!book) throw bad("Book not found.");
      if ((book.copiesAvailable ?? 0) < 1) throw bad("No copies available for this book.");
      book.copiesAvailable -= 1; await book.save();
      data.handledBy = req.user._id;
    },
    beforeUpdate: async (req, doc, data) => {
      if (data.status === "returned" && doc.status !== "returned") {
        data.returnedAt = data.returnedAt || new Date();
        await F.schoolBookModel.updateOne({ _id: doc.book }, { $inc: { copiesAvailable: 1 } });
      }
    },
  },
  "parent-requests": {
    model: F.schoolParentRequestModel, entity: "SchoolParentRequest",
    fields: { title: "s", category: "s", details: "s", student: "o", status: "s", reply: "s" },
    createRoles: [...STAFF, "parent"], ownerField: "parent",
    scope: async (req) => (req.user.role === "parent" ? { parent: req.user._id } : {}),
    populate: ["student", "parent"],
    beforeCreate: async (req, data) => {
      if (req.user.role === "parent") { delete data.status; delete data.reply; }
      if (data.student && req.user.role === "parent") {
        const students = await myStudents(req);
        if (!students.some((s) => String(s._id) === String(data.student))) throw bad("You can only send a request about your own children.");
      }
    },
    beforeUpdate: async (req, doc, data) => {
      if (req.user.role === "parent") {
        if (String(doc.parent) !== String(req.user._id)) throw bad("You can only change your own requests.");
        delete data.status; delete data.reply;
      } else if (data.reply !== undefined || data.status !== undefined) {
        data.repliedBy = req.user._id;
      }
    },
    editRoles: [...STAFF, "parent"],
  },
  certificates: {
    model: F.schoolCertificateModel, entity: "SchoolCertificate",
    fields: { student: "o", recipientName: "s", type: "s", title: "s", reason: "s", issuedAt: "d" },
    createRoles: TEACHERS, editRoles: TEACHERS,
    scope: (req) => studentScope(req), populate: ["student"],
    beforeCreate: async (req, data) => {
      data.issuedBy = req.user._id;
      data.serialNumber = `CERT-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;
      if (!data.recipientName && validId(data.student)) {
        const student = await schoolStudentModel.findById(data.student).select("firstName lastName");
        if (student) data.recipientName = `${student.firstName} ${student.lastName}`.trim();
      }
    },
  },
  questions: {
    model: F.schoolQuestionModel, entity: "SchoolQuestion",
    fields: { text: "s", options: "as", correctIndex: "n", subject: "o", stage: "o", points: "n" },
    createRoles: TEACHERS, ownerField: "author",
    scope: async (req) => {
      if (!TEACHERS.includes(req.user.role)) { const e = new Error("The question bank is for teachers and school leaders."); e.statusCode = 403; throw e; }
      return LEADER_ROLES.includes(req.user.role) ? {} : { author: req.user._id };
    },
    populate: ["subject", "stage", "author"],
    beforeCreate: async (req, data) => {
      data.options = (data.options || []).map((o) => String(o).trim()).filter(Boolean);
      if (data.options.length < 2) throw bad("A question needs at least two options.");
      if (data.correctIndex === undefined || data.correctIndex < 0 || data.correctIndex >= data.options.length) throw bad("Choose the correct option.");
    },
  },
  "online-exams": {
    model: F.schoolOnlineExamModel, entity: "SchoolOnlineExam",
    fields: { title: "s", description: "s", subject: "o", stage: "o", classroom: "o", questions: "ao", durationMinutes: "n", startsAt: "d", endsAt: "d", isPublished: "b" },
    createRoles: TEACHERS, ownerField: "author", scope: targetedScope,
    populate: ["subject", "stage", "classroom", "author", "questions"],
    // Never send correct answers to non-creators.
    transform: (req, docs) => {
      if (TEACHERS.includes(req.user.role)) return docs;
      return docs.map((doc) => {
        const obj = doc.toObject ? doc.toObject() : doc;
        obj.questions = (obj.questions || []).map((q) => ({ _id: q._id, text: q.text, options: q.options, points: q.points }));
        return obj;
      });
    },
    notify: (doc, req) => doc.isPublished && notifySchool({ type: "general", titleAr: `امتحان أونلاين جديد: ${doc.title}`, titleEn: `New online exam: ${doc.title}`, audience: ["all"], createdBy: req.user._id }),
  },
  "exam-attempts": {
    model: F.schoolExamAttemptModel, entity: "SchoolExamAttempt",
    fields: {},
    createRoles: [], editRoles: LEADER_ROLES,
    scope: async (req) => (isFamily(req) ? { $or: [{ takenBy: req.user._id }, await studentScope(req)] } : {}),
    populate: ["exam", "student", "takenBy"],
  },
  payroll: {
    model: F.schoolPayrollModel, entity: "SchoolPayroll",
    fields: { employee: "o", employeeName: "s", month: "s", basicSalary: "n", allowances: "n", deductions: "n", currency: "s", status: "s", paidAt: "d", notes: "s" },
    createRoles: FINANCE, editRoles: FINANCE,
    scope: async (req) => {
      if (!FINANCE.includes(req.user.role)) { const e = new Error("Payroll is for school leaders and accounting."); e.statusCode = 403; throw e; }
      return {};
    },
    populate: ["employee"],
    beforeCreate: async (req, data) => { data.createdBy = req.user._id; computePayroll(data); },
    beforeUpdate: async (req, doc, data) => { computePayroll({ ...doc.toObject(), ...data }, data); if (data.status === "paid" && !data.paidAt) data.paidAt = new Date(); },
  },
  "inventory-items": {
    model: F.schoolInventoryItemModel, entity: "SchoolInventoryItem",
    fields: { name: "s", category: "s", unit: "s", quantity: "n", minQuantity: "n", location: "s", notes: "s" },
    createRoles: [...LEADER_ROLES, "supervisor", "accountant", "accounting_manager", "receptionist"],
    editRoles: [...LEADER_ROLES, "supervisor", "accountant", "accounting_manager", "receptionist"],
    scope: async (req) => {
      if (isFamily(req)) { const e = new Error("Inventory is for school staff."); e.statusCode = 403; throw e; }
      return {};
    },
    populate: [],
  },
  "inventory-movements": {
    model: F.schoolInventoryMovementModel, entity: "SchoolInventoryMovement",
    fields: { item: "o", kind: "s", quantity: "n", reason: "s" },
    createRoles: [...LEADER_ROLES, "supervisor", "accountant", "accounting_manager", "receptionist"],
    editRoles: LEADER_ROLES,
    scope: async (req) => {
      if (isFamily(req)) { const e = new Error("Inventory is for school staff."); e.statusCode = 403; throw e; }
      return {};
    },
    populate: ["item"],
    beforeCreate: async (req, data) => {
      if (!validId(data.item)) throw bad("Choose the item first.");
      const qty = Math.abs(Number(data.quantity) || 0);
      if (!qty) throw bad("Enter a quantity.");
      data.quantity = qty;
      const item = await F.schoolInventoryItemModel.findById(data.item);
      if (!item) throw bad("Item not found.");
      const delta = data.kind === "out" ? -qty : qty;
      if (item.quantity + delta < 0) throw bad("Not enough stock for this movement.");
      item.quantity += delta; await item.save();
      data.handledBy = req.user._id;
    },
  },
  "maintenance-requests": {
    model: F.schoolMaintenanceRequestModel, entity: "SchoolMaintenanceRequest",
    fields: { title: "s", location: "s", category: "s", priority: "s", details: "s", status: "s", assignedTo: "o", resolution: "s" },
    createRoles: [...STAFF, "parent", "student"], ownerField: "requestedBy",
    editRoles: [...STAFF, "parent", "student"],
    scope: async (req) => (isFamily(req) ? { requestedBy: req.user._id } : {}),
    populate: ["requestedBy"],
    beforeCreate: async (req, data) => { if (isFamily(req)) { delete data.status; delete data.assignedTo; delete data.resolution; } },
    beforeUpdate: async (req, doc, data) => {
      if (isFamily(req)) {
        if (String(doc.requestedBy) !== String(req.user._id)) throw bad("You can only change your own requests.");
        delete data.assignedTo; delete data.resolution;
        if (data.status && data.status !== "cancelled") delete data.status;
      }
    },
  },
  "behavior-points": {
    model: F.schoolBehaviorPointModel, entity: "SchoolBehaviorPoint",
    fields: { student: "o", points: "n", reason: "s", category: "s" },
    createRoles: [...TEACHERS, "supervisor"], editRoles: [...TEACHERS, "supervisor"],
    scope: (req) => studentScope(req), populate: ["student", "awardedBy"],
    beforeCreate: async (req, data) => {
      if (!validId(data.student)) throw bad("Choose the student first.");
      data.awardedBy = req.user._id;
      const pts = Math.abs(Number(data.points) || 0);
      if (!pts) throw bad("Enter the points.");
      data.points = data.category === "negative" ? -pts : pts;
    },
  },
  meetings: {
    model: F.schoolMeetingModel, entity: "SchoolMeeting",
    fields: { title: "s", details: "s", startsAt: "d", durationMinutes: "n", location: "s", meetingUrl: "url", student: "o", parent: "o", status: "s", notes: "s" },
    createRoles: [...STAFF, "parent"], ownerField: "organizer",
    editRoles: [...STAFF, "parent"],
    scope: async (req) => {
      if (LEADER_ROLES.includes(req.user.role)) return {};
      if (req.user.role === "parent") return { $or: [{ parent: req.user._id }, { organizer: req.user._id }] };
      if (req.user.role === "student") return studentScope(req);
      return { $or: [{ organizer: req.user._id }, { parent: req.user._id }] };
    },
    populate: ["student", "parent", "organizer"],
    beforeCreate: async (req, data) => { if (req.user.role === "parent") data.parent = req.user._id; },
    beforeUpdate: async (req, doc, data) => {
      if (!LEADER_ROLES.includes(req.user.role) && String(doc.organizer) !== String(req.user._id) && String(doc.parent || "") !== String(req.user._id)) {
        throw bad("You can only change your own meetings.");
      }
    },
  },
  games: {
    model: F.schoolGameModel, entity: "SchoolGame",
    fields: { title: "s", description: "s", gameUrl: "url", subject: "o", stage: "o", pointsReward: "n", isPublished: "b" },
    createRoles: TEACHERS, ownerField: "author",
    scope: async (req) => {
      const filter = {};
      if (!LEADER_ROLES.includes(req.user.role)) {
        filter.$or = [{ isPublished: true }];
        if (req.user.role === "teacher") filter.$or.push({ author: req.user._id });
      }
      if (isFamily(req)) {
        const students = await myStudents(req);
        const stageIds = students.map((s) => s.stage).filter(Boolean);
        filter.$and = [{ $or: [{ stage: null }, { stage: { $in: stageIds } }] }];
      }
      return filter;
    },
    populate: ["subject", "stage", "author"],
  },
  "game-scores": {
    model: F.schoolGameScoreModel, entity: "SchoolGameScore",
    fields: { game: "o", student: "o", points: "n", note: "s" },
    createRoles: [...TEACHERS, "supervisor"], editRoles: [...TEACHERS, "supervisor"],
    scope: (req) => studentScope(req), populate: ["game", "student", "awardedBy"],
    beforeCreate: async (req, data) => {
      if (!validId(data.student)) throw bad("Choose the student first.");
      data.awardedBy = req.user._id;
      if ((data.points === undefined || data.points === null) && validId(data.game)) {
        const game = await F.schoolGameModel.findById(data.game).select("pointsReward");
        data.points = game?.pointsReward ?? 0;
      }
    },
  },
};

function computePayroll(source, target = source) {
  const basic = Number(source.basicSalary) || 0;
  const allowances = Number(source.allowances) || 0;
  const deductions = Number(source.deductions) || 0;
  target.netSalary = Math.round((basic + allowances - deductions) * 100) / 100;
}

function cleanData(resource, body = {}) {
  const data = {};
  for (const [name, type] of Object.entries(resource.fields)) {
    if (body[name] === undefined) continue;
    const value = body[name];
    if (type === "s") data[name] = String(value ?? "").trim();
    else if (type === "n") { if (value === "" || value === null) continue; const n = Number(value); if (Number.isNaN(n)) throw bad(`Invalid number for ${name}.`); data[name] = n; }
    else if (type === "b") data[name] = value !== false;
    else if (type === "d") { if (!value) { data[name] = null; } else { const d = new Date(value); if (Number.isNaN(d.getTime())) throw bad(`Invalid date for ${name}.`); data[name] = d; } }
    else if (type === "o") { if (!value) data[name] = null; else if (!validId(value)) throw bad(`Invalid ${name}.`); else data[name] = value; }
    else if (type === "url") {
      const url = String(value ?? "").trim();
      if (url) {
        let parsed; try { parsed = new URL(url); } catch { throw bad("Enter a valid link starting with https://"); }
        if (parsed.protocol !== "https:" && parsed.protocol !== "http:") throw bad("Enter a valid link starting with https://");
      }
      data[name] = url;
    }
    else if (type === "as") data[name] = Array.isArray(value) ? value.map((v) => String(v)) : [];
    else if (type === "ao") {
      if (!Array.isArray(value)) throw bad(`Invalid ${name}.`);
      data[name] = value.filter((v) => validId(v));
    }
  }
  return data;
}

function getResource(req, res) {
  const resource = RESOURCES[req.params.resource];
  if (!resource) { res.status(404).json({ message: "Unknown section." }); return null; }
  return resource;
}
const populateAll = (query, resource) => (resource.populate || []).reduce((q, key) => q.populate(POP[key][0], POP[key][1]), query);

export const listResource = async (req, res) => {
  const resource = getResource(req, res); if (!resource) return undefined;
  try {
    const filter = await resource.scope(req);
    let docs = await populateAll(resource.model.find(filter).sort({ createdAt: -1 }).limit(500), resource);
    if (resource.transform) docs = resource.transform(req, docs);
    return res.json({ items: docs, canCreate: resource.createRoles.includes(req.user.role) });
  } catch (error) { return fail(res, error, "Unable to load this section."); }
};

export const createResource = async (req, res) => {
  const resource = getResource(req, res); if (!resource) return undefined;
  try {
    if (!resource.createRoles.includes(req.user.role)) return res.status(403).json({ message: "You cannot add here." });
    const data = cleanData(resource, req.body);
    if (resource.ownerField) data[resource.ownerField] = req.user._id;
    if (resource.beforeCreate) await resource.beforeCreate(req, data);
    const doc = await resource.model.create(data);
    await logAudit(req, "create", resource.entity, doc._id, data);
    if (resource.notify) await resource.notify(doc, req);
    await populateAll(doc, resource);
    const item = resource.transform ? resource.transform(req, [doc])[0] : doc;
    return res.status(201).json({ message: "Saved.", item });
  } catch (error) { return fail(res, error, "Unable to save."); }
};

async function loadEditable(req, res, resource) {
  if (!validId(req.params.id)) { res.status(404).json({ message: "Not found." }); return null; }
  const doc = await resource.model.findById(req.params.id);
  if (!doc) { res.status(404).json({ message: "Not found." }); return null; }
  const isLeader = LEADER_ROLES.includes(req.user.role);
  if (resource.editRoles) {
    if (!resource.editRoles.includes(req.user.role)) { res.status(403).json({ message: "You cannot change this." }); return null; }
  } else if (resource.ownerField) {
    if (!isLeader && String(doc[resource.ownerField]) !== String(req.user._id)) { res.status(403).json({ message: "You can only change your own records." }); return null; }
  } else if (!isLeader) {
    res.status(403).json({ message: "You cannot change this." }); return null;
  }
  return doc;
}

export const updateResource = async (req, res) => {
  const resource = getResource(req, res); if (!resource) return undefined;
  try {
    const doc = await loadEditable(req, res, resource); if (!doc) return undefined;
    const data = cleanData(resource, req.body);
    if (resource.beforeUpdate) await resource.beforeUpdate(req, doc, data);
    Object.assign(doc, data);
    await doc.save();
    await logAudit(req, "update", resource.entity, doc._id, data);
    await populateAll(doc, resource);
    const item = resource.transform ? resource.transform(req, [doc])[0] : doc;
    return res.json({ message: "Updated.", item });
  } catch (error) { return fail(res, error, "Unable to update."); }
};

export const deleteResource = async (req, res) => {
  const resource = getResource(req, res); if (!resource) return undefined;
  try {
    const doc = await loadEditable(req, res, resource); if (!doc) return undefined;
    await doc.deleteOne();
    await logAudit(req, "delete", resource.entity, doc._id, {});
    return res.json({ message: "Deleted." });
  } catch (error) { return fail(res, error, "Unable to delete."); }
};

// Options for the add forms (stages/classes/subjects/students/staff).
export const featureOptions = async (req, res) => {
  try {
    const [stages, classes, subjects] = await Promise.all([
      schoolStageModel.find().select("name code").sort({ order: 1 }),
      schoolClassModel.find({ active: true }).select("name section academicYear stage").sort({ name: 1, section: 1 }),
      schoolSubjectModel.find({ active: true }).select("name nameAr nameEn code").sort({ name: 1 }),
    ]);
    let students = [];
    let staff = [];
    if (isFamily(req)) {
      students = await myStudents(req);
    } else if (STAFF.includes(req.user.role)) {
      students = await schoolStudentModel.find({ status: { $ne: "graduated" } })
        .select("firstName lastName admissionNumber classroom stage").sort({ firstName: 1 }).limit(1000);
      staff = await userModel.find({ role: { $nin: ["parent", "student"] } }).select("name employeeId role").sort({ name: 1 }).limit(500);
    }
    return res.json({ stages, classes, subjects, students, staff });
  } catch (error) { return fail(res, error, "Unable to load options."); }
};

// Take an online exam: answers are option indexes, graded on the server.
export const submitExamAttempt = async (req, res) => {
  try {
    if (!validId(req.params.id)) return res.status(404).json({ message: "Exam not found." });
    const exam = await F.schoolOnlineExamModel.findById(req.params.id).populate("questions");
    if (!exam) return res.status(404).json({ message: "Exam not found." });
    if (!exam.isPublished && !TEACHERS.includes(req.user.role)) return res.status(403).json({ message: "This exam is not published." });
    const now = new Date();
    if (exam.startsAt && now < exam.startsAt) return res.status(400).json({ message: "This exam has not started yet." });
    if (exam.endsAt && now > exam.endsAt) return res.status(400).json({ message: "This exam has ended." });
    const answers = Array.isArray(req.body?.answers) ? req.body.answers.map((a) => (a === null || a === undefined ? -1 : Number(a))) : [];
    let score = 0; let maxScore = 0;
    exam.questions.forEach((question, index) => {
      const points = Number(question.points) || 1;
      maxScore += points;
      if (answers[index] === question.correctIndex) score += points;
    });
    let studentId = validId(req.body?.student) ? req.body.student : null;
    if (req.user.role === "student") studentId = req.user.studentId || studentId;
    if (req.user.role === "parent" && studentId) {
      const students = await myStudents(req);
      if (!students.some((s) => String(s._id) === String(studentId))) return res.status(403).json({ message: "You can only submit for your own children." });
    }
    const attempt = await F.schoolExamAttemptModel.create({
      exam: exam._id, student: studentId, takenBy: req.user._id, answers,
      score, maxScore, percentage: maxScore ? Math.round((score / maxScore) * 1000) / 10 : 0,
    });
    await logAudit(req, "create", "SchoolExamAttempt", attempt._id, { score, maxScore });
    return res.status(201).json({ message: "Exam submitted.", attempt });
  } catch (error) { return fail(res, error, "Unable to submit the exam."); }
};

// Points totals (behavior + games) per student, for leaderboards.
export const pointsTotals = async (req, res) => {
  try {
    const scope = await studentScope(req);
    const [behavior, games] = await Promise.all([
      F.schoolBehaviorPointModel.aggregate([
        ...(scope.student ? [{ $match: scope }] : []),
        { $group: { _id: "$student", total: { $sum: "$points" } } },
      ]),
      F.schoolGameScoreModel.aggregate([
        ...(scope.student ? [{ $match: scope }] : []),
        { $group: { _id: "$student", total: { $sum: "$points" } } },
      ]),
    ]);
    const totals = new Map();
    for (const row of behavior) totals.set(String(row._id), { student: row._id, behavior: row.total, games: 0 });
    for (const row of games) {
      const entry = totals.get(String(row._id)) || { student: row._id, behavior: 0, games: 0 };
      entry.games = row.total; totals.set(String(row._id), entry);
    }
    const students = await schoolStudentModel.find({ _id: { $in: [...totals.keys()] } }).select("firstName lastName admissionNumber classroom");
    const byId = new Map(students.map((s) => [String(s._id), s]));
    const rows = [...totals.values()].map((row) => ({
      ...row, total: row.behavior + row.games,
      studentName: byId.get(String(row.student)) ? `${byId.get(String(row.student)).firstName} ${byId.get(String(row.student)).lastName}` : "",
      admissionNumber: byId.get(String(row.student))?.admissionNumber || "",
    })).sort((a, b) => b.total - a.total);
    return res.json({ totals: rows });
  } catch (error) { return fail(res, error, "Unable to load points."); }
};

// Reports: one summary for leaders/accounting/supervisors/teachers.
export const reportsSummary = async (req, res) => {
  try {
    if (![...LEADER_ROLES, "accountant", "accounting_manager", "supervisor", "teacher"].includes(req.user.role)) {
      return res.status(403).json({ message: "Reports are for school staff." });
    }
    const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);
    const [
      students, staff, courses, homework, books, loansOut, parentRequestsNew,
      certificates, questions, onlineExams, attempts, payrollThisMonth,
      inventoryItems, lowStock, maintenanceOpen, meetingsUpcoming,
      attendanceToday, marksAgg, financeAgg, invoicesAgg,
    ] = await Promise.all([
      schoolStudentModel.countDocuments({ status: { $ne: "graduated" } }),
      userModel.countDocuments({ role: { $nin: ["parent", "student"] } }),
      schoolCourseModel.countDocuments({ isPublished: true }),
      F.schoolHomeworkModel.countDocuments({ isPublished: true }),
      F.schoolBookModel.countDocuments({}),
      F.schoolBookLoanModel.countDocuments({ status: "borrowed" }),
      F.schoolParentRequestModel.countDocuments({ status: "new" }),
      F.schoolCertificateModel.countDocuments({}),
      F.schoolQuestionModel.countDocuments({}),
      F.schoolOnlineExamModel.countDocuments({ isPublished: true }),
      F.schoolExamAttemptModel.countDocuments({}),
      F.schoolPayrollModel.aggregate([
        { $match: { month: new Date().toISOString().slice(0, 7) } },
        { $group: { _id: null, totalNet: { $sum: "$netSalary" }, count: { $sum: 1 } } },
      ]),
      F.schoolInventoryItemModel.countDocuments({}),
      F.schoolInventoryItemModel.countDocuments({ $expr: { $lte: ["$quantity", "$minQuantity"] } }),
      F.schoolMaintenanceRequestModel.countDocuments({ status: { $in: ["new", "in_progress"] } }),
      F.schoolMeetingModel.countDocuments({ status: "scheduled", startsAt: { $gte: startOfToday } }),
      studentAttendanceModel.aggregate([
        { $match: { date: startOfToday.toISOString().slice(0, 10) } },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      schoolMarkModel.aggregate([{ $group: { _id: null, average: { $avg: "$percentage" }, count: { $sum: 1 } } }]).catch(() => []),
      schoolFinanceTransactionModel.aggregate([
        { $match: { status: "posted" } },
        { $group: { _id: "$kind", total: { $sum: "$amount" } } },
      ]),
      schoolInvoiceModel.aggregate([
        { $match: { status: { $in: ["unpaid", "part_paid"] } } },
        { $group: { _id: null, total: { $sum: "$amount" }, paid: { $sum: "$paidAmount" }, count: { $sum: 1 } } },
      ]),
    ]);
    const attendance = Object.fromEntries(attendanceToday.map((r) => [r._id, r.count]));
    const finance = Object.fromEntries(financeAgg.map((r) => [r._id, r.total]));
    return res.json({
      generatedAt: new Date(),
      counts: { students, staff, courses, homework, books, loansOut, parentRequestsNew, certificates, questions, onlineExams, attempts, inventoryItems, lowStock, maintenanceOpen, meetingsUpcoming },
      attendanceToday: attendance,
      marks: { averagePercentage: marksAgg[0]?.average ? Math.round(marksAgg[0].average * 10) / 10 : null, count: marksAgg[0]?.count || 0 },
      finance: { income: finance.income || 0, expenses: finance.expense || 0, balance: (finance.income || 0) - (finance.expense || 0) },
      invoices: { outstanding: invoicesAgg[0] ? Math.round((invoicesAgg[0].total - invoicesAgg[0].paid) * 100) / 100 : 0, count: invoicesAgg[0]?.count || 0 },
      payrollThisMonth: { totalNet: payrollThisMonth[0]?.totalNet || 0, count: payrollThisMonth[0]?.count || 0 },
    });
  } catch (error) { return fail(res, error, "Unable to build the report."); }
};

// Backup export: leaders download a JSON snapshot of the school data
// (passwords and secrets are never included).
export const backupExport = async (req, res) => {
  try {
    if (!LEADER_ROLES.includes(req.user.role)) return res.status(403).json({ message: "Backup export is for school leaders." });
    const collections = {
      students: schoolStudentModel, stages: schoolStageModel, classes: schoolClassModel,
      subjects: schoolSubjectModel, guardians: schoolGuardianModel, courses: schoolCourseModel,
      homework: F.schoolHomeworkModel, homeworkSubmissions: F.schoolHomeworkSubmissionModel,
      books: F.schoolBookModel, bookLoans: F.schoolBookLoanModel,
      parentRequests: F.schoolParentRequestModel, certificates: F.schoolCertificateModel,
      questions: F.schoolQuestionModel, onlineExams: F.schoolOnlineExamModel,
      examAttempts: F.schoolExamAttemptModel, payroll: F.schoolPayrollModel,
      inventoryItems: F.schoolInventoryItemModel, inventoryMovements: F.schoolInventoryMovementModel,
      maintenanceRequests: F.schoolMaintenanceRequestModel, behaviorPoints: F.schoolBehaviorPointModel,
      meetings: F.schoolMeetingModel, games: F.schoolGameModel, gameScores: F.schoolGameScoreModel,
      invoices: schoolInvoiceModel, financeTransactions: schoolFinanceTransactionModel,
    };
    const data = {};
    for (const [name, model] of Object.entries(collections)) {
      data[name] = await model.find({}).limit(5000).lean();
    }
    const staff = await userModel.find({}).select("-password -securityAnswerHash").limit(2000).lean();
    await logAudit(req, "export", "Backup", null, { collections: Object.keys(data) });
    return res.json({ exportedAt: new Date(), school: "Al Rawda School", users: staff, data });
  } catch (error) { return fail(res, error, "Unable to export the backup."); }
};
