import { useCallback, useEffect, useState } from "react";
import { Award, BarChart3, BookMarked, CalendarClock, ClipboardList, DatabaseBackup, Download, Gamepad2, HandCoins, Library, MessageSquareWarning, NotebookPen, Package, Pencil, Plus, Printer, Sparkles, Trash2, Trophy, Wrench, X } from "lucide-react";
import api from "../api/axiosClient.js";
import { printArea } from "./SchoolRegisters.jsx";

// Extra free features, one config-driven section component:
// homework (+submissions), library (books/loans), parent requests,
// certificates, question bank, online exams, payroll, inventory,
// maintenance requests, behavior points, meetings, games/points,
// reports and backup export. Arabic/English like the rest of the site;
// all user text is rendered as plain text.

const LEADERS = ["admin", "school_admin", "vice_principal"];
const TEACHERS = [...LEADERS, "teacher"];
const FINANCE = [...LEADERS, "accountant", "accounting_manager"];

const ENUMS = {
  ar: { new: "جديد", in_progress: "قيد التنفيذ", done: "تم", rejected: "مرفوض", cancelled: "ملغي", submitted: "تم التسليم", graded: "تم التصحيح", borrowed: "مستعار", returned: "تمت إعادته", overdue: "متأخر", draft: "مسودة", approved: "معتمد", paid: "مدفوع", scheduled: "مجدول", low: "منخفضة", normal: "عادية", high: "عالية", urgent: "عاجلة", positive: "إيجابية", negative: "سلبية", in: "وارد", out: "صادر", leave: "إجازة", meeting: "اجتماع", document: "مستند", complaint: "شكوى", suggestion: "اقتراح", other: "أخرى", appreciation: "تقدير", excellence: "تفوق", completion: "إتمام", participation: "مشاركة", behavior: "سلوك", plumbing: "سباكة", electrical: "كهرباء", carpentry: "نجارة", painting: "دهان", ac: "تكييف" },
  en: {},
};
const enumLabel = (value, ar) => (ar ? ENUMS.ar[value] || value : String(value || "").replaceAll("_", " "));

function useLang() {
  const lang = String(localStorage.getItem("school_lang") || "ar").toLowerCase().startsWith("ar") ? "ar" : "en";
  const ar = lang === "ar";
  return { lang, ar, t: (a, e) => (ar ? a : e), locale: ar ? "ar-AE" : "en-US" };
}
const fmtDate = (value, locale) => (value ? new Date(value).toLocaleDateString(locale) : "—");
const fmtDateTime = (value, locale) => (value ? new Date(value).toLocaleString(locale) : "—");
const studentName = (s) => (s ? `${s.firstName || ""} ${s.lastName || ""}`.trim() : "");
const subjectName = (s, ar) => (ar ? s?.nameAr || s?.name : s?.nameEn || s?.name) || "";
const targetLabel = (item, ar, t) => [subjectName(item.subject, ar), item.stage?.name, item.classroom ? `${item.classroom.name} ${item.classroom.section || ""}`.trim() : ""].filter(Boolean).join(" · ") || t("للجميع", "For everyone");

// Field: [name, labelAr, labelEn, type, extra]
// type: text | number | date | datetime | url | textarea | checkbox |
//       select (extra = [[value, ar, en]...]) | optionsKey (subjects/stages/classes/students/staff)
const F = {
  subject: ["subject", "المادة (اختياري)", "Subject (optional)", "subjects"],
  stage: ["stage", "المرحلة (اختياري)", "Stage (optional)", "stages"],
  classroom: ["classroom", "الفصل (اختياري)", "Class (optional)", "classes"],
  student: ["student", "الطالب", "Student", "students"],
  published: ["isPublished", "منشور", "Published", "checkbox"],
};

