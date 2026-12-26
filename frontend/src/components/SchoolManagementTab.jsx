import { useCallback, useEffect, useState } from "react";
import { checkOutVisitor, createSchoolRecord, getSchoolData, recordInvoicePayment, saveAttendanceMethods, saveStudentMarks } from "../api/schoolApi";
import api from "../api/axiosClient";
import SchoolBrandBanner from "./SchoolBrandBanner";
import SchoolNursingTab from "./SchoolNursingTab";
import SapIntegrationPanel from "./SapIntegrationPanel";
import ProfilePhoto from "./ProfilePhoto";
import ChatRoom from "./ChatRoom";
import Announcements from "./Announcements";
import AcademicCalendar from "./AcademicCalendar";
import BehaviorTracker from "./BehaviorTracker";
import DocumentManager from "./DocumentManager";
import AuditLog from "./AuditLog";
import { Eye, EyeOff } from "lucide-react";

const panelNames = [
  ["overview", "Overview"], ["stages", "Stages"], ["classes", "Classes"],
  ["students", "Students"], ["guardians", "Parents / Guardians"],
  ["teachers", "Teachers"], ["supervisors", "Supervisors"], ["admins", "School Admins"],
  ["staff", "Staff Accounts"], ["subjects", "Subjects"], ["assignments", "Teaching Assignments"],
  ["timetable", "Timetable"], ["exams", "Exams"], ["marks", "Marks"],
  ["attendance", "Student Attendance"], ["transport", "Buses & Routes"],
  ["finance", "Accounting"], ["payments", "Payments"], ["sap", "SAP Integration"],
  ["announcements", "Announcements"], ["calendar", "Academic Calendar"], ["behavior", "Behavior Tracker"],
  ["documents", "Documents"], ["audit-log", "Audit Log"], ["visitors", "Visitors & Security"], ["nursing", "School Nursing"],
  ["chat", "School Chat"],
];

function Input({ label, name, value, onChange, type = "text", required = false, options, multiple = false, language = "en", className = "" }) { const [showPassword, setShowPassword] = useState(false);
  const common = { name, value, required, className, onChange: (event) => onChange(name, multiple ? Array.from(event.target.selectedOptions, (option) => option.value) : event.target.value), style: { width: "100%", padding: "9px", border: "1px solid #cbd5e1", borderRadius: "6px", ...(["subject-select", "period-select"].includes(className) ? { backgroundColor: "#dcfce7", borderColor: "#16a34a", color: "#14532d" } : {}) } };
  return <label style={{ display: "grid", gap: "5px", fontSize: "0.9rem" }}>{label}
    {options ? <select {...common} multiple={multiple}>{!multiple && <option value="">{language === "ar" ? "اختر..." : "Choose..."}</option>}{options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
      : type === "password" ? <div className="password-input"><input {...common} type={showPassword ? "text" : "password"} /><button type="button" className="password-toggle" aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} onClick={() => setShowPassword((value) => !value)}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div> : <input {...common} type={type} />}</label>;
}

function Records({ records, columns, highlightFailures = false }) {
  if (!records?.length) return <p>No records yet.</p>;
  return <div style={{ overflowX: "auto" }}><table style={{ borderCollapse: "collapse", width: "100%" }}>
    <thead><tr>{columns.map(([label]) => <th key={label} style={{ textAlign: "left", padding: "8px", borderBottom: "1px solid #cbd5e1" }}>{label}</th>)}</tr></thead>
    <tbody>{records.map((record) => <tr key={record._id} style={highlightFailures && Number(record.percentage) < 50 ? { backgroundColor: "#fee2e2", color: "#991b1b" } : undefined}>{columns.map(([label, value]) => <td key={label} style={{ padding: "8px", borderBottom: "1px solid #e2e8f0" }}>{value(record) ?? "â€”"}</td>)}</tr>)}</tbody>
  </table></div>;
}

