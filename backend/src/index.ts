import { createApp } from "./app.js";
import { cong, dbPath, phamVi } from "./core/config.js";
import { getDb } from "./core/db.js";

getDb();
const port = cong();
createApp().listen(port, "0.0.0.0", () => {
  console.log(`Máy chủ tiểu đoàn: http://localhost:${port}  (CSDL: ${dbPath()}, phạm vi: ${phamVi()})`);
});
