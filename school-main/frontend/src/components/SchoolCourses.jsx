import { useEffect, useState } from "react";
import { BookOpen, ChevronDown, ChevronUp, ExternalLink, GraduationCap, NotebookPen, Pencil, PlayCircle, Plus, Trash2, X } from "lucide-react";
import api from "../api/axiosClient.js";
import { videoEmbed } from "./SchoolPosts.jsx";

// Courses: a teacher/admin builds a course from ordered lessons; each
// lesson can carry a video (YouTube/Vimeo/mp4, played inside the page)
// and a homework assignment with an optional due date. Parents/students
// only see published courses for their stage/class (or for everyone).
// All user text is rendered as plain text (no HTML).

const CREATOR_ROLES = ["admin", "school_admin", "vice_principal", "teacher"];
const LEADER_ROLES = ["admin", "school_admin", "vice_principal"];

function LessonVideo({ url, title }) {
  const embed = videoEmbed(url);
  if (!embed) {
    return (
      <a href={url} target="_blank" rel="noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
        <ExternalLink size={16} /> {url}
      </a>
    );
  }
  if (embed.type === "file") {
    return <video src={embed.src} controls preload="metadata" style={{ width: "100%", maxHeight: 420, borderRadius: 12, background: "#000" }} />;
  }
  return (
    <div style={{ position: "relative", paddingTop: "56.25%", borderRadius: 12, overflow: "hidden", background: "#000" }}>
      <iframe
        src={embed.src}
        title={title}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
        loading="lazy"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: 0 }}
      />
    </div>
  );
}

const emptyLesson = () => ({ title: "", description: "", videoUrl: "", homework: "", homeworkDueAt: "" });
const emptyForm = () => ({ title: "", description: "", subject: "", stage: "", classroom: "", coverImageUrl: "", isPublished: true, lessons: [emptyLesson()] });

