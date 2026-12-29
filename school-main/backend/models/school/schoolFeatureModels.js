import mongoose from "mongoose";

// Models for the extra free features: homework, library, parent requests,
// certificates, online exams + question bank, payroll, inventory,
// maintenance requests, behavior points, meetings, games + points.
// Kept in one file with small schemas; all links are http/https only
// (validated in the controller), all text is rendered as plain text.

const oid = (ref) => ({ type: mongoose.Schema.Types.ObjectId, ref, default: null });
const str = (def = "") => ({ type: String, trim: true, default: def });
const num = (def = 0) => ({ type: Number, default: def });

function define(name, fields) {
  const schema = new mongoose.Schema(fields, { timestamps: true });
  return mongoose.models[name] || mongoose.model(name, schema);
}

// --- Homework: teacher assigns, student/parent submits, teacher grades ---
export const schoolHomeworkModel = define("SchoolHomework", {
  title: { type: String, required: true, trim: true },
  description: str(),
  subject: oid("SchoolSubject"),
  stage: oid("SchoolStage"),
  classroom: oid("SchoolClass"),
  dueAt: { type: Date, default: null },
  author: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  isPublished: { type: Boolean, default: true },
});

export const schoolHomeworkSubmissionModel = define("SchoolHomeworkSubmission", {
  homework: { type: mongoose.Schema.Types.ObjectId, ref: "SchoolHomework", required: true, index: true },
  student: oid("SchoolStudent"),
  submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  answerText: str(),
  answerUrl: str(),
  grade: { type: Number, default: null },
  maxGrade: num(10),
  feedback: str(),
  status: { type: String, enum: ["submitted", "graded"], default: "submitted" },
});

// --- Library: book catalog + borrow/return ---
export const schoolBookModel = define("SchoolBook", {
  title: { type: String, required: true, trim: true },
  authorName: str(),
  category: str(),
  isbn: str(),
  copiesTotal: num(1),
  copiesAvailable: num(1),
  shelf: str(),
  coverImageUrl: str(),
  description: str(),
});

export const schoolBookLoanModel = define("SchoolBookLoan", {
  book: { type: mongoose.Schema.Types.ObjectId, ref: "SchoolBook", required: true, index: true },
  student: oid("SchoolStudent"),
  borrowerName: str(),
  borrowedAt: { type: Date, default: Date.now },
  dueAt: { type: Date, default: null },
  returnedAt: { type: Date, default: null },
  status: { type: String, enum: ["borrowed", "returned", "overdue"], default: "borrowed" },
  handledBy: oid("User"),
});

// --- Parent requests: parent asks, staff answers ---
export const schoolParentRequestModel = define("SchoolParentRequest", {
  title: { type: String, required: true, trim: true },
  category: { type: String, enum: ["leave", "meeting", "document", "complaint", "suggestion", "other"], default: "other" },
  details: str(),
  student: oid("SchoolStudent"),
  parent: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  status: { type: String, enum: ["new", "in_progress", "done", "rejected"], default: "new" },
  reply: str(),
  repliedBy: oid("User"),
});

// --- Certificates: appreciation / completion / participation, printable ---
export const schoolCertificateModel = define("SchoolCertificate", {
  student: oid("SchoolStudent"),
  recipientName: { type: String, required: true, trim: true },
  type: { type: String, enum: ["appreciation", "excellence", "completion", "participation", "behavior"], default: "appreciation" },
  title: str(),
  reason: str(),
  issuedAt: { type: Date, default: Date.now },
  serialNumber: { type: String, trim: true, default: "", index: true },
  issuedBy: oid("User"),
});

// --- Question bank + online exams (MCQ, auto-graded) ---
export const schoolQuestionModel = define("SchoolQuestion", {
  text: { type: String, required: true, trim: true },
  options: { type: [String], default: [] },
  correctIndex: num(0),
  subject: oid("SchoolSubject"),
  stage: oid("SchoolStage"),
  points: num(1),
  author: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
});

