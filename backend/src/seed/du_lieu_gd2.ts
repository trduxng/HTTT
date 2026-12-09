/**
 * Bộ dữ liệu mới (đợt KH2602 + dữ liệu Giai đoạn 2: chỉ tiêu, lịch KT, phúc tra, luyện tập, cảnh báo DSS).
 * Thiết kế idempotent: chạy được cùng `npm run seed` hoặc chạy bổ sung vào CSDL hiện tại (`npm run seed:gd2`)
 * mà vẫn giữ nguyên vẹn 100% toàn vẹn chuỗi MaBamChuoi và trigger TH1.
 */
import { ghiThayDoi, nowIso } from "../core/audit.js";
import { dbPath } from "../core/config.js";
import { maKiemTraKetQua } from "../core/crypto.js";
import { initDb, type Db } from "../core/db.js";
import { DAI_DOI, XEP_LOAI } from "./danh_muc.js";
import { DOT_TRUOC } from "./phieu_mau.js";

function timXepLoai(diemTB: number): string {
  for (const [ma, , tu, den] of XEP_LOAI) {
    if (diemTB >= tu && (diemTB < den || (den === 10 && diemTB <= 10))) return ma;
  }
  return "XL04";
}

export function seedDuLieuGD2(db: Db): {
  dotMoi: string;
  lichKT: number;
  chiTieu: number;
  keHoachLT: number;
  phieuDangKy: number;
  phieuNhanXet: number;
  donPhucTra: number;
  phanTich: number;
  canhBao: number;
} {
  const ts = nowIso();
  const maNDTroLy =
    (db.prepare("SELECT MaND FROM NGUOIDUNG WHERE TenDangNhap = 'troly'").get() as { MaND: string } | undefined)?.MaND ??
    "ND0001";

  let lichKT = 0;
  let chiTieu = 0;
  let keHoachLT = 0;
  let phieuDangKy = 0;
  let phieuNhanXet = 0;
  let donPhucTra = 0;
  let phanTich = 0;
  let canhBao = 0;

  // 1. Đợt kiểm tra mới KH2602 (chuẩn bị chấm, đã chốt đủ 6 danh sách đại đội)
  const dotMoi = "KH2602";
  const daCoKH2602 = db.prepare("SELECT 1 FROM KEHOACH WHERE SoKH = ?").get(dotMoi);
  if (!daCoKH2602) {
    db.transaction(() => {
      db.prepare(
        `INSERT INTO KEHOACH (SoKH, NgayLap, NamHoc, DotKT, TuNgay, DenNgay, HanPhucTra, MaCBLap, NguoiTao, ThoiDiemTao)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(dotMoi, "2026-12-10", "2026-2027", 2, "2026-12-21", "2026-12-22", "2026-12-30", "CB001", maNDTroLy, ts);

      ghiThayDoi(
        db,
        "KEHOACH",
        dotMoi,
        "TaoMoi",
        null,
        JSON.stringify({ namHoc: "2026-2027", dotKT: 2, tuNgay: "2026-12-21", denNgay: "2026-12-22", hanPhucTra: "2026-12-30" }),
        maNDTroLy,
        "Tạo đợt kiểm tra KH2602",
      );

      // Phân công 4 bàn chấm chuẩn cho KH2602
      const phanCong: Array<[string, string, string, string]> = [
        ["BAN01", "BAI01", "CB105", "CB201"],
        ["BAN02", "BAI01", "CB106", "CB202"],
        ["BAN03", "BAI02", "CB107", "CB203"],
        ["BAN04", "BAI02", "CB108", "CB204"],
      ];
      for (const [maBan, maBai, maCBGiamKhao, maCBToTruong] of phanCong) {
        ghiThayDoi(
          db,
          "BANCHAM",
          `${dotMoi}:${maBan}`,
          "PhanCong",
          null,
          JSON.stringify({ maBan, maBai, maCBGiamKhao, maCBToTruong }),
          maNDTroLy,
          `Phân công bàn chấm đợt ${dotMoi}`,
        );
      }

      // Danh sách dự kiểm tra đủ 6 đại đội cho KH2602 (sẵn sàng chốt/xuất gói bàn chấm)
      const insDS = db.prepare("INSERT INTO DSDUKIEMTRA (SoDS, SoKH, MaDV, NgayLap, QuanSo, NguoiLap) VALUES (?,?,?,?,?,?)");
      const insCT = db.prepare("INSERT INTO CT_DSDUKIEMTRA (SoDS, MaHV, TrangThai, LyDoVang) VALUES (?,?,?,?)");
      DAI_DOI.forEach((c, idx) => {
        const hvs = db
          .prepare("SELECT h.MaHV FROM HOCVIEN h JOIN DONVI d ON d.MaDV = h.MaDV WHERE d.MaDVCapTren = ? ORDER BY h.MaHV")
          .all(c) as Array<{ MaHV: string }>;
        const soDS = `DS2602-${c}`;
        insDS.run(soDS, dotMoi, c, "2026-12-16", hvs.length, `CB01${idx + 1}`);
        hvs.forEach((hv, j) => {
          const vang = j === 0 && idx % 2 === 1;
          insCT.run(soDS, hv.MaHV, vang ? "Kiểm tra bù" : "Dự kiểm tra", vang ? "Trực gác phân công" : null);
        });
      });
    })();
  }

  // 2. Lịch kiểm tra chi tiết theo đại đội (LICHKIEMTRA) cho KH2601 và KH2602
  const upsertLich = db.prepare(
    `INSERT OR IGNORE INTO LICHKIEMTRA (SoKH, MaDV, NgayKT, Buoi, MaBai) VALUES (?,?,?,?,?)`,
  );
  const lichMau: Array<[string, string, string, "Sáng" | "Chiều", string]> = [
    ["KH2601", "c1", "2026-12-07", "Sáng", "BAI01"],
    ["KH2601", "c2", "2026-12-07", "Sáng", "BAI02"],
    ["KH2601", "c3", "2026-12-07", "Chiều", "BAI02"],
    ["KH2601", "c4", "2026-12-08", "Sáng", "BAI01"],
    ["KH2601", "c5", "2026-12-08", "Sáng", "BAI02"],
    ["KH2601", "c6", "2026-12-08", "Chiều", "BAI01"],
    ["KH2602", "c1", "2026-12-21", "Sáng", "BAI01"],
    ["KH2602", "c2", "2026-12-21", "Sáng", "BAI02"],
    ["KH2602", "c3", "2026-12-21", "Chiều", "BAI01"],
    ["KH2602", "c4", "2026-12-22", "Sáng", "BAI02"],
    ["KH2602", "c5", "2026-12-22", "Sáng", "BAI01"],
    ["KH2602", "c6", "2026-12-22", "Chiều", "BAI02"],
  ];
  db.transaction(() => {
    for (const r of lichMau) {
      lichKT += upsertLich.run(...r).changes;
    }
  })();

  // 3. Chỉ tiêu huấn luyện (CHITIEU_HUANLUYEN) cho KH2502, KH2601, KH2602
  const insChiTieu = db.prepare(
    `INSERT OR IGNORE INTO CHITIEU_HUANLUYEN (SoKH, MaDV, TyLeDatKH, TyLeKhaGioiKH) VALUES (?,?,?,?)`,
  );
  const chiTieuTheoDot: Array<[string, Record<string, [number, number]>]> = [
    [DOT_TRUOC, { c1: [92, 65], c2: [90, 62], c3: [90, 60], c4: [92, 65], c5: [90, 58], c6: [90, 60] }],
    ["KH2601", { c1: [95, 70], c2: [92, 65], c3: [90, 60], c4: [92, 65], c5: [88, 55], c6: [90, 60] }],
    [dotMoi, { c1: [96, 72], c2: [94, 68], c3: [92, 64], c4: [94, 68], c5: [90, 60], c6: [92, 62] }],
  ];
  db.transaction(() => {
    for (const [soKH, map] of chiTieuTheoDot) {
      for (const c of DAI_DOI) {
        const [dat, kg] = map[c]!;
        chiTieu += insChiTieu.run(soKH, c, dat, kg).changes;
      }
    }
  })();

  // 4. Kế hoạch luyện tập tháng (KEHOACH_LUYENTAP) tháng 2026-05 và 2026-12
  const insKHLT = db.prepare(
    `INSERT OR IGNORE INTO KEHOACH_LUYENTAP (MaKHLT, MaDV, Thang, SoBuoiKH, SoLuotKH) VALUES (?,?,?,?,?)`,
  );
  db.transaction(() => {
    for (const [thang, buoiBase, luotBase] of [
      ["2026-05", 6, 380],
      ["2026-12", 8, 450],
    ] as const) {
      DAI_DOI.forEach((c, idx) => {
        const ma = `KHLT_${c}_${thang.replace("-", "")}`;
        keHoachLT += insKHLT.run(ma, c, thang, buoiBase + (idx % 2), luotBase + idx * 15).changes;
      });
    }
  })();

  // 5. Luyện tập bổ sung (PHIEUDANGKY + CT_PHIEUDANGKY + PHIEUNHANXET + CT_PHIEUNHANXET)
  const daCoPDK = db.prepare("SELECT 1 FROM PHIEUDANGKY WHERE SoPDK = 'PDK2612-01'").get();
  if (!daCoPDK) {
    const pdkConfigs = [
      { soPDK: "PDK2612-01", maDV: "c3", ngayLap: "2026-12-01", ngayTap: "2026-12-04", buoi: "Chiều", maBai: "BAI01", maCB: "CB101", loiMau: ["L_DE04_4_1", "L_DE01_4_2"] },
      { soPDK: "PDK2612-02", maDV: "c5", ngayLap: "2026-12-02", ngayTap: "2026-12-05", buoi: "Chiều", maBai: "BAI02", maCB: "CB102", loiMau: ["L_DE05_4_2", "L_DE07_4_1"] },
      { soPDK: "PDK2612-03", maDV: "c2", ngayLap: "2026-12-05", ngayTap: "2026-12-08", buoi: "Sáng", maBai: "BAI01", maCB: "CB103", loiMau: ["L_DE03_4_1", "L_DE06_4_3"] },
      { soPDK: "PDK2612-04", maDV: "c6", ngayLap: "2026-12-06", ngayTap: "2026-12-09", buoi: "Chiều", maBai: "BAI02", maCB: "CB104", loiMau: ["L_DE06_4_2", "L_DE04_4_2"] },
    ];
    const insPDK = db.prepare(
      "INSERT INTO PHIEUDANGKY (SoPDK, MaDV, NgayLap, NgayTap, Buoi, MaBai, MaCBHuongDan) VALUES (?,?,?,?,?,?,?)",
    );
    const insCTPDK = db.prepare("INSERT INTO CT_PHIEUDANGKY (SoPDK, MaHV, GhiChu) VALUES (?,?,?)");
    const insPNX = db.prepare(
      "INSERT INTO PHIEUNHANXET (SoPNX, SoPDK, MaHV, MaCB, NgayLap, KetQuaSauBuoi) VALUES (?,?,?,?,?,?)",
    );
    const insCTPNX = db.prepare(
      "INSERT INTO CT_PHIEUNHANXET (SoPNX, MaLoi, MucDo, HuongKhacPhuc, MoTaThem) VALUES (?,?,?,?,?)",
    );
    let sttPNX = 1;
    db.transaction(() => {
      for (const cfg of pdkConfigs) {
        insPDK.run(cfg.soPDK, cfg.maDV, cfg.ngayLap, cfg.ngayTap, cfg.buoi, cfg.maBai, cfg.maCB);
        phieuDangKy++;
        const hvs = db
          .prepare("SELECT h.MaHV FROM HOCVIEN h JOIN DONVI d ON d.MaDV = h.MaDV WHERE d.MaDVCapTren = ? ORDER BY h.MaHV LIMIT 4")
          .all(cfg.maDV) as Array<{ MaHV: string }>;
        hvs.forEach((hv, idx) => {
          insCTPDK.run(cfg.soPDK, hv.MaHV, idx === 0 ? "Luyện tập trọng tâm giữ nhịp đi đều" : "Khắc phục lỗi tư thế và cự ly");
          if (idx < 3) {
            const soPNX = `PNX2612-${String(sttPNX++).padStart(2, "0")}`;
            insPNX.run(
              soPNX,
              cfg.soPDK,
              hv.MaHV,
              cfg.maCB,
              cfg.ngayTap,
              idx % 2 === 0 ? "Đạt yêu cầu" : "Cần luyện tập tiếp",
            );
            phieuNhanXet++;
            insCTPNX.run(
              soPNX,
              cfg.loiMau[idx % cfg.loiMau.length]!,
              idx % 2 === 0 ? "Nhẹ" : "Trung bình",
              "Tập chậm theo nhịp đếm 1-2 kết hợp soi gương chỉnh tư thế",
              "Tiến bộ rõ rệt vào cuối buổi tập",
            );
          }
        });
      }
    })();
  }

  // 6. Đơn phúc tra mẫu của đợt KH2502 (lấy HV cuối danh sách để không đụng HV đầu trong unit tests)
  const daCoDonMau = db.prepare("SELECT 1 FROM DONPHUCTRA WHERE SoDon = 'DPT2502-M01'").get();
  if (!daCoDonMau) {
    const hvCuoi = db
      .prepare(
        `SELECT kq.MaHV, kq.DiemTB, pc.SoPhieu, pc.MaCB
           FROM KETQUA kq
           JOIN PHIEUCHAM pc ON pc.SoKH = kq.SoKH AND pc.MaHV = kq.MaHV AND pc.LanKT = 1 AND pc.TrangThai = 'Đã xác nhận'
          WHERE kq.SoKH = ? AND kq.TrangThaiDuyet = 'Đã duyệt'
          ORDER BY kq.MaHV DESC
          LIMIT 4`,
      )
      .all(DOT_TRUOC) as Array<{ MaHV: string; DiemTB: number; SoPhieu: string; MaCB: string }>;

    if (hvCuoi.length >= 4) {
      const insDon = db.prepare(
        `INSERT INTO DONPHUCTRA (SoDon, SoKH, MaHV, NgayNop, XacNhanDonVi, TrangThai, LyDoKhongXet, NguoiTao, ThoiDiemTao)
         VALUES (?,?,?,?,?,?,?,?,?)`,
      );
      const insCTDon = db.prepare("INSERT INTO CT_DONPHUCTRA (SoDon, MaDT, LyDoDeNghi) VALUES (?,?,?)");
      const insPTL = db.prepare(
        `INSERT INTO PHIEUTRALOI (SoPTL, SoDon, NgayLap, MaCBPhucTra, KetLuan, NguoiTao, ThoiDiemTao)
         VALUES (?,?,?,?,?,?,?)`,
      );
      const insCTPTL = db.prepare("INSERT INTO CT_PHIEUTRALOI (SoPTL, MaDT, DiemCu, DiemMoi) VALUES (?,?,?,?)");
      const getCT = db.prepare("SELECT MaDT, Diem FROM CT_PHIEUCHAM WHERE SoPhieu = ?");

      db.transaction(() => {
        // Đơn 1: Đã xử lý -> Điều chỉnh (lấy mục đầu tiên trong chính đề thi của HV để điều chỉnh, tính tổng điểm 10)
        const h1 = hvCuoi[0]!;
        const ct1 = getCT.all(h1.SoPhieu) as Array<{ MaDT: string; Diem: number }>;
        const dt1 = ct1[0]!;
        const max1 = (db.prepare("SELECT DiemToiDa FROM DONGTAC WHERE MaDT = ?").get(dt1.MaDT) as { DiemToiDa: number }).DiemToiDa;
        const diemMoi1 = dt1.Diem >= max1 * 0.8 ? Math.max(0, Math.round((max1 * 0.5) * 4) / 4) : max1;
        insDon.run("DPT2502-M01", DOT_TRUOC, h1.MaHV, "2026-05-23", "Đủ điều kiện", "Đã xử lý", null, maNDTroLy, ts);
        insCTDon.run("DPT2502-M01", dt1.MaDT, "Đề nghị xem lại điểm mục này theo đáp án");
        insPTL.run("PTL2502-M01", "DPT2502-M01", "2026-05-24", h1.MaCB === "CB101" ? "CB102" : "CB101", "Điều chỉnh", maNDTroLy, ts);
        insCTPTL.run("PTL2502-M01", dt1.MaDT, dt1.Diem, diemMoi1);

        const tongMoi = ct1.reduce((s, c) => s + (c.MaDT === dt1.MaDT ? diemMoi1 : c.Diem), 0);
        const diemTBMoi = Math.round(tongMoi * 100) / 100;
        const maXLMoi = timXepLoai(diemTBMoi);
        const phaiKTLai = maXLMoi === "XL04" ? "C" : "K";
        const mktMoi = maKiemTraKetQua(DOT_TRUOC, h1.MaHV, diemTBMoi, maXLMoi, phaiKTLai, "Đã duyệt");
        db.prepare(
          "UPDATE KETQUA SET DiemTB = ?, MaXL = ?, PhaiKTLai = ?, MaKiemTra = ? WHERE SoKH = ? AND MaHV = ?",
        ).run(diemTBMoi, maXLMoi, phaiKTLai, mktMoi, DOT_TRUOC, h1.MaHV);
        donPhucTra++;

        // Đơn 2: Đã xử lý -> Giữ nguyên
        const h2 = hvCuoi[1]!;
        const ct2 = getCT.all(h2.SoPhieu) as Array<{ MaDT: string; Diem: number }>;
        const dt2 = ct2[1] ?? ct2[0]!;
        insDon.run("DPT2502-M02", DOT_TRUOC, h2.MaHV, "2026-05-23", "Đủ điều kiện", "Đã xử lý", null, maNDTroLy, ts);
        insCTDon.run("DPT2502-M02", dt2.MaDT, "Đề nghị đối chiếu ảnh minh chứng chấm điểm");
        insPTL.run("PTL2502-M02", "DPT2502-M02", "2026-05-24", h2.MaCB === "CB102" ? "CB103" : "CB102", "Giữ nguyên", maNDTroLy, ts);
        insCTPTL.run("PTL2502-M02", dt2.MaDT, dt2.Diem, dt2.Diem);
        donPhucTra++;

        // Đơn 3: Chờ phúc tra (chọn mục thứ 3 trong phiếu chấm của HV)
        const h3 = hvCuoi[2]!;
        const ct3 = getCT.all(h3.SoPhieu) as Array<{ MaDT: string; Diem: number }>;
        const dt3 = ct3[2] ?? ct3[0]!;
        insDon.run("DPT2502-M03", DOT_TRUOC, h3.MaHV, "2026-05-25", "Đủ điều kiện", "Chờ phúc tra", null, maNDTroLy, ts);
        insCTDon.run("DPT2502-M03", dt3.MaDT, "Đề nghị chấm lại phần thực hành");
        donPhucTra++;

        // Đơn 4: Không xem xét (vi phạm R1 quá hạn phúc tra)
        const h4 = hvCuoi[3]!;
        const ct4 = getCT.all(h4.SoPhieu) as Array<{ MaDT: string; Diem: number }>;
        const dt4 = ct4[ct4.length - 1]!;
        insDon.run(
          "DPT2502-M04",
          DOT_TRUOC,
          h4.MaHV,
          "2026-05-29",
          "Đủ điều kiện",
          "Không xem xét",
          "R1: Nộp sau hạn phúc tra (2026-05-26)",
          maNDTroLy,
          ts,
        );
        insCTDon.run("DPT2502-M04", dt4.MaDT, "Nộp sau thời hạn quy định");
        insPTL.run("PTL2502-M04", "DPT2502-M04", "2026-05-29", null, "Không xem xét", maNDTroLy, ts);
        donPhucTra++;
      })();
    }
  }

  // 7. ISR-I (PHANTICH_TONGHOP) & quy tắc cảnh báo DSS (QUYTAC_CANHBAO + CANHBAO mẫu)
  const insQT = db.prepare("INSERT OR IGNORE INTO QUYTAC_CANHBAO (MaQT, TenQT, ChiSo, Nguong, MucDo, NguoiNhan) VALUES (?,?,?,?,?,?)");
  db.transaction(() => {
    canhBao += 0;
    insQT.run("QT01", "Tỷ lệ đạt đơn vị thấp hơn chỉ tiêu", "TyLeDatDV", 85, "Đỏ", "Ban Quân huấn");
    insQT.run("QT02", "Động tác có tỷ lệ lỗi cao", "TyLeLoiDT", 25, "Vàng", "Khoa QSC");
    insQT.run("QT03", "Lệch điểm trung bình giữa các giám khảo > 2σ", "LechGK", 2, "Vàng", "Trưởng phòng ĐT");

    const ptRows = db
      .prepare(
        `SELECT pc.SoKH AS ky,
                CASE WHEN dv.CapDV = 'Lớp' THEN dv.MaDVCapTren ELSE dv.MaDV END AS maDV,
                ct.MaDT AS maDT,
                COUNT(*) AS soLuot,
                SUM(CASE WHEN ct.Diem >= dt.DiemToiDa * 0.5 THEN 1 ELSE 0 END) AS soDat,
                SUM(CASE WHEN ct.MaLoi IS NOT NULL THEN 1 ELSE 0 END) AS soLoi
           FROM CT_PHIEUCHAM ct
           JOIN PHIEUCHAM pc ON pc.SoPhieu = ct.SoPhieu
           JOIN DONGTAC dt ON dt.MaDT = ct.MaDT
           JOIN HOCVIEN hv ON hv.MaHV = pc.MaHV
           JOIN DONVI dv ON dv.MaDV = hv.MaDV
          WHERE pc.LanKT = 1 AND pc.TrangThai = 'Đã xác nhận'
          GROUP BY pc.SoKH, 2, ct.MaDT`,
      )
      .all() as Array<{ ky: string; maDV: string; maDT: string; soLuot: number; soDat: number; soLoi: number }>;

    const insPT = db.prepare(
      `INSERT OR IGNORE INTO PHANTICH_TONGHOP (MaPT, Ky, MaDV, MaDT, SoLuot, TyLeDat, SoLoi, ThoiDiemTinh)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const r of ptRows) {
      const maPT = `${r.ky}_${r.maDV}_${r.maDT}`;
      const tyLeDat = r.soLuot > 0 ? Math.round((r.soDat / r.soLuot) * 1000) / 10 : 0;
      phanTich += insPT.run(maPT, r.ky, r.maDV, r.maDT, r.soLuot, tyLeDat, r.soLoi, ts).changes;
    }

    const insCB = db.prepare(
      `INSERT OR IGNORE INTO CANHBAO (MaCanhBao, MaQT, DoiTuong, GiaTri, ThoiDiem, TrangThai, MaCBXuLy, QuyetDinh)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    canhBao += insCB.run(
      "CB_MAU_QT01_c5",
      "QT01",
      `${DOT_TRUOC}:Đại đội 5`,
      78.5,
      "2026-05-21 15:00:00",
      "Đã xử lý",
      "CB002",
      "Tổ chức 3 buổi luyện tập bổ sung tại bãi tập số 2",
    ).changes;
    canhBao += insCB.run(
      "CB_MAU_QT02_DT04",
      "QT02",
      "KH2601:Đi đều, đứng lại",
      28.4,
      ts,
      "Mới",
      null,
      null,
    ).changes;
    canhBao += insCB.run(
      "CB_MAU_QT01_c4",
      "QT01",
      "KH2601:Danh sách c4 thiếu 2 HV",
      2,
      ts,
      "Mới",
      null,
      null,
    ).changes;
  })();

  return { dotMoi, lichKT, chiTieu, keHoachLT, phieuDangKy, phieuNhanXet, donPhucTra, phanTich, canhBao };
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop()!);
if (isMain) {
  const file = dbPath();
  const db = initDb(file);
  const kq = seedDuLieuGD2(db);
  console.log(
    `Đã nạp bộ dữ liệu mới vào ${file}: đợt ${kq.dotMoi}, +${kq.lichKT} lịch KT, +${kq.chiTieu} chỉ tiêu, +${kq.keHoachLT} KH luyện tập, +${kq.phieuDangKy} phiếu ĐK, +${kq.phieuNhanXet} phiếu NX, +${kq.donPhucTra} đơn PT, +${kq.phanTich} phân tích, +${kq.canhBao} cảnh báo.`,
  );
  db.close();
}
