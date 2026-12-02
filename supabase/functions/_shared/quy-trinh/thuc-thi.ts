/**
 * Bộ thực thi công cụ của agent trong workflow (22/11/2026). Chỉ công cụ ở `CONG_CU_CO_SAN`; số liệu lấy từ đúng nguồn
 * của Văn phòng (`docDanhMucKhach`) — không tính lại kiểu khác, không bịa. Không ghi sổ: bước "ghi" chỉ báo phần đang chờ
 * người duyệt ở hàng duyệt (sổ đổi khi người bấm duyệt ở đó).
 *
 * 02/12/2026 — TÀI LIỆU THẬT: khi có `tl` (bối cảnh tài liệu), mỗi công cụ không chỉ trả một câu tóm tắt mà còn DỰNG và LƯU tệp thật
 * (`_shared/tai-lieu-qt/dung.ts`: xlsx / html in được / txt) từ chính dữ liệu đã đọc. Tệp lưu lỗi → ném lỗi → bước báo lỗi rõ ràng.
 * Không có `tl` (test cũ, chỗ gọi cũ) → như trước: chỉ trả chuỗi. Mọi tệp là BẢN NHÁP; nộp / gửi / chuyển tiền / xoá vẫn là bước của người.
 */
import type { NutHien } from './do-thi.ts';
import type { KetQuaBuoc, ThucThi } from './chay.ts';
import { goiKetNoi, type KetNoi } from './ket-noi.ts';
import {
  hoaDonChoTu, khoanRaTu, lui, ThieuDuLieu, tienVaoTu, timTraTrung, tomTatBatThuong, tomTatDoiSoat, tomTatHoaDon, tomTatTraTrung, chayCongCuThat,
} from './cong-cu-that.ts';
import { TEN_PHAN_LOAI, type LoaiPhanLoai } from '../doanh-thu/phan-loai.ts';
import { nguonMacDinh, type NguonDuLieu } from '../tai-lieu-qt/nguon.ts';
import {
  dungBatThuong, dungDoiSoat, dungHoaDon, dungPhanLoai, dungSaoKe, dungToKhai, dungVanBan, loiDanHopLe, soChoPhep,
  type DongPhanLoai, type GiaoDichDoc, type KieuVanBan,
} from '../tai-lieu-qt/dung.ts';
import { boDau } from '../tai-lieu-qt/bang.ts';
import type { BoiCanhTep, TaiLieuDung, TaiLieuRef } from '../tai-lieu-qt/kieu.ts';

// deno-lint-ignore no-explicit-any
type Db = any;
export type HoiMoHinh = (heThong: string, nguoiDung: string) => Promise<{ text: string | null; cong: string }>;

/** Bối cảnh để dựng và lưu tài liệu. `luu` do nơi gọi cấp (production: Storage + bảng `tai_lieu_quy_trinh`; test: bộ nhớ). */
export interface BoiCanhTaiLieu {
  quy_trinh_id: string;
  tieu_de: string;
  luu: (nutId: string, d: TaiLieuDung) => Promise<TaiLieuRef>;
  nguon?: NguonDuLieu;
}

const tien = (n: number) => `${Math.round(n).toLocaleString('vi-VN')} ₫`;
const SAN_SANG: Record<string, string> = {
  san_sang: 'đủ dữ liệu để soạn', bi_chan: 'đang bị chặn', thieu_du_lieu: 'còn thiếu dữ liệu',
  can_xac_minh: 'cần xác minh nghĩa vụ', khong_co_viec: 'chưa có kỳ phải khai',
};

/** Chọn loại văn bản theo tên / mô tả bước và yêu cầu gốc. */
export function kieuVanBanCua(n: { ten: string; mo_ta: string }, cauGoc: string): KieuVanBan {
  const t = boDau(`${n.ten} ${n.mo_ta}`);
  const c = boDau(cauGoc);
  if (/nhac no|thu nhac|nhac khach|thu no/.test(t)) return 'thu_nhac_no';
  if (/bien ban/.test(t)) return 'bien_ban';
  if (/bao cao|tong hop|tom tat/.test(t)) return 'bao_cao_giam_doc';
  if (/nhac no|thu no/.test(c) && !/bao cao/.test(c)) return 'thu_nhac_no';
  return 'bao_cao_giam_doc';
}

