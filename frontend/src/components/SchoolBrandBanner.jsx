import { useState } from "react";
import { GraduationCap } from "lucide-react";

export default function SchoolBrandBanner() {
  const [campusPhoto, setCampusPhoto] = useState(true);
  const [boyPhoto, setBoyPhoto] = useState(true);
  const [girlPhoto, setGirlPhoto] = useState(true);

  return (
    <section className="school-brand-banner" aria-label="Al Rawda Al Muhammadiyah International School">
      {campusPhoto && <img className="school-campus-photo" src="/school/school-campus.jpg" alt="School campus" onError={() => setCampusPhoto(false)} />}
      <div className="school-brand-shade" />
      <div className="school-brand-copy">
        <span className="school-brand-mark"><GraduationCap size={22} /> International School</span>
        <h1 lang="ar" dir="rtl">مدرسة الروضة المحمدية الدولية</h1>
        <p lang="en" dir="ltr">Al Rawda Al Muhammadiyah International School</p>
      </div>
      <div className="school-student-portraits" aria-hidden="true">
        {boyPhoto && <img src="/school/student-boy.jpg" alt="" onError={() => setBoyPhoto(false)} />}
        {girlPhoto && <img src="/school/student-girl.jpg" alt="" onError={() => setGirlPhoto(false)} />}
      </div>
    </section>
  );
}
