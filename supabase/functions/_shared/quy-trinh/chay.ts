/**
 * Chạy workflow (22/11/2026) — thuần, trừ `thucThi` được truyền vào (công cụ thật của agent).
 *
 * Mỗi lượt đi tiếp mọi bước đã đủ điều kiện (mọi bước trước đã xong):
 *   kich_hoat → xong · agent + công cụ có thật → chạy thật, ghi kết quả → xong
 *   agent + công cụ chưa kết nối → `chan` (người có thể "làm tay" để đi tiếp — không giả vờ agent đã làm)
 *   người / người duyệt → `can_nguoi` (chờ người bấm Xong / Duyệt / Từ chối)
 * Từ chối ở bước duyệt → cả lượt chạy dừng. Mọi mốc giờ được ghi để đo hiệu suất THẬT.
 */
import { thuTu, type DoThiHien, type NutHien } from './do-thi.ts';
import type { TaiLieuRef } from '../tai-lieu-qt/kieu.ts';

/** Tên người đọc được của công cụ chưa kết nối — không lộ mã nội bộ như `doi_soat_sao_ke` ra màn hình. */
const TEN_CONG_CU: Record<string, string> = {
  gmail: 'Gmail', google_calendar: 'Google Calendar', core_banking: 'ngân hàng lõi', erp: 'phần mềm kế toán / ERP', hrm: 'phần mềm nhân sự',
  doc_chung_tu: 'bộ đọc chứng từ (OCR)', hoa_don_mua: 'nguồn hoá đơn mua vào', soan_lenh_chi_vietqr: 'soạn lệnh chi VietQR',
  siem: 'hệ thống giám sát an ninh', quan_tri_tai_khoan: 'hệ thống quản lý tài khoản', thong_bao_trong_app: 'thông báo trong ứng dụng',
  tra_cuu_mst: 'tra cứu mã số thuế', tim_khoan_thieu_chung_tu: 'đối chiếu chứng từ chi phí',
};
export const tenCongCu = (cc: string | null) => (cc ? TEN_CONG_CU[cc] ?? cc.replace(/_/g, ' ') : 'công cụ');

export type TrangThaiNut = 'cho' | 'can_nguoi' | 'chan' | 'xong' | 'tu_choi' | 'bo_qua';
export interface BuocChay { tt: TrangThaiNut; bat_dau?: string; ket_thuc?: string; ket_qua?: string; ai_lam?: 'agent' | 'nguoi'; nhanh?: 'dat' | 'can_sua'; nguoi?: string;
  /** Tài liệu THẬT bước agent đã tạo và lưu (02/12/2026). Bước agent chỉ thành `xong` khi tài liệu của nó đã lưu được. */
  tai_lieu?: TaiLieuRef[] }
export type TrangThaiChay = 'dang' | 'can_ban' | 'chan' | 'xong' | 'dung';
export interface LanChay { buoc: Record<string, BuocChay>; bat_dau: string; ket_thuc?: string }

/** Kết quả các bước đã xong trước đó (theo thứ tự chạy) — để bước tổng hợp / báo cáo dùng số liệu THẬT thay vì để trống "[cần điền]". */
export interface KetQuaTruoc { ten: string; ket_qua: string; cong_cu?: string | null; tai_lieu?: TaiLieuRef[] }
/** Kết quả một bước agent: câu tóm tắt + tài liệu đã lưu. Chuỗi trần vẫn chạy (tương thích ngược, không có tài liệu). */
export interface KetQuaBuoc { tom_tat: string; tai_lieu?: TaiLieuRef[] }
export type ThucThi = (n: NutHien, truoc?: KetQuaTruoc[]) => Promise<string | KetQuaBuoc>;

export function lanChayMoi(d: DoThiHien, bayGio: string): LanChay {
  return { bat_dau: bayGio, buoc: Object.fromEntries(d.nut.map((n) => [n.id, { tt: 'cho' as TrangThaiNut }])) };
}

const XONG_HAN = new Set<TrangThaiNut>(['xong', 'bo_qua']);
/**
 * Bước agent CHỈ ĐỌC / ĐỀ XUẤT được đi tiếp dù một bước đứng trước bị `chan` (chưa kết nối / công cụ lỗi): các bước đọc dữ liệu độc lập
 * nhau, một chỗ kẹt không nên làm cả workflow đứng im (30/11/2026). Bước có tác động (ghi, gửi, chuyển tiền…) và bước người / duyệt
 * vẫn chờ bước kẹt được xử lý — luật cứng không đổi.
 */
