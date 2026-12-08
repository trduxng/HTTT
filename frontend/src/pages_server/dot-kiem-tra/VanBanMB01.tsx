/**
 * MB01 dạng văn bản: Kế hoạch kiểm tra điều lệnh đội ngũ (thể thức văn bản hành chính quân đội).
 * Dùng cho In / Lưu PDF (trình duyệt). Bản Word (.docx) dựng từ cùng dữ liệu và nội dung trong wordMB01.ts.
 */
import type { CSSProperties } from "react";

/** Tên cơ quan trên tiêu đề văn bản. Sửa ở đây nếu đơn vị dùng tên khác. */
export const CO_QUAN_CAP_TREN = "HỌC VIỆN KỸ THUẬT QUÂN SỰ";
export const CO_QUAN_BAN_HANH = "PHÒNG ĐÀO TẠO";
export const KY_HIEU = "KH-ĐT";
export const DIA_DANH = "Hà Nội";

export type CanBoIn = { maCB: string; hoTen: string; chucVu: string };
export type BanIn = {
  maBan: string;
  tenBai: string;
  diaDiem: string;
  giamKhao: CanBoIn | null;
  toTruong: CanBoIn | null;
};
export type DuLieuMB01 = {
  soKH: string;
  namHoc: string;
  dotKT: string;
  tuNgay: string;
  denNgay: string;
  hanPhucTra: string;
  ngayLap: string;
  tenCBLap: string;
  ban: BanIn[];
};

export const fmtNgay = (s: string) => (s ? s.split("-").reverse().join("/") : "....../....../......");
export const ngayChu = (s: string) => {
  const [y, m, d] = (s || "").split("-");
  return y ? `ngày ${d} tháng ${m} năm ${y}` : "ngày ...... tháng ...... năm ......";
};

/** Nội dung chữ dùng chung cho bản in và bản Word. */
export const NOI_DUNG = {
  mucDich: [
    "Đánh giá đúng thực chất kết quả huấn luyện điều lệnh đội ngũ của học viên; làm cơ sở xếp loại, khen thưởng và điều chỉnh kế hoạch huấn luyện.",
    "Kiểm tra đúng nội dung, đúng thang điểm quy định; chấm điểm khách quan, công khai; kết quả được ghi nhận đầy đủ trên hệ thống.",
  ],
  toChuc: [
    "1. Ban Quân huấn: lập danh sách học viên dự kiểm tra, chuẩn bị và bàn giao gói bàn chấm cho các tổ chấm trước ngày kiểm tra; theo dõi đồng bộ kết quả và tổng hợp báo cáo.",
    "2. Các tổ chấm: giám khảo chấm điểm theo phiếu, tổ trưởng kiểm tra, ký xác nhận và gửi kết quả về máy chủ tiểu đoàn ngay khi kết thúc buổi kiểm tra.",
    "3. Các đại đội: quản lý quân số, đưa học viên đến bãi đúng thời gian; báo cáo trường hợp vắng có lý do.",
  ],
  diaDiem: (d: DuLieuMB01) => {
    const bai = [...new Map(d.ban.map((b) => [b.tenBai, b.diaDiem])).entries()];
    return bai.length ? bai.map(([ten, dd]) => `${ten}${dd ? ` (${dd})` : ""}`).join("; ") : "......";
  },
};
export const NOI_NHAN = [
  "- Ban Giám đốc (để b/c);",
  "- Tiểu đoàn 1, các đại đội;",
  "- Các tổ chấm (BAN01–BAN04);",
  "- Lưu: VT, ĐT.",
];

const font: CSSProperties = {
  fontFamily: '"Times New Roman", Times, serif',
  fontSize: "13pt",
  lineHeight: 1.4,
  color: "#000",
};
const giua: CSSProperties = { textAlign: "center" };
const dam: CSSProperties = { fontWeight: "bold" };
const p: CSSProperties = {
  margin: "0 0 6pt 0",
  textAlign: "justify",
  textIndent: "1cm",
};
const muc: CSSProperties = { margin: "10pt 0 4pt 0", fontWeight: "bold" };
const o: CSSProperties = {
  border: "1px solid #000",
  padding: "4pt 6pt",
  verticalAlign: "top",
};
const oTieuDe: CSSProperties = {
  ...o,
  fontWeight: "bold",
  textAlign: "center",
  verticalAlign: "middle",
};
const khongVien: CSSProperties = {
  border: "none",
  padding: 0,
  verticalAlign: "top",
};

/** Dòng trống (Word bỏ qua chiều cao của div rỗng nên dùng đoạn &nbsp;). */
const KhoangTrong = ({ dong }: { dong: number }) => (
  <>
    {Array.from({ length: dong }, (_, i) => (
      <div key={i} style={{ margin: 0 }}>
        {"\u00a0"}
      </div>
    ))}
  </>
);

const tenCB = (cb: CanBoIn | null) => (cb ? cb.hoTen : "(chưa phân công)");