export default function SchoolCourses({ currentUser }) {
  const lang = String(localStorage.getItem("school_lang") || "ar").toLowerCase().startsWith("ar") ? "ar" : "en";
  const ar = lang === "ar";
  const t = (arabic, english) => (ar ? arabic : english);
  const me = currentUser?._id || currentUser?.id || "";
  const canCreate = CREATOR_ROLES.includes(currentUser?.role);

  const [courses, setCourses] = useState([]);
  const [options, setOptions] = useState({ stages: [], classes: [], subjects: [] });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [openCourse, setOpenCourse] = useState(null);
  const [openLesson, setOpenLesson] = useState(null);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);

  useEffect(() => {
    let active = true;
    const requests = [api.get("/school/courses")];
    if (canCreate) requests.push(api.get("/school/courses/options"));
    Promise.allSettled(requests).then(([coursesResult, optionsResult]) => {
      if (!active) return;
      if (coursesResult.status === "fulfilled") setCourses(coursesResult.value.data.courses || []);
      else setError(coursesResult.reason?.response?.data?.message || t("تعذّر تحميل الكورسات.", "Unable to load courses."));
      if (optionsResult?.status === "fulfilled") setOptions(optionsResult.value.data);
      setLoading(false);
    });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canCreate]);

  const setValue = (name, value) => setForm((current) => ({ ...current, [name]: value }));
  const setLessonValue = (index, name, value) =>
    setForm((current) => ({ ...current, lessons: current.lessons.map((lesson, i) => (i === index ? { ...lesson, [name]: value } : lesson)) }));
  const addLesson = () => setForm((current) => ({ ...current, lessons: [...current.lessons, emptyLesson()] }));
  const removeLesson = (index) =>
    setForm((current) => ({ ...current, lessons: current.lessons.length > 1 ? current.lessons.filter((_, i) => i !== index) : [emptyLesson()] }));
  const moveLesson = (index, direction) =>
    setForm((current) => {
      const lessons = [...current.lessons];
      const target = index + direction;
      if (target < 0 || target >= lessons.length) return current;
      [lessons[index], lessons[target]] = [lessons[target], lessons[index]];
      return { ...current, lessons };
    });

  async function submit(event) {
    event.preventDefault();
    setSaving(true); setError(""); setNotice("");
    try {
      const payload = {
        ...form,
        lessons: form.lessons
          .filter((lesson) => lesson.title.trim())
          .map((lesson) => ({ ...lesson, homeworkDueAt: lesson.homeworkDueAt || null })),
      };
      if (editing) {
        const { data } = await api.patch(`/school/courses/${editing}`, payload);
        setCourses((prev) => prev.map((item) => (item._id === editing ? data.course : item)));
        setNotice(t("تم تحديث الكورس.", "Course updated."));
      } else {
        const { data } = await api.post("/school/courses", payload);
        setCourses((prev) => [data.course, ...prev]);
        setNotice(t("تمت إضافة الكورس.", "Course added."));
      }
      setForm(emptyForm()); setEditing(null);
    } catch (err) {
      setError(err.response?.data?.message || t("تعذّر حفظ الكورس. تأكد من الروابط.", "Unable to save the course. Check the links."));
    } finally { setSaving(false); }
  }

  function startEdit(course) {
    setEditing(course._id);
    setForm({
      title: course.title || "", description: course.description || "",
      subject: course.subject?._id || "", stage: course.stage?._id || "",
      classroom: course.classroom?._id || "", coverImageUrl: course.coverImageUrl || "",
      isPublished: course.isPublished !== false,
      lessons: (course.lessons || []).length
        ? course.lessons.map((lesson) => ({
            title: lesson.title || "", description: lesson.description || "",
            videoUrl: lesson.videoUrl || "", homework: lesson.homework || "",
            homeworkDueAt: lesson.homeworkDueAt ? String(lesson.homeworkDueAt).slice(0, 10) : "",
          }))
        : [emptyLesson()],
    });
    setOpenCourse(null);
  }

  async function remove(course) {
    if (!window.confirm(t(`حذف كورس «${course.title}»؟`, `Delete course "${course.title}"?`))) return;
    setError(""); setNotice("");
    try {
      await api.delete(`/school/courses/${course._id}`);
      setCourses((prev) => prev.filter((item) => item._id !== course._id));
      if (openCourse === course._id) setOpenCourse(null);
      setNotice(t("تم حذف الكورس.", "Course deleted."));
    } catch (err) {
      setError(err.response?.data?.message || t("تعذّر حذف الكورس.", "Unable to delete the course."));
    }
  }

  const subjectName = (subject) => (ar ? subject?.nameAr || subject?.name : subject?.nameEn || subject?.name);
  const targetLabel = (course) => [
    subjectName(course.subject),
    course.stage?.name,
    course.classroom ? `${course.classroom.name} ${course.classroom.section || ""}`.trim() : "",
  ].filter(Boolean).join(" · ") || t("للجميع", "For everyone");
  const canEdit = (course) => canCreate && (String(course.author?._id || course.author) === String(me) || LEADER_ROLES.includes(currentUser?.role));
  const formatDate = (value) => new Date(value).toLocaleDateString(ar ? "ar-AE" : "en-US");

  if (loading) return <p className="state-msg loading-msg">{t("جارٍ تحميل الكورسات...", "Loading courses...")}</p>;

  return (
    <section style={{ display: "grid", gap: 16 }}>
      <header style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <GraduationCap size={22} color="#0f766e" />
        <h2 style={{ margin: 0 }}>{t("الكورسات", "Courses")}</h2>
      </header>
      <p style={{ margin: 0, color: "#577080" }}>{t("كورسات بدروس وفيديوهات وواجبات، حسب المرحلة والفصل. الفيديو يشتغل داخل الصفحة.", "Courses with lessons, videos and homework, by stage and class. Videos play inside this page.")}</p>
      {notice && <p role="status" style={{ color: "#15803d", margin: 0 }}>{notice}</p>}
      {error && <p role="alert" style={{ color: "#b91c1c", margin: 0 }}>{error}</p>}

      {canCreate && (
        <form onSubmit={submit} style={{ display: "grid", gap: 12, border: "1px solid #dbe6ee", borderRadius: 12, padding: 16, background: "#fff" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 10, alignItems: "end" }}>
            <label className="field-label">{t("عنوان الكورس", "Course title")}
              <input required value={form.title} onChange={(e) => setValue("title", e.target.value)} placeholder={t("مثال: رياضيات - الوحدة الأولى", "e.g. Maths - Unit 1")} />
            </label>
            <label className="field-label">{t("المادة (اختياري)", "Subject (optional)")}
              <select value={form.subject} onChange={(e) => setValue("subject", e.target.value)}>
                <option value="">{t("اختر...", "Choose...")}</option>
                {options.subjects.map((s) => <option key={s._id} value={s._id}>{subjectName(s)}</option>)}
              </select>
            </label>
            <label className="field-label">{t("المرحلة (اختياري)", "Stage (optional)")}
              <select value={form.stage} onChange={(e) => setValue("stage", e.target.value)}>
                <option value="">{t("كل المراحل", "All stages")}</option>
                {options.stages.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
              </select>
            </label>
            <label className="field-label">{t("الفصل (اختياري)", "Class (optional)")}
              <select value={form.classroom} onChange={(e) => setValue("classroom", e.target.value)}>
                <option value="">{t("كل الفصول", "All classes")}</option>
                {options.classes.map((c) => <option key={c._id} value={c._id}>{c.name} {c.section}</option>)}
              </select>
            </label>
            <label className="field-label">{t("وصف قصير (اختياري)", "Short description (optional)")}
              <input value={form.description} onChange={(e) => setValue("description", e.target.value)} />
            </label>
            <label className="field-label">{t("رابط صورة غلاف (اختياري)", "Cover image link (optional)")}
              <input type="url" dir="ltr" value={form.coverImageUrl} onChange={(e) => setValue("coverImageUrl", e.target.value)} placeholder="https://..." />
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600 }}>
              <input type="checkbox" checked={form.isPublished} onChange={(e) => setValue("isPublished", e.target.checked)} />
              {t("منشور (يظهر للطلاب وأولياء الأمور)", "Published (visible to students and parents)")}
            </label>
          </div>

          <h3 style={{ margin: 0, display: "flex", alignItems: "center", gap: 8 }}><BookOpen size={18} color="#0f766e" /> {t("الدروس", "Lessons")}</h3>
          {form.lessons.map((lesson, index) => (
            <fieldset key={index} style={{ border: "1px solid #dbe6ee", borderRadius: 12, padding: 12, display: "grid", gap: 10 }}>
              <legend style={{ fontWeight: 700, padding: "0 6px" }}>{t(`الدرس ${index + 1}`, `Lesson ${index + 1}`)}</legend>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 10, alignItems: "end" }}>
                <label className="field-label">{t("عنوان الدرس", "Lesson title")}
                  <input value={lesson.title} onChange={(e) => setLessonValue(index, "title", e.target.value)} placeholder={t("مثال: جمع الأعداد", "e.g. Adding numbers")} />
                </label>
                <label className="field-label">{t("رابط الفيديو (يوتيوب / فيميو / mp4)", "Video link (YouTube / Vimeo / mp4)")}
                  <input type="url" dir="ltr" value={lesson.videoUrl} onChange={(e) => setLessonValue(index, "videoUrl", e.target.value)} placeholder="https://www.youtube.com/watch?v=..." />
                </label>
                <label className="field-label">{t("شرح الدرس (اختياري)", "Lesson notes (optional)")}
                  <input value={lesson.description} onChange={(e) => setLessonValue(index, "description", e.target.value)} />
                </label>
                <label className="field-label">{t("الواجب (اختياري)", "Homework (optional)")}
                  <input value={lesson.homework} onChange={(e) => setLessonValue(index, "homework", e.target.value)} placeholder={t("مثال: حل تمارين صفحة 12", "e.g. Solve exercises on page 12")} />
                </label>
                <label className="field-label">{t("آخر موعد للواجب (اختياري)", "Homework due date (optional)")}
                  <input type="date" value={lesson.homeworkDueAt} onChange={(e) => setLessonValue(index, "homeworkDueAt", e.target.value)} />
                </label>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button type="button" className="btn btn-secondary" style={{ marginTop: 0 }} disabled={index === 0} onClick={() => moveLesson(index, -1)}><ChevronUp size={16} /> {t("لأعلى", "Move up")}</button>
                <button type="button" className="btn btn-secondary" style={{ marginTop: 0 }} disabled={index === form.lessons.length - 1} onClick={() => moveLesson(index, 1)}><ChevronDown size={16} /> {t("لأسفل", "Move down")}</button>
                <button type="button" className="btn btn-secondary" style={{ marginTop: 0 }} onClick={() => removeLesson(index)}><Trash2 size={16} /> {t("حذف الدرس", "Remove lesson")}</button>
              </div>
            </fieldset>
          ))}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="btn btn-secondary" style={{ marginTop: 0 }} onClick={addLesson}><Plus size={16} /> {t("إضافة درس", "Add lesson")}</button>
            <button className="btn" disabled={saving} style={{ marginTop: 0 }}>
              {editing ? <Pencil size={16} /> : <Plus size={16} />} {saving ? t("جارٍ الحفظ...", "Saving...") : editing ? t("حفظ التعديل", "Save changes") : t("إضافة الكورس", "Add course")}
            </button>
            {editing && <button type="button" className="btn btn-secondary" style={{ marginTop: 0 }} onClick={() => { setEditing(null); setForm(emptyForm()); }}>{t("إلغاء التعديل", "Cancel editing")}</button>}
          </div>
        </form>
      )}

      {courses.length === 0 && <p className="state-msg empty-msg">{t("لا توجد كورسات في الوقت الحالي.", "No courses at the moment.")}</p>}

      <div style={{ display: "grid", gap: 12 }}>
        {courses.map((course) => (
          <article key={course._id} style={{ border: "1px solid #dbe6ee", borderRadius: 12, padding: 16, background: "#fff" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "start" }}>
              <div style={{ display: "flex", gap: 12, alignItems: "start" }}>
                {course.coverImageUrl && <img src={course.coverImageUrl} alt="" style={{ width: 72, height: 72, objectFit: "cover", borderRadius: 10 }} />}
                <div>
                  <strong>{course.title}</strong>
                  {!course.isPublished && <span style={{ marginInlineStart: 8, background: "#fef3c7", color: "#92400e", borderRadius: 6, padding: "2px 8px", fontSize: ".8rem", fontWeight: 700 }}>{t("مسودة", "Draft")}</span>}
                  <div style={{ color: "#577080", fontSize: ".92rem" }}>
                    {targetLabel(course)}
                    {course.author?.name ? ` · ${t("أضافه", "Added by")} ${course.author.name}` : ""}
                    {` · ${(course.lessons || []).length} ${t("درس", "lessons")}`}
                  </div>
                  {course.description && <p style={{ margin: "6px 0 0" }}>{course.description}</p>}
                </div>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button type="button" className="btn" style={{ marginTop: 0 }} onClick={() => { setOpenCourse(openCourse === course._id ? null : course._id); setOpenLesson(null); }}>
                  {openCourse === course._id ? <X size={16} /> : <BookOpen size={16} />} {openCourse === course._id ? t("إغلاق الكورس", "Close course") : t("فتح الكورس", "Open course")}
                </button>
                {canEdit(course) && <button type="button" className="btn btn-secondary" style={{ marginTop: 0 }} onClick={() => startEdit(course)}><Pencil size={16} /> {t("تعديل", "Edit")}</button>}
                {canEdit(course) && <button type="button" className="btn btn-secondary" style={{ marginTop: 0 }} onClick={() => remove(course)}><Trash2 size={16} /> {t("حذف", "Delete")}</button>}
              </div>
            </div>
            {openCourse === course._id && (
              <div style={{ marginTop: 14, display: "grid", gap: 10 }}>
                {(course.lessons || []).length === 0 && <p style={{ margin: 0, color: "#577080" }}>{t("لا توجد دروس في هذا الكورس بعد.", "No lessons in this course yet.")}</p>}
                {(course.lessons || []).map((lesson, index) => {
                  const lessonKey = `${course._id}-${lesson._id || index}`;
                  const isOpen = openLesson === lessonKey;
                  return (
                    <div key={lessonKey} style={{ border: "1px solid #e2e8f0", borderRadius: 10, padding: 12 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                        <strong>{index + 1}. {lesson.title}</strong>
                        <button type="button" className="btn btn-secondary" style={{ marginTop: 0 }} onClick={() => setOpenLesson(isOpen ? null : lessonKey)}>
                          {isOpen ? <X size={16} /> : <PlayCircle size={16} />} {isOpen ? t("إغلاق الدرس", "Close lesson") : t("فتح الدرس", "Open lesson")}
                        </button>
                      </div>
                      {lesson.homework && (
                        <p style={{ margin: "8px 0 0", display: "flex", gap: 6, alignItems: "start" }}>
                          <NotebookPen size={16} color="#0f766e" />
                          <span><strong>{t("الواجب:", "Homework:")}</strong> {lesson.homework}
                          {lesson.homeworkDueAt ? ` · ${t("آخر موعد", "Due")} ${formatDate(lesson.homeworkDueAt)}` : ""}</span>
                        </p>
                      )}
                      {isOpen && (
                        <div style={{ marginTop: 12, display: "grid", gap: 10 }}>
                          {lesson.description && <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{lesson.description}</p>}
                          {lesson.videoUrl && <LessonVideo url={lesson.videoUrl} title={lesson.title} />}
                          {!lesson.description && !lesson.videoUrl && <p style={{ margin: 0, color: "#577080" }}>{t("لا يوجد شرح أو فيديو في هذا الدرس.", "No notes or video in this lesson.")}</p>}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
