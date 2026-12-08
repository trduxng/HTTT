/**
 * MC-0 Quản trị hệ thống (3 thẻ: Danh mục, Tài khoản & nhật ký, Sao lưu & toàn vẹn).
 */
import { useState } from "react";

import { PageHeader } from "../../shared/ui";
import { TheDanhMuc } from "./TheDanhMuc";
import { TheSaoLuuToanVen } from "./TheSaoLuuToanVen";
import { TheTaiKhoanNhatKy } from "./TheTaiKhoanNhatKy";

type The = "danh-muc" | "tai-khoan" | "sao-luu";

const CAC_THE: Array<{ ma: The; nhan: string }> = [
  { ma: "danh-muc", nhan: "Danh mục" },
  { ma: "tai-khoan", nhan: "Tài khoản & nhật ký" },
  { ma: "sao-luu", nhan: "Sao lưu & toàn vẹn" },
];

export default function QuanTri() {
  const [the, setThe] = useState<The>("danh-muc");

  return (
    <div className="space-y-4">
      <PageHeader tieuDe="Quản trị" moTa="Quản lý danh mục, tài khoản người dùng, nhật ký và sao lưu toàn vẹn dữ liệu" />

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2" role="tablist">
        {CAC_THE.map((t) => (
          <button
            key={t.ma}
            type="button"
            role="tab"
            aria-selected={the === t.ma}
            onClick={() => setThe(t.ma)}
            className={`rounded-md px-4 py-2 text-sm font-medium transition-colors ${
              the === t.ma
                ? "bg-blue-800 text-white"
                : "bg-white text-slate-700 hover:bg-slate-100 border border-slate-200"
            }`}
          >
            {t.nhan}
          </button>
        ))}
      </div>

      {the === "danh-muc" && <TheDanhMuc />}
      {the === "tai-khoan" && <TheTaiKhoanNhatKy />}
      {the === "sao-luu" && <TheSaoLuuToanVen />}
    </div>
  );
}
