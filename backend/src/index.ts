import https from "node:https";

import { createApp } from "./app.js";
import { cong, dbPath, phamVi } from "./core/config.js";
import { getDb } from "./core/db.js";
import { docCauHinhHttpsLan } from "./desk_modules/https_lan.js";

getDb();
const app = createApp();
const port = cong();
const tls = docCauHinhHttpsLan();

if (tls) {
  https.createServer({ cert: tls.cert, key: tls.key }, app).listen(port, "0.0.0.0", () => {
    console.log(
      `Máy chủ tiểu đoàn (HTTPS LAN): https://localhost:${port}  (CSDL: ${dbPath()}, phạm vi: ${phamVi()})`,
    );
  });
} else {
  app.listen(port, "0.0.0.0", () => {
    console.log(`Máy chủ tiểu đoàn: http://localhost:${port}  (CSDL: ${dbPath()}, phạm vi: ${phamVi()})`);
  });
}