const SECTIONS = {
  homework: {
    icon: NotebookPen, color: "#4f46e5", title: ["الواجبات", "Homework"],
    hint: ["المعلم يضيف الواجب حسب المرحلة والفصل، والطالب أو ولي الأمر يسلّم الحل، والمعلم يصحح ويكتب ملاحظة.", "The teacher assigns homework by stage/class, the student or parent submits, and the teacher grades with feedback."],
    resource: "homework", createRoles: TEACHERS,
    fields: [["title", "عنوان الواجب", "Homework title", "text", "required"], ["description", "شرح الواجب", "Details", "textarea"], F.subject, F.stage, F.classroom, ["dueAt", "آخر موعد للتسليم", "Due date", "date"], F.published],
    columns: (ar, t, locale) => [
      [t("الواجب", "Homework"), (x) => x.title],
      [t("لمن", "For"), (x) => targetLabel(x, ar, t)],
      [t("آخر موعد", "Due"), (x) => fmtDate(x.dueAt, locale)],
      [t("الحالة", "Status"), (x) => (x.isPublished ? t("منشور", "Published") : t("مسودة", "Draft"))],
    ],
  },
  "homework-submissions": {
    icon: ClipboardList, color: "#4f46e5", title: ["تسليم الواجبات والتصحيح", "Homework submissions & grading"],
    hint: ["اختر الواجب واكتب الحل أو رابط الحل. المعلم يكتب الدرجة والملاحظة من زر التعديل.", "Choose the homework and write the answer or its link. The teacher adds the grade and feedback with Edit."],
    resource: "homework-submissions", createRoles: [...TEACHERS, "supervisor", "parent", "student"], editRoles: TEACHERS,
    fields: [["homework", "الواجب", "Homework", "homeworkList", "required"], F.student, ["answerText", "الحل (نص)", "Answer (text)", "textarea"], ["answerUrl", "رابط الحل (اختياري)", "Answer link (optional)", "url"], ["grade", "الدرجة (للمعلم)", "Grade (teacher)", "number"], ["maxGrade", "من", "Out of", "number"], ["feedback", "ملاحظة المعلم", "Teacher feedback", "text"], ["status", "الحالة", "Status", "select", [["submitted", "تم التسليم", "Submitted"], ["graded", "تم التصحيح", "Graded"]]]],
    columns: (ar, t) => [
      [t("الواجب", "Homework"), (x) => x.homework?.title || ""],
      [t("الطالب", "Student"), (x) => studentName(x.student)],
      [t("الحل", "Answer"), (x) => x.answerText || x.answerUrl || ""],
      [t("الدرجة", "Grade"), (x) => (x.grade === null || x.grade === undefined ? "—" : `${x.grade}/${x.maxGrade ?? 10}`)],
      [t("الحالة", "Status"), (x) => enumLabel(x.status, ar)],
      [t("ملاحظة المعلم", "Feedback"), (x) => x.feedback || ""],
    ],
  },
  books: {
    icon: Library, color: "#92400e", title: ["المكتبة — الكتب", "Library — Books"],
    hint: ["كتالوج كتب المدرسة وعدد النسخ المتاحة.", "The school book catalog and available copies."],
    resource: "books", createRoles: [...TEACHERS, "receptionist"], editRoles: [...TEACHERS, "receptionist"],
    fields: [["title", "عنوان الكتاب", "Book title", "text", "required"], ["authorName", "المؤلف", "Author", "text"], ["category", "التصنيف", "Category", "text"], ["isbn", "ISBN", "ISBN", "text"], ["copiesTotal", "عدد النسخ", "Copies", "number"], ["copiesAvailable", "المتاح", "Available", "number"], ["shelf", "الرف", "Shelf", "text"], ["coverImageUrl", "رابط صورة الغلاف", "Cover image link", "url"], ["description", "وصف", "Description", "textarea"]],
    columns: (ar, t) => [
      [t("الكتاب", "Book"), (x) => x.title],
      [t("المؤلف", "Author"), (x) => x.authorName || ""],
      [t("التصنيف", "Category"), (x) => x.category || ""],
      [t("المتاح / الكل", "Available / Total"), (x) => `${x.copiesAvailable ?? 0} / ${x.copiesTotal ?? 0}`],
      [t("الرف", "Shelf"), (x) => x.shelf || ""],
    ],
  },
  "book-loans": {
    icon: BookMarked, color: "#92400e", title: ["استعارة الكتب", "Book loans"],
    hint: ["تسجيل استعارة كتاب لطالب وإعادته. عند الإعادة عدّل الحالة إلى «تمت إعادته».", "Record a book loan and its return. To return, edit the status to Returned."],
    resource: "book-loans", createRoles: [...TEACHERS, "receptionist", "supervisor"], editRoles: [...TEACHERS, "receptionist", "supervisor"],
    fields: [["book", "الكتاب", "Book", "bookList", "required"], F.student, ["borrowerName", "اسم المستعير (لو ليس طالبًا)", "Borrower name (if not a student)", "text"], ["dueAt", "موعد الإعادة", "Return due", "date"], ["status", "الحالة", "Status", "select", [["borrowed", "مستعار", "Borrowed"], ["returned", "تمت إعادته", "Returned"], ["overdue", "متأخر", "Overdue"]]]],
    columns: (ar, t, locale) => [
      [t("الكتاب", "Book"), (x) => x.book?.title || ""],
      [t("المستعير", "Borrower"), (x) => studentName(x.student) || x.borrowerName || ""],
      [t("تاريخ الاستعارة", "Borrowed"), (x) => fmtDate(x.borrowedAt, locale)],
      [t("موعد الإعادة", "Due"), (x) => fmtDate(x.dueAt, locale)],
      [t("الحالة", "Status"), (x) => enumLabel(x.status, ar)],
    ],
  },
  "parent-requests": {
    icon: MessageSquareWarning, color: "#db2777", title: ["طلبات أولياء الأمور", "Parent requests"],
    hint: ["ولي الأمر يرسل طلبًا (إجازة، اجتماع، مستند، شكوى...) والمدرسة ترد وتغيّر الحالة.", "Parents send a request (leave, meeting, document, complaint...) and the school replies and updates the status."],
    resource: "parent-requests", createRoles: [...TEACHERS, "supervisor", "receptionist", "parent"], editRoles: [...TEACHERS, "supervisor", "receptionist", "parent"],
    fields: [["title", "عنوان الطلب", "Request title", "text", "required"], ["category", "النوع", "Type", "select", [["leave", "إجازة", "Leave"], ["meeting", "اجتماع", "Meeting"], ["document", "مستند", "Document"], ["complaint", "شكوى", "Complaint"], ["suggestion", "اقتراح", "Suggestion"], ["other", "أخرى", "Other"]]], F.student, ["details", "التفاصيل", "Details", "textarea"], ["status", "الحالة (للمدرسة)", "Status (school)", "select", [["new", "جديد", "New"], ["in_progress", "قيد التنفيذ", "In progress"], ["done", "تم", "Done"], ["rejected", "مرفوض", "Rejected"]]], ["reply", "رد المدرسة", "School reply", "textarea"]],
    columns: (ar, t) => [
      [t("الطلب", "Request"), (x) => x.title],
      [t("النوع", "Type"), (x) => enumLabel(x.category, ar)],
      [t("الطالب", "Student"), (x) => studentName(x.student)],
      [t("ولي الأمر", "Parent"), (x) => x.parent?.name || ""],
      [t("الحالة", "Status"), (x) => enumLabel(x.status, ar)],
      [t("الرد", "Reply"), (x) => x.reply || ""],
    ],
  },
  certificates: {
    icon: Award, color: "#ca8a04", title: ["الشهادات", "Certificates"],
    hint: ["إصدار شهادات تقدير وتفوق وإتمام، مع رقم تسلسلي وزر طباعة.", "Issue appreciation, excellence and completion certificates with a serial number and print button."],
    resource: "certificates", createRoles: TEACHERS, editRoles: TEACHERS, printable: true,
    fields: [F.student, ["recipientName", "اسم المستلم (يُملأ من الطالب)", "Recipient name (filled from student)", "text"], ["type", "نوع الشهادة", "Certificate type", "select", [["appreciation", "تقدير", "Appreciation"], ["excellence", "تفوق", "Excellence"], ["completion", "إتمام", "Completion"], ["participation", "مشاركة", "Participation"], ["behavior", "سلوك", "Behavior"]]], ["title", "عنوان الشهادة", "Certificate title", "text"], ["reason", "سبب الشهادة", "Reason", "textarea"], ["issuedAt", "تاريخ الإصدار", "Issued date", "date"]],
    columns: (ar, t, locale) => [
      [t("المستلم", "Recipient"), (x) => x.recipientName],
      [t("النوع", "Type"), (x) => enumLabel(x.type, ar)],
      [t("السبب", "Reason"), (x) => x.reason || x.title || ""],
      [t("الرقم التسلسلي", "Serial"), (x) => x.serialNumber || ""],
      [t("التاريخ", "Date"), (x) => fmtDate(x.issuedAt, locale)],
    ],
  },
  questions: {
    icon: ClipboardList, color: "#5b21b6", title: ["بنك الأسئلة", "Question bank"],
    hint: ["أسئلة اختيار من متعدد للمعلمين فقط، تُستخدم في الامتحانات الأونلاين.", "Multiple-choice questions for teachers only, used in online exams."],
    resource: "questions", createRoles: TEACHERS,
    fields: [["text", "نص السؤال", "Question text", "textarea", "required"], ["optionsText", "الاختيارات (كل اختيار في سطر)", "Options (one per line)", "textarea", "required"], ["correctIndex", "رقم الاختيار الصحيح (يبدأ من 1)", "Correct option number (starts at 1)", "number"], F.subject, F.stage, ["points", "النقاط", "Points", "number"]],
    columns: (ar, t) => [
      [t("السؤال", "Question"), (x) => x.text],
      [t("المادة", "Subject"), (x) => subjectName(x.subject, ar)],
      [t("عدد الاختيارات", "Options"), (x) => (x.options || []).length],
      [t("النقاط", "Points"), (x) => x.points ?? 1],
    ],
    toPayload: (form) => ({ ...form, options: String(form.optionsText || "").split("\n").map((s) => s.trim()).filter(Boolean), correctIndex: Math.max(0, (Number(form.correctIndex) || 1) - 1), optionsText: undefined }),
    fromItem: (item) => ({ ...item, optionsText: (item.options || []).join("\n"), correctIndex: (item.correctIndex ?? 0) + 1 }),
  },
  "online-exams": {
    icon: ClipboardList, color: "#be123c", title: ["الامتحانات الأونلاين", "Online exams"],
    hint: ["المعلم يختار أسئلة من بنك الأسئلة، والطالب يحل داخل الصفحة والتصحيح تلقائي فورًا.", "The teacher picks questions from the bank; students answer inside the page and grading is instant."],
    resource: "online-exams", createRoles: TEACHERS, examTake: true,
    fields: [["title", "عنوان الامتحان", "Exam title", "text", "required"], ["description", "وصف", "Description", "textarea"], F.subject, F.stage, F.classroom, ["questions", "الأسئلة من بنك الأسئلة", "Questions from the bank", "questionList"], ["durationMinutes", "المدة بالدقائق", "Duration (minutes)", "number"], ["startsAt", "يبدأ في", "Starts at", "datetime"], ["endsAt", "ينتهي في", "Ends at", "datetime"], F.published],
    columns: (ar, t) => [
      [t("الامتحان", "Exam"), (x) => x.title],
      [t("لمن", "For"), (x) => targetLabel(x, ar, t)],
      [t("عدد الأسئلة", "Questions"), (x) => (x.questions || []).length],
      [t("المدة", "Duration"), (x) => `${x.durationMinutes ?? 30} ${t("دقيقة", "min")}`],
      [t("الحالة", "Status"), (x) => (x.isPublished ? t("منشور", "Published") : t("مسودة", "Draft"))],
    ],
  },
  payroll: {
    icon: HandCoins, color: "#166534", title: ["المرتبات", "Payroll"],
    hint: ["كشف مرتب شهري لكل موظف: الأساسي + البدلات − الخصومات = الصافي تلقائيًا. للمدير والمحاسبة فقط.", "Monthly pay slip per employee: basic + allowances − deductions = net, automatically. Leaders and accounting only."],
    resource: "payroll", createRoles: FINANCE, editRoles: FINANCE,
    fields: [["employee", "الموظف", "Employee", "staff"], ["employeeName", "اسم الموظف", "Employee name", "text", "required"], ["month", "الشهر (YYYY-MM)", "Month (YYYY-MM)", "text", "required"], ["basicSalary", "المرتب الأساسي", "Basic salary", "number"], ["allowances", "البدلات", "Allowances", "number"], ["deductions", "الخصومات", "Deductions", "number"], ["currency", "العملة", "Currency", "text"], ["status", "الحالة", "Status", "select", [["draft", "مسودة", "Draft"], ["approved", "معتمد", "Approved"], ["paid", "مدفوع", "Paid"]]], ["notes", "ملاحظات", "Notes", "text"]],
    columns: (ar, t) => [
      [t("الموظف", "Employee"), (x) => x.employeeName],
      [t("الشهر", "Month"), (x) => x.month],
      [t("الأساسي", "Basic"), (x) => x.basicSalary ?? 0],
      [t("البدلات", "Allowances"), (x) => x.allowances ?? 0],
      [t("الخصومات", "Deductions"), (x) => x.deductions ?? 0],
      [t("الصافي", "Net"), (x) => `${x.currency || "AED"} ${x.netSalary ?? 0}`],
      [t("الحالة", "Status"), (x) => enumLabel(x.status, ar)],
    ],
  },
  "inventory-items": {
    icon: Package, color: "#0e7490", title: ["المخزون — الأصناف", "Inventory — Items"],
    hint: ["أصناف المخزون والكمية الحالية وحد التنبيه.", "Stock items, current quantity and low-stock level."],
    resource: "inventory-items", createRoles: [...LEADERS, "supervisor", "accountant", "accounting_manager", "receptionist"], editRoles: [...LEADERS, "supervisor", "accountant", "accounting_manager", "receptionist"],
    fields: [["name", "اسم الصنف", "Item name", "text", "required"], ["category", "التصنيف", "Category", "text"], ["unit", "الوحدة", "Unit", "text"], ["quantity", "الكمية", "Quantity", "number"], ["minQuantity", "حد التنبيه", "Low-stock level", "number"], ["location", "المكان", "Location", "text"], ["notes", "ملاحظات", "Notes", "text"]],
    columns: (ar, t) => [
      [t("الصنف", "Item"), (x) => x.name],
      [t("التصنيف", "Category"), (x) => x.category || ""],
      [t("الكمية", "Quantity"), (x) => `${x.quantity ?? 0} ${x.unit || ""}`],
      [t("الحالة", "Status"), (x) => ((x.quantity ?? 0) <= (x.minQuantity ?? 0) ? t("⚠ قرب يخلص", "⚠ Low stock") : t("متوفر", "In stock"))],
      [t("المكان", "Location"), (x) => x.location || ""],
    ],
  },
  "inventory-movements": {
    icon: Package, color: "#0e7490", title: ["حركة المخزون", "Inventory movements"],
    hint: ["وارد وصادر: الكمية تتحدث تلقائيًا في الأصناف.", "Stock in/out: item quantities update automatically."],
    resource: "inventory-movements", createRoles: [...LEADERS, "supervisor", "accountant", "accounting_manager", "receptionist"], editRoles: LEADERS,
    fields: [["item", "الصنف", "Item", "itemList", "required"], ["kind", "النوع", "Type", "select", [["in", "وارد", "In"], ["out", "صادر", "Out"]]], ["quantity", "الكمية", "Quantity", "number", "required"], ["reason", "السبب", "Reason", "text"]],
    columns: (ar, t, locale) => [
      [t("الصنف", "Item"), (x) => x.item?.name || ""],
      [t("النوع", "Type"), (x) => enumLabel(x.kind, ar)],
      [t("الكمية", "Quantity"), (x) => x.quantity],
      [t("السبب", "Reason"), (x) => x.reason || ""],
      [t("التاريخ", "Date"), (x) => fmtDate(x.createdAt, locale)],
    ],
  },
  "maintenance-requests": {
    icon: Wrench, color: "#ea580c", title: ["طلبات الصيانة", "Maintenance requests"],
    hint: ["طلب صيانة سباكة أو كهرباء أو تكييف... مع الأولوية والحالة والمسؤول.", "Plumbing, electrical, AC and other repair requests with priority, status and assignee."],
    resource: "maintenance-requests", createRoles: [...TEACHERS, "supervisor", "receptionist", "security", "nurse", "parent", "student"], editRoles: [...TEACHERS, "supervisor", "receptionist", "security", "parent", "student"],
    fields: [["title", "عنوان الطلب", "Request title", "text", "required"], ["location", "المكان", "Location", "text"], ["category", "النوع", "Type", "select", [["plumbing", "سباكة", "Plumbing"], ["electrical", "كهرباء", "Electrical"], ["carpentry", "نجارة", "Carpentry"], ["painting", "دهان", "Painting"], ["ac", "تكييف", "AC"], ["other", "أخرى", "Other"]]], ["priority", "الأولوية", "Priority", "select", [["low", "منخفضة", "Low"], ["normal", "عادية", "Normal"], ["high", "عالية", "High"], ["urgent", "عاجلة", "Urgent"]]], ["details", "التفاصيل", "Details", "textarea"], ["status", "الحالة", "Status", "select", [["new", "جديد", "New"], ["in_progress", "قيد التنفيذ", "In progress"], ["done", "تم", "Done"], ["cancelled", "ملغي", "Cancelled"]]], ["resolution", "ما تم عمله", "Resolution", "text"]],
    columns: (ar, t) => [
      [t("الطلب", "Request"), (x) => x.title],
      [t("المكان", "Location"), (x) => x.location || ""],
      [t("النوع", "Type"), (x) => enumLabel(x.category, ar)],
      [t("الأولوية", "Priority"), (x) => enumLabel(x.priority, ar)],
      [t("الحالة", "Status"), (x) => enumLabel(x.status, ar)],
      [t("طلب بواسطة", "Requested by"), (x) => x.requestedBy?.name || ""],
    ],
  },
  "behavior-points": {
    icon: Sparkles, color: "#f43f5e", title: ["نقاط السلوك", "Behavior points"],
    hint: ["نقاط إيجابية وسلبية لكل طالب، مع جدول مجموع النقاط.", "Positive and negative points per student, with a totals table."],
    resource: "behavior-points", createRoles: [...TEACHERS, "supervisor"], editRoles: [...TEACHERS, "supervisor"], pointsTable: true,
    fields: [F.student, ["category", "النوع", "Type", "select", [["positive", "إيجابية (+)", "Positive (+)"], ["negative", "سلبية (−)", "Negative (−)"]]], ["points", "النقاط", "Points", "number", "required"], ["reason", "السبب", "Reason", "text"]],
    columns: (ar, t, locale) => [
      [t("الطالب", "Student"), (x) => studentName(x.student)],
      [t("النقاط", "Points"), (x) => x.points],
      [t("السبب", "Reason"), (x) => x.reason || ""],
      [t("التاريخ", "Date"), (x) => fmtDate(x.createdAt, locale)],
    ],
  },
  meetings: {
    icon: CalendarClock, color: "#0284c7", title: ["الاجتماعات", "Meetings"],
    hint: ["اجتماعات أولياء الأمور والمعلمين: موعد ومكان أو رابط اجتماع.", "Parent-teacher meetings with time, place or meeting link."],
    resource: "meetings", createRoles: [...TEACHERS, "supervisor", "receptionist", "parent"], editRoles: [...TEACHERS, "supervisor", "receptionist", "parent"],
    fields: [["title", "عنوان الاجتماع", "Meeting title", "text", "required"], ["startsAt", "الموعد", "Starts at", "datetime"], ["durationMinutes", "المدة بالدقائق", "Duration (minutes)", "number"], ["location", "المكان", "Location", "text"], ["meetingUrl", "رابط الاجتماع (اختياري)", "Meeting link (optional)", "url"], F.student, ["details", "التفاصيل", "Details", "textarea"], ["status", "الحالة", "Status", "select", [["scheduled", "مجدول", "Scheduled"], ["done", "تم", "Done"], ["cancelled", "ملغي", "Cancelled"]]], ["notes", "ملاحظات", "Notes", "text"]],
    columns: (ar, t, locale) => [
      [t("الاجتماع", "Meeting"), (x) => x.title],
      [t("الموعد", "When"), (x) => fmtDateTime(x.startsAt, locale)],
      [t("المكان / الرابط", "Place / Link"), (x) => x.location || x.meetingUrl || ""],
      [t("الطالب", "Student"), (x) => studentName(x.student)],
      [t("الحالة", "Status"), (x) => enumLabel(x.status, ar)],
    ],
  },
  games: {
    icon: Gamepad2, color: "#7c3aed", title: ["الألعاب التعليمية", "Educational games"],
    hint: ["روابط ألعاب تعليمية مجانية حسب المادة والمرحلة، وكل لعبة لها نقاط.", "Free educational game links by subject and stage, each with reward points."],
    resource: "games", createRoles: TEACHERS,
    fields: [["title", "اسم اللعبة", "Game title", "text", "required"], ["gameUrl", "رابط اللعبة", "Game link", "url", "required"], ["description", "وصف", "Description", "textarea"], F.subject, F.stage, ["pointsReward", "نقاط اللعبة", "Reward points", "number"], F.published],
    columns: (ar, t) => [
      [t("اللعبة", "Game"), (x) => x.title],
      [t("المادة / المرحلة", "Subject / Stage"), (x) => [subjectName(x.subject, ar), x.stage?.name].filter(Boolean).join(" · ") || t("للجميع", "For everyone")],
      [t("النقاط", "Points"), (x) => x.pointsReward ?? 5],
      [t("الرابط", "Link"), (x) => (x.gameUrl ? <a href={x.gameUrl} target="_blank" rel="noreferrer">{t("العب الآن", "Play now")}</a> : "")],
    ],
  },
  "game-scores": {
    icon: Trophy, color: "#7c3aed", title: ["نقاط الألعاب", "Game points"],
    hint: ["المعلم يمنح نقاط اللعبة للطالب، وتظهر في جدول المجموع.", "The teacher awards game points to students; totals appear in the table."],
    resource: "game-scores", createRoles: [...TEACHERS, "supervisor"], editRoles: [...TEACHERS, "supervisor"], pointsTable: true,
    fields: [["game", "اللعبة", "Game", "gameList"], F.student, ["points", "النقاط (فارغ = نقاط اللعبة)", "Points (empty = game reward)", "number"], ["note", "ملاحظة", "Note", "text"]],
    columns: (ar, t, locale) => [
      [t("الطالب", "Student"), (x) => studentName(x.student)],
      [t("اللعبة", "Game"), (x) => x.game?.title || ""],
      [t("النقاط", "Points"), (x) => x.points],
      [t("التاريخ", "Date"), (x) => fmtDate(x.createdAt, locale)],
    ],
  },
};

