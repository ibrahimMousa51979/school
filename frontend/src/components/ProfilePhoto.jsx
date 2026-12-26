import { useEffect, useRef, useState } from "react";
import { Camera, UserRound, Upload, X } from "lucide-react";
import api from "../api/axiosClient.js";

const maxPhotoBytes = 1024 * 1024;
const supportedTypes = ["image/jpeg", "image/png", "image/webp"];

export default function ProfilePhoto({ imagePath, uploadPath, name, canUpload = false, size = 64 }) {
  const [src, setSrc] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const inputRef = useRef(null);
  const photoUrlRef = useRef("");
  const isArabic = String(localStorage.getItem("school_lang") || "ar").toLowerCase().startsWith("ar");

  useEffect(() => {
    let url;
    let active = true;
    api.get(imagePath, { responseType: "blob" }).then(({ data }) => {
      url = URL.createObjectURL(data);
      if (active) {
        photoUrlRef.current = url;
        setSrc(url);
      }
    }).catch(() => { if (active) setSrc(""); });
    return () => {
      active = false;
      if (url && photoUrlRef.current === url) {
        URL.revokeObjectURL(url);
        photoUrlRef.current = "";
      }
    };
  }, [imagePath]);

  useEffect(() => {
    if (cameraOpen && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      void videoRef.current.play().catch(() => setError(isArabic ? "تعذر تشغيل معاينة الكاميرا." : "Could not start the camera preview."));
    }
  }, [cameraOpen, isArabic]);

  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    if (photoUrlRef.current) URL.revokeObjectURL(photoUrlRef.current);
  }, []);

  function stopCamera() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setCameraOpen(false);
  }

  function showPhoto(blob) {
    const nextUrl = URL.createObjectURL(blob);
    if (photoUrlRef.current) URL.revokeObjectURL(photoUrlRef.current);
    photoUrlRef.current = nextUrl;
    setSrc(nextUrl);
  }

  async function savePhoto(photoData) {
    setBusy(true);
    setError("");
    try {
      await api.put(uploadPath, { photoData });
      const { data } = await api.get(imagePath, { responseType: "blob" });
      showPhoto(data);
    } catch (e) {
      setError(e.response?.data?.message || e.message || (isArabic ? "تعذر حفظ الصورة." : "Could not save photo."));
    } finally {
      setBusy(false);
    }
  }

  async function upload(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    if (!supportedTypes.includes(file.type) || file.size > maxPhotoBytes) {
      setError(isArabic ? "اختر صورة JPEG أو PNG أو WebP لا يتجاوز حجمها 1 ميجابايت." : "Use a JPEG, PNG, or WebP image up to 1 MB.");
      return;
    }
    try {
      const photoData = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error(isArabic ? "تعذرت قراءة الصورة." : "Could not read this image."));
        reader.readAsDataURL(file);
      });
      await savePhoto(photoData);
    } catch (e) {
      setError(e.message || (isArabic ? "تعذر قراءة الصورة." : "Could not load photo."));
    }
  }

  async function openCamera() {
    setError("");
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setError(isArabic
        ? "افتح بوابة المدرسة على نفس الكمبيوتر عبر http://localhost:5174 ثم اسمح للمتصفح بالكاميرا. إذا كنت تفتحها من جهاز آخر، استخدم رابط HTTPS."
        : "On this computer, open the school portal at http://localhost:5174 and allow camera access. From another device, use an HTTPS address.");
      return;
    }
    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
      setCameraOpen(true);
    } catch {
      stopCamera();
      setError(isArabic ? "تعذر الوصول إلى الكاميرا. تحقق من إذن الكاميرا ثم حاول مرة أخرى." : "Camera access failed. Check camera permission and try again.");
    }
  }

  async function capturePhoto() {
    const video = videoRef.current;
    if (!video?.videoWidth || !video?.videoHeight) {
      setError(isArabic ? "انتظر حتى تظهر معاينة الكاميرا." : "Wait for the camera preview to start.");
      return;
    }
    const side = Math.min(video.videoWidth, video.videoHeight, 1000);
    const canvas = document.createElement("canvas");
    canvas.width = side;
    canvas.height = side;
    const context = canvas.getContext("2d");
    const left = (video.videoWidth - side) / 2;
    const top = (video.videoHeight - side) / 2;
    context.drawImage(video, left, top, side, side, 0, 0, side, side);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
    if (!blob || blob.size > maxPhotoBytes) {
      setError(isArabic ? "الصورة كبيرة. اقترب من الكاميرا وحاول مرة أخرى." : "The captured photo is too large. Move closer and try again.");
      return;
    }
    try {
      const photoData = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error(isArabic ? "تعذرت قراءة الصورة." : "Could not read captured photo."));
        reader.readAsDataURL(blob);
      });
      stopCamera();
      await savePhoto(photoData);
    } catch (e) {
      setError(e.message || (isArabic ? "تعذر التقاط الصورة." : "Could not capture photo."));
    }
  }

  return <span style={{ display: "inline-flex", alignItems: "center", gap: 8, verticalAlign: "middle" }}>
    <span style={{ width: size, height: size, borderRadius: "50%", overflow: "hidden", display: "inline-grid", placeItems: "center", background: "#e7eef2", color: "#577080", flex: "0 0 auto" }}>
      {src ? <img src={src} alt={name ? (isArabic ? `صورة ${name}` : `${name} profile`) : (isArabic ? "الصورة الشخصية" : "Profile")} style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <UserRound size={Math.round(size * 0.55)} />}
    </span>
    {canUpload && <span style={{ display: "inline-flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
      <button type="button" onClick={() => inputRef.current?.click()} disabled={busy} title={isArabic ? "رفع صورة" : "Upload photo"} aria-label={isArabic ? "رفع صورة" : "Upload photo"} style={actionStyle}>
        <Upload size={14} />{isArabic ? "رفع" : "Upload"}
      </button>
      <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={upload} disabled={busy} aria-label={isArabic ? "رفع صورة" : "Upload photo"} style={{ display: "none" }} />
      <button type="button" onClick={openCamera} disabled={busy} title={isArabic ? "التقاط صورة بالكاميرا" : "Take a photo"} aria-label={isArabic ? "التقاط صورة بالكاميرا" : "Take a photo"} style={actionStyle}>
        <Camera size={14} />{isArabic ? "التقاط" : "Capture"}
      </button>
      {busy && <small>{isArabic ? "جارٍ الحفظ..." : "Saving..."}</small>}
    </span>}
    {error && <small role="alert" style={{ color: "#b91c1c", maxWidth: 240 }}>{error}</small>}
    {cameraOpen && <div role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) stopCamera(); }} style={overlayStyle}>
      <section role="dialog" aria-modal="true" aria-label={isArabic ? "التقاط صورة للبروفايل" : "Capture profile photo"} style={dialogStyle}>
        <button type="button" onClick={stopCamera} aria-label={isArabic ? "إغلاق الكاميرا" : "Close camera"} style={closeStyle}><X size={20} /></button>
        <h3 style={{ margin: "0 32px 12px 0" }}>{isArabic ? "التقاط صورة للبروفايل" : "Take a profile photo"}</h3>
        <video ref={videoRef} autoPlay playsInline muted style={{ width: "100%", maxHeight: "60vh", objectFit: "cover", background: "#10212b", borderRadius: 12 }} />
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 14 }}>
          <button type="button" onClick={stopCamera} style={secondaryStyle}>{isArabic ? "إلغاء" : "Cancel"}</button>
          <button type="button" onClick={capturePhoto} style={primaryStyle}><Camera size={16} />{isArabic ? "التقاط الصورة" : "Capture photo"}</button>
        </div>
      </section>
    </div>}
  </span>;
}

const actionStyle = { display: "inline-flex", alignItems: "center", gap: 4, border: "1px solid #cbd5e1", borderRadius: 6, padding: "5px 7px", background: "#fff", color: "#17364b", fontSize: 12, cursor: "pointer" };
const overlayStyle = { position: "fixed", inset: 0, zIndex: 50, display: "grid", placeItems: "center", padding: 18, background: "#102636bb" };
const dialogStyle = { position: "relative", width: "min(520px, 100%)", padding: 22, borderRadius: 16, background: "#fff", boxShadow: "0 20px 70px #06182766" };
const closeStyle = { position: "absolute", insetInlineEnd: 12, top: 12, display: "grid", placeItems: "center", border: 0, borderRadius: 8, background: "transparent", color: "#334155", padding: 6, cursor: "pointer" };
const secondaryStyle = { border: "1px solid #cbd5e1", borderRadius: 8, background: "#fff", padding: "9px 14px", cursor: "pointer" };
const primaryStyle = { display: "inline-flex", alignItems: "center", gap: 7, border: 0, borderRadius: 8, background: "#176b49", color: "#fff", padding: "9px 14px", cursor: "pointer" };
