/**
 * Xuất MB01 ra tệp Word thật (.docx) bằng thư viện `docx`, cùng nội dung với văn bản in (VanBanMB01).
 * Nạp động (import()) để thư viện chỉ tải khi bấm "Tải Word".
 */
import {
  CO_QUAN_BAN_HANH,
  CO_QUAN_CAP_TREN,
  DIA_DANH,
  KY_HIEU,
  NOI_DUNG,
  NOI_NHAN,
  fmtNgay,
  ngayChu,
  type BanIn,
  type DuLieuMB01,
} from "./VanBanMB01";

export async function taiWordMB01(d: DuLieuMB01, tenTep: string): Promise<void> {
  const {
    AlignmentType,
    BorderStyle,
    Document,
    Packer,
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
  const C13 = 26; // nửa điểm: 13pt
  const C12 = 24;
  const C11 = 22;

  type Chu = { text: string; dam?: boolean; nghieng?: boolean; co?: number };
  const doan = (
    chu: Chu[] | string,
    opt: { canh?: "giua" | "deu" | "trai"; thutDong?: boolean; truoc?: number; sau?: number } = {},
  ) =>
    new Paragraph({
      alignment: opt.canh === "giua" ? AlignmentType.CENTER : opt.canh === "trai" ? AlignmentType.LEFT : AlignmentType.JUSTIFIED,
      indent: opt.thutDong ? { firstLine: mm(10) } : undefined,
      spacing: { before: opt.truoc ?? 0, after: opt.sau ?? 0, line: 300 },
      children: (typeof chu === "string" ? [{ text: chu }] : chu).map(
        (c) => new TextRun({ text: c.text, bold: c.dam, italics: c.nghieng, size: c.co ?? C13, font: FONT }),
      ),
    });
  const giua = (chu: Chu[] | string) => doan(chu, { canh: "giua" });
  const muc = (t: string) => doan([{ text: t, dam: true }], { canh: "trai", truoc: 160, sau: 60 });
  const y = (t: string) => doan(t, { thutDong: true, sau: 80 });

  const khongVien = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
  const vienAn = { top: khongVien, bottom: khongVien, left: khongVien, right: khongVien };
  const vien = { style: BorderStyle.SINGLE, size: 4, color: "000000" };
  const vienDu = { top: vien, bottom: vien, left: vien, right: vien };

  const BE_RONG = 165; // mm vùng chữ: 210 - 30 - 15
  const o = (children: InstanceType<typeof Paragraph>[], rong: number, an = true) =>
    new TableCell({
      children,
      width: { size: mm(rong), type: WidthType.DXA },
      borders: an ? vienAn : vienDu,
      margins: an ? undefined : { top: 60, bottom: 60, left: 100, right: 100 },
      verticalAlign: VerticalAlign.TOP,
    });
  const bangAn = (cot: number[], hang: InstanceType<typeof TableCell>[][]) =>
    new Table({
      width: { size: mm(BE_RONG), type: WidthType.DXA },
      columnWidths: cot.map(mm),
      layout: TableLayoutType.FIXED,
      borders: { ...vienAn, insideHorizontal: khongVien, insideVertical: khongVien },
      rows: hang.map((cells) => new TableRow({ children: cells })),
    });

  // Tiêu đề
  const tieuDe = bangAn(
    [70, 95],
    [
      [
        o(
          [
            giua([{ text: CO_QUAN_CAP_TREN, co: C11 }]),
            giua([{ text: CO_QUAN_BAN_HANH, dam: true, co: C12 }]),
            giua([{ text: "―――――", co: C12 }]),
            giua(`Số: ${d.soKH || "......"}/${KY_HIEU}`),
          ],
          70,
        ),
        o(
          [
            giua([{ text: "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM", dam: true, co: C12 }]),
            giua([{ text: "Độc lập - Tự do - Hạnh phúc", dam: true }]),
            giua([{ text: "―――――――――――", co: C12 }]),
            giua([{ text: `${DIA_DANH}, ${ngayChu(d.ngayLap)}`, nghieng: true }]),
          ],
          95,
        ),
      ],
    ],
  );

  // Bảng phân công
  const COT = [12, 20, 43, 45, 45];
  const oDu = (children: InstanceType<typeof Paragraph>[], i: number) => o(children, COT[i], false);
  const dongCB = (cb: BanIn["giamKhao"]) =>
    cb
      ? [doan(cb.hoTen, { canh: "trai" }), ...(cb.chucVu ? [doan([{ text: cb.chucVu, nghieng: true }], { canh: "trai" })] : [])]
      : [doan("(chưa phân công)", { canh: "trai" })];
  const bang = new Table({
    width: { size: mm(BE_RONG), type: WidthType.DXA },
    columnWidths: COT.map(mm),
    layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({
        tableHeader: true,
        children: ["TT", "Bàn chấm", "Bãi kiểm tra", "Giám khảo", "Tổ trưởng"].map((t, i) =>
          oDu([giua([{ text: t, dam: true }])], i),
        ),
      }),
      ...d.ban.map(
        (b, i) =>
          new TableRow({
            cantSplit: true,
            children: [
              oDu([giua(String(i + 1))], 0),
              oDu([giua(b.maBan)], 1),
              oDu(
                [
                  doan(b.tenBai, { canh: "trai" }),
                  ...(b.diaDiem ? [doan([{ text: b.diaDiem, nghieng: true }], { canh: "trai" })] : []),
                ],
                2,
              ),
              oDu(dongCB(b.giamKhao), 3),
              oDu(dongCB(b.toTruong), 4),
            ],
          }),
      ),
    ],
  });

  const trong = (n: number) => Array.from({ length: n }, () => giua(""));
  const chuKy = bangAn(
    [75, 90],
    [
      [
        o([giua([{ text: "NGƯỜI LẬP KẾ HOẠCH", dam: true }]), ...trong(4), giua([{ text: d.tenCBLap, dam: true }])], 75),
        o([giua([{ text: "TRƯỞNG PHÒNG ĐÀO TẠO", dam: true }]), ...trong(4), giua("")], 90),
      ],
    ],
  );

  const diaDiem = NOI_DUNG.diaDiem(d);
  const doc = new Document({
    creator: "Hệ thống Quản lý kiểm tra Điều lệnh cấp Tiểu đoàn",
    title: `Kế hoạch kiểm tra ${d.soKH}`,
    styles: { default: { document: { run: { font: FONT, size: C13 } } } },
    sections: [
      {
        properties: {
          page: {
            size: { width: mm(210), height: mm(297) },
            margin: { top: mm(20), bottom: mm(20), left: mm(30), right: mm(15) },
          },
        },
        children: [
          tieuDe,
          doan([{ text: "KẾ HOẠCH", dam: true, co: 28 }], { canh: "giua", truoc: 360 }),
          giua([{ text: "Kiểm tra, đánh giá điều lệnh đội ngũ học viên cấp Tiểu đoàn", dam: true }]),
          giua([{ text: `Đợt ${d.dotKT || "..."} năm học ${d.namHoc || "......"}`, dam: true }]),
          giua("―――――"),
          muc("I. MỤC ĐÍCH, YÊU CẦU"),
          ...NOI_DUNG.mucDich.map(y),
          muc("II. THỜI GIAN, ĐỊA ĐIỂM"),
          y(`1. Thời gian kiểm tra: từ ngày ${fmtNgay(d.tuNgay)} đến ngày ${fmtNgay(d.denNgay)}.`),
          y(`2. Hạn nhận đơn đề nghị phúc tra: hết ngày ${fmtNgay(d.hanPhucTra)}.`),
          y(`3. Địa điểm: ${diaDiem}.`),
          muc("III. PHÂN CÔNG BÀN CHẤM"),
          bang,
          muc("IV. TỔ CHỨC THỰC HIỆN"),
          ...NOI_DUNG.toChuc.map(y),
          doan("", { truoc: 200 }),
          chuKy,
          doan([{ text: "Nơi nhận:", dam: true, nghieng: true, co: C12 }], { canh: "trai", truoc: 240 }),
          ...NOI_NHAN.map((t) => doan([{ text: t, co: C11 }], { canh: "trai" })),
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
