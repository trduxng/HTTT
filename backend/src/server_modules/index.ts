/** Cụm router của Lương. Mỗi mô đun thêm một dòng use() tại đây. */
import { Router } from "express";

import { m01Auth } from "./m01_auth/router.js";
import { m02DanhMuc } from "./m02_catalog/router.js";
import { m03KeHoach } from "./m03_plan/router.js";
import { m05KetQua } from "./m05_result_appeal/router.js";
import { m05PhucTra } from "./m05_result_appeal/router_phuc_tra.js";
import { m07GiamSat } from "./m07_dss_isr/router.js";
import { m08QuanTri } from "./m08_admin/router.js";
import { tongQuanRouter } from "./tong_quan/router.js";

export function serverModules(): Router {
  const r = Router();
  r.use(m01Auth());
  r.use(m02DanhMuc());
  r.use(m03KeHoach());
  r.use(m05KetQua());
  r.use(m05PhucTra());
  r.use(m07GiamSat());
  r.use(m08QuanTri());
  r.use(tongQuanRouter());
  return r;
}
