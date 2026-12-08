/** MC-0 Quản trị: một trang 3 thẻ (Danh mục · Tài khoản & nhật ký · Sao lưu & toàn vẹn). Chỉ hồ sơ Quản trị. */
import { useSearchParams } from "react-router-dom";

import { PageHeader } from "../../shared/ui";
import DanhMuc from "./danh-muc";
import SaoLuu from "./sao-luu";
import TaiKhoan from "./tai-khoan";

const THE = [
  { ma: "danh-muc", nhan: "Danh mục" },
  { ma: "tai-khoan", nhan: "Tài khoản & nhật ký" },
  { ma: "sao-luu", nhan: "Sao lưu & toàn vẹn" },
] as const;

export default function QuanTri() {
  const [sp, setSp] = useSearchParams();
  const the = THE.find((t) => t.ma === sp.get("the"))?.ma ?? "danh-muc";
  return (
    <>
      <PageHeader tieuDe="Quản trị" moTa="Danh mục dùng chung, tài khoản người dùng, nhật ký, sao lưu và kiểm tra toàn vẹn dữ liệu." />
      <div role="tablist" aria-label="Thẻ quản trị" className="mb-4 flex gap-1 border-b border-slate-200">
        {THE.map((t) => (
          <button
            key={t.ma}
            role="tab"
            aria-selected={the === t.ma}
            onClick={() => setSp({ the: t.ma }, { replace: true })}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${the === t.ma ? "border-blue-800 text-blue-900" : "border-transparent text-slate-600 hover:text-slate-900"}`}
          >
            {t.nhan}
          </button>
        ))}
      </div>
      {the === "danh-muc" && <DanhMuc />}
      {the === "tai-khoan" && <TaiKhoan />}
      {the === "sao-luu" && <SaoLuu />}
    </>
  );
}
