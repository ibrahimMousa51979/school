import mongoose from "mongoose";
import { schoolCourseModel } from "../../../models/school/schoolCourse.model.js";
import { notifySchool } from "../../../models/school/schoolNotification.model.js";
import { schoolAuditLogModel } from "../../../models/school/schoolAuditLog.model.js";
import { schoolGuardianModel } from "../../../models/school/schoolGuardian.model.js";
import { schoolStudentModel } from "../../../models/school/schoolStudent.model.js";
import { schoolStageModel } from "../../../models/school/schoolStage.model.js";
import { schoolClassModel } from "../../../models/school/schoolClass.model.js";
import { schoolSubjectModel } from "../../../models/school/schoolSubject.model.js";
import { LEADER_ROLES } from "../../utils/audience.js";

const CREATOR_ROLES = [...LEADER_ROLES, "teacher"];
const MAX_LESSONS = 200;

function badRequest(message) {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
}

function handleError(res, error, fallback) {
  return res.status(error.statusCode || 500).json({ message: error.statusCode ? error.message : fallback });
}

async function logAudit(req, action, entityId, changes = {}) {
  try {
    await schoolAuditLogModel.create({
      user: req.user._id,
      action,
      entity: "SchoolCourse",
      entityId,
      changes,
      ipAddress: req.ip || req.socket?.remoteAddress || "",
      userAgent: req.headers["user-agent"] || "",
    });
  } catch (e) {
    // audit failure should not break main flow
  }
}

const validId = (value) => mongoose.Types.ObjectId.isValid(String(value || ""));

function cleanTarget(value, label) {
  if (value === undefined || value === null || value === "") return null;
  if (!validId(value)) throw badRequest(`Invalid ${label}.`);
  return value;
}

// Only http/https links are accepted (blocks javascript: and similar).
function cleanUrl(value, label) {
  const url = String(value || "").trim();
  if (!url) return "";
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw badRequest(`Enter a valid ${label} link.`);
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw badRequest(`Enter a valid ${label} link.`);
  }
  return url;
}

function cleanLessons(value) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw badRequest("Lessons must be a list.");
  if (value.length > MAX_LESSONS) throw badRequest(`A course can have at most ${MAX_LESSONS} lessons.`);
  return value
    .map((lesson, index) => {
      const title = String(lesson?.title || "").trim();
      if (!title) throw badRequest(`Lesson ${index + 1} needs a title.`);
      let homeworkDueAt = null;
      if (lesson?.homeworkDueAt) {
        homeworkDueAt = new Date(lesson.homeworkDueAt);
        if (Number.isNaN(homeworkDueAt.getTime())) throw badRequest(`Invalid homework due date in lesson ${index + 1}.`);
      }
      return {
        title,
        description: String(lesson?.description || "").trim(),
        videoUrl: cleanUrl(lesson?.videoUrl, "video"),
        homework: String(lesson?.homework || "").trim(),
        homeworkDueAt,
      };
    })
    .filter((lesson) => lesson.title);
}

function readPayload(body = {}) {
  const title = String(body.title || "").trim();
  if (!title) throw badRequest("Course title is required.");
  return {
    title,
    description: String(body.description || "").trim(),
    subject: cleanTarget(body.subject, "subject"),
    stage: cleanTarget(body.stage, "stage"),
    classroom: cleanTarget(body.classroom, "classroom"),
    coverImageUrl: cleanUrl(body.coverImageUrl, "cover image"),
    lessons: cleanLessons(body.lessons),
    isPublished: body.isPublished !== false,
  };
}

// Stage/classroom ids a parent (via linked children) or a student belongs to.
async function scopedTargetIds(req) {
  let students = [];
  if (req.user.role === "parent") {
    const guardian = await schoolGuardianModel.findOne({ user: req.user._id }).select("students");
    students = await schoolStudentModel.find({ _id: { $in: guardian?.students || [] } }).select("stage classroom");
  } else if (req.user.role === "student" && req.user.studentId) {
    students = await schoolStudentModel.find({ _id: req.user.studentId }).select("stage classroom");
  }
  return {
    stageIds: students.map((s) => s.stage).filter(Boolean),
    classroomIds: students.map((s) => s.classroom).filter(Boolean),
  };
}