export default function SchoolManagementTab({ user }) {
  const [panel, setPanel] = useState("overview");
  const [data, setData] = useState({ stages: [], classes: [], students: [], guardians: [], teachers: [], supervisors: [], staff: [], admins: [], subjects: [], assignments: [], timetable: [], exams: [], marks: [], attendance: [], buses: [], busRoutes: [], drivers: [], busSupervisors: [], transportAssignments: [], busTrips: [], invoices: [], transactions: [], visitors: [], dashboard: {} });
  const [form, setForm] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const role = String(user?.role || "").toLowerCase();
  const canManage = ["admin", "school_admin", "vice_principal"].includes(role);
  const canAccess = ["admin", "school_admin", "vice_principal", "teacher", "supervisor", "floor_supervisor", "transport_manager", "bus_supervisor", "driver", "accountant", "accounting_manager", "receptionist", "security", "nurse"].includes(role);
  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try { const loaded = await getSchoolData(String(user?.role || "").toLowerCase()); setData((current) => ({ ...current, ...loaded, dashboard: loaded.dashboard || current.dashboard || {} })); }
    catch (err) { setError(err.response?.data?.message || "Unable to load school records."); }
    finally { setLoading(false); }
  }, [user]);
  useEffect(() => {
    if (canAccess) void Promise.resolve().then(refresh);
  }, [canAccess, refresh]);

  const setValue = (name, value) => setForm((current) => ({ ...current, [name]: value }));
  async function submit(event, kind) {
    event.preventDefault();
    setSaving(true); setError(""); setNotice("");
    try {
      let payload = { ...form };
      if (kind === "classes") payload.capacity = Number(payload.capacity || 30);
      if (kind === "stages") payload.order = Number(payload.order);
      if (kind === "staff") {
        if (payload.specialties) payload.specialties = payload.specialties.split(",").map((item) => item.trim()).filter(Boolean);
      }
      if (kind === "staff") payload.role = payload.role || "teacher";
      if (kind === "timetable") { payload.teacher ||= user.id || user._id; payload.dayOfWeek = payload.dayOfWeek || "Monday"; }
      if (kind === "exams") {
        const selectedPeriod = payload.periodLabel || (payload.periodType === "monthly" ? "09" : "Term 1"); const month = String(selectedPeriod).padStart(2, "0");
        const monthLabel = new Intl.DateTimeFormat(uiLanguage, { month: "long" }).format(new Date(2026, Number(month) - 1, 1)); const startYear = Number(String(payload.academicYear || "").match(/\d{4}/)?.[0] || new Date().getFullYear()); const periodYear = Number(month) >= 9 ? startYear : startYear + 1;
        payload.term = payload.periodType === "monthly" ? `${periodYear}-${month}` : selectedPeriod; payload.periodLabel = payload.periodType === "monthly" ? `${monthLabel} ${periodYear}` : selectedPeriod; payload.termsPerYear = Number(payload.termsPerYear || 3);
        payload.assessmentComponents = { tasks: Number(payload.max_tasks ?? 10), reading: Number(payload.max_reading ?? 10), homework: Number(payload.max_homework ?? 10), participation: Number(payload.max_participation ?? 10), finalExam: Number(payload.max_finalExam ?? 60) };
        delete payload.max_tasks; delete payload.max_reading; delete payload.max_homework; delete payload.max_participation; delete payload.max_finalExam;
      }
      if (kind === "bus-routes" && typeof payload.stopsText === "string") {
        payload.stops = payload.stopsText.split(",").map((name, index) => ({ name: name.trim(), order: index + 1 })).filter((item) => item.name);
        delete payload.stopsText;
      }
      if (kind === "buses") payload.capacity = Number(payload.capacity || 40);
      if (kind === "finance/transactions") { payload.kind ||= "expense"; payload.amount = Number(payload.amount); }
      if (kind === "finance/invoices") payload.amount = Number(payload.amount);
      const result = await createSchoolRecord(kind, payload);
      setForm({});
      setNotice(result.staff?.employeeId ? `Account created. Staff ID: ${result.staff.employeeId}` : result.guardian?.guardianId ? `Parent account created. ID: ${result.guardian.guardianId}` : result.student?.admissionNumber ? `Student enrolled. ID: ${result.student.admissionNumber}` : "Saved successfully.");
      await refresh();
    } catch (err) { setError(err.response?.data?.message || "Unable to save this record."); }
    finally { setSaving(false); }
  }

  async function submitMarks(event) {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    try {
      const components = Object.fromEntries(["tasks", "reading", "homework", "participation", "finalExam"].map((key) => [key, Number(form[`score_${key}`] || 0)]));
      await saveStudentMarks({ exam: form.exam, marks: [{ student: form.student, components, comments: form.comments || "" }] });
      setNotice("Student mark saved."); setForm({}); await refresh();
    } catch (err) { setError(err.response?.data?.message || "Unable to save mark."); }
    finally { setSaving(false); }
  }

  async function payInvoice(event) {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    try {
      const result = await recordInvoicePayment(form.invoice, { amount: Number(form.paymentAmount), paymentMethod: form.paymentMethod || "cash" });
      setNotice(`Payment recorded: ${result.transaction?.reference || ""}`); setForm({}); await refresh();
    } catch (err) { setError(err.response?.data?.message || "Unable to record invoice payment."); }
    finally { setSaving(false); }
  }

  async function checkoutVisitor(id) {
    setError(""); setNotice("");
    try { await checkOutVisitor(id, true); setNotice("Visitor checked out and badge returned."); await refresh(); }
    catch (err) { setError(err.response?.data?.message || "Unable to check out visitor."); }
  }

  async function toggleStudentAttendanceMethod(method) {
    const active = data.attendanceSettings?.enabledMethods || ["MANUAL"];
    const next = active.includes(method) ? active.filter((item) => item !== method) : [...active, method];
    if (!next.length) { setError("At least one student attendance method must stay enabled."); return; }
    try { await saveAttendanceMethods(next); setData((current) => ({ ...current, attendanceSettings: { enabledMethods: next } })); }
    catch (err) { setError(err.response?.data?.message || "Unable to update attendance methods."); }
  }

  if (!canAccess) return <p>School access is not available for this account role.</p>;
  const stageOptions = data.stages.filter((stage) => stage.active).map((stage) => ({ value: stage._id, label: stage.name }));
  const classOptions = data.classes.filter((item) => item.active).map((item) => ({ value: item._id, label: `${item.stage?.name || ""} · ${item.name} ${item.section} · ${item.academicYear}` }));
  const guardianOptions = data.guardians.map((item) => ({ value: item._id, label: `${item.fullName} · ${item.phone}` }));
  const teacherOptions = data.teachers.map((item) => ({ value: item._id, label: `${item.name} · ${item.employeeId}` }));
  const supervisorOptions = data.supervisors.map((item) => ({ value: item._id, label: `${item.name} · ${item.employeeId}` }));
  const uiLanguage = String(localStorage.getItem("school_lang") || user?.language || "ar").toLowerCase().startsWith("ar") ? "ar" : "en";
  const subjectOrder = ["AR", "EN", "CHEM", "PHYS", "ISL", "SOC", "MUS", "PE", "MATH", "SCI", "BIO"];
  const subjectOptions = [...data.subjects].sort((a, b) => { const ai = subjectOrder.indexOf(a.code); const bi = subjectOrder.indexOf(b.code); return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi); }).map((item) => ({ value: item._id, label: `${uiLanguage === "ar" ? (item.nameAr || item.name) : (item.nameEn || item.name)} · ${item.code}` }));
  const studentOptions = data.students.map((item) => ({ value: item._id, label: `${item.firstName} ${item.lastName} · ${item.admissionNumber}` }));
  const examOptions = data.exams.map((item) => ({ value: item._id, label: `${item.name} · ${item.classroom?.name || ""} · ${item.term}` }));
  const selectedExam = data.exams.find((item) => item._id === form.exam);
  const legacyMax = Number(selectedExam?.maxMarks || 100); const selectedMaxima = selectedExam?.assessmentComponents || { tasks: Math.round(legacyMax*0.1), reading: Math.round(legacyMax*0.1), homework: Math.round(legacyMax*0.1), participation: Math.round(legacyMax*0.1), finalExam: legacyMax-Math.round(legacyMax*0.4) };
  const academicStartYear = Number(String(form.academicYear || "").match(/\d{4}/)?.[0] || new Date().getFullYear()); const schoolMonths = [9,10,11,12,1,2,3,4,5,6]; const monthOptions = schoolMonths.map((month) => ({ value: String(month).padStart(2, "0"), label: `${new Intl.DateTimeFormat(uiLanguage, { month: "long" }).format(new Date(2026, month - 1, 1))} ${month >= 9 ? academicStartYear : academicStartYear + 1}` }));
  const termCount = Number(form.termsPerYear || 3); const periodOptions = form.periodType === "monthly" ? monthOptions : Array.from({ length: termCount }, (_, index) => ({ value: `Term ${index + 1}`, label: `${uiLanguage === "ar" ? "\u0627\u0644\u0641\u0635\u0644" : "Term"} ${index + 1}` }));
  const assessmentTotal = ["tasks", "reading", "homework", "participation", "finalExam"].reduce((sum, key) => sum + Number(form[`max_${key === "finalExam" ? "finalExam" : key}`] ?? ({tasks:10,reading:10,homework:10,participation:10,finalExam:60}[key])), 0);
  const totalEntered = ["tasks", "reading", "homework", "participation", "finalExam"].reduce((sum, key) => sum + Number(form[`score_${key}`] || 0), 0);
  const totalPossible = Object.values(selectedMaxima).reduce((sum, value) => sum + Number(value || 0), 0);
  const busOptions = data.buses.map((item) => ({ value: item._id, label: `${item.busNumber} · ${item.plateNumber}` }));
  const routeOptions = data.busRoutes.map((item) => ({ value: item._id, label: item.name }));
  const driverOptions = data.drivers.map((item) => ({ value: item._id, label: `${item.name} · ${item.employeeId}` }));
  const busSupervisorOptions = data.busSupervisors.map((item) => ({ value: item._id, label: `${item.name} · ${item.employeeId}` }));
  const invoiceOptions = data.invoices.filter((item) => ["unpaid", "part_paid"].includes(item.status)).map((item) => ({ value: item._id, label: `${item.invoiceNumber} · ${item.student?.firstName} ${item.student?.lastName} · ${item.currency} ${item.amount - item.paidAmount}` }));
  const managementPanels = ["overview", "stages", "classes", "students", "guardians", "teachers", "supervisors", "staff", "subjects", "assignments"];
  const academicRoles = ["admin", "school_admin", "vice_principal", "teacher", "supervisor"];
  const visiblePanels = panelNames.filter(([id]) => {
    if (role === "nurse") return id === "nursing";
    if (id === "nursing") return ["admin", "school_admin", "vice_principal"].includes(role);
    if (id === "admins") return role === "admin";
    if (managementPanels.includes(id)) return canManage;
    if (["timetable", "exams", "marks"].includes(id)) return academicRoles.includes(role);
    if (id === "attendance") return ["admin", "school_admin", "vice_principal", "teacher", "supervisor", "floor_supervisor", "receptionist", "security"].includes(role);
    if (id === "transport") return ["admin", "school_admin", "vice_principal", "transport_manager", "bus_supervisor", "driver"].includes(role);
    if (id === "finance" || id === "sap") return ["admin", "school_admin", "vice_principal", "accountant", "accounting_manager"].includes(role);
    if (id === "visitors") return ["admin", "school_admin", "vice_principal", "receptionist", "security"].includes(role);
    if (id === "payments") return ["admin", "school_admin", "vice_principal", "accountant", "accounting_manager", "parent"].includes(role);
    if (id === "announcements") return true;
    if (id === "calendar") return true;
    if (id === "behavior") return ["admin", "school_admin", "vice_principal", "teacher", "supervisor", "floor_supervisor", "parent"].includes(role);
    if (id === "documents") return true;
    if (id === "audit-log") return ["admin", "school_admin", "vice_principal", "accountant", "accounting_manager"].includes(role);
    if (id === "chat") return true;
    return true;
  });

  return <section style={{ display: "grid", gap: "16px" }}>
    <SchoolBrandBanner />
    <header><h2 style={{ marginBottom: 4 }}>School Management</h2><p>Create stages and classes, enroll students, register guardians and staff, and assign subjects.</p></header>
    <nav style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>{visiblePanels.map(([id, label]) =>
      <button key={id} type="button" onClick={() => { setPanel(id); setForm({}); setNotice(""); setError(""); }} className={panel === id ? "btn" : "btn btn-secondary"} style={{ marginTop: 0 }}>{label}</button>)}</nav>
    {error && <p role="alert" style={{ color: "#b91c1c" }}>{error}</p>}
    {notice && <p role="status" style={{ color: "#15803d" }}>{notice}</p>}
    {loading ? <p>Loading school data...</p> : <>
      {panel === "overview" && <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(140px,1fr))", gap: 12 }}>
        {Object.entries({ Stages: data.dashboard.stages, Classes: data.dashboard.classes, Students: data.dashboard.students, Guardians: data.dashboard.guardians, Teachers: data.dashboard.teachers, Supervisors: data.dashboard.supervisors, Subjects: data.dashboard.subjects }).map(([label, count]) =>
          <div key={label} className="form-card" style={{ marginBottom: 0, padding: 16 }}><small>{label}</small><div style={{ fontSize: 25, fontWeight: 700 }}>{count ?? 0}</div></div>)}
      </div>}
      {panel === "overview" && <section className="home-modules"><header><h3>School sections</h3><p>Open a section from here or use the navigation buttons above.</p></header><div className="home-module-grid">{visiblePanels.filter(([id]) => id !== "overview").map(([id, label]) => <button key={id} type="button" className="home-module-card" onClick={() => { setPanel(id); setForm({}); setNotice(""); setError(""); }}><strong>{label}</strong><span>Open section</span></button>)}</div></section>}
      {panel === "overview" && <p>Bus fleet: {data.dashboard.buses || 0} · Visitors currently inside: {data.dashboard.visitorsInside || 0} · Unpaid invoices: {data.dashboard.unpaidInvoices || 0}</p>}
      {panel === "stages" && <><form onSubmit={(e) => submit(e, "stages")} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 10, alignItems: "end" }}>
        <Input label="Stage name" name="name" value={form.name || ""} onChange={setValue} required />
        <Input label="Code" name="code" value={form.code || ""} onChange={setValue} required />
        <Input label="Order" name="order" type="number" value={form.order || ""} onChange={setValue} required />
        <Input label="Description" name="description" value={form.description || ""} onChange={setValue} />
        <button disabled={saving} className="btn" style={{ marginTop: 0 }}>{saving ? "Saving..." : "Add stage"}</button>
      </form><Records records={data.stages} columns={[["Order", (x) => x.order], ["Stage", (x) => x.name], ["Code", (x) => x.code], ["Status", (x) => x.active ? "Active" : "Inactive"]]} /></>}
      {panel === "classes" && <><form onSubmit={(e) => submit(e, "classes")} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 10, alignItems: "end" }}>
        <Input label="Stage" name="stage" value={form.stage || ""} onChange={setValue} options={stageOptions} required />
        <Input label="Grade / class name" name="name" value={form.name || ""} onChange={setValue} required />
        <Input label="Section" name="section" value={form.section || "A"} onChange={setValue} required />
        <Input label="Academic year (e.g. 2026-2027)" name="academicYear" value={form.academicYear || ""} onChange={setValue} required />
        <Input label="Room" name="room" value={form.room || ""} onChange={setValue} />
        <Input label="Capacity" name="capacity" type="number" value={form.capacity || "30"} onChange={setValue} required />
        <Input label="Class supervisor (optional)" name="supervisor" value={form.supervisor || ""} onChange={setValue} options={supervisorOptions.filter((x) => data.staff.some((s) => s._id === x.value && s.role === "supervisor"))} />
        <Input label="Floor supervisor (optional)" name="floorSupervisor" value={form.floorSupervisor || ""} onChange={setValue} options={supervisorOptions.filter((x) => data.staff.some((s) => s._id === x.value && s.role === "floor_supervisor"))} />
        <button disabled={saving} className="btn" style={{ marginTop: 0 }}>Add class</button>
      </form><Records records={data.classes} columns={[["Stage", (x) => x.stage?.name], ["Class", (x) => `${x.name} · ${x.section}`], ["Academic year", (x) => x.academicYear], ["Class teacher", (x) => x.classTeacher?.name], ["Supervisor", (x) => x.supervisor?.name], ["Capacity", (x) => x.capacity]]} /></>}
      {panel === "students" && <><form onSubmit={(e) => submit(e, "students")} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 10, alignItems: "end" }}>
        <Input label="Admission number (generated if blank)" name="admissionNumber" value={form.admissionNumber || ""} onChange={setValue} />
        <Input label="First name" name="firstName" value={form.firstName || ""} onChange={setValue} required />
        <Input label="Middle name" name="middleName" value={form.middleName || ""} onChange={setValue} />
        <Input label="Last name" name="lastName" value={form.lastName || ""} onChange={setValue} required />
        <Input label="Date of birth" name="dateOfBirth" type="date" value={form.dateOfBirth || ""} onChange={setValue} required />
        <Input label="Gender" name="gender" value={form.gender || "unspecified"} onChange={setValue} options={[{ value: "female", label: "Female" }, { value: "male", label: "Male" }, { value: "unspecified", label: "Unspecified" }]} />
        <Input label="Class" name="classroom" value={form.classroom || ""} onChange={setValue} options={classOptions} required />
        <Input label="Guardians (select multiple)" name="guardians" value={form.guardians || []} onChange={setValue} options={guardianOptions} multiple />
        <Input label="Address" name="address" value={form.address || ""} onChange={setValue} />
        <Input label="Medical notes" name="medicalNotes" value={form.medicalNotes || ""} onChange={setValue} />
        <button disabled={saving} className="btn" style={{ marginTop: 0 }}>Enroll student</button>
      </form><Records records={data.students} columns={[["Photo", (x) => <ProfilePhoto imagePath={"/school/profile-photos/students/"+x._id} uploadPath={"/school/profile-photos/students/"+x._id} name={x.firstName} canUpload={canManage} size={38}/>], ["Admission no.", (x) => x.admissionNumber], ["Student", (x) => `${x.firstName} ${x.lastName}`], ["Stage", (x) => x.stage?.name], ["Class", (x) => `${x.classroom?.name || ""} ${x.classroom?.section || ""}`], ["Year", (x) => x.academicYear], ["Status", (x) => x.status]]} /></>}
      {panel === "guardians" && <><form onSubmit={(e) => submit(e, "guardians")} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 10, alignItems: "end" }}>
        <Input label="Full name" name="fullName" value={form.fullName || ""} onChange={setValue} required />
        <Input label="Relationship" name="relationship" value={form.relationship || ""} onChange={setValue} required />
        <Input label="Phone" name="phone" value={form.phone || ""} onChange={setValue} required />
        <Input label="Secondary phone" name="secondaryPhone" value={form.secondaryPhone || ""} onChange={setValue} />
        <Input label="Email (parent login)" name="email" type="email" value={form.email || ""} onChange={setValue} required />
        <Input label="Initial password (10+ characters)" name="password" type="password" value={form.password || ""} onChange={setValue} required />
        <Input label="Address" name="address" value={form.address || ""} onChange={setValue} />
        <Input label="Occupation" name="occupation" value={form.occupation || ""} onChange={setValue} />
        <button disabled={saving} className="btn" style={{ marginTop: 0 }}>Register guardian</button>
      </form><Records records={data.guardians} columns={[["Name", (x) => x.fullName], ["Relationship", (x) => x.relationship], ["Phone", (x) => x.phone], ["Email", (x) => x.email], ["Students", (x) => x.students?.length]]} /></>}
      {["teachers", "supervisors"].includes(panel) && <><form onSubmit={(e) => submit(e, panel)} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 10, alignItems: "end" }}>
        <Input label="Full name" name="name" value={form.name || ""} onChange={setValue} required />
        <Input label="Email" name="email" type="email" value={form.email || ""} onChange={setValue} required />
        <Input label="Staff ID (generated if blank)" name="employeeId" value={form.employeeId || ""} onChange={setValue} />
        <Input label="Temporary password (10+ characters)" name="password" type="password" value={form.password || ""} onChange={setValue} required />
        <Input label="Department / specialization" name="department" value={form.department || ""} onChange={setValue} />
        <Input label="Job title" name="jobTitle" value={form.jobTitle || (panel === "teachers" ? "Teacher" : "Supervisor")} onChange={setValue} />
        <Input label="Phone" name="phone" value={form.phone || ""} onChange={setValue} />
        <button disabled={saving} className="btn" style={{ marginTop: 0 }}>Create account</button>
      </form><Records records={panel === "teachers" ? data.teachers : data.supervisors} columns={[["Name", (x) => x.name], ["Staff ID", (x) => x.employeeId], ["Department", (x) => x.department], ["Job title", (x) => x.jobTitle], ["Email", (x) => x.email]]} /></>}
      {panel === "admins" && String(user?.role).toLowerCase() === "admin" && <><form onSubmit={(e) => submit(e, "admins")} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 10, alignItems: "end" }}>
        <Input label="Full name" name="name" value={form.name || ""} onChange={setValue} required />
        <Input label="Email" name="email" type="email" value={form.email || ""} onChange={setValue} required />
        <Input label="Staff ID (generated if blank)" name="employeeId" value={form.employeeId || ""} onChange={setValue} />
        <Input label="Temporary password (10+ characters)" name="password" type="password" value={form.password || ""} onChange={setValue} required />
        <Input label="Phone" name="phone" value={form.phone || ""} onChange={setValue} />
        <button disabled={saving} className="btn" style={{ marginTop: 0 }}>Create school admin</button>
      </form><Records records={data.admins} columns={[["Name", (x) => x.name], ["Staff ID", (x) => x.employeeId], ["Email", (x) => x.email]]} /></>}
      {panel === "subjects" && <><form onSubmit={(e) => submit(e, "subjects")} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 10, alignItems: "end" }}>
        <Input label="Subject name" name="name" value={form.name || ""} onChange={setValue} required />
        <Input label="Subject code" name="code" value={form.code || ""} onChange={setValue} required />
        <Input label="Stage (optional)" name="stage" value={form.stage || ""} onChange={setValue} options={stageOptions} />
        <Input label="Description" name="description" value={form.description || ""} onChange={setValue} />
        <button disabled={saving} className="btn" style={{ marginTop: 0 }}>Add subject</button>
      </form><Records records={data.subjects} columns={[[uiLanguage === "ar" ? "المادة" : "Subject", (x) => uiLanguage === "ar" ? (x.nameAr || x.name) : (x.nameEn || x.name)], ["Code", (x) => x.code], ["Stage", (x) => x.stage?.name]]} /></>}
      {panel === "assignments" && <><form onSubmit={(e) => submit(e, "assignments")} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 10, alignItems: "end" }}>
        <Input label="Teacher" name="teacher" value={form.teacher || ""} onChange={setValue} options={teacherOptions} required />
        <Input label={uiLanguage === "ar" ? "المادة الدراسية" : "Subject"} language={uiLanguage} className="subject-select" name="subject" value={form.subject || ""} onChange={setValue} options={subjectOptions} required />
        <Input label="Class" name="classroom" value={form.classroom || ""} onChange={setValue} options={classOptions} required />
        <Input label="Academic year" name="academicYear" value={form.academicYear || ""} onChange={setValue} required />
        <button disabled={saving} className="btn" style={{ marginTop: 0 }}>Assign teacher</button>
      </form><Records records={data.assignments} columns={[["Teacher", (x) => x.teacher?.name], ["Subject", (x) => x.subject?.name], ["Class", (x) => `${x.classroom?.name || ""} ${x.classroom?.section || ""}`], ["Year", (x) => x.academicYear]]} /></>}
      {panel === "staff" && <><form onSubmit={(e) => submit(e, "staff")} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 10, alignItems: "end" }}>
        <Input label="Name" name="name" value={form.name || ""} onChange={setValue} required /><Input label="Email" name="email" type="email" value={form.email || ""} onChange={setValue} required />
        <Input label="Role" name="role" value={form.role || "teacher"} onChange={setValue} options={["vice_principal","teacher","supervisor","floor_supervisor","transport_manager","bus_supervisor","driver","accountant","accounting_manager","receptionist","security","cleaner","nurse"].map((x) => ({value:x,label:x.replaceAll("_"," ")}))} required />
        <Input label="Staff ID (auto if blank)" name="employeeId" value={form.employeeId || ""} onChange={setValue} /><Input label="Temporary password (10+ chars)" name="password" type="password" value={form.password || ""} onChange={setValue} required />
        <Input label="Department" name="department" value={form.department || ""} onChange={setValue} /><Input label="Specialties (comma separated)" name="specialties" value={form.specialties || ""} onChange={setValue} />
        <Input label="Phone" name="phone" value={form.phone || ""} onChange={setValue} /><button disabled={saving} className="btn" style={{marginTop:0}}>Create staff account</button>
      </form><Records records={data.staff} columns={[["Name",x=>x.name],["ID",x=>x.employeeId],["Role",x=>x.role],["Department",x=>x.department],["Specialties",x=>x.specialties?.join(", ")],["Email",x=>x.email]]}/></>}
      {panel === "timetable" && <><form onSubmit={(e)=>submit(e,"timetable")} style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:10,alignItems:"end"}}>
        <Input label="Class" name="classroom" value={form.classroom||""} onChange={setValue} options={classOptions} required/><Input label={uiLanguage === "ar" ? "المادة الدراسية" : "Subject"} language={uiLanguage} className="subject-select" name="subject" value={form.subject||""} onChange={setValue} options={subjectOptions} required/>
        {canManage&&<Input label="Teacher" name="teacher" value={form.teacher||""} onChange={setValue} options={teacherOptions} required/>}<Input label="Academic year" name="academicYear" value={form.academicYear||""} onChange={setValue} required/>
        <Input label="Day" name="dayOfWeek" value={form.dayOfWeek||"Monday"} onChange={setValue} options={["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"].map(x=>({value:x,label:x}))} required/>
        <Input label="Start" name="startTime" type="time" value={form.startTime||""} onChange={setValue} required/><Input label="End" name="endTime" type="time" value={form.endTime||""} onChange={setValue} required/><Input label="Room" name="room" value={form.room||""} onChange={setValue}/><button disabled={saving} className="btn" style={{marginTop:0}}>Add lesson</button>
      </form><Records records={data.timetable} columns={[["Day",x=>x.dayOfWeek],["Time",x=>`${x.startTime}â€“${x.endTime}`],["Class",x=>x.classroom?.name],["Subject",x=>x.subject?.name],["Teacher",x=>x.teacher?.name],["Room",x=>x.room]]}/></>}
      {panel === "exams" && <><form onSubmit={(e)=>submit(e,"exams")} style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:10,alignItems:"end"}}>
        <Input label="Exam name" name="name" value={form.name||""} onChange={setValue} required/><Input label="Class" name="classroom" value={form.classroom||""} onChange={setValue} options={classOptions} required/><Input label={uiLanguage === "ar" ? "المادة الدراسية" : "Subject"} language={uiLanguage} className="subject-select" name="subject" value={form.subject||""} onChange={setValue} options={subjectOptions} required/>
        <Input label="Academic year" name="academicYear" value={form.academicYear||""} onChange={setValue} required/>
        <Input label={uiLanguage === "ar" ? "\u0646\u0638\u0627\u0645 \u0627\u0644\u0641\u062a\u0631\u0629" : "Period type"} language={uiLanguage} className="period-select" name="periodType" value={form.periodType||"term"} onChange={(name,value)=>{setValue(name,value);setValue("periodLabel",value==="monthly"?"09":"Term 1");}} options={[{value:"monthly",label:uiLanguage==="ar"?"\u0634\u0647\u0631\u064a":"Monthly"},{value:"term",label:uiLanguage==="ar"?"\u0641\u0635\u0644 \u062f\u0631\u0627\u0633\u064a":"Term"}]}/>
        {form.periodType!=="monthly"&&<Input label={uiLanguage==="ar"?"\u0639\u062f\u062f \u0627\u0644\u0641\u0635\u0648\u0644":"Terms per year"} language={uiLanguage} className="period-select" name="termsPerYear" value={form.termsPerYear||"3"} onChange={(name,value)=>{setValue(name,value);setValue("periodLabel","Term 1");}} options={[2,3].map((count)=>({value:String(count),label:String(count)}))}/>}
        <Input label={form.periodType==="monthly"?(uiLanguage==="ar"?"\u0627\u0644\u0634\u0647\u0631":"Month"):(uiLanguage==="ar"?"\u0627\u0644\u0641\u0635\u0644 \u0627\u0644\u062f\u0631\u0627\u0633\u064a":"Term")} language={uiLanguage} className="period-select" name="periodLabel" value={form.periodLabel||(form.periodType==="monthly"?"01":"Term 1")} onChange={setValue} options={periodOptions} required/>
        <Input label="Exam date" name="examDate" type="date" value={form.examDate||""} onChange={setValue} required/>
        <Input label="Max tasks" name="max_tasks" type="number" value={form.max_tasks??"10"} onChange={setValue} required/><Input label="Max reading" name="max_reading" type="number" value={form.max_reading??"10"} onChange={setValue} required/><Input label="Max homework" name="max_homework" type="number" value={form.max_homework??"10"} onChange={setValue} required/><Input label="Max class participation" name="max_participation" type="number" value={form.max_participation??"10"} onChange={setValue} required/><Input label="Max final exam" name="max_finalExam" type="number" value={form.max_finalExam??"60"} onChange={setValue} required/>
        <small>{uiLanguage==="ar"?"\u064a\u062c\u0628 \u0623\u0646 \u064a\u0633\u0627\u0648\u064a \u0645\u062c\u0645\u0648\u0639 \u0627\u0644\u062d\u062f\u0648\u062f 100":"Assessment maxima must total 100"}: {assessmentTotal}/100</small><button disabled={saving||assessmentTotal!==100} className="btn" style={{marginTop:0}}>Create exam</button>
      </form><Records records={data.exams} columns={[["Exam",x=>x.name],["Class",x=>x.classroom?.name],["Subject",x=>x.subject?.name],["Period",x=>x.periodLabel||x.term],["Date",x=>new Date(x.examDate).toLocaleDateString()],["Maximum",x=>x.maxMarks]]}/></>}

      {panel === "marks" && <><form onSubmit={submitMarks} style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:10,alignItems:"end"}}><Input label="Exam" name="exam" value={form.exam||""} onChange={setValue} options={examOptions} required/><Input label="Student" name="student" value={form.student||""} onChange={setValue} options={studentOptions} required/><Input label={`Tasks (max ${selectedMaxima.tasks})`} name="score_tasks" type="number" value={form.score_tasks??"0"} onChange={setValue} required/><Input label={`Reading (max ${selectedMaxima.reading})`} name="score_reading" type="number" value={form.score_reading??"0"} onChange={setValue} required/><Input label={`Homework (max ${selectedMaxima.homework})`} name="score_homework" type="number" value={form.score_homework??"0"} onChange={setValue} required/><Input label={`Class participation (max ${selectedMaxima.participation})`} name="score_participation" type="number" value={form.score_participation??"0"} onChange={setValue} required/><Input label={`Final exam (max ${selectedMaxima.finalExam})`} name="score_finalExam" type="number" value={form.score_finalExam??"0"} onChange={setValue} required/><strong>Total: {totalEntered} / {totalPossible} ({totalPossible?((totalEntered/totalPossible)*100).toFixed(1):0}%)</strong><Input label="Comment" name="comments" value={form.comments||""} onChange={setValue}/><button disabled={saving||!selectedExam} className="btn" style={{marginTop:0}}>Save mark</button></form><Records records={data.marks} highlightFailures columns={[["Student",x=>`${x.student?.firstName||""} ${x.student?.lastName||""}`],["Exam",x=>x.exam?.name],["Tasks",x=>x.components?.tasks], ["Reading",x=>x.components?.reading], ["Homework",x=>x.components?.homework], ["Class participation",x=>x.components?.participation], ["Final exam",x=>x.components?.finalExam], ["Total",x=>x.marks],["%",x=>x.percentage],["Grade",x=>x.letterGrade],[uiLanguage==="ar"?"\u0627\u0644\u0646\u062a\u064a\u062c\u0629":"Result",x=>Number(x.percentage)>=50?(uiLanguage==="ar"?"\u0646\u0627\u062c\u062d":"Passed"):(uiLanguage==="ar"?"\u0631\u0627\u0633\u0628":"Failed")]]}/></>}
      {panel === "attendance" && <><form onSubmit={async(e)=>{e.preventDefault();setSaving(true);setError("");try{const entries=data.students.filter(x=>String(x.classroom?._id||x.classroom)===String(form.classroom)).map(x=>({student:x._id,status:form[`status_${x._id}`]||"Present"}));if(!entries.length)throw new Error("No students are loaded for this class.");await api.post("/school/student-attendance/roll-call",{classroom:form.classroom,date:form.date||new Date().toISOString().slice(0,10),entries});setNotice(`Attendance saved for ${entries.length} students.`);await refresh();}catch(err){setError(err.response?.data?.message||err.message||"Unable to save roll call.")}finally{setSaving(false)}}} style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:10,alignItems:"end"}}><Input label="Class" name="classroom" value={form.classroom||""} onChange={setValue} options={classOptions} required/><Input label="Date" name="date" type="date" value={form.date||new Date().toISOString().slice(0,10)} onChange={setValue}/><button type="button" className="btn btn-secondary" style={{marginTop:0}} onClick={()=>setForm(x=>({...x,attendanceClass:x.classroom}))}>Choose class list</button><button disabled={saving} className="btn" style={{marginTop:0}}>Save roll call</button></form>{form.attendanceClass&&data.students.filter(x=>String(x.classroom?._id||x.classroom)===String(form.attendanceClass)).map(x=><div key={x._id} style={{display:"flex",justifyContent:"space-between",gap:10,padding:8,borderBottom:"1px solid #ddd"}}><span>{x.admissionNumber} · {x.firstName} {x.lastName}</span><select aria-label={`Attendance status for ${x.firstName} ${x.lastName}`} value={form[`status_${x._id}`]||"Present"} onChange={e=>setValue(`status_${x._id}`,e.target.value)}>{["Present","Absent","Late","Excused"].map(s=><option key={s}>{s}</option>)}</select></div>)}<p>Entry and exit scans are logged separately so students can leave and return during the day.</p><Records records={data.attendance} columns={[["Date",x=>x.date],["Student",x=>`${x.student?.firstName||""} ${x.student?.lastName||""}`],["Class",x=>x.classroom?.name],["Status",x=>x.status],["In",x=>x.checkIn&&new Date(x.checkIn).toLocaleTimeString()],["Out",x=>x.checkOut&&new Date(x.checkOut).toLocaleTimeString()]]}/>{canManage&&<><h3>Enabled registration methods</h3>{["MANUAL","BARCODE_QR","HAND_BIOMETRIC","FACE_BIOMETRIC"].map(method=><label key={method} style={{marginInlineEnd:16}}><input type="checkbox" checked={(data.attendanceSettings?.enabledMethods||["MANUAL"]).includes(method)} onChange={()=>toggleStudentAttendanceMethod(method)}/> {method}</label>)}</>}</>}
      {panel === "transport" && <><form onSubmit={(e)=>submit(e,"buses")} style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:10,alignItems:"end"}}><Input label="Bus number" name="busNumber" value={form.busNumber||""} onChange={setValue} required/><Input label="Plate number" name="plateNumber" value={form.plateNumber||""} onChange={setValue} required/><Input label="Capacity" name="capacity" type="number" value={form.capacity||"40"} onChange={setValue} required/><Input label="Driver" name="driver" value={form.driver||""} onChange={setValue} options={driverOptions}/><Input label="Bus supervisor" name="supervisor" value={form.supervisor||""} onChange={setValue} options={busSupervisorOptions}/><Input label="Route" name="route" value={form.route||""} onChange={setValue} options={routeOptions}/><button className="btn" style={{marginTop:0}}>Add bus</button></form><form onSubmit={(e)=>submit(e,"bus-routes")} style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:10,marginBlock:12,alignItems:"end"}}><Input label="Route name" name="name" value={form.name||""} onChange={setValue} required/><Input label="Area" name="area" value={form.area||""} onChange={setValue}/><Input label="Stops (comma separated)" name="stopsText" value={form.stopsText||""} onChange={setValue} required/><button className="btn" style={{marginTop:0}}>Add route</button></form><form onSubmit={(e)=>submit(e,"transport-assignments")} style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:10,alignItems:"end"}}><Input label="Student" name="student" value={form.student||""} onChange={setValue} options={studentOptions} required/><Input label="Bus" name="bus" value={form.bus||""} onChange={setValue} options={busOptions} required/><Input label="Route" name="route" value={form.route||""} onChange={setValue} options={routeOptions} required/><Input label="Stop" name="stopName" value={form.stopName||""} onChange={setValue} required/><button className="btn" style={{marginTop:0}}>Assign student</button></form><Records records={data.buses} columns={[["Bus",x=>x.busNumber],["Plate",x=>x.plateNumber],["Capacity",x=>x.capacity],["Driver",x=>x.driver?.name],["Supervisor",x=>x.supervisor?.name],["Route",x=>x.route?.name]]}/><Records records={data.transportAssignments} columns={[["Student",x=>`${x.student?.firstName||""} ${x.student?.lastName||""}`],["Bus",x=>x.bus?.busNumber],["Route",x=>x.route?.name],["Stop",x=>x.stopName]]}/></>}
      {panel === "finance" && <><p>Income: {data.financeDashboard?.income||0} · Expenses: {data.financeDashboard?.expenses||0} · Receivables: {data.financeDashboard?.receivables||0}</p><form onSubmit={(e)=>submit(e,"finance/invoices")} style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:10,alignItems:"end"}}><Input label="Student" name="student" value={form.student||""} onChange={setValue} options={studentOptions} required/><Input label="Year" name="academicYear" value={form.academicYear||""} onChange={setValue} required/><Input label="Term" name="term" value={form.term||""} onChange={setValue} required/><Input label="Description" name="description" value={form.description||""} onChange={setValue} required/><Input label="Amount" name="amount" type="number" value={form.amount||""} onChange={setValue} required/><Input label="Due date" name="dueDate" type="date" value={form.dueDate||""} onChange={setValue} required/><button className="btn" style={{marginTop:0}}>Create invoice</button></form><form onSubmit={(e)=>submit(e,"finance/transactions")} style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:10,marginBlock:12,alignItems:"end"}}><Input label="Type" name="kind" value={form.kind||"expense"} onChange={setValue} options={[{value:"income",label:"Income"},{value:"expense",label:"Expense"}]}/><Input label="Category" name="category" value={form.category||""} onChange={setValue} required/><Input label="Description" name="description" value={form.description||""} onChange={setValue} required/><Input label="Amount" name="amount" type="number" value={form.amount||""} onChange={setValue} required/><button className="btn" style={{marginTop:0}}>Post transaction</button></form><form onSubmit={payInvoice} style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:10,alignItems:"end"}}><Input label="Invoice" name="invoice" value={form.invoice||""} onChange={setValue} options={invoiceOptions} required/><Input label="Payment amount" name="paymentAmount" type="number" value={form.paymentAmount||""} onChange={setValue} required/><Input label="Method" name="paymentMethod" value={form.paymentMethod||"cash"} onChange={setValue} options={["cash","card","bank_transfer","other"].map(x=>({value:x,label:x}))}/><button className="btn" style={{marginTop:0}}>Record payment</button></form><Records records={data.invoices} columns={[["Invoice",x=>x.invoiceNumber],["Student",x=>`${x.student?.firstName||""} ${x.student?.lastName||""}`],["Amount",x=>`${x.currency} ${x.amount}`],["Paid",x=>x.paidAmount],["Status",x=>x.status],["Due",x=>new Date(x.dueDate).toLocaleDateString()]]}/><Records records={data.transactions} columns={[["Reference",x=>x.reference],["Type",x=>x.kind],["Category",x=>x.category],["Description",x=>x.description],["Amount",x=>`${x.currency} ${x.amount}`]]}/></>}
      {panel === "visitors" && <><form onSubmit={(e)=>submit(e,"visitors/check-in")} style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:10,alignItems:"end"}}><Input label="Visitor name" name="fullName" value={form.fullName||""} onChange={setValue} required/><Input label="Phone" name="phone" value={form.phone||""} onChange={setValue}/><Input label="Organization" name="organization" value={form.organization||""} onChange={setValue}/><Input label="Purpose" name="purpose" value={form.purpose||""} onChange={setValue} required/><Input label="Host employee (optional)" name="host" value={form.host||""} onChange={setValue}/><button className="btn" style={{marginTop:0}}>Register visitor / issue badge</button></form><Records records={data.visitors} columns={[["Visitor ID",x=>x.visitorNumber],["Name",x=>x.fullName],["Purpose",x=>x.purpose],["Check-in",x=>new Date(x.checkedInAt).toLocaleString()],["Status",x=>x.status],["Action",x=>x.status==="inside"?<button type="button" onClick={()=>checkoutVisitor(x._id)}>Check out</button>:"â€”"]]}/></>}
      {panel === "nursing" && <SchoolNursingTab user={user} />}
      {panel === "sap" && <SapIntegrationPanel transactions={data.transactions} onRefresh={refresh} />}
      {panel === "announcements" && <Announcements currentUser={user} />}
      {panel === "calendar" && <AcademicCalendar currentUser={user} />}
      {panel === "behavior" && <BehaviorTracker currentUser={user} />}
      {panel === "documents" && <DocumentManager currentUser={user} />}
      {panel === "audit-log" && <AuditLog currentUser={user} />}
      {panel === "chat" && <ChatRoom currentUser={user} />}
      {panel === "payments" && <div style={{ padding: 20, color: "#6a7e8c" }}>{(localStorage.getItem("school_lang") || "ar") === "ar" ? "انتقل إلى بوابة الدفع من القائمة الرئيسية." : "Go to the payment portal from the main menu."}</div>}
    </>}
  </section>;
}





