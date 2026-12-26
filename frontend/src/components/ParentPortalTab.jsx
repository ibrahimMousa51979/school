import { useEffect, useState } from "react";
import api from "../api/axiosClient";
import SchoolBrandBanner from "./SchoolBrandBanner";
import ProfilePhoto from "./ProfilePhoto";
import PaymentTab from "./PaymentTab.jsx";

export default function ParentPortalTab() {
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
      if (active) setError(err.response?.data?.message || "Unable to load the parent portal.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  if (loading) return <p>Loading parent information...</p>;
  if (error) return <p role="alert" className="text-red-600">{error}</p>;
  return <section className="space-y-6">
    <SchoolBrandBanner />
    <header><h2>Parent Portal</h2><p>Linked students, attendance, exam marks, school fee invoices, and online payment.</p></header>
    <nav style={{ display: "flex", gap: 8, marginBottom: 12 }}>
      <button type="button" onClick={() => setActivePanel("overview")} style={{ padding: "6px 12px", border: "1px solid #cbd5e1", borderRadius: 6, background: activePanel === "overview" ? "#176b49" : "#fff", color: activePanel === "overview" ? "#fff" : "#17364b", cursor: "pointer" }}>Overview</button>
      <button type="button" onClick={() => setActivePanel("payments")} style={{ padding: "6px 12px", border: "1px solid #cbd5e1", borderRadius: 6, background: activePanel === "payments" ? "#176b49" : "#fff", color: activePanel === "payments" ? "#fff" : "#17364b", cursor: "pointer" }}>Online Payment</button>
    </nav>
    {activePanel === "payments" ? <PaymentTab currentUser={{ _id: null, role: "parent" }} /> : (
      <>
    <section><h3>My students</h3>{data.students.length ? <ul>{data.students.map((student) => <li key={student._id} style={{display:"flex",alignItems:"center",gap:10,marginBlock:8}}><ProfilePhoto imagePath={"/school/profile-photos/students/"+student._id} name={student.firstName} size={40}/><span>{student.firstName} {student.lastName} · {student.admissionNumber} · {student.classroom?.name} {student.classroom?.section}</span></li>)}</ul> : <p>No students are linked to this parent account. Contact school reception.</p>}</section>
    <section><h3>Attendance</h3>{data.records.length ? <ul>{data.records.slice(0, 100).map((item) => <li key={item._id}>{item.date} · {item.student?.firstName} {item.student?.lastName} · {item.status} · {item.checkIn ? new Date(item.checkIn).toLocaleTimeString() : "—"}{item.checkOut ? " to " + new Date(item.checkOut).toLocaleTimeString() : ""}</li>)}</ul> : <p>No attendance records.</p>}</section>
    <section><h3>Exam marks</h3>{data.marks.length ? <ul>{data.marks.map((item) => <li key={item._id}>{item.student?.firstName} · {item.exam?.subject?.name || item.exam?.name}: {item.marks}/{item.exam?.maxMarks} ({item.letterGrade})</li>)}</ul> : <p>No exam marks available.</p>}</section>
    <section><h3>Invoices</h3>{data.invoices.length ? <ul>{data.invoices.map((item) => <li key={item._id}>{item.invoiceNumber} · {item.description} · {item.currency} {item.amount} · paid {item.paidAmount} · {item.status} · due {String(item.dueDate).slice(0, 10)}</li>)}</ul> : <p>No invoices.</p>}</section>
      </>
    )}
  </section>;
}

