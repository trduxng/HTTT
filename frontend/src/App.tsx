/**
 * Điểm nối 2 (mục 6.2 kế hoạch): chọn chế độ Máy chủ hoặc Bàn chấm.
 * Bàn chấm mở dưới đường dẫn /ban-cham (start_ban_cham.bat), còn lại là Máy chủ tiểu đoàn.
 */
import { useLocation } from "react-router-dom";

import DeskApp from "./pages_desk";
import ServerApp from "./pages_server";

export default function App() {
  const { pathname } = useLocation();
  return pathname.startsWith("/ban-cham") ? <DeskApp /> : <ServerApp />;
}