const POPULATE = [
  { path: "author", select: "name role" },
  { path: "subject", select: "name nameAr nameEn code" },
  { path: "stage", select: "name code" },
  { path: "classroom", select: "name section academicYear" },
];

export const listCourses = async (req, res) => {
  try {
    const filter = {};
    const isCreator = CREATOR_ROLES.includes(req.user.role);
    // Only creators/leaders see unpublished courses; teachers see their own drafts.
    if (!LEADER_ROLES.includes(req.user.role)) {
      filter.$or = [{ isPublished: true }];
      if (req.user.role === "teacher") filter.$or.push({ author: req.user._id });
    }
    if (["parent", "student"].includes(req.user.role)) {
      const { stageIds, classroomIds } = await scopedTargetIds(req);
      filter.$and = [
        { $or: [{ stage: null }, { stage: { $in: stageIds } }] },
        { $or: [{ classroom: null }, { classroom: { $in: classroomIds } }] },
      ];
    }
    const courses = await schoolCourseModel.find(filter)
      .populate(POPULATE)
      .sort({ createdAt: -1 })
      .limit(500);
    return res.json({ courses, canCreate: isCreator });
  } catch (error) {
    return handleError(res, error, "Unable to load courses.");
  }
};

// Options for the add-course form (teachers cannot list stages otherwise).
export const courseOptions = async (req, res) => {
  try {
    const [stages, classes, subjects] = await Promise.all([
      schoolStageModel.find().select("name code").sort({ order: 1 }),
      schoolClassModel.find({ active: true }).select("name section academicYear stage").sort({ name: 1, section: 1 }),
      schoolSubjectModel.find({ active: true }).select("name nameAr nameEn code").sort({ name: 1 }),
    ]);
    return res.json({ stages, classes, subjects });
  } catch (error) {
    return handleError(res, error, "Unable to load course options.");
  }
};

export const createCourse = async (req, res) => {
  try {
    const payload = readPayload(req.body);
    const course = await schoolCourseModel.create({ ...payload, author: req.user._id });
    await logAudit(req, "create", course._id, course.toObject());
    if (course.isPublished) {
      await notifySchool({
        type: "course",
        titleAr: `كورس جديد: ${course.title}`,
        titleEn: `New course: ${course.title}`,
        bodyAr: course.description || "",
        bodyEn: course.description || "",
        audience: ["all"],
        createdBy: req.user._id,
      });
    }
    await course.populate(POPULATE);
    return res.status(201).json({ message: "Course created.", course });
  } catch (error) {
    return handleError(res, error, "Unable to create course.");
  }
};

async function loadEditable(req, res) {
  if (!validId(req.params.id)) {
    res.status(404).json({ message: "Course not found." });
    return null;
  }
  const course = await schoolCourseModel.findById(req.params.id);
  if (!course) {
    res.status(404).json({ message: "Course not found." });
    return null;
  }
  if (String(course.author) !== String(req.user._id) && !LEADER_ROLES.includes(req.user.role)) {
    res.status(403).json({ message: "You can only change your own courses." });
    return null;
  }
  return course;
}

export const updateCourse = async (req, res) => {
  try {
    const course = await loadEditable(req, res);
    if (!course) return undefined;
    const wasPublished = course.isPublished;
    const payload = readPayload({ ...course.toObject(), ...req.body });
    Object.assign(course, payload);
    await course.save();
    await logAudit(req, "update", course._id, payload);
    if (!wasPublished && course.isPublished) {
      await notifySchool({
        type: "course",
        titleAr: `كورس جديد: ${course.title}`,
        titleEn: `New course: ${course.title}`,
        bodyAr: course.description || "",
        bodyEn: course.description || "",
        audience: ["all"],
        createdBy: req.user._id,
      });
    }
    await course.populate(POPULATE);
    return res.json({ message: "Course updated.", course });
  } catch (error) {
    return handleError(res, error, "Unable to update course.");
  }
};

export const deleteCourse = async (req, res) => {
  try {
    const course = await loadEditable(req, res);
    if (!course) return undefined;
    await course.deleteOne();
    await logAudit(req, "delete", course._id, course.toObject());
    return res.json({ message: "Course deleted." });
  } catch (error) {
    return handleError(res, error, "Unable to delete course.");
  }
};