export const schoolOnlineExamModel = define("SchoolOnlineExam", {
  title: { type: String, required: true, trim: true },
  description: str(),
  subject: oid("SchoolSubject"),
  stage: oid("SchoolStage"),
  classroom: oid("SchoolClass"),
  questions: [{ type: mongoose.Schema.Types.ObjectId, ref: "SchoolQuestion" }],
  durationMinutes: num(30),
  startsAt: { type: Date, default: null },
  endsAt: { type: Date, default: null },
  author: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  isPublished: { type: Boolean, default: true },
});

export const schoolExamAttemptModel = define("SchoolExamAttempt", {
  exam: { type: mongoose.Schema.Types.ObjectId, ref: "SchoolOnlineExam", required: true, index: true },
  student: oid("SchoolStudent"),
  takenBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  answers: { type: [Number], default: [] },
  score: num(0),
  maxScore: num(0),
  percentage: num(0),
});

// --- Payroll: monthly salary slip per employee ---
export const schoolPayrollModel = define("SchoolPayroll", {
  employee: oid("User"),
  employeeName: { type: String, required: true, trim: true },
  month: { type: String, required: true, trim: true }, // YYYY-MM
  basicSalary: num(0),
  allowances: num(0),
  deductions: num(0),
  netSalary: num(0),
  currency: str("AED"),
  status: { type: String, enum: ["draft", "approved", "paid"], default: "draft" },
  paidAt: { type: Date, default: null },
  notes: str(),
  createdBy: oid("User"),
});

// --- Inventory: stock items + in/out movements ---
export const schoolInventoryItemModel = define("SchoolInventoryItem", {
  name: { type: String, required: true, trim: true },
  category: str(),
  unit: str("piece"),
  quantity: num(0),
  minQuantity: num(0),
  location: str(),
  notes: str(),
});

export const schoolInventoryMovementModel = define("SchoolInventoryMovement", {
  item: { type: mongoose.Schema.Types.ObjectId, ref: "SchoolInventoryItem", required: true, index: true },
  kind: { type: String, enum: ["in", "out"], default: "in" },
  quantity: num(1),
  reason: str(),
  handledBy: oid("User"),
});

// --- Maintenance requests ---
export const schoolMaintenanceRequestModel = define("SchoolMaintenanceRequest", {
  title: { type: String, required: true, trim: true },
  location: str(),
  category: { type: String, enum: ["plumbing", "electrical", "carpentry", "painting", "ac", "other"], default: "other" },
  priority: { type: String, enum: ["low", "normal", "high", "urgent"], default: "normal" },
  details: str(),
  status: { type: String, enum: ["new", "in_progress", "done", "cancelled"], default: "new" },
  requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  assignedTo: oid("User"),
  resolution: str(),
});

// --- Behavior points (+/-) with totals/leaderboard ---
export const schoolBehaviorPointModel = define("SchoolBehaviorPoint", {
  student: { type: mongoose.Schema.Types.ObjectId, ref: "SchoolStudent", required: true, index: true },
  points: num(1),
  reason: str(),
  category: { type: String, enum: ["positive", "negative"], default: "positive" },
  awardedBy: oid("User"),
});

// --- Meetings (parent-teacher etc.) ---
export const schoolMeetingModel = define("SchoolMeeting", {
  title: { type: String, required: true, trim: true },
  details: str(),
  startsAt: { type: Date, default: null },
  durationMinutes: num(30),
  location: str(),
  meetingUrl: str(),
  student: oid("SchoolStudent"),
  parent: oid("User"),
  organizer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  status: { type: String, enum: ["scheduled", "done", "cancelled"], default: "scheduled" },
  notes: str(),
});

// --- Educational games (free links) + game points ---
export const schoolGameModel = define("SchoolGame", {
  title: { type: String, required: true, trim: true },
  description: str(),
  gameUrl: str(),
  subject: oid("SchoolSubject"),
  stage: oid("SchoolStage"),
  pointsReward: num(5),
  author: oid("User"),
  isPublished: { type: Boolean, default: true },
});

export const schoolGameScoreModel = define("SchoolGameScore", {
  game: oid("SchoolGame"),
  student: { type: mongoose.Schema.Types.ObjectId, ref: "SchoolStudent", required: true, index: true },
  points: num(0),
  note: str(),
  awardedBy: oid("User"),
});
