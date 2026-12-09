import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import App from "./App";
import "./index.css";

// Khi có Service Worker bản build mới kích hoạt (skipWaiting), tự nạp lại trang để không kẹt cache cũ.
if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
  let daTaiLai = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (daTaiLai) return;
    daTaiLai = true;
    window.location.reload();
  });
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
