/** Cụm router của Dũng (m04_scoring, sync, m06_training). Mỗi mô đun thêm một dòng use() tại đây. */
import { Router } from "express";

import { m04ScoringRouter } from "./m04_scoring/router.js";
import { m06TrainingRouter } from "./m06_training/router.js";
import { syncRouter } from "./sync/router.js";

export function deskModules(): Router {
  const r = Router();
  r.use(m04ScoringRouter());
  r.use(syncRouter());
  r.use(m06TrainingRouter());
  return r;
}