export function taoThucThi(db: Db, userId: string, companyId: string, cauGoc: string, hoi?: HoiMoHinh,
  ketNoi: Map<string, KetNoi> = new Map(), khoaRieng?: string, tl?: BoiCanhTaiLieu): ThucThi {
  const nguon = tl?.nguon ?? nguonMacDinh(db, userId, companyId);
  const boiCanh = async (): Promise<BoiCanhTep> => ({ la_demo: await nguon.laDemo(), hom_nay: nguon.homNay(), cong_ty: await nguon.tenCongTy() });

  /** Lưu lần lượt từng tệp (lỗi lưu ném ra → bước báo lỗi, không giả "xong"). */
  const xong = async (n: NutHien, tomTat: string, ds: TaiLieuDung[]): Promise<string | KetQuaBuoc> => {
    if (!tl) return tomTat;
    const tai_lieu: TaiLieuRef[] = [];
    for (const d of ds) tai_lieu.push(await tl.luu(n.id, d));
    return { tom_tat: tomTat, tai_lieu };
  };

  return async (n: NutHien, truoc = []) => {
    switch (n.cong_cu) {
      case 'doc_sao_ke': {
        const homNay = nguon.homNay();
        const tu = lui(homNay, 30);
        const rows = await nguon.giaoDich(tu);
        if (!rows.length) throw new Error('chưa có giao dịch ngân hàng — liên kết ngân hàng trước');
        const b = await boiCanh();
        const daQuyet = await nguon.phanLoaiDaQuyet(rows.map((r) => String(r.id))).catch(() => new Map<string, string>());
        const cho = new Set<string>();
        try { for (const h of (await nguon.danhMuc()).hang) if (h.phan_loai) cho.add(h.phan_loai.transaction_id); } catch { /* không có hàng duyệt: coi như chưa có đề xuất */ }
        const gd: GiaoDichDoc[] = rows.flatMap((r): GiaoDichDoc[] => {
          const chieu = (r.type === 'income' ? 'vao' : r.type === 'expense' ? 'ra' : Number(r.amount) > 0 ? 'vao' : Number(r.amount) < 0 ? 'ra' : null);
          if (!chieu) return [];
          const id = String(r.id);
          return [{
            id, ngay: String(r.transaction_date).slice(0, 10), chieu, so_tien: Math.abs(Number(r.amount) || 0),
            doi_tac: String(r.counter_account_name ?? r.merchant_name ?? ''), noi_dung: String(r.payment_reference ?? r.merchant_name ?? ''), stk_doi_tac: (r.counter_account_number ?? null) as string | null,
            phan_loai: chieu === 'ra' ? 'Tiền ra' : daQuyet.get(id) ?? (cho.has(id) ? 'Có đề xuất, chờ người duyệt' : 'Chưa phân loại'),
          }];
        });
        const d = dungSaoKe(gd, tu, homNay, b);
        return await xong(n, `30 ngày gần nhất (${d.tom_tat.replace(/\.$/, '')}).`, [d]);
      }
      case 'phan_loai_tien_vao': {
        const { hang } = await nguon.danhMuc();
        const pl = hang.filter((d) => d.loai === 'phan_loai');
        const quyTac = pl.filter((d) => d.bang_chung.nguon === 'quy_tac_noi_dung').length;
        const ai = pl.filter((d) => d.bang_chung.nguon === 'agent_ngoai').length;
        const tom = pl.length
          ? `${pl.length} khoản tiền vào chưa ai quyết đã có đề xuất kèm bằng chứng (${quyTac} theo nội dung chuyển khoản, ${ai} do agent đọc, còn lại theo nguyên tắc thận trọng).`
          : 'Không còn khoản tiền vào nào chờ phân loại.';
        if (!tl) return tom;
        const ds: DongPhanLoai[] = pl.map((x) => {
          const d0 = x.bang_chung.dong[0];
          return {
            transaction_id: x.phan_loai?.transaction_id ?? x.khoa, ngay: d0?.ngay ?? '', so_tien: Math.abs(Number(d0?.so_tien ?? 0)), noi_dung: d0?.noi_dung ?? '',
            de_xuat: x.phan_loai ? (TEN_PHAN_LOAI[x.phan_loai.de_xuat as LoaiPhanLoai] ?? x.phan_loai.de_xuat) : 'Chưa rõ', nguon: x.bang_chung.nguon, tin_cay: x.bang_chung.tin_cay,
            ly_do: x.bang_chung.ly_do, so_dong_bang_chung: x.bang_chung.dong.length,
          };
        });
        return await xong(n, tom, [dungPhanLoai(ds, await boiCanh())]);
      }
      case 'hang_duyet': {
        const { hang } = await nguon.danhMuc();
        const pl = hang.filter((d) => d.loai === 'phan_loai').length;
        return pl ? `${pl} khoản đang chờ người duyệt ở hàng duyệt — sổ chỉ đổi khi người bấm duyệt.` : 'Hàng duyệt trống: mọi khoản đã có người quyết.';
      }
      case 'lich_thue':
      case 'kiem_to_khai': {
        const { k } = await nguon.danhMuc();
        const t = k?.thue;
        if (!t) throw new Error('chưa đọc được lịch thuế của công ty');
        const m = t.moc_ke_tiep;
        const tom = `Tờ khai ${t.ten_viec ?? 'kỳ tới'}: ${SAN_SANG[t.trang_thai] ?? t.trang_thai}${m ? `; mốc "${m.ten}" hạn ${m.han} (còn ${m.con_lai} ngày)` : ''}.`;
        if (!tl) return tom;
        const dl = await nguon.toKhai();
        return await xong(n, `${tom} Đã soạn bản nháp tờ khai và hồ sơ nộp — người nộp tự nộp trên cổng thuế.`, dungToKhai(dl, await boiCanh()));
      }
      case 'hoa_don': {
        if (!tl) return await chayCongCuThat(n.cong_cu, db, companyId);
        const hd = await nguon.hoaDon();
        return await xong(n, tomTatHoaDon(hd, nguon.homNay()), [dungHoaDon(hd, nguon.homNay(), await boiCanh())]);
      }
      case 'doi_soat_sao_ke': {
        if (!tl) return await chayCongCuThat(n.cong_cu, db, companyId);
        const [gd, hd] = await Promise.all([nguon.giaoDich(lui(nguon.homNay(), 90)), nguon.hoaDon()]);
        const vao = tienVaoTu(gd), cho = hoaDonChoTu(hd);
        const tom = tomTatDoiSoat(vao, cho); // ném ThieuDuLieu khi chưa có tiền vào
        return await xong(n, tom, [dungDoiSoat(vao, cho, await boiCanh())]);
      }
      case 'quet_bat_thuong': {
        if (!tl) return await chayCongCuThat(n.cong_cu, db, companyId);
        const r = await nguon.quetBatThuong();
        const tom = tomTatBatThuong(r);
        return await xong(n, tom, dungBatThuong({ loai: 'bat_thuong', canh_bao: r.canh_bao, so_khoan_da_xet: r.so_khoan_da_xet, lich_su_du: r.lich_su_du }, await boiCanh()));
      }
      case 'tim_tra_trung': {
        if (!tl) return await chayCongCuThat(n.cong_cu, db, companyId);
        const ra = khoanRaTu(await nguon.giaoDich(lui(nguon.homNay(), 60)));
        if (!ra.length) throw new ThieuDuLieu('chưa có khoản chi nào trong sao kê 60 ngày');
        const ds = timTraTrung(ra);
        return await xong(n, tomTatTraTrung(ds), dungBatThuong({ loai: 'tra_trung', trung: ds }, await boiCanh()));
      }
      case 'soan_van_ban': {
        const kieu = kieuVanBanCua(n, cauGoc);
        // Không có `tl` = đường cũ: chỉ một đoạn chữ do mô hình viết (cần mô hình).
        if (!tl) {
          if (!hoi) throw new Error('chưa có mô hình AI');
          const r = await hoi(
            'Bạn soạn văn bản ngắn (tối đa 8 dòng, tiếng Việt) cho một bước trong quy trình công việc. Chỉ dùng KẾT QUẢ CÁC BƯỚC TRƯỚC được cho (đó là số liệu thật); bước nào chưa có kết quả thì nói thẳng "chưa có dữ liệu", không để trống [cần điền] cho thứ đã có. Không bịa số liệu.',
            `Yêu cầu gốc: ${cauGoc.slice(0, 300)}\nBước: ${n.ten} — ${n.mo_ta}\nKết quả các bước trước:\n${truoc.length ? truoc.map((t) => `- ${t.ten}: ${t.ket_qua.slice(0, 300)}`).join('\n') : '(chưa có)'}`,
          );
          if (!r.text) throw new Error('mô hình không trả lời');
          return `${r.text.trim().slice(0, 520)}\n(Soạn bởi ${r.cong})`;
        }
        // SỐ lấy từ dữ liệu có cấu trúc của các bước trước (`so_lieu` của tệp); mô hình chỉ viết LỜI DẪN, và lời dẫn có số lạ thì bỏ → mẫu không-AI.
        let loiDan: string | null = null, cong = '';
        if (hoi && kieu !== 'thu_nhac_no') {
          try {
            const r = await hoi(
              'Bạn viết MỞ ĐẦU 2–3 câu, tiếng Việt tự nhiên, cho một báo cáo. TUYỆT ĐỐI không nêu con số, ngày tháng hay tên riêng nào không có trong "Kết quả các bước trước". Không hứa hẹn, không nói đã nộp / đã gửi / đã chuyển tiền.',
              `Yêu cầu gốc: ${cauGoc.slice(0, 300)}\nKết quả các bước trước:\n${truoc.map((t) => `- ${t.ten}: ${t.ket_qua.slice(0, 300)}`).join('\n') || '(chưa có)'}`,
            );
            loiDan = loiDanHopLe(r.text, soChoPhep(truoc));
            if (loiDan) cong = r.cong;
          } catch { loiDan = null; }
        }
        const b = await boiCanh();
        const hoa_don = kieu === 'thu_nhac_no' ? await nguon.hoaDon() : undefined;
        const ds = dungVanBan({ kieu, tieu_de: tl.tieu_de, nut_ten: n.ten, truoc, loi_dan: loiDan, hoa_don, hom_nay: b.hom_nay }, b);
        return await xong(n, `${ds[0].tom_tat}${cong ? ` (Lời dẫn: ${cong}; số liệu lấy từ bảng.)` : ' (Soạn theo mẫu, số liệu lấy từ bảng.)'}`, ds);
      }
      default: {
        // Công cụ người dùng đã dán endpoint / API key / MCP ngay tại bước → gọi thật.
        const k = n.cong_cu ? ketNoi.get(n.cong_cu) : undefined;
        if (k) return await goiKetNoi(k, n, cauGoc, khoaRieng);
        throw new Error(`công cụ "${n.cong_cu}" chưa kết nối`);
      }
    }
  };
}