const duocQuaChan = (n: NutHien) => n.lam === 'agent' && n.loai !== 'duyet' && (n.tac_dong === 'doc' || n.tac_dong === 'de_xuat');
/** Cạnh vào `id` có "đi" không: bước trước đã xong VÀ (cạnh không nhãn, hoặc nhãn trùng nhánh bước duyệt đã chọn). */
const canhDi = (l: LanChay, c: { tu: string; nhanh?: 'dat' | 'can_sua' }) => {
  const b = l.buoc[c.tu];
  return b?.tt === 'xong' && (!c.nhanh || (b.nhanh ?? 'dat') === c.nhanh);
};

/** Đi tiếp tới khi không còn bước nào chạy được. Trả lượt chạy mới (không sửa đầu vào). */
export async function diTiep(d: DoThiHien, l0: LanChay, thucThi: ThucThi, gio: () => string = () => new Date().toISOString()): Promise<LanChay> {
  const l: LanChay = { ...l0, buoc: Object.fromEntries(Object.entries(l0.buoc).map(([k, v]) => [k, { ...v }])) };
  if (trangThai(d, l) === 'dung') return l;
  const thu = thuTu(d);
  for (let vong = 0; vong < d.nut.length + 1; vong++) {
    let doi = false;
    for (const id of thu) {
      const b = l.buoc[id] ?? (l.buoc[id] = { tt: 'cho' });
      if (b.tt !== 'cho') continue;
      const vao = d.canh.filter((c) => c.den === id);
      const n = d.nut.find((x) => x.id === id)!;
      const qua = duocQuaChan(n);
      if (!vao.every((c) => XONG_HAN.has(l.buoc[c.tu]?.tt ?? 'cho') || (qua && !c.nhanh && l.buoc[c.tu]?.tt === 'chan'))) continue;
      doi = true;
      // Mọi bước trước đã xong / bỏ qua mà không cạnh nào "đi" vào đây (nhánh không được chọn) → bỏ qua bước này.
      if (vao.length && !vao.some((c) => canhDi(l, c) || (qua && !c.nhanh && l.buoc[c.tu]?.tt === 'chan'))) { b.tt = 'bo_qua'; continue; }
      b.bat_dau = gio();
      if (n.loai === 'kich_hoat') { b.tt = 'xong'; b.ket_thuc = b.bat_dau; continue; }
      if (n.lam === 'nguoi') { b.tt = 'can_nguoi'; continue; }
      if (n.nhan === 'can_ket_noi') { b.tt = 'chan'; b.ket_qua = `Chưa kết nối ${tenCongCu(n.cong_cu)}. Nối ở bước này, hoặc để người làm tay bước này rồi chạy tiếp.`; continue; }
      try {
        const truoc: KetQuaTruoc[] = thu.flatMap((tid) => {
          const bt = l.buoc[tid]; const nt = d.nut.find((x) => x.id === tid);
          return tid !== id && bt?.tt === 'xong' && bt.ket_qua && nt && nt.loai !== 'kich_hoat' ? [{ ten: nt.ten, ket_qua: bt.ket_qua, cong_cu: nt.cong_cu, ...(bt.tai_lieu?.length ? { tai_lieu: bt.tai_lieu } : {}) }] : [];
        });
        const kq = await thucThi(n, truoc);
        b.ket_qua = (typeof kq === 'string' ? kq : kq.tom_tat).slice(0, 600);
        if (typeof kq !== 'string' && kq.tai_lieu?.length) b.tai_lieu = kq.tai_lieu; else delete b.tai_lieu;
        b.tt = 'xong'; b.ai_lam = 'agent'; b.ket_thuc = gio();
      } catch (e) {
        b.tt = 'chan'; b.ket_qua = `Agent chưa làm được: ${e instanceof Error ? e.message.slice(0, 200) : 'lỗi không rõ'} — người có thể làm tay.`;
      }
    }
    if (!doi) break;
  }
  if (trangThai(d, l) === 'xong') l.ket_thuc = gio();
  return l;
}

