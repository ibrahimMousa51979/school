import { Router } from "express";
import { authenticate, restrictTo } from "../../middleware/auth.middleware.js";
import * as course from "./schoolCourse.controller.js";

const router = Router();
const creators = restrictTo("admin", "school_admin", "vice_principal", "teacher");

router.get("/", authenticate, course.listCourses);
router.get("/options", authenticate, creators, course.courseOptions);
router.post("/", authenticate, creators, course.createCourse);
router.patch("/:id", authenticate, creators, course.updateCourse);
router.delete("/:id", authenticate, creators, course.deleteCourse);

export default router;