export default function VanBanMB01({ d }: { d: DuLieuMB01 }) {
  return (
    <div style={font}>
      {/* Tiêu đề: cơ quan (trái) và quốc hiệu (phải) */}
      <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed", fontSize: "12pt" }}>
        <tbody>
          <tr>
            <td style={{ ...khongVien, ...giua, width: "40%" }}>
              <div>{CO_QUAN_CAP_TREN}</div>
              <div style={dam}>{CO_QUAN_BAN_HANH}</div>
              <div>―――――</div>
              <div style={{ fontSize: "13pt" }}>
                Số: {d.soKH || "......"}/{KY_HIEU}
              </div>
            </td>
            <td style={{ ...khongVien, ...giua, width: "60%" }}>
              <div style={dam}>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
              <div style={{ ...dam, fontSize: "13pt" }}>Độc lập - Tự do - Hạnh phúc</div>
              <div>―――――――――――</div>
              <div style={{ fontStyle: "italic", fontSize: "13pt" }}>
                {DIA_DANH}, {ngayChu(d.ngayLap)}
              </div>
            </td>
          </tr>
        </tbody>
      </table>

      <div style={{ ...giua, marginTop: "18pt" }}>
        <div style={{ ...dam, fontSize: "14pt" }}>KẾ HOẠCH</div>
        <div style={dam}>Kiểm tra, đánh giá điều lệnh đội ngũ học viên cấp Tiểu đoàn</div>
        <div style={dam}>
          Đợt {d.dotKT || "..."} năm học {d.namHoc || "......"}
        </div>
        <div>―――――</div>
      </div>

      <div style={muc}>I. MỤC ĐÍCH, YÊU CẦU</div>
      {NOI_DUNG.mucDich.map((t) => (
        <p key={t} style={p}>
          {t}
        </p>
      ))}

      <div style={muc}>II. THỜI GIAN, ĐỊA ĐIỂM</div>
      <p style={p}>
        1. Thời gian kiểm tra: từ ngày {fmtNgay(d.tuNgay)} đến ngày {fmtNgay(d.denNgay)}.
      </p>
      <p style={p}>2. Hạn nhận đơn đề nghị phúc tra: hết ngày {fmtNgay(d.hanPhucTra)}.</p>
      <p style={p}>3. Địa điểm: {NOI_DUNG.diaDiem(d)}.</p>

      <div style={muc}>III. PHÂN CÔNG BÀN CHẤM</div>
      <table
        style={{
          width: "100%",
          borderCollapse: "collapse",
          marginTop: "4pt",
        }}
      >
        <thead>
          <tr>
            <th style={{ ...oTieuDe, width: "7%" }}>TT</th>
            <th style={{ ...oTieuDe, width: "13%" }}>Bàn chấm</th>
            <th style={{ ...oTieuDe, width: "26%" }}>Bãi kiểm tra</th>
            <th style={{ ...oTieuDe, width: "27%" }}>Giám khảo</th>
            <th style={{ ...oTieuDe, width: "27%" }}>Tổ trưởng</th>
          </tr>
        </thead>
        <tbody>
          {d.ban.map((b, i) => (
            <tr key={b.maBan} style={{ pageBreakInside: "avoid" }}>
              <td style={{ ...o, ...giua }}>{i + 1}</td>
              <td style={{ ...o, ...giua }}>{b.maBan}</td>
              <td style={o}>
                {b.tenBai}
                {b.diaDiem ? <div style={{ fontStyle: "italic" }}>{b.diaDiem}</div> : null}
              </td>
              <td style={o}>
                {tenCB(b.giamKhao)}
                {b.giamKhao?.chucVu ? <div style={{ fontStyle: "italic" }}>{b.giamKhao.chucVu}</div> : null}
              </td>
              <td style={o}>
                {tenCB(b.toTruong)}
                {b.toTruong?.chucVu ? <div style={{ fontStyle: "italic" }}>{b.toTruong.chucVu}</div> : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div style={muc}>IV. TỔ CHỨC THỰC HIỆN</div>
      {NOI_DUNG.toChuc.map((t) => (
        <p key={t} style={p}>
          {t}
        </p>
      ))}

      {/* Chữ ký: người lập (trái), người duyệt (phải); nơi nhận ở dưới */}
      <table
        style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed", marginTop: "18pt", pageBreakInside: "avoid" }}
      >
        <tbody>
          <tr>
            <td style={{ ...khongVien, ...giua, width: "45%" }}>
              <div style={dam}>NGƯỜI LẬP KẾ HOẠCH</div>
              <KhoangTrong dong={4} />
              <div style={dam}>{d.tenCBLap || "\u00a0"}</div>
            </td>
            <td style={{ ...khongVien, ...giua, width: "55%" }}>
              <div style={dam}>TRƯỞNG PHÒNG ĐÀO TẠO</div>
              <KhoangTrong dong={4} />
              <div style={dam}>{"\u00a0"}</div>
            </td>
          </tr>
        </tbody>
      </table>
      <div style={{ marginTop: "12pt", fontSize: "11pt", pageBreakInside: "avoid" }}>
        <div style={{ ...dam, fontStyle: "italic", fontSize: "12pt" }}>Nơi nhận:</div>
        {NOI_NHAN.map((t) => (
          <div key={t}>{t}</div>
        ))}
      </div>
    </div>
  );
}