/** Người xử lý một bước: xong (bước người hoặc làm tay bước bị chặn), duyệt, hoặc từ chối. */
export function nguoiXuLy(d: DoThiHien, l0: LanChay, id: string, quyet: 'xong' | 'duyet' | 'tu_choi', ghiChu: string | null, gio: string, nguoiId?: string): LanChay {
  const n = d.nut.find((x) => x.id === id);
  const b0 = l0.buoc[id];
  if (!n || !b0) throw new Error('Không có bước này.');
  if (b0.tt !== 'can_nguoi' && b0.tt !== 'chan') throw new Error('Bước này không chờ người.');
  if (quyet === 'tu_choi' && n.loai !== 'duyet') throw new Error('Chỉ bước duyệt mới từ chối được.');
  // Từ chối mà bước duyệt có nhánh "Cần sửa" → không dừng, đi nhánh đó.
  const coNhanhSua = d.canh.some((c) => c.tu === id && c.nhanh === 'can_sua');
  if (quyet === 'tu_choi' && coNhanhSua) {
    const b: BuocChay = { ...b0, tt: 'xong', nhanh: 'can_sua', ket_thuc: gio, ai_lam: 'nguoi', ...(nguoiId ? { nguoi: nguoiId } : {}), ket_qua: ghiChu?.trim().slice(0, 300) || 'Cần sửa — trả lại người lập.' };
    return { ...l0, buoc: { ...l0.buoc, [id]: b } };
  }
  if (quyet === 'duyet' && n.loai !== 'duyet') throw new Error('Bước này không phải bước duyệt.');
  const b: BuocChay = { ...b0, tt: quyet === 'tu_choi' ? 'tu_choi' : 'xong', ket_thuc: gio, ai_lam: 'nguoi', ...(nguoiId ? { nguoi: nguoiId } : {}), ...(n.loai === 'duyet' && quyet === 'duyet' ? { nhanh: 'dat' as const } : {}),
    ket_qua: ghiChu?.trim().slice(0, 300) || (quyet === 'tu_choi' ? 'Người duyệt từ chối.' : b0.tt === 'chan' ? 'Người làm tay.' : 'Người đã làm.') };
  const l: LanChay = { ...l0, buoc: { ...l0.buoc, [id]: b } };
  if (quyet === 'tu_choi') l.ket_thuc = gio;
  return l;
}

export function trangThai(d: DoThiHien, l: LanChay): TrangThaiChay {
  const bs = d.nut.map((n) => l.buoc[n.id]?.tt ?? 'cho');
  if (bs.includes('tu_choi')) return 'dung';
  if (bs.every((t) => t === 'xong' || t === 'bo_qua')) return 'xong';
  // Còn bước kẹt (chưa kết nối / công cụ lỗi) thì báo "chan" dù có bước khác đang chờ người — các bước đọc đã đi tiếp qua chỗ kẹt,
  // nên không để nhãn "Chờ người" che mất việc chưa làm xong.
  if (bs.includes('chan')) return 'chan';
  if (bs.includes('can_nguoi')) return 'can_ban';
  return 'dang';
}

export interface HieuSuat {
  tong_ms: number | null;
  cho_nguoi_ms: number;
  agent_ms: number;
  buoc_agent: number;
  buoc_nguoi: number;
  lam_tay: number;
}

/** Số đo THẬT từ mốc giờ đã ghi. Chưa xong thì tong_ms = null. */
export function hieuSuat(d: DoThiHien, l: LanChay): HieuSuat {
  const ms = (b: BuocChay) => (b.bat_dau && b.ket_thuc ? Math.max(0, Date.parse(b.ket_thuc) - Date.parse(b.bat_dau)) : 0);
  const h: HieuSuat = { tong_ms: l.ket_thuc ? Math.max(0, Date.parse(l.ket_thuc) - Date.parse(l.bat_dau)) : null, cho_nguoi_ms: 0, agent_ms: 0, buoc_agent: 0, buoc_nguoi: 0, lam_tay: 0 };
  for (const n of d.nut) {
    const b = l.buoc[n.id];
    if (!b || n.loai === 'kich_hoat' || b.tt !== 'xong') continue;
    if (b.ai_lam === 'agent') { h.buoc_agent++; h.agent_ms += ms(b); } else { h.buoc_nguoi++; h.cho_nguoi_ms += ms(b); if (n.lam === 'agent') h.lam_tay++; }
  }
  return h;
}
