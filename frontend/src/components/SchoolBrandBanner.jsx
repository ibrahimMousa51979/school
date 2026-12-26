import { useState } from "react";
import { GraduationCap } from "lucide-react";

export default function SchoolBrandBanner() {
  const lang = String(localStorage.getItem("school_lang") || "ar").toLowerCase().startsWith("ar") ? "ar" : "en";
  const schoolName = lang === "ar" ? "مدرسة الروضة المحمدية الدولية" : "Al Rawda Al Muhammadiyah International School";
  const [campusPhoto, setCampusPhoto] = useState(true);
  const [boyPhoto, setBoyPhoto] = useState(true);
  const [girlPhoto, setGirlPhoto] = useState(true);

  return (
    <section className="school-brand-banner" aria-label={schoolName}>
      {campusPhoto && <img className="school-campus-photo" src="/school/school-campus.jpg" alt={lang === "ar" ? "حرم المدرسة" : "School campus"} onError={() => setCampusPhoto(false)} />}
      <div className="school-brand-shade" />
      <div className="school-brand-copy">
        <span className="school-brand-mark"><GraduationCap size={22} /> {lang === "ar" ? "مدرسة دولية" : "International School"}</span>
        <h1 lang={lang} dir={lang === "ar" ? "rtl" : "ltr"}>{schoolName}</h1>
      </div>
      <div className="school-student-portraits" aria-hidden="true">
        {boyPhoto && <img src="/school/student-boy.jpg" alt="" onError={() => setBoyPhoto(false)} />}
        {girlPhoto && <img src="/school/student-girl.jpg" alt="" onError={() => setGirlPhoto(false)} />}
      </div>
    </section>
  );
}
