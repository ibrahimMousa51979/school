import { useEffect, useState } from "react";
import { Calendar, Star, School, GraduationCap, Football, PartyPopper } from "lucide-react";
import api from "../api/axiosClient.js";

const typeIcons = {
  holiday: <Star size={16} color="#f59e0b" />,
  exam: <GraduationCap size={16} color="#176b49" />,
  event: <School size={16} color="#1e40af" />,
  break: <Football size={16} color="#059669" />,
  parent_teacher: <PartyPopper size={16} color="#7c3aed" />,
  sports: <Football size={16} color="#059669" />,
  other: <Calendar size={16} color="#6b7280" />,
};

const typeLabels = {
  ar: { holiday: "إجازة", exam: "امتحان", event: "حدث", break: "إجازة منتصف الفصل", parent_teacher: "اجتماع أولياء الأمور والمعلمين", sports: "رياضة", other: "آخر" },
  en: { holiday: "Holiday", exam: "Exam", event: "Event", break: "Break", parent_teacher: "Parent-Teacher", sports: "Sports", other: "Other" },
};

export default function AcademicCalendar({ currentUser }) {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const lang = String(localStorage.getItem("school_lang") || "ar").toLowerCase().startsWith("ar") ? "ar" : "en";

  useEffect(() => {
    let active = true;
    api.get("/school/calendar?limit=200")
      .then((r) => { if (active) setEvents(r.data.events || []); setLoading(false); })
      .catch((err) => { if (active) { setError(err.response?.data?.message || (lang === "ar" ? "تعذّر تحميل التقويم." : "Unable to load calendar.")); setLoading(false); } });
    return () => { active = false; };
  }, [lang]);

  if (loading) return <p>{lang === "ar" ? "جارٍ تحميل التقويم..." : "Loading calendar..."}</p>;
  if (error) return <p role="alert" style={{ color: "#b91c1c" }}>{error}</p>;

  const now = new Date();
  const upcoming = events.filter((e) => new Date(e.endDate) >= now).slice(0, 10);

  return (
    <section style={{ display: "grid", gap: "16px", padding: 20 }}>
      <header style={{ display: "flex", alignItems: "center", gap: 8, borderBottom: "1px solid #e2e8f0", paddingBottom: 10 }}>
        <Calendar size={20} color="#176b49" />
        <h2 style={{ margin: 0 }}>{lang === "ar" ? "التقويم الأكاديمي" : "Academic Calendar"}</h2>
      </header>

      {error && <p role="alert" style={{ color: "#b91c1c", fontSize: "0.9rem" }}>{error}</p>}

      <h3 style={{ margin: "0 0 10px 0", fontSize: "0.9rem", color: "#577080" }}>{lang === "ar" ? "الأحداث القادمة" : "Upcoming Events"}</h3>

      {upcoming.length === 0 && (
        <p style={{ color: "#6a7e8c", textAlign: "center" }}>{lang === "ar" ? "لا توجد أحداث قادمة." : "No upcoming events."}</p>
      )}

      <div style={{ display: "grid", gap: 10 }}>
        {upcoming.map((ev) => {
          const tl = typeLabels[lang][ev.type] || ev.type;
          const title = lang === "ar" && ev.titleAr ? ev.titleAr : ev.title;
          const desc = lang === "ar" && ev.descriptionAr ? ev.descriptionAr : ev.description;
          const start = new Date(ev.startDate).toLocaleDateString(lang === "ar" ? "ar-AE" : "en-US");
          const end = new Date(ev.endDate).toLocaleDateString(lang === "ar" ? "ar-AE" : "en-US");
          return (
            <div
              key={ev._id}
              style={{
                display: "flex", alignItems: "center", gap: 12, padding: 12,
                border: "1px solid #e2e8f0", borderRadius: 10, background: "#fff",
              }}
            >
              <div style={{ width: 40, height: 40, borderRadius: 8, background: "#f1f5f9", display: "grid", placeItems: "center", color: "#176b49" }}>
                {typeIcons[ev.type] || typeIcons.other}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 700 }}>{title}</div>
                <div style={{ fontSize: "0.85rem", color: "#6a7e8c" }}>{tl} · {start} {lang === "ar" ? "إلى" : "to"} {end}</div>
                {desc && <div style={{ fontSize: "0.8rem", color: "#577080", marginTop: 4 }}>{desc}</div>}
              </div>
              <span style={{ fontSize: "0.75rem", color: "#94a3b8", whiteSpace: "nowrap" }}>{ev.academicYear}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}