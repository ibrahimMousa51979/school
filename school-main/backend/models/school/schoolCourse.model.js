import mongoose from "mongoose";

// A course made of ordered lessons. Each lesson may carry a video link
// (YouTube/Vimeo/mp4, played inside the page) and a homework assignment
// with an optional due date. Targeting: subject, stage and classroom are
// all optional; an empty stage/classroom means the course is for everyone.
const lessonSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: "" },
    videoUrl: { type: String, trim: true, default: "" },
    homework: { type: String, trim: true, default: "" },
    homeworkDueAt: { type: Date, default: null },
  },
  { _id: true }
);

const schoolCourseSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: "" },
    subject: { type: mongoose.Schema.Types.ObjectId, ref: "SchoolSubject", default: null },
    stage: { type: mongoose.Schema.Types.ObjectId, ref: "SchoolStage", default: null },
    classroom: { type: mongoose.Schema.Types.ObjectId, ref: "SchoolClass", default: null },
    coverImageUrl: { type: String, trim: true, default: "" },
    lessons: { type: [lessonSchema], default: [] },
    author: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    isPublished: { type: Boolean, default: true },
  },
  { timestamps: true }
);

schoolCourseSchema.index({ isPublished: 1, createdAt: -1 });
schoolCourseSchema.index({ stage: 1, classroom: 1 });

export const schoolCourseModel =
  mongoose.models.SchoolCourse || mongoose.model("SchoolCourse", schoolCourseSchema);