// Which sub-sections each sidebar panel shows.
const PANELS = {
  homework: ["homework", "homework-submissions"],
  library: ["books", "book-loans"],
  "parent-requests": ["parent-requests"],
  certificates: ["certificates"],
  "online-exams": ["online-exams", "questions"],
  payroll: ["payroll"],
  inventory: ["inventory-items", "inventory-movements"],
  "maintenance-requests": ["maintenance-requests"],
  "behavior-points": ["behavior-points"],
  meetings: ["meetings"],
  games: ["games", "game-scores"],
};

function optionList(kind, options, ar, t) {
  if (kind === "subjects") return (options.subjects || []).map((s) => [s._id, subjectName(s, ar)]);
  if (kind === "stages") return (options.stages || []).map((s) => [s._id, s.name]);
  if (kind === "classes") return (options.classes || []).map((c) => [c._id, `${c.name} ${c.section || ""}`.trim()]);
  if (kind === "students") return (options.students || []).map((s) => [s._id, `${studentName(s)}${s.admissionNumber ? ` · ${s.admissionNumber}` : ""}`]);
  if (kind === "staff") return (options.staff || []).map((s) => [s._id, `${s.name}${s.employeeId ? ` · ${s.employeeId}` : ""}`]);
  if (kind === "homeworkList") return (options.homeworkList || []).map((x) => [x._id, x.title]);
  if (kind === "bookList") return (options.bookList || []).map((x) => [x._id, `${x.title} (${x.copiesAvailable ?? 0} ${t("متاح", "available")})`]);
  if (kind === "itemList") return (options.itemList || []).map((x) => [x._id, `${x.name} (${x.quantity ?? 0} ${x.unit || ""})`]);
  if (kind === "gameList") return (options.gameList || []).map((x) => [x._id, x.title]);
  return null;
}

