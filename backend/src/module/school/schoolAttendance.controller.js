import mongoose from "mongoose";
import { schoolStudentModel } from "../../../models/school/schoolStudent.model.js";
import { schoolClassModel } from "../../../models/school/schoolClass.model.js";
import { studentAttendanceModel } from "../../../models/school/studentAttendance.model.js";
import { schoolGuardianModel } from "../../../models/school/schoolGuardian.model.js";
import { schoolAttendanceSettingsModel, SCHOOL_ATTENDANCE_METHODS } from "../../../models/school/schoolAttendanceSettings.model.js";

const isId = (id) => mongoose.Types.ObjectId.isValid(String(id || ""));
const dateKey = (value) => {
  const d = value ? new Date(value) : new Date();
  if (!Number.isFinite(d.getTime())) return null;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
async function getStudent(id) {
  if (isId(id)) return schoolStudentModel.findById(id);
  return schoolStudentModel.findOne({ admissionNumber: String(id || "").trim().toUpperCase() });
}
async function allowedMethod(method) {
  const settings = await schoolAttendanceSettingsModel.findById("global").lean();
  return (settings?.enabledMethods || SCHOOL_ATTENDANCE_METHODS).includes(method);
}

export const getStudentAttendanceSettings = async (_req, res) => {
  const settings = await schoolAttendanceSettingsModel.findById("global").lean();
  return res.json({ enabledMethods: settings?.enabledMethods || SCHOOL_ATTENDANCE_METHODS });
};
export const updateStudentAttendanceSettings = async (req, res) => {
  const enabledMethods = req.body?.enabledMethods;
  if (!Array.isArray(enabledMethods) || enabledMethods.length === 0 || enabledMethods.some((item) => !SCHOOL_ATTENDANCE_METHODS.includes(item))) {
    return res.status(400).json({ message: "Select at least one supported student attendance method." });
  }
  const settings = await schoolAttendanceSettingsModel.findByIdAndUpdate("global", { enabledMethods: [...new Set(enabledMethods)], updatedBy: req.user._id }, { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true });
  return res.json({ enabledMethods: settings.enabledMethods });
};

async function recordMovement(req, res, type) {
  try {
    const student = await getStudent(req.body?.studentId || req.body?.admissionNumber);
    if (!student || student.status !== "active") return res.status(404).json({ message: "Active student not found." });
    const at = req.body?.timestamp ? new Date(req.body.timestamp) : new Date();
    if (!Number.isFinite(at.getTime())) return res.status(400).json({ message: "Invalid timestamp." });
    const method = String(req.body?.method || (req.attendanceDevice ? req.body?.source : "MANUAL") || "MANUAL").toUpperCase();
    if (!SCHOOL_ATTENDANCE_METHODS.includes(method) || !(await allowedMethod(method))) return res.status(403).json({ message: "This student attendance method is disabled." });
    const date = dateKey(at);
    let record = await studentAttendanceModel.findOne({ student: student._id, date });
    if (!record) {
      if (type === "out") return res.status(409).json({ message: "Student has no check-in for this date." });
      record = new studentAttendanceModel({ student: student._id, classroom: student.classroom, date, status: req.body?.late ? "Late" : "Present" });
    }
    const last = record.movements.at(-1);
    if (last?.type === type) return res.status(409).json({ message: type === "in" ? "Student is already checked in." : "Student is already checked out.", record });
    if (type === "out" && last?.type !== "in") return res.status(409).json({ message: "Student must check in before checking out.", record });
    if (type === "in") record.checkIn ||= at;
    if (type === "in" && ["Absent", "Excused"].includes(record.status)) record.status = req.body?.late ? "Late" : "Present";
    else record.checkOut = at;
    record.movements.push({ type, timestamp: at, recordedBy: req.user?._id, method });
    if (req.body?.note) record.note = String(req.body.note).trim();
    await record.save();
    await record.populate("student", "admissionNumber firstName lastName");
    return res.status(200).json({ message: `Student check-${type} recorded.`, record });
  } catch (error) {
    return res.status(500).json({ message: "Unable to record student attendance.", error: error.message });
  }
}
export const studentCheckIn = (req, res) => recordMovement(req, res, "in");
export const studentCheckOut = (req, res) => recordMovement(req, res, "out");

export const studentDeviceWebhook = async (req, res) => {
  const raw = String(req.body?.eventType || req.body?.direction || "").trim().toLowerCase();
  let type = ["out", "checkout", "check-out", "exit", "leave"].includes(raw) ? "out"
    : ["in", "checkin", "check-in", "entry", "arrive"].includes(raw) ? "in" : "";
  if (!type) {
    const student = await getStudent(req.body?.studentId || req.body?.admissionNumber);
    if (!student) return res.status(404).json({ message: "Active student not found." });
    const date = dateKey(req.body?.timestamp);
    const current = await studentAttendanceModel.findOne({ student: student._id, date });
    type = current?.movements?.at(-1)?.type === "in" ? "out" : "in";
  }
  const incomingMethod = String(req.body?.method || req.body?.source || "").trim().toUpperCase();
  const methodAliases = { FINGERPRINT: "HAND_BIOMETRIC", HAND: "HAND_BIOMETRIC", FACE: "FACE_BIOMETRIC", BARCODE: "BARCODE_QR", CARD: "BARCODE_QR", QR: "BARCODE_QR" };
  if (methodAliases[incomingMethod]) req.body.method = methodAliases[incomingMethod];
  return recordMovement(req, res, type);
};

export const listStudentAttendance = async (req, res) => {
  try {
    const filter = {};
    if (req.query.date) filter.date = String(req.query.date);
    if (req.query.classroom && isId(req.query.classroom)) filter.classroom = req.query.classroom;
    if (req.query.student && isId(req.query.student)) filter.student = req.query.student;
    if (req.user.role === "teacher") {
      const assigned = await mongoose.model("TeachingAssignment").find({ teacher: req.user._id }).distinct("classroom");
      filter.classroom = { $in: assigned };
    }
    if (req.user.role === "supervisor") filter.classroom = { $in: await schoolClassModel.find({ supervisor: req.user._id }).distinct("_id") };
    if (req.user.role === "floor_supervisor") filter.classroom = { $in: await schoolClassModel.find({ floorSupervisor: req.user._id }).distinct("_id") };
    if (req.user.role === "parent") {
      const guardian = await schoolGuardianModel.findOne({ user: req.user._id });
      if (!guardian) return res.json({ records: [] });
      filter.student = { $in: guardian.students };
    }
    const records = await studentAttendanceModel.find(filter).populate("student", "admissionNumber firstName lastName").populate("classroom", "name section").sort({ date: -1, checkIn: -1 }).limit(2000);
    return res.json({ count: records.length, records });
  } catch (error) {
    return res.status(500).json({ message: "Unable to list student attendance.", error: error.message });
  }
};

export const markClassAttendance = async (req, res) => {
  try {
    const { classroom, date: rawDate, entries } = req.body || {};
    if (!isId(classroom) || !Array.isArray(entries) || !entries.length) return res.status(400).json({ message: "Class and attendance entries are required." });
    const classRecord = await schoolClassModel.findById(classroom);
    if (!classRecord) return res.status(404).json({ message: "Class not found." });
    if (req.user.role === "teacher" && !(await mongoose.model("TeachingAssignment").exists({ teacher: req.user._id, classroom }))) return res.status(403).json({ message: "You are not assigned to this class." });
    if (req.user.role === "supervisor" && String(classRecord.supervisor || "") !== String(req.user._id)) return res.status(403).json({ message: "This class is not assigned to you." });
    if (req.user.role === "floor_supervisor" && String(classRecord.floorSupervisor || "") !== String(req.user._id)) return res.status(403).json({ message: "This class is not assigned to you." });
    const date = dateKey(rawDate);
    if (!date) return res.status(400).json({ message: "Invalid attendance date." });
    const statuses = ["Present", "Absent", "Late", "Excused"];
    for (const entry of entries) {
      if (!isId(entry.student) || !statuses.includes(entry.status)) return res.status(400).json({ message: "Each entry needs a valid student and status." });
      const student = await schoolStudentModel.findOne({ _id: entry.student, classroom, status: "active" });
      if (!student) return res.status(400).json({ message: "All students must be active in the selected class." });
      const record = await studentAttendanceModel.findOneAndUpdate(
        { student: student._id, date },
        { $set: { classroom, status: entry.status, note: String(entry.note || "").trim() } },
        { new: true, upsert: true, runValidators: true }
      );
    }
    return res.json({ message: "Class attendance saved.", count: entries.length });
  } catch (error) {
    return res.status(500).json({ message: "Unable to save class attendance.", error: error.message });
  }
};

