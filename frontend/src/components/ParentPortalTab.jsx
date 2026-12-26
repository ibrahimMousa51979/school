import { useEffect, useState } from "react";
import api from "../api/axiosClient";
import SchoolBrandBanner from "./SchoolBrandBanner";
import ProfilePhoto from "./ProfilePhoto";
import PaymentTab from "./PaymentTab.jsx";
import SchoolTests from "./SchoolTests.jsx";
import { sectionTheme, sectionStyle } from "../utils/sectionTheme.js";

function SectionTitle({ id, children }) { const { Icon } = sectionTheme(id); return <h3 className="section-title" style={sectionStyle(id)}><span className="section-title-icon"><Icon size={20} /></span>{children}</h3>; }

export default function ParentPortalTab() {
  const lang = String(localStorage.getItem("school_lang") || "ar").toLowerCase().startsWith("ar") ? "ar" : "en";
  const locale = lang === "ar" ? "ar-AE" : "en-US";
  const attendanceStatusLabel = (value) => ({
    present: lang === "ar" ? "حاضر" : "Present",
    absent: lang === "ar" ? "غائب" : "Absent",
    late: lang === "ar" ? "متأخر" : "Late",
    excused: lang === "ar" ? "غياب بعذر" : "Excused",
  }[value] || value);
  const invoiceStatusLabel = (value) => ({
    paid: lang === "ar" ? "مدفوعة" : "Paid",
    unpaid: lang === "ar" ? "غير مدفوعة" : "Unpaid",
    partial: lang === "ar" ? "مدفوعة جزئيًا" : "Partially paid",
    partially_paid: lang === "ar" ? "مدفوعة جزئيًا" : "Partially paid",
    pending: lang === "ar" ? "قيد الانتظار" : "Pending",
    overdue: lang === "ar" ? "متأخرة" : "Overdue",
    cancelled: lang === "ar" ? "ملغاة" : "Cancelled",
    draft: lang === "ar" ? "مسودة" : "Draft",
    issued: lang === "ar" ? "صادرة" : "Issued",
  }[value] || value);
  const formatDate = (value) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? String(value ?? "") : date.toLocaleDateString(locale);
  };
  const [data, setData] = useState({ students: [], records: [], marks: [], invoices: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activePanel, setActivePanel] = useState("overview");
  useEffect(() => {
    let active = true;
    Promise.all([
      api.get("/school/parent/children"),
      api.get("/school/parent/attendance"),
      api.get("/school/parent/marks"),
      api.get("/school/parent/invoices"),
    ]).then(([children, attendance, marks, invoices]) => {
      if (active) setData({
        students: children.data.students || [],
        records: attendance.data.records || [],
        marks: marks.data.marks || [],
        invoices: invoices.data.invoices || [],
      });
    }).catch((err) => {
      if (active) setError(err.response?.data?.message || (lang === "ar" ? "تعذّر تحميل بوابة ولي الأمر." : "Unable to load the parent portal."));
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading) return <p className="state-msg loading-msg">{lang === "ar" ? "جارٍ تحميل معلومات ولي الأمر..." : "Loading parent information..."}</p>;
  if (error) return <p role="alert" className="text-red-600">{error}</p>;
  return <section className="space-y-6">
    <SchoolBrandBanner />
    <header><h2>{lang === "ar" ? "بوابة ولي الأمر" : "Parent Portal"}</h2><p>{lang === "ar" ? "الطلاب المرتبطون، والحضور، ودرجات الامتحانات، وفواتير الرسوم المدرسية، والدفع عبر الإنترنت." : "Linked students, attendance, exam marks, school fee invoices, and online payment."}</p></header>
    <nav style={{ display: "flex", gap: 8, marginBottom: 12 }}>
      <button type="button" onClick={() => setActivePanel("overview")} style={{ padding: "6px 12px", border: "1px solid #cbd5e1", borderRadius: 6, background: activePanel === "overview" ? "#176b49" : "#fff", color: activePanel === "overview" ? "#fff" : "#17364b", cursor: "pointer" }}>{lang === "ar" ? "نظرة عامة" : "Overview"}</button>
      <button type="button" onClick={() => setActivePanel("payments")} style={{ padding: "6px 12px", border: "1px solid #cbd5e1", borderRadius: 6, background: activePanel === "payments" ? "#176b49" : "#fff", color: activePanel === "payments" ? "#fff" : "#17364b", cursor: "pointer" }}>{lang === "ar" ? "الدفع عبر الإنترنت" : "Online Payment"}</button>
      <button type="button" onClick={() => setActivePanel("tests")} style={{ padding: "6px 12px", border: "1px solid #cbd5e1", borderRadius: 6, background: activePanel === "tests" ? "#176b49" : "#fff", color: activePanel === "tests" ? "#fff" : "#17364b", cursor: "pointer" }}>{lang === "ar" ? "الاختبارات" : "Tests"}</button>
    </nav>
    {activePanel === "payments" ? <PaymentTab currentUser={{ _id: null, role: "parent" }} /> : activePanel === "tests" ? <SchoolTests currentUser={{ _id: null, role: "parent" }} /> : (
      <>
    <section><SectionTitle id="students">{lang === "ar" ? "الطلاب المرتبطون بي" : "My students"}</SectionTitle>{data.students.length ? <ul>{data.students.map((student) => <li key={student._id} style={{display:"flex",alignItems:"center",gap:10,marginBlock:8}}><ProfilePhoto imagePath={"/school/profile-photos/students/"+student._id} name={student.firstName} size={40}/><span>{student.firstName} {student.lastName} · {student.admissionNumber} · {student.classroom?.name} {student.classroom?.section}</span></li>)}</ul> : <p>{lang === "ar" ? "لا يوجد طلاب مرتبطون بحساب ولي الأمر هذا. تواصل مع مكتب استقبال المدرسة." : "No students are linked to this parent account. Contact school reception."}</p>}</section>
    <section><SectionTitle id="attendance">{lang === "ar" ? "الحضور" : "Attendance"}</SectionTitle>{data.records.length ? <ul>{data.records.slice(0, 100).map((item) => <li key={item._id}>{formatDate(item.date)} · {item.student?.firstName} {item.student?.lastName} · {attendanceStatusLabel(item.status)} · {item.checkIn ? new Date(item.checkIn).toLocaleTimeString(locale) : "—"}{item.checkOut ? (lang === "ar" ? " إلى " : " to ") + new Date(item.checkOut).toLocaleTimeString(locale) : ""}</li>)}</ul> : <p>{lang === "ar" ? "لا توجد سجلات حضور." : "No attendance records."}</p>}</section>
    <section><SectionTitle id="marks">{lang === "ar" ? "درجات الامتحانات" : "Exam marks"}</SectionTitle>{data.marks.length ? <ul>{data.marks.map((item) => <li key={item._id}>{item.student?.firstName} · {item.exam?.subject?.name || item.exam?.name}: {item.marks}/{item.exam?.maxMarks} ({item.letterGrade})</li>)}</ul> : <p>{lang === "ar" ? "لا توجد درجات امتحانات متاحة." : "No exam marks available."}</p>}</section>
    <section><SectionTitle id="finance">{lang === "ar" ? "الفواتير" : "Invoices"}</SectionTitle>{data.invoices.length ? <ul>{data.invoices.map((item) => <li key={item._id}>{item.invoiceNumber} · {item.description} · {item.currency} {item.amount} · {lang === "ar" ? "المدفوع" : "paid"} {item.paidAmount} · {invoiceStatusLabel(item.status)} · {lang === "ar" ? "تاريخ الاستحقاق" : "due"} {formatDate(item.dueDate)}</li>)}</ul> : <p>{lang === "ar" ? "لا توجد فواتير." : "No invoices."}</p>}</section>
      </>
    )}
  </section>;
}
