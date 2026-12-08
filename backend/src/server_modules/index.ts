/** Cụm router của Lương. Mỗi mô đun thêm một dòng use() tại đây. */
import { Router } from "express";

import { m01Auth } from "./m01_auth/router.js";
import { m02Catalog } from "./m02_catalog/router.js";
import { m03Plan } from "./m03_plan/router.js";
import { m05KetQua } from "./m05_result_appeal/router.js";
import { m07GiamSat } from "./m07_dss_isr/router.js";
import { m08Admin } from "./m08_admin/router.js";
import { tongQuanRouter } from "./tong_quan/router.js";

export function serverModules(): Router {
  const r = Router();
  r.use(m01Auth());
  r.use(m02Catalog());
  r.use(m03Plan());
  r.use(m05KetQua());
  r.use(m07GiamSat());
  r.use(m08Admin());
  r.use(tongQuanRouter());
  return r;
}
