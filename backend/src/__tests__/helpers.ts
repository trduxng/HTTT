/** Tạo CSDL tạm cho từng tệp test. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { initDb, setDb, type Db } from "../core/db.js";

export function taoDbTam(ten: string): { db: Db; file: string; don: () => void } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `httt-${ten}-`));
  const file = path.join(dir, "test.db");
  const db = initDb(file, true);
  setDb(db);
  return {
    db,
    file,
    don: () => {
      setDb(null);
      db.close();
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}
