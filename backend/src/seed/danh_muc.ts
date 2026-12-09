/**
 * Dữ liệu mẫu giả lập (không dùng dữ liệu quân sự thật): 1 tiểu đoàn, 6 đại đội c1–c6 (mỗi đại đội 3 lớp),
 * 450 học viên, 7 động tác, 28 lỗi, 4 xếp loại, 2 bãi, 4 bàn chấm BAN01–BAN04, cán bộ, đợt KH2601.
 */
import { maGiaDanh, maHoaAes } from "../core/crypto.js";
import { nowIso } from "../core/audit.js";
import type { Db } from "../core/db.js";
import { MAU_LOI_LY_THUYET, MAU_LOI_THUC_HANH, MUC_DE_THI_PHANG } from "./de_thi.js";
import { taoRng } from "./rng.js";

export const DAI_DOI = ["c1", "c2", "c3", "c4", "c5", "c6"] as const;
/** Quân số từng đại đội, tổng 450. */
export const QUAN_SO: Record<string, number> = { c1: 73, c2: 72, c3: 76, c4: 78, c5: 77, c6: 74 };
export const MA_TIEU_DOAN = "d1";
export const DOT_HIEN_TAI = "KH2601";

export const DONG_TAC = [
  ["DT01", "Nghiêm, nghỉ", "Nghiêm! – Nghỉ!", "Gót chân sát nhau, mũi bàn chân mở 45°, hai tay thẳng, mắt nhìn thẳng"],
  ["DT02", "Quay tại chỗ", "Bên phải (trái) – Quay! / Đằng sau – Quay!", "Lấy gót làm trụ, quay đúng góc, kéo chân về đúng tư thế nghiêm"],
  ["DT03", "Chào", "Chào!", "Tay phải đưa lên vành mũ, ngón giữa chạm vành mũ, cánh tay ngang vai"],
  ["DT04", "Đi đều, đứng lại", "Đi đều – Bước! / Đứng lại – Đứng!", "Bước 75 cm, 106–112 bước/phút, tay vung đúng độ cao"],
  ["DT05", "Giậm chân, đứng lại", "Giậm chân – Giậm! / Đứng lại – Đứng!", "Nhấc chân cách mặt đất 20 cm, tay đánh như đi đều"],
  ["DT06", "Đổi chân trong khi đi đều", "Đổi chân – Đổi!", "Đổi chân đúng nhịp, không mất hàng"],
  ["DT07", "Chạy đều, đứng lại", "Chạy đều – Chạy! / Đứng lại – Đứng!", "Bước 85 cm, 170–180 bước/phút, thân người hơi ngả trước"],
] as const;

export const LOI_MAU = [
  ["Sai tư thế", "Tư thế không đúng yêu cầu kỹ thuật"],
  ["Sai nhịp", "Thực hiện không đúng nhịp khẩu lệnh"],
  ["Thiếu dứt khoát", "Động tác chậm, thiếu dứt khoát"],
  ["Sai hướng, cự ly", "Sai góc quay, độ dài bước hoặc hướng"],
] as const;

export const XEP_LOAI = [
  ["XL01", "Giỏi", 9, 10],
  ["XL02", "Khá", 7, 9],
  ["XL03", "Đạt", 5, 7],
  ["XL04", "Không đạt", 0, 5],
] as const;

const HO = ["Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Huỳnh", "Phan", "Vũ", "Võ", "Đặng", "Bùi", "Đỗ", "Hồ", "Ngô", "Dương", "Lý"];
const DEM = ["Văn", "Đức", "Minh", "Quang", "Hữu", "Thành", "Công", "Ngọc", "Xuân", "Anh", "Tuấn", "Đình", "Thanh", "Hoàng"];
const TEN = ["An", "Bình", "Cường", "Dũng", "Đạt", "Giang", "Hải", "Hiếu", "Hoàng", "Hùng", "Huy", "Khang", "Khánh", "Kiên", "Lâm", "Long", "Lương", "Mạnh", "Nam", "Nghĩa", "Phong", "Phúc", "Quân", "Sơn", "Tài", "Thắng", "Thịnh", "Toàn", "Trung", "Tú", "Tùng", "Việt", "Vinh"];

/** Cán bộ mẫu. MaDV phải thuộc DONVI nên cán bộ Phòng ĐT và Khoa QSC gắn tạm vào tiểu đoàn d1. */
export const CAN_BO: Array<[string, string, string, string, string, string]> = [
  ["CB001", "Nguyễn Văn", "Hùng", "DU", "Trợ lý Ban Quân huấn", MA_TIEU_DOAN],
  ["CB002", "Trần Minh", "Quân", "DU", "Trưởng phòng Đào tạo", MA_TIEU_DOAN],
  ["CB003", "Lê Hữu", "Phước", "TU", "Quản trị hệ thống Phòng Đào tạo", MA_TIEU_DOAN],
  ["CB004", "Phạm Quang", "Vinh", "DT", "Phó Giám đốc", MA_TIEU_DOAN],
  ["CB005", "Hoàng Đức", "Thắng", "TT", "Tiểu đoàn trưởng", MA_TIEU_DOAN],
  ...DAI_DOI.map((c, i): [string, string, string, string, string, string] => [`CB01${i + 1}`, "Vũ Văn", TEN[i * 3]!, "DAU", `Đại đội trưởng ${c}`, c]),
  ...Array.from({ length: 8 }, (_, i): [string, string, string, string, string, string] => [`CB1${String(i + 1).padStart(2, "0")}`, "Đỗ Thanh", TEN[i * 4 + 1]!, "TU", "Giảng viên Khoa Quân sự chung (giám khảo)", MA_TIEU_DOAN]),
  ...Array.from({ length: 4 }, (_, i): [string, string, string, string, string, string] => [`CB2${String(i + 1).padStart(2, "0")}`, "Bùi Công", TEN[i * 5 + 2]!, "THT", "Giảng viên chính Khoa Quân sự chung (tổ trưởng)", MA_TIEU_DOAN]),
];