function SubSection({ configKey, currentUser, options, refreshOptions }) {
  const { ar, t, locale } = useLang();
  const config = SECTIONS[configKey];
  const Icon = config.icon;
  const me = currentUser?._id || currentUser?.id || "";
  const role = currentUser?.role || "";
  const canCreate = config.createRoles.includes(role);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({});
  const [certificate, setCertificate] = useState(null);
  const [totals, setTotals] = useState([]);
  const [taking, setTaking] = useState(null);
  const [answers, setAnswers] = useState({});
  const [attemptStudent, setAttemptStudent] = useState("");
  const [result, setResult] = useState(null);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get(`/school/features/${config.resource}`);
      setItems(data.items || []);
    } catch (err) {
      setError(err.response?.data?.message || t("تعذّر التحميل.", "Unable to load."));
    } finally { setLoading(false); }
    if (config.pointsTable) {
      try { const { data } = await api.get("/school/features/points/totals"); setTotals(data.totals || []); } catch { /* totals optional */ }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.resource]);

  useEffect(() => { load(); }, [load]);

  const setValue = (name, value) => setForm((current) => ({ ...current, [name]: value }));

  async function submit(event) {
    event.preventDefault();
    setSaving(true); setError(""); setNotice("");
    try {
      let payload = { ...form };
      if (config.toPayload) payload = config.toPayload(payload);
      for (const key of Object.keys(payload)) if (payload[key] === undefined) delete payload[key];
      if (editing) {
        const { data } = await api.patch(`/school/features/${config.resource}/${editing}`, payload);
        setItems((prev) => prev.map((item) => (item._id === editing ? data.item : item)));
        setNotice(t("تم حفظ التعديل.", "Changes saved."));
      } else {
        const { data } = await api.post(`/school/features/${config.resource}`, payload);
        setItems((prev) => [data.item, ...prev]);
        setNotice(t("تمت الإضافة.", "Added."));
      }
      setForm({}); setEditing(null);
      if (refreshOptions) refreshOptions();
      if (config.pointsTable) load();
    } catch (err) {
      setError(err.response?.data?.message || t("تعذّر الحفظ.", "Unable to save."));
    } finally { setSaving(false); }
  }

  function startEdit(item) {
    const source = config.fromItem ? config.fromItem(item) : item;
    const next = {};
    for (const [name, , , type] of config.fields) {
      let value = source[name];
      if (value && typeof value === "object" && !Array.isArray(value)) value = value._id || "";
      if (type === "date" && value) value = String(value).slice(0, 10);
      if (type === "datetime" && value) value = String(value).slice(0, 16);
      if (type === "questionList") value = (item.questions || []).map((q) => q._id || q);
      next[name] = value ?? (type === "checkbox" ? true : "");
    }
    setForm(next); setEditing(item._id);
  }

  async function remove(item) {
    if (!window.confirm(t("حذف هذا السجل؟", "Delete this record?"))) return;
    setError(""); setNotice("");
    try {
      await api.delete(`/school/features/${config.resource}/${item._id}`);
      setItems((prev) => prev.filter((x) => x._id !== item._id));
      setNotice(t("تم الحذف.", "Deleted."));
      if (refreshOptions) refreshOptions();
    } catch (err) {
      setError(err.response?.data?.message || t("تعذّر الحذف.", "Unable to delete."));
    }
  }

  async function submitExam() {
    setSaving(true); setError(""); setResult(null);
    try {
      const payload = {
        student: attemptStudent || undefined,
        answers: (taking.questions || []).map((q, index) => (answers[index] === undefined ? null : Number(answers[index]))),
      };
      const { data } = await api.post(`/school/features/online-exams/${taking._id}/attempt`, payload);
      setResult(data.attempt);
      setNotice(t("تم تسليم الامتحان.", "Exam submitted."));
    } catch (err) {
      setError(err.response?.data?.message || t("تعذّر تسليم الامتحان.", "Unable to submit the exam."));
    } finally { setSaving(false); }
  }

  const canEdit = (item) => {
    if (config.editRoles) return config.editRoles.includes(role);
    if (!canCreate) return false;
    if (LEADERS.includes(role)) return true;
    const owner = item.author?._id || item.author || item.organizer?._id || item.organizer || item.requestedBy?._id || item.requestedBy || item.parent?._id || item.parent;
    return owner ? String(owner) === String(me) : canCreate;
  };

  const columns = config.columns(ar, t, locale);

  return (
    <section style={{ display: "grid", gap: 14, border: "1px solid #dbe6ee", borderRadius: 12, padding: 16, background: "#fff" }}>
      <header>
        <h3 style={{ margin: 0, display: "flex", alignItems: "center", gap: 8 }}><Icon size={20} color={config.color} /> {t(config.title[0], config.title[1])}</h3>
        <p style={{ margin: "6px 0 0", color: "#577080" }}>{t(config.hint[0], config.hint[1])}</p>
      </header>
      {notice && <p role="status" style={{ color: "#15803d", margin: 0 }}>{notice}</p>}
      {error && <p role="alert" style={{ color: "#b91c1c", margin: 0 }}>{error}</p>}

      {canCreate && (
        <form onSubmit={submit} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 10, alignItems: "end" }}>
          {config.fields.map(([name, labelAr, labelEn, type, extra]) => {
            const label = t(labelAr, labelEn);
            const value = form[name] ?? (type === "checkbox" ? true : "");
            if (type === "checkbox") {
              return (
                <label key={name} style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600 }}>
                  <input type="checkbox" checked={value !== false} onChange={(e) => setValue(name, e.target.checked)} /> {label}
                </label>
              );
            }
            if (type === "questionList") {
              const selected = Array.isArray(form.questions) ? form.questions : [];
              return (
                <fieldset key={name} style={{ gridColumn: "1 / -1", border: "1px solid #dbe6ee", borderRadius: 10, padding: 10 }}>
                  <legend style={{ fontWeight: 700, padding: "0 6px" }}>{label}</legend>
                  {(options.questionList || []).length === 0 && <p style={{ margin: 0, color: "#577080" }}>{t("لا توجد أسئلة في البنك بعد. أضف أسئلة من قسم بنك الأسئلة بالأسفل.", "No questions in the bank yet. Add questions in the Question bank section below.")}</p>}
                  <div style={{ display: "grid", gap: 6 }}>
                    {(options.questionList || []).map((q) => (
                      <label key={q._id} style={{ display: "flex", gap: 8, alignItems: "start" }}>
                        <input type="checkbox" checked={selected.includes(q._id)} onChange={(e) => setValue("questions", e.target.checked ? [...selected, q._id] : selected.filter((id) => id !== q._id))} />
                        <span>{q.text} <small style={{ color: "#577080" }}>({q.points ?? 1} {t("نقطة", "pts")})</small></span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              );
            }
            const list = optionList(type, options, ar, t);
            if (list) {
              return (
                <label key={name} className="field-label">{label}
                  <select value={value} required={extra === "required"} onChange={(e) => setValue(name, e.target.value)}>
                    <option value="">{t("اختر...", "Choose...")}</option>
                    {list.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </label>
              );
            }
            if (type === "select") {
              return (
                <label key={name} className="field-label">{label}
                  <select value={value} onChange={(e) => setValue(name, e.target.value)}>
                    <option value="">{t("اختر...", "Choose...")}</option>
                    {(extra || []).map(([v, a, e]) => <option key={v} value={v}>{t(a, e)}</option>)}
                  </select>
                </label>
              );
            }
            if (type === "textarea") {
              return (
                <label key={name} className="field-label" style={{ gridColumn: "span 2" }}>{label}
                  <textarea rows={3} value={value} required={extra === "required"} onChange={(e) => setValue(name, e.target.value)} />
                </label>
              );
            }
            return (
              <label key={name} className="field-label">{label}
                <input
                  type={type === "number" ? "number" : type === "date" ? "date" : type === "datetime" ? "datetime-local" : type === "url" ? "url" : "text"}
                  dir={type === "url" ? "ltr" : undefined}
                  value={value}
                  required={extra === "required"}
                  onChange={(e) => setValue(name, e.target.value)}
                />
              </label>
            );
          })}
          <button className="btn" disabled={saving} style={{ marginTop: 0 }}>
            {editing ? <Pencil size={16} /> : <Plus size={16} />} {saving ? t("جارٍ الحفظ...", "Saving...") : editing ? t("حفظ التعديل", "Save changes") : t("إضافة", "Add")}
          </button>
          {editing && <button type="button" className="btn btn-secondary" style={{ marginTop: 0 }} onClick={() => { setEditing(null); setForm({}); }}>{t("إلغاء التعديل", "Cancel editing")}</button>}
        </form>
      )}

      {loading ? <p className="state-msg loading-msg">{t("جارٍ التحميل...", "Loading...")}</p> : items.length === 0 ? (
        <p className="state-msg empty-msg">{t("لا توجد سجلات في الوقت الحالي.", "No records at the moment.")}</p>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>{columns.map(([label]) => <th key={label} style={{ textAlign: "start", padding: 8, borderBottom: "2px solid #dbe6ee" }}>{label}</th>)}<th style={{ padding: 8, borderBottom: "2px solid #dbe6ee" }}>{t("إجراء", "Action")}</th></tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item._id}>
                  {columns.map(([label, get]) => <td key={label} style={{ padding: 8, borderBottom: "1px solid #eef2f6", verticalAlign: "top" }}>{get(item)}</td>)}
                  <td style={{ padding: 8, borderBottom: "1px solid #eef2f6", whiteSpace: "nowrap" }}>
                    {config.examTake && (
                      <button type="button" className="btn" style={{ marginTop: 0, marginInlineEnd: 6 }} onClick={() => { setTaking(taking?._id === item._id ? null : item); setAnswers({}); setResult(null); }}>
                        {taking?._id === item._id ? <X size={16} /> : <ClipboardList size={16} />} {taking?._id === item._id ? t("إغلاق", "Close") : t("حل الامتحان", "Take exam")}
                      </button>
                    )}
                    {config.printable && (
                      <button type="button" className="btn btn-secondary" style={{ marginTop: 0, marginInlineEnd: 6 }} onClick={() => setCertificate(item)}>
                        <Award size={16} /> {t("عرض الشهادة", "View certificate")}
                      </button>
                    )}
                    {canEdit(item) && <button type="button" className="btn btn-secondary" style={{ marginTop: 0, marginInlineEnd: 6 }} onClick={() => startEdit(item)}><Pencil size={16} /> {t("تعديل", "Edit")}</button>}
                    {canEdit(item) && <button type="button" className="btn btn-secondary" style={{ marginTop: 0 }} onClick={() => remove(item)}><Trash2 size={16} /> {t("حذف", "Delete")}</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {taking && (
        <div style={{ border: "2px solid #be123c", borderRadius: 12, padding: 16, display: "grid", gap: 12 }}>
          <h4 style={{ margin: 0 }}>{taking.title}</h4>
          {taking.description && <p style={{ margin: 0 }}>{taking.description}</p>}
          {(options.students || []).length > 0 && (
            <label className="field-label">{t("الطالب", "Student")}
              <select value={attemptStudent} onChange={(e) => setAttemptStudent(e.target.value)}>
                <option value="">{t("اختر...", "Choose...")}</option>
                {(options.students || []).map((s) => <option key={s._id} value={s._id}>{studentName(s)}</option>)}
              </select>
            </label>
          )}
          {(taking.questions || []).map((question, index) => (
            <fieldset key={question._id || index} style={{ border: "1px solid #dbe6ee", borderRadius: 10, padding: 12 }}>
              <legend style={{ fontWeight: 700, padding: "0 6px" }}>{index + 1}. {question.text} <small style={{ color: "#577080" }}>({question.points ?? 1} {t("نقطة", "pts")})</small></legend>
              <div style={{ display: "grid", gap: 6 }}>
                {(question.options || []).map((option, optionIndex) => (
                  <label key={optionIndex} style={{ display: "flex", gap: 8, alignItems: "start" }}>
                    <input type="radio" name={`q-${index}`} checked={answers[index] === optionIndex} onChange={() => setAnswers((current) => ({ ...current, [index]: optionIndex }))} />
                    <span>{option}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          {result ? (
            <p role="status" style={{ margin: 0, fontWeight: 700, color: "#15803d" }}>
              {t("النتيجة:", "Result:")} {result.score} / {result.maxScore} ({result.percentage}%)
            </p>
          ) : (
            <button type="button" className="btn" disabled={saving} style={{ marginTop: 0, justifySelf: "start" }} onClick={submitExam}>
              {saving ? t("جارٍ التسليم...", "Submitting...") : t("تسليم الامتحان", "Submit exam")}
            </button>
          )}
        </div>
      )}

      {certificate && (
        <div style={{ display: "grid", gap: 10 }}>
          <article className="certificate-print-area" dir={ar ? "rtl" : "ltr"} style={{ border: "3px double #ca8a04", borderRadius: 16, padding: 32, textAlign: "center", background: "#fffdf5" }}>
            <Award size={44} color="#ca8a04" />
            <h3 style={{ margin: "10px 0" }}>{certificate.title || t("شهادة تقدير", "Certificate of Appreciation")}</h3>
            <p>{t("تتشرف مدرسة الروضة المحمدية الدولية بمنح هذه الشهادة إلى", "Al Rawda Al Muhammadiyah International School is proud to award this certificate to")}</p>
            <h2 style={{ margin: "8px 0", color: "#176b49" }}>{certificate.recipientName}</h2>
            {certificate.reason && <p>{certificate.reason}</p>}
            <p style={{ color: "#577080" }}>{t("النوع:", "Type:")} {enumLabel(certificate.type, ar)} · {t("الرقم التسلسلي:", "Serial:")} {certificate.serialNumber} · {fmtDate(certificate.issuedAt, locale)}</p>
            <p style={{ marginTop: 28 }}>{t("مدير المدرسة/ مديرة المدرسة", "School Principal")} ______________________</p>
          </article>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" className="btn" style={{ marginTop: 0 }} onClick={() => printArea("print-certificate")}><Printer size={16} /> {t("طباعة الشهادة", "Print certificate")}</button>
            <button type="button" className="btn btn-secondary" style={{ marginTop: 0 }} onClick={() => setCertificate(null)}>{t("إغلاق", "Close")}</button>
          </div>
        </div>
      )}

      {config.pointsTable && totals.length > 0 && (
        <div>
          <h4 style={{ margin: "0 0 8px", display: "flex", alignItems: "center", gap: 8 }}><Trophy size={18} color="#ca8a04" /> {t("مجموع النقاط (سلوك + ألعاب)", "Total points (behavior + games)")}</h4>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr>
                {[t("الترتيب", "Rank"), t("الطالب", "Student"), t("نقاط السلوك", "Behavior"), t("نقاط الألعاب", "Games"), t("المجموع", "Total")].map((label) => (
                  <th key={label} style={{ textAlign: "start", padding: 8, borderBottom: "2px solid #dbe6ee" }}>{label}</th>
                ))}
              </tr></thead>
              <tbody>
                {totals.map((row, index) => (
                  <tr key={String(row.student)}>
                    <td style={{ padding: 8, borderBottom: "1px solid #eef2f6" }}>{index + 1}</td>
                    <td style={{ padding: 8, borderBottom: "1px solid #eef2f6" }}>{row.studentName} {row.admissionNumber ? `· ${row.admissionNumber}` : ""}</td>
                    <td style={{ padding: 8, borderBottom: "1px solid #eef2f6" }}>{row.behavior}</td>
                    <td style={{ padding: 8, borderBottom: "1px solid #eef2f6" }}>{row.games}</td>
                    <td style={{ padding: 8, borderBottom: "1px solid #eef2f6", fontWeight: 700 }}>{row.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}

function ReportsSection() {
  const { ar, t, locale } = useLang();
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api.get("/school/features/reports/summary")
      .then(({ data }) => setReport(data))
      .catch((err) => setError(err.response?.data?.message || t("تعذّر تحميل التقرير.", "Unable to load the report.")));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function downloadCsv() {
    if (!report) return;
    const rows = [[t("البند", "Item"), t("القيمة", "Value")]];
    const labels = {
      students: t("الطلاب", "Students"), staff: t("الموظفون", "Staff"), courses: t("الكورسات المنشورة", "Published courses"),
      homework: t("الواجبات المنشورة", "Published homework"), books: t("الكتب", "Books"), loansOut: t("كتب مستعارة الآن", "Books on loan"),
      parentRequestsNew: t("طلبات أولياء أمور جديدة", "New parent requests"), certificates: t("الشهادات", "Certificates"),
      questions: t("أسئلة البنك", "Bank questions"), onlineExams: t("الامتحانات الأونلاين", "Online exams"),
      attempts: t("محاولات الامتحانات", "Exam attempts"), inventoryItems: t("أصناف المخزون", "Inventory items"),
      lowStock: t("أصناف قربت تخلص", "Low-stock items"), maintenanceOpen: t("طلبات صيانة مفتوحة", "Open maintenance requests"),
      meetingsUpcoming: t("اجتماعات قادمة", "Upcoming meetings"),
    };
    for (const [key, label] of Object.entries(labels)) rows.push([label, report.counts?.[key] ?? 0]);
    rows.push([t("متوسط الدرجات %", "Average marks %"), report.marks?.averagePercentage ?? ""]);
    rows.push([t("الإيرادات", "Income"), report.finance?.income ?? 0]);
    rows.push([t("المصروفات", "Expenses"), report.finance?.expenses ?? 0]);
    rows.push([t("الرصيد", "Balance"), report.finance?.balance ?? 0]);
    rows.push([t("فواتير غير مدفوعة (المتبقي)", "Unpaid invoices (outstanding)"), report.invoices?.outstanding ?? 0]);
    rows.push([t("مرتبات هذا الشهر (الصافي)", "This month payroll (net)"), report.payrollThisMonth?.totalNet ?? 0]);
    const csv = "﻿" + rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url; link.download = `school-report-${new Date().toISOString().slice(0, 10)}.csv`; link.click();
    URL.revokeObjectURL(url);
  }

  if (error) return <p role="alert" style={{ color: "#b91c1c" }}>{error}</p>;
  if (!report) return <p className="state-msg loading-msg">{t("جارٍ تحميل التقرير...", "Loading report...")}</p>;

  const cards = [
    [t("الطلاب", "Students"), report.counts.students], [t("الموظفون", "Staff"), report.counts.staff],
    [t("الكورسات", "Courses"), report.counts.courses], [t("الواجبات", "Homework"), report.counts.homework],
    [t("الكتب / المستعار", "Books / On loan"), `${report.counts.books} / ${report.counts.loansOut}`],
    [t("طلبات أولياء أمور جديدة", "New parent requests"), report.counts.parentRequestsNew],
    [t("الشهادات", "Certificates"), report.counts.certificates],
    [t("أسئلة البنك / الامتحانات", "Questions / Exams"), `${report.counts.questions} / ${report.counts.onlineExams}`],
    [t("محاولات الامتحانات", "Exam attempts"), report.counts.attempts],
    [t("أصناف المخزون / قربت تخلص", "Inventory / Low stock"), `${report.counts.inventoryItems} / ${report.counts.lowStock}`],
    [t("صيانة مفتوحة", "Open maintenance"), report.counts.maintenanceOpen],
    [t("اجتماعات قادمة", "Upcoming meetings"), report.counts.meetingsUpcoming],
    [t("حضور اليوم", "Attendance today"), Object.entries(report.attendanceToday || {}).map(([k, v]) => `${enumLabel(k, ar)}: ${v}`).join(" · ") || "—"],
    [t("متوسط الدرجات", "Average marks"), report.marks.averagePercentage === null ? "—" : `${report.marks.averagePercentage}%`],
    [t("الإيرادات / المصروفات / الرصيد", "Income / Expenses / Balance"), `${report.finance.income} / ${report.finance.expenses} / ${report.finance.balance}`],
    [t("المتبقي من الفواتير", "Invoices outstanding"), report.invoices.outstanding],
    [t("مرتبات هذا الشهر (الصافي)", "This month payroll (net)"), report.payrollThisMonth.totalNet],
  ];
  return (
    <section style={{ display: "grid", gap: 14 }}>
      <header>
        <h3 style={{ margin: 0, display: "flex", alignItems: "center", gap: 8 }}><BarChart3 size={20} color="#176b49" /> {t("تقارير المدرسة", "School reports")}</h3>
        <p style={{ margin: "6px 0 0", color: "#577080" }}>{t("ملخص لحظي من كل أقسام المدرسة.", "A live summary from every school section.")} · {fmtDateTime(report.generatedAt, locale)}</p>
      </header>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 12 }}>
        {cards.map(([label, value]) => (
          <div key={label} style={{ border: "1px solid #dbe6ee", borderRadius: 12, padding: 14, background: "#fff" }}>
            <div style={{ color: "#577080", fontSize: ".9rem" }}>{label}</div>
            <strong style={{ fontSize: "1.25rem" }}>{value}</strong>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" className="btn" style={{ marginTop: 0 }} onClick={downloadCsv}><Download size={16} /> {t("تنزيل التقرير Excel/CSV", "Download report CSV")}</button>
        <button type="button" className="btn btn-secondary" style={{ marginTop: 0 }} onClick={() => window.print()}><Printer size={16} /> {t("طباعة", "Print")}</button>
      </div>
    </section>
  );
}

function BackupSection({ currentUser }) {
  const { t, locale } = useLang();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const isLeader = LEADERS.includes(currentUser?.role);

  async function download() {
    setBusy(true); setError(""); setDone("");
    try {
      const { data } = await api.get("/school/features/backup/export");
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url; link.download = `school-backup-${new Date().toISOString().slice(0, 10)}.json`; link.click();
      URL.revokeObjectURL(url);
      setDone(t(`تم تنزيل النسخة الاحتياطية: ${fmtDateTime(data.exportedAt, locale)}`, `Backup downloaded: ${fmtDateTime(data.exportedAt, locale)}`));
    } catch (err) {
      setError(err.response?.data?.message || t("تعذّر تنزيل النسخة الاحتياطية.", "Unable to download the backup."));
    } finally { setBusy(false); }
  }

  return (
    <section style={{ display: "grid", gap: 12, border: "1px solid #dbe6ee", borderRadius: 12, padding: 16, background: "#fff" }}>
      <header>
        <h3 style={{ margin: 0, display: "flex", alignItems: "center", gap: 8 }}><DatabaseBackup size={20} color="#334155" /> {t("النسخة الاحتياطية", "Backup export")}</h3>
        <p style={{ margin: "6px 0 0", color: "#577080" }}>
          {t("تنزيل نسخة من بيانات المدرسة في ملف JSON واحد: طلاب، كورسات، واجبات، مكتبة، شهادات، امتحانات، مرتبات، مخزون، صيانة، اجتماعات وغيرها. كلمات السر لا تدخل في النسخة أبدًا. احفظ الملف في مكان آمن ولا ترسله لأي شخص.",
             "Download a copy of the school data in one JSON file: students, courses, homework, library, certificates, exams, payroll, inventory, maintenance, meetings and more. Passwords are never included. Keep the file somewhere safe and do not send it to anyone.")}
        </p>
      </header>
      {error && <p role="alert" style={{ color: "#b91c1c", margin: 0 }}>{error}</p>}
      {done && <p role="status" style={{ color: "#15803d", margin: 0 }}>{done}</p>}
      {isLeader ? (
        <button type="button" className="btn" disabled={busy} style={{ marginTop: 0, justifySelf: "start" }} onClick={download}>
          <Download size={16} /> {busy ? t("جارٍ التجهيز...", "Preparing...") : t("تنزيل النسخة الاحتياطية", "Download backup")}
        </button>
      ) : (
        <p style={{ margin: 0, color: "#577080" }}>{t("النسخة الاحتياطية لمدير المدرسة فقط.", "Backup export is for the school principal only.")}</p>
      )}
    </section>
  );
}

export default function SchoolFeatures({ kind, currentUser }) {
  const { t } = useLang();
  const [options, setOptions] = useState({ stages: [], classes: [], subjects: [], students: [], staff: [], homeworkList: [], bookList: [], itemList: [], gameList: [], questionList: [] });

  const loadOptions = useCallback(async () => {
    try {
      const requests = [api.get("/school/features/options")];
      const wanted = { homeworkList: "homework", bookList: "books", itemList: "inventory-items", gameList: "games", questionList: "questions" };
      const keys = Object.keys(wanted);
      for (const key of keys) requests.push(api.get(`/school/features/${wanted[key]}`).catch(() => null));
      const [base, ...lists] = await Promise.all(requests);
      const next = { ...base.data };
      keys.forEach((key, index) => { next[key] = lists[index]?.data?.items || []; });
      setOptions(next);
    } catch { /* options are best-effort; forms still render */ }
  }, []);

  useEffect(() => { if (kind !== "reports" && kind !== "backup") loadOptions(); }, [kind, loadOptions]);

  if (kind === "reports") return <ReportsSection />;
  if (kind === "backup") return <BackupSection currentUser={currentUser} />;
  const sections = PANELS[kind] || [];
  if (!sections.length) return <p>{t("قسم غير معروف.", "Unknown section.")}</p>;
  return (
    <div style={{ display: "grid", gap: 16 }}>
      {sections.map((key) => (
        <SubSection key={key} configKey={key} currentUser={currentUser} options={options} refreshOptions={loadOptions} />
      ))}
    </div>
  );
}
