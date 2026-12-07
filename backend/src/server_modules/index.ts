/** Cụm router của Lương. Mỗi mô đun thêm một dòng use() tại đây. */
import { Router } from "express";

export function serverModules(): Router {
  const r = Router();
  return r;
}
