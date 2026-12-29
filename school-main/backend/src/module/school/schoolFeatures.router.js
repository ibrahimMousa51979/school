import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware.js";
import * as features from "./schoolFeatures.controller.js";

const router = Router();

router.get("/options", authenticate, features.featureOptions);
router.get("/reports/summary", authenticate, features.reportsSummary);
router.get("/backup/export", authenticate, features.backupExport);
router.get("/points/totals", authenticate, features.pointsTotals);
router.post("/online-exams/:id/attempt", authenticate, features.submitExamAttempt);
router.get("/:resource", authenticate, features.listResource);
router.post("/:resource", authenticate, features.createResource);
router.patch("/:resource/:id", authenticate, features.updateResource);
router.delete("/:resource/:id", authenticate, features.deleteResource);

export default router;