export function seedDanhMuc(db: Db): void {
  const rng = taoRng(2601);
  const ins = (sql: string) => db.prepare(sql);

  const nganh = ins("INSERT INTO DM_NGANH VALUES (?,?,?)");
  [["CNTT", "Công nghệ thông tin", "KT"], ["DTVT", "Điện tử viễn thông", "KT"], ["CHTM", "Chỉ huy tham mưu", "QS"]].forEach((r) => nganh.run(...r));

  const capBac = ins("INSERT INTO DM_CAPBAC VALUES (?,?,?)");
  [
    ["HB2", "Hạ sĩ", "Hạ sĩ quan"], ["TS", "Trung sĩ", "Hạ sĩ quan"], ["THT", "Thượng tá", "Sĩ quan cấp tá"],
    ["TU", "Trung uý", "Sĩ quan cấp uý"], ["DAU", "Đại uý", "Sĩ quan cấp uý"], ["TT", "Thiếu tá", "Sĩ quan cấp tá"],
    ["DU", "Trung tá", "Sĩ quan cấp tá"], ["DT", "Đại tá", "Sĩ quan cấp tá"],
  ].forEach((r) => capBac.run(...r));

  const dv = ins("INSERT INTO DONVI VALUES (?,?,?,?)");
  dv.run(MA_TIEU_DOAN, "Tiểu đoàn 1", "Tiểu đoàn", null);
  for (const c of DAI_DOI) {
    dv.run(c, `Đại đội ${c.slice(1)}`, "Đại đội", MA_TIEU_DOAN);
    for (let l = 1; l <= 3; l++) dv.run(`${c}-${l}`, `Lớp ${l} – ${c}`, "Lớp", c);
  }

  const hv = ins("INSERT INTO HOCVIEN VALUES (?,?,?,?,?,?,?,?,?,?)");
  let stt = 0;
  for (const c of DAI_DOI) {
    const n = QUAN_SO[c]!;
    for (let i = 0; i < n; i++) {
      stt++;
      const maHV = `HV${String(stt).padStart(4, "0")}`;
      const lop = `${c}-${(i % 3) + 1}`;
      const ngaySinh = `${rng.int(2003, 2006)}-${String(rng.int(1, 12)).padStart(2, "0")}-${String(rng.int(1, 28)).padStart(2, "0")}`;
      hv.run(
        maHV, `${rng.pick(HO)} ${rng.pick(DEM)}`, rng.pick(TEN), maHoaAes(ngaySinh), maGiaDanh(maHV),
        rng.next() < 0.9 ? "Nam" : "Nữ", rng.pick(["HB2", "TS"]), rng.pick(["CNTT", "DTVT", "CHTM"]), lop, "K26",
      );
    }
  }

  const cb = ins("INSERT INTO CANBO VALUES (?,?,?,?,?,?)");
  CAN_BO.forEach((r) => cb.run(...r));

  const bai = ins("INSERT INTO BAIKIEMTRA VALUES (?,?,?,?)");
  bai.run("BAI01", "Bãi tập số 1", "Sân tập A – khu huấn luyện", 2);
  bai.run("BAI02", "Bãi tập số 2", "Sân tập B – khu huấn luyện", 2);

  const dt = ins(
    "INSERT INTO DONGTAC (MaDT, MaDe, TenDe, Phan, CauHoi, TenDT, KhauLenh, YeuCauKyThuat, DiemToiDa, ThuTu) VALUES (?,?,?,?,?,?,?,?,?,?)",
  );
  const loi = ins("INSERT INTO LOIDONGTAC VALUES (?,?,?,?)");
  for (const m of MUC_DE_THI_PHANG) {
    dt.run(m.maDT, m.maDe, m.tenDe, m.phan, m.cauHoi, m.tenDT, m.khauLenh, m.yeuCauKyThuat, m.diemToiDa, m.thuTu);
    const mauLoi = m.phan === "Câu 1" ? MAU_LOI_LY_THUYET : MAU_LOI_THUC_HANH;
    mauLoi.forEach(([ten, mota], j) => loi.run(`L_${m.maDT}_${j + 1}`, m.maDT, ten, mota));
  }

  const xl = ins("INSERT INTO XEPLOAI VALUES (?,?,?,?)");
  XEP_LOAI.forEach((r) => xl.run(...r));

  const ban = ins("INSERT INTO BANCHAM (MaBan, MaBai, TrangThai, LanDongBoCuoi) VALUES (?,?,?,?)");
  ["BAN01", "BAN02", "BAN03", "BAN04"].forEach((m, i) => ban.run(m, i < 2 ? "BAI01" : "BAI02", "Trực tuyến", null));

  db.prepare(
    "INSERT INTO KEHOACH (SoKH, NgayLap, NamHoc, DotKT, TuNgay, DenNgay, HanPhucTra, MaCBLap, NguoiTao, ThoiDiemTao) VALUES (?,?,?,?,?,?,?,?,?,?)",
  ).run(DOT_HIEN_TAI, "2026-11-20", "2026-2027", 1, "2026-12-07", "2026-12-08", "2026-12-15", "CB001", "CB001", nowIso());
}
