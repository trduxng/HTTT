/** Cụm router của Lương. Mỗi mô đun thêm một dòng use() tại đây. */
import { Router } from "express";

import { m01Auth } from "./m01_auth/router.js";
import { m03KeHoach } from "./m03_plan/router.js";
import { m05KetQua } from "./m05_result_appeal/router.js";
import { tongQuanRouter } from "./tong_quan/router.js";

export function serverModules(): Router {
  const r = Router();
  r.use(m01Auth());
  r.use(m03KeHoach());
  r.use(m05KetQua());
  r.use(tongQuanRouter());
  return r;
}
