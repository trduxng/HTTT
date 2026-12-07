/**
 * Điểm nối 1 (mục 6.2 kế hoạch): chỉ mount 2 cụm router.
 *   serverModules: Lương (m01_auth, m02_catalog, m03_plan, m05_result_appeal, m07_dss_isr, m08_admin, tong_quan)
 *   deskModules:   Dũng  (m04_scoring, sync, m06_training)
 */
import fs from "node:fs";
import path from "node:path";

import express, { type NextFunction, type Request, type Response } from "express";

import { kiemOrigin } from "./core/auth.js";
import { WEB_DIST_DIR, phamVi } from "./core/config.js";
import { ApiError } from "./core/errors.js";
import { deskModules } from "./desk_modules/index.js";
import { serverModules } from "./server_modules/index.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", "loopback");
  app.use(express.json({ limit: "20mb" }));

  app.get("/api/suc-khoe", (_req, res) => {
    res.json({ trangThai: "OK", phamVi: phamVi() });
  });

  app.use("/api", kiemOrigin);
  app.use("/api", serverModules());
  app.use("/api", deskModules());

  app.use("/api", (_req, _res, next) => next(new ApiError(404, "KHONG_TIM_THAY", "Không có API này")));

  // Bản build React (frontend/dist), phục vụ cục bộ, không CDN.
  if (fs.existsSync(WEB_DIST_DIR)) {
    app.use(express.static(WEB_DIST_DIR, { index: false }));
    app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(WEB_DIST_DIR, "index.html")));
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ApiError) {
      res.status(err.status).json({ maLoi: err.maLoi, thongBao: err.thongBao });
      return;
    }
    const e = err as { type?: string; message?: string };
    if (e?.type === "entity.parse.failed") {
      res.status(400).json({ maLoi: "DU_LIEU_SAI", thongBao: "JSON không hợp lệ" });
      return;
    }
    console.error(err);
    res.status(500).json({ maLoi: "LOI_MAY_CHU", thongBao: "Lỗi máy chủ" });
  });
  return app;
}
