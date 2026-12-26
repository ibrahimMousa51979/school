import { schoolCalendarEventModel } from "../../../models/school/schoolCalendarEvent.model.js";
import { schoolAuditLogModel } from "../../../models/school/schoolAuditLog.model.js";

function badRequest(message) {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
}

function handleError(res, error, fallback) {
  if (error?.code === 11000) return res.status(409).json({ message: "A record with the same unique value already exists." });
  return res.status(error.statusCode || 500).json({ message: error.statusCode ? error.message : fallback });
}

async function logAudit(req, action, entity, entityId, changes = {}) {
  try {
    await schoolAuditLogModel.create({
      user: req.user._id,
      action,
      entity,
      entityId,
      changes,
      ipAddress: req.ip || req.socket?.remoteAddress || "",
      userAgent: req.headers["user-agent"] || "",
    });
  } catch (e) {
    // ignore
  }
}

export const listCalendarEvents = async (req, res) => {
  try {
    const { type, from, to, academicYear, limit = 100 } = req.query || {};
    const filter = {};

    if (type) filter.type = type;
    if (academicYear) filter.academicYear = academicYear;
    if (from || to) {
      filter.startDate = {};
      if (from) filter.startDate.$gte = new Date(from);
      if (to) filter.startDate.$lte = new Date(to);
    }

    const events = await schoolCalendarEventModel.find(filter)
      .populate("createdBy", "name email employeeId role")
      .populate("targetStages", "name code")
      .populate("targetClassrooms", "name section academicYear")
      .sort({ startDate: 1 })
      .limit(Math.min(Math.max(Number(limit) || 100, 1), 500));

    return res.json({ events });
  } catch (error) {
    return handleError(res, error, "Unable to load calendar events.");
  }
};

export const createCalendarEvent = async (req, res) => {
  try {
    const {
      title, titleAr, description, descriptionAr, type = "event",
      startDate, endDate, allDay = true, academicYear,
      targetStages = [], targetClassrooms = [], location = "",
    } = req.body || {};

    if (!title || !startDate || !endDate || !academicYear) throw badRequest("Title, start date, end date, and academic year are required.");
    if (new Date(endDate) < new Date(startDate)) throw badRequest("End date must be after start date.");

    const event = await schoolCalendarEventModel.create({
      title,
      titleAr: titleAr || "",
      description: description || "",
      descriptionAr: descriptionAr || "",
      type,
      startDate: new Date(startDate),
      endDate: new Date(endDate),
      allDay,
      academicYear,
      targetStages: targetStages.length ? targetStages : [],
      targetClassrooms: targetClassrooms.length ? targetClassrooms : [],
      createdBy: req.user._id,
      location: location || "",
    });

    await logAudit(req, "create", "CalendarEvent", event._id, event.toObject());

    await event.populate("createdBy", "name email employeeId role");

    return res.status(201).json({ message: "Calendar event created.", event });
  } catch (error) {
    return handleError(res, error, "Unable to create calendar event.");
  }
};

export const updateCalendarEvent = async (req, res) => {
  try {
    const event = await schoolCalendarEventModel.findById(req.params.id);
    if (!event) return res.status(404).json({ message: "Calendar event not found." });

    const allowed = ["title", "titleAr", "description", "descriptionAr", "type", "startDate", "endDate", "allDay", "academicYear", "targetStages", "targetClassrooms", "location"];
    const changes = {};
    for (const field of allowed) {
      if (req.body[field] !== undefined) {
        changes[field] = { before: event[field], after: req.body[field] };
        event[field] = req.body[field];
      }
    }

    if (event.startDate && event.endDate && new Date(event.endDate) < new Date(event.startDate)) {
      throw badRequest("End date must be after start date.");
    }

    await event.save();
    await logAudit(req, "update", "CalendarEvent", event._id, changes);

    await event.populate("createdBy", "name email employeeId role");

    return res.json({ message: "Calendar event updated.", event });
  } catch (error) {
    return handleError(res, error, "Unable to update calendar event.");
  }
};

export const deleteCalendarEvent = async (req, res) => {
  try {
    const event = await schoolCalendarEventModel.findByIdAndDelete(req.params.id);
    if (!event) return res.status(404).json({ message: "Calendar event not found." });

    await logAudit(req, "delete", "CalendarEvent", event._id, event.toObject());

    return res.json({ message: "Calendar event deleted." });
  } catch (error) {
    return handleError(res, error, "Unable to delete calendar event.");
  }
};