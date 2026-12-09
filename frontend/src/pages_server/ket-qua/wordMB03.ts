/**
 * Xuất MB03 (Bảng kết quả kiểm tra điều lệnh đội ngũ) ra tệp Word thật (.docx) chuẩn A4 ngang.
 * Nạp động (import()) thư viện `docx` đã đóng gói cục bộ (100% ngoại tuyến).
 */
import { CO_QUAN_BAN_HANH, CO_QUAN_CAP_TREN, DIA_DANH, fmtNgay, ngayChu } from "../dot-kiem-tra/VanBanMB01";

export type DongTacMB03 = { maDT: string; thuTu: number; tenDT: string; diemToiDa: number };

export type DongKetQuaMB03 = {
  maHV: string;
  hoTen: string;
  tenDV: string;
  diemTB: number;
  xepLoai: string;
  trangThaiDuyet: string;
  diem: Record<string, number | null>;
};

export type DuLieuMB03 = {
  soKH: string;
  namHoc: string;
  dotKT: number;
  tuNgay: string;
  denNgay: string;
  tenDonViLoc: string;
  dongTac: DongTacMB03[];
  danhSach: DongKetQuaMB03[];
};

export async function taiWordMB03(d: DuLieuMB03, tenTep: string): Promise<void> {
  const {
    AlignmentType,
    BorderStyle,
    Document,
    Packer,
    PageOrientation,
    Paragraph,
    Table,
    TableCell,
    TableLayoutType,
    TableRow,
    TextRun,
    VerticalAlign,
    WidthType,
    convertMillimetersToTwip: mm,
  } = await import("docx");

  const FONT = "Times New Roman";
  const C12 = 24; // 12pt
  const C11 = 22; // 11pt
  const C10 = 20; // 10pt

  type Chu = { text: string; dam?: boolean; nghieng?: boolean; co?: number };
  const doan = (
    chu: Chu[] | string,
    opt: { canh?: "giua" | "trai" | "phai"; truoc?: number; sau?: number } = {},
  ) =>
    new Paragraph({
      alignment:
        opt.canh === "giua"
          ? AlignmentType.CENTER
          : opt.canh === "phai"
            ? AlignmentType.RIGHT
            : AlignmentType.LEFT,
      spacing: { before: opt.truoc ?? 0, after: opt.sau ?? 0, line: 260 },
      children: (typeof chu === "string" ? [{ text: chu }] : chu).map(
        (c) => new TextRun({ text: c.text, bold: c.dam, italics: c.nghieng, size: c.co ?? C11, font: FONT }),
      ),
    });

  const giua = (chu: Chu[] | string) => doan(chu, { canh: "giua" });

  const khongVien = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
  const vienAn = { top: khongVien, bottom: khongVien, left: khongVien, right: khongVien };
  const vien = { style: BorderStyle.SINGLE, size: 4, color: "000000" };
  const vienDu = { top: vien, bottom: vien, left: vien, right: vien };

  // Khổ A4 ngang: 297 x 210 mm, lề trái 18mm, phải 15mm -> vùng chữ 264mm
  const BE_RONG = 264;
  const o = (children: InstanceType<typeof Paragraph>[], rong: number, an = true) =>
    new TableCell({
      children,
      width: { size: mm(rong), type: WidthType.DXA },
      borders: an ? vienAn : vienDu,
      margins: an ? undefined : { top: 45, bottom: 45, left: 60, right: 60 },
      verticalAlign: VerticalAlign.CENTER,
    });

  const bangAn = (cot: number[], hang: InstanceType<typeof TableCell>[][]) =>
    new Table({
      width: { size: mm(BE_RONG), type: WidthType.DXA },
      columnWidths: cot.map(mm),
      layout: TableLayoutType.FIXED,
      borders: { ...vienAn, insideHorizontal: khongVien, insideVertical: khongVien },
      rows: hang.map((cells) => new TableRow({ children: cells })),
    });

  const homNay = new Date().toISOString().slice(0, 10);
  const tieuDe = bangAn(
    [110, 154],
    [
      [
        o(
          [
            giua([{ text: CO_QUAN_CAP_TREN, co: C11 }]),
            giua([{ text: CO_QUAN_BAN_HANH, dam: true, co: C12 }]),
            giua([{ text: "―――――", co: C11 }]),
            giua([{ text: `Đợt ${d.soKH} · Năm học ${d.namHoc}`, co: C10, nghieng: true }]),
          ],
          110,
        ),
        o(
          [
            giua([{ text: "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM", dam: true, co: C12 }]),
            giua([{ text: "Độc lập - Tự do - Hạnh phúc", dam: true, co: C12 }]),
            giua([{ text: "―――――――――――", co: C11 }]),
            giua([{ text: `${DIA_DANH}, ${ngayChu(homNay)}`, nghieng: true, co: C11 }]),
          ],
          154,
        ),
      ],
    ],
  );

  // Tính bề rộng cột động (tổng 264mm)
  const soDT = d.dongTac.length;
  const rongDT = soDT > 0 ? Math.floor(91 / soDT) : 13;
  const rongConLaiDT = rongDT * soDT;
  const cotTieuDe = [
    "TT",
    "Mã HV",
    "Họ và tên",
    "Đơn vị",
    ...d.dongTac.map((dt) => (dt.maDT.startsWith("M") ? `Mục ${dt.thuTu}` : `ĐT${dt.thuTu}`)),
    "Tổng/ĐTB",
    "Xếp loại",
    "Trạng thái",
  ];
  const cotRong = [
    10,
    22,
    48,
    27,
    ...d.dongTac.map(() => rongDT),
    15,
    24,
    BE_RONG - (10 + 22 + 48 + 27 + rongConLaiDT + 15 + 24),
  ];

  const oDu = (children: InstanceType<typeof Paragraph>[], i: number) => o(children, cotRong[i], false);

  const tong = d.danhSach.length;
  const soGioi = d.danhSach.filter((r) => r.xepLoai === "Giỏi").length;
  const soKha = d.danhSach.filter((r) => r.xepLoai === "Khá").length;
  const soDat = d.danhSach.filter((r) => r.xepLoai === "Đạt").length;
  const soKhongDat = d.danhSach.filter((r) => r.xepLoai === "Không đạt").length;
  const tyLeDat = tong > 0 ? Math.round(((soGioi + soKha + soDat) / tong) * 1000) / 10 : 0;

  const bang = new Table({
    width: { size: mm(BE_RONG), type: WidthType.DXA },
    columnWidths: cotRong.map(mm),
    layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({
        tableHeader: true,
        children: cotTieuDe.map((t, i) => oDu([giua([{ text: t, dam: true, co: C10 }])], i)),
      }),
      ...d.danhSach.map(
        (r, idx) =>
          new TableRow({
            cantSplit: true,
            children: [
              oDu([giua([{ text: String(idx + 1), co: C10 }])], 0),
              oDu([giua([{ text: r.maHV, co: C10 }])], 1),
              oDu([doan([{ text: r.hoTen, co: C10 }], { canh: "trai" })], 2),
              oDu([giua([{ text: r.tenDV, co: C10 }])], 3),
              ...d.dongTac.map((dt, j) => {
                const v = r.diem[dt.maDT];
                const txt = v === null || v === undefined ? "–" : String(v);
                return oDu([giua([{ text: txt, co: C10 }])], 4 + j);
              }),
              oDu([giua([{ text: r.diemTB.toFixed(2), dam: true, co: C10 }])], 4 + soDT),
              oDu([giua([{ text: r.xepLoai, co: C10 }])], 5 + soDT),
              oDu([giua([{ text: r.trangThaiDuyet, co: C10 }])], 6 + soDT),
            ],
          }),
      ),
    ],
  });

  const trong = (n: number) => Array.from({ length: n }, () => giua(""));
  const chuKy = bangAn(
    [132, 132],
    [
      [
        o([giua([{ text: "NGƯỜI TỔNG HỢP", dam: true, co: C11 }]), giua([{ text: "(Ký, ghi rõ họ tên)", nghieng: true, co: C10 }]), ...trong(4)], 132),
        o([giua([{ text: "TRƯỞNG PHÒNG ĐÀO TẠO", dam: true, co: C11 }]), giua([{ text: "(Ký, đóng dấu)", nghieng: true, co: C10 }]), ...trong(4)], 132),
      ],
    ],
  );

  const doc = new Document({
    creator: "Hệ thống Quản lý kiểm tra Điều lệnh cấp Tiểu đoàn — Học viện KTQS",
    title: `Bảng kết quả kiểm tra điều lệnh ${d.soKH}`,
    styles: { default: { document: { run: { font: FONT, size: C11 } } } },
    sections: [
      {
        properties: {
          page: {
            size: { width: mm(210), height: mm(297), orientation: PageOrientation.LANDSCAPE },
            margin: { top: mm(15), bottom: mm(15), left: mm(18), right: mm(15) },
          },
        },
        children: [
          tieuDe,
          doan([{ text: "BẢNG KẾT QUẢ KIỂM TRA ĐIỀU LỆNH ĐỘI NGŨ", dam: true, co: 28 }], {
            canh: "giua",
            truoc: 240,
            sau: 40,
          }),
          giua([
            {
              text: `Đợt ${d.dotKT} (${d.soKH}) · Năm học ${d.namHoc} · Từ ${fmtNgay(d.tuNgay)} đến ${fmtNgay(d.denNgay)}`,
              dam: true,
              co: C11,
            },
          ]),
          giua([{ text: `Đơn vị: ${d.tenDonViLoc}`, nghieng: true, co: C11 }]),
          doan(
            [
              {
                text: `Tổng số: ${tong} HV · Giỏi: ${soGioi} · Khá: ${soKha} · Đạt: ${soDat} · Không đạt: ${soKhongDat} · Tỷ lệ đạt: ${tyLeDat}%`,
                co: C10,
              },
            ],
            { canh: "trai", truoc: 140, sau: 100 },
          ),
          bang,
          doan("", { truoc: 180 }),
          chuKy,
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${tenTep}.docx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
