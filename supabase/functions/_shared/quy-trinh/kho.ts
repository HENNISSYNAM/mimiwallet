/**
 * Workflow — lưu trữ & điều phối (22/11/2026). Quyền: chỉ công ty người gọi làm sổ (`docThanhVien`, cùng tập Văn phòng).
 * Mọi id gửi lên được tra lại; khác công ty → 404. Sửa được mọi lúc trừ khi đang chạy; sửa một workflow đã chạy xong
 * thì nó quay về bản nháp (lần chạy cũ vẫn nằm trong lịch sử để so hiệu suất).
 */
import { docThanhVien } from '../van-phong/danh-muc.ts';
import {
  apPhuongAn, chuanHoa, demBuoc, laEmail, MAU, nhanLinhVuc, PHUONG_AN, taiNguyenCan, TEN_LINH_VUC, thuTu, viPhamLuat,
  type DoThi, type GanTaiNguyen, type LinhVuc, type PhuongAn,
} from './do-thi.ts';
import { cauDung, cauSua, docKetQuaDung, docKetQuaSua, LOI_NHAC_DUNG, LOI_NHAC_SUA } from './loi-nhac.ts';
import { diTiep, hieuSuat, lanChayMoi, nguoiXuLy, trangThai, type LanChay, type ThucThi } from './chay.ts';
import { apThaoTac, docThaoTac } from './sua-tay.ts';
import { chonMau, THU_VIEN } from './thu-vien.ts';
import { dungTuDoan, nhanDoan } from './dung-tu-doan.ts';
import { suaBangLuat } from './sua-bang-luat.ts';
import { noiNguon, nguonKyThuat } from './nguon-ky-thuat.ts';
import { goiYDieuChinh } from './goi-y.ts';
import { ketThuc, sauBuoc, sauNguoi, type DongNghiep } from './dong-nghiep.ts';
import { docKetNoi, luuKetNoi, type KetNoi } from './ket-noi.ts';
import type { HoiMoHinh } from './thuc-thi.ts';
import { KIEN_THUC, kienThucChoLoiNhac, kiemChuan } from './kien-thuc.ts';
import { phanLoaiY, traLoi, type BoiCanhChat, type TaiLieuTom } from './tro-chuyen.ts';
import { dsTaiLieu, urlTai } from '../tai-lieu-qt/luu.ts';
import type { TaiLieuRef } from '../tai-lieu-qt/kieu.ts';

// deno-lint-ignore no-explicit-any
type Db = any;
// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export class LoiQuyTrinh extends Error { constructor(public status: number, public ma: string, cau: string) { super(cau); } }

async function khach(db: Db, userId: string): Promise<Map<string, string>> {
  const { duoc } = await docThanhVien(db, userId);
  return new Map(duoc.map((t) => [t.company_id, t.ten]));
}

async function docRow(db: Db, userId: string, id: string): Promise<{ r: Row; tenKhach: string }> {
  if (!UUID_RE.test(id)) throw new LoiQuyTrinh(400, 'THAM_SO', 'id workflow không hợp lệ.');
  const k = await khach(db, userId);
  const { data, error } = await db.from('quy_trinh').select('*').eq('id', id).maybeSingle();
  if (error) throw new Error(`Không đọc được workflow: ${error.message}`);
  if (!data || !k.has(String(data.company_id))) throw new LoiQuyTrinh(404, 'KHONG_THAY', 'Không thấy workflow này.');
  return { r: data, tenKhach: k.get(String(data.company_id))! };
}

const hienCua = (r: Row, pa: PhuongAn, kn: Map<string, KetNoi>) =>
  apPhuongAn(chuanHoa(r.do_thi), pa, { daKetNoi: new Set(kn.keys()), linhVuc: r.linh_vuc as LinhVuc });

/** Tệp đính vào tin chat: chỉ phần để hiện chip và tải (không mang số liệu). */
const chipTep = (ds?: readonly (TaiLieuRef | TaiLieuTom)[]) => (ds ?? []).slice(0, 12).map((d) => ({ id: d.id, ten: d.ten, loai: d.loai, kich_thuoc: d.kich_thuoc, ban_nhap: d.ban_nhap, du_lieu_mau: d.du_lieu_mau }));

const ghiTin = async (db: Db, r: Row, vai: 'nguoi' | 'mimi', noi_dung: string, meo?: string, phan_ung?: { meo: string; emoji: string }[], tai_lieu?: readonly (TaiLieuRef | TaiLieuTom)[]) => {
  const { error } = await db.from('tin_quy_trinh').insert({ quy_trinh_id: r.id, company_id: r.company_id, vai, noi_dung: noi_dung.slice(0, 1200), ...(meo ? { meo } : {}), ...(phan_ung?.length ? { phan_ung } : {}), ...(tai_lieu?.length ? { tai_lieu: chipTep(tai_lieu) } : {}) });
  if (error) throw new Error(`Không ghi được tin: ${error.message}`);
};

const capNhat = async (db: Db, id: string, sua: Row) => {
  const { error } = await db.from('quy_trinh').update({ ...sua, cap_nhat_luc: new Date().toISOString() }).eq('id', id);
  if (error) throw new Error(`Không lưu được workflow: ${error.message}`);
};

/** Sửa được khi không đang chạy; đã chạy xong → về bản nháp. */
const choSua = (r: Row): Row => {
  if (r.trang_thai === 'dang_chay') throw new LoiQuyTrinh(409, 'DANG_CHAY', 'Workflow đang chạy — chờ chạy xong rồi sửa.');
  return r.trang_thai === 'nhap' ? {} : { trang_thai: 'nhap', lan_chay: null };
};

const moTaDem = (d: DoThi, pa: PhuongAn) => {
  const s = demBuoc(apPhuongAn(d, pa));
  return `${s.tong} bước: mèo agent ${s.agent}, người ${s.nguoi}, duyệt ${s.duyet}${s.can_ket_noi ? `, ${s.can_ket_noi} cần kết nối` : ''}`;
};

// ── Dựng ────────────────────────────────────────────────────────────────────

export async function taoQuyTrinh(db: Db, userId: string, d: { company_id?: unknown; cau?: unknown; mau?: unknown }, hoi?: HoiMoHinh): Promise<string> {
  const mauChon = d.mau ? THU_VIEN.find((m) => m.khoa === d.mau) : undefined;
  const cau = String(d.cau ?? (mauChon?.tieu_de ?? '')).replace(/\s+/g, ' ').trim();
  const cid = String(d.company_id ?? '').toLowerCase();
  if (cau.length < 3 || cau.length > 1000) throw new LoiQuyTrinh(400, 'THAM_SO', 'Mô tả việc dài 3–1000 ký tự.');
  const k = await khach(db, userId);
  if (!UUID_RE.test(cid) || !k.has(cid)) throw new LoiQuyTrinh(403, 'KHONG_DU_QUYEN', 'Bạn không làm sổ cho công ty này.');

  let kq: { tieu_de: string; linh_vuc: LinhVuc; do_thi: DoThi } | null = null;
  let nguon: 'ai' | 'mau' = 'mau';
  let cong = '';
  const goiY = mauChon ?? chonMau(cau);
  let lyDoKhongAi = hoi ? '' : 'chưa có mô hình AI cho công ty này';
  if (!mauChon && hoi) {
    try {
      // Mẫu gần nhất trong thư viện làm ví dụ cho mô hình → workflow đa dạng nhưng vẫn theo chu trình chuẩn.
      const r = await hoi(`${LOI_NHAC_DUNG}\n\n${kienThucChoLoiNhac(goiY?.linh_vuc ?? nhanLinhVuc(cau))}`, cauDung(cau) + (goiY ? `\nMẫu tham khảo gần nhất (${goiY.khung}): ${JSON.stringify(goiY.do_thi)}` : ''));
      kq = docKetQuaDung(r.text);
      if (kq) { nguon = 'ai'; cong = r.cong; }
    } catch (e) { kq = null; lyDoKhongAi = e instanceof Error ? e.message.slice(0, 80) : 'mô hình không trả lời'; }
    if (!kq && !lyDoKhongAi) lyDoKhongAi = 'mô hình trả sai khuôn';
  }
  let phu: string[] = [];
  if (!kq && !mauChon) {
    const g = dungTuDoan(cau);
    if (g) { kq = { tieu_de: g.tieu_de, linh_vuc: g.linh_vuc, do_thi: g.do_thi }; phu = g.phu; }
  }
  if (!kq) {
    const lv = goiY?.linh_vuc ?? nhanLinhVuc(cau);
    kq = goiY ? { tieu_de: goiY.tieu_de, linh_vuc: goiY.linh_vuc, do_thi: goiY.do_thi } : { tieu_de: MAU[lv].tieu_de, linh_vuc: lv, do_thi: chuanHoa(MAU[lv].do_thi) };
  }
  kq = { ...kq, do_thi: ganVaiTroMacDinh(kq.do_thi, kq.linh_vuc) };
  const { data, error } = await db.from('quy_trinh').insert({
    company_id: cid, nguoi_tao: userId, tieu_de: kq.tieu_de, linh_vuc: kq.linh_vuc, cau_goc: cau, nguon, do_thi: kq.do_thi,
  }).select('*').single();
  if (error) throw new Error(`Không tạo được workflow: ${error.message}`);
  // Mẫu thư viện chỉ phủ MỘT phần việc: nói rõ những việc bạn nêu mà workflow KHÔNG có (không chọn mẫu sai trong im lặng).
  let thieuViec: string[] = [];
  if (nguon === 'mau' && !phu.length && !mauChon) {
    const congCuMau = new Set(kq.do_thi.nut.map((n) => n.cong_cu).filter(Boolean));
    thieuViec = nhanDoan(cau).filter((dd) => !congCuMau.has(dd.cong_cu) && !kq!.do_thi.nut.some((n) => n.id === dd.khoa)).map((dd) => dd.ten);
  }
  await ghiTin(db, data, 'nguoi', cau);
  await ghiTin(db, data, 'mimi',
    `${nguon === 'ai' ? `Đã dựng bằng AI (${cong})` : phu.length ? `Chưa dùng AI (${lyDoKhongAi}); đã ghép từ các bước có sẵn theo đúng việc bạn nêu: ${phu.join(', ')}` : `Đã dựng từ thư viện${goiY ? ` — ${goiY.khung}` : ''}${lyDoKhongAi ? ` (chưa dùng AI: ${lyDoKhongAi}; mẫu có thể chỉ phủ một phần việc, nhắn ở đây để thêm bước)` : ''}`} · ${TEN_LINH_VUC[kq.linh_vuc]} · ` +
    `${moTaDem(kq.do_thi, 'nguoi_ai')}. Bấm bước để chỉnh, hoặc nhắn ở đây.${(() => { const nk = nguonKyThuat(goiY && kq.tieu_de === goiY.tieu_de ? goiY.khoa : null, kq.linh_vuc); return nk.length ? ` Dựa trên: ${noiNguon(nk)}.` : ''; })()}${thieuViec.length ? ` ⚠ Workflow này CHƯA phủ: ${thieuViec.join(', ')} — nhắn "thêm bước …" để bổ sung.` : ''}`);
  return String(data.id);
}

/** Bước người / duyệt chưa có vai trò → gán vai trò đúng nghề; bước ghi chưa có bằng chứng → nhật ký MIMI. Không đè cái đã có. */
export function ganVaiTroMacDinh(d: DoThi, lv: LinhVuc): DoThi {
  const bo = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
  const vt = KIEN_THUC[lv].vai_tro;
  return { ...d, nut: d.nut.map((n) => {
    const t = bo(`${n.ten} ${n.mo_ta}`);
    const o = { ...n };
    if ((n.loai === 'nguoi' || n.loai === 'duyet') && !n.vai_tro) {
      o.vai_tro = n.tac_dong === 'chuyen_tien' ? 'Thủ quỹ / người chuyển tiền'
        : /giam doc tai chinh|cfo/.test(t) ? 'Giám đốc tài chính (CFO)'
          : /ke toan truong/.test(t) ? 'Kế toán trưởng'
            : /(^| )ky |nop|dai dien/.test(t) ? 'Người đại diện / được uỷ quyền'
              : n.loai === 'duyet' ? (vt.find((v) => /Trưởng|CFO|Kế toán trưởng/.test(v)) ?? vt[vt.length - 1]) : vt[0];
    }
    if (n.loai === 'duyet' && !n.kiem_soat) o.kiem_soat = 'phong_ngua';
    if (n.tac_dong === 'ghi' && !n.bang_chung) o.bang_chung = 'Nhật ký thay đổi của MIMI (ai, lúc nào, trước → sau) + chứng từ đính kèm';
    return o;
  }) };
}

// ── Sửa ─────────────────────────────────────────────────────────────────────

export async function suaQuyTrinh(db: Db, userId: string, id: string, loiTho: unknown, hoi?: HoiMoHinh): Promise<void> {
  const loi = String(loiTho ?? '').replace(/\s+/g, ' ').trim();
  if (loi.length < 2 || loi.length > 1000) throw new LoiQuyTrinh(400, 'THAM_SO', 'Lời nhắn dài 2–1000 ký tự.');
  const { r } = await docRow(db, userId, id);
  const reset = choSua(r);
  await ghiTin(db, r, 'nguoi', loi);
  await apDungSua(db, r, reset, loi, hoi);
}

/** Phần áp dụng một yêu cầu sửa (tin của người đã được ghi trước đó). Nói rõ lý do khi không sửa được. */
async function apDungSua(db: Db, r: Row, reset: Row, loi: string, hoi?: HoiMoHinh): Promise<void> {
  // Có mô hình thì hỏi trước; không có / không trả lời / trả sai khuôn thì sửa bằng luật ("bỏ …", "thêm …") và NÓI RÕ LÝ DO.
  let kq: ReturnType<typeof docKetQuaSua> = null;
  let lyDo = hoi ? '' : 'chưa có mô hình AI cho công ty này';
  if (hoi) {
    try { kq = docKetQuaSua((await hoi(LOI_NHAC_SUA, cauSua(r.do_thi, loi))).text); if (!kq) lyDo = 'mô hình trả sai khuôn'; }
    catch (e) { kq = null; lyDo = e instanceof Error ? e.message.slice(0, 120) : 'mô hình không trả lời'; }
  }
  if (kq) {
    await capNhat(db, r.id, { ...reset, do_thi: kq.do_thi });
    await ghiTin(db, r, 'mimi', `${kq.tra_loi} (${moTaDem(kq.do_thi, r.phuong_an)})`);
    return;
  }
  const luat = suaBangLuat(chuanHoa(r.do_thi), loi);
  if (luat) {
    await capNhat(db, r.id, { ...reset, do_thi: luat.do_thi });
    await ghiTin(db, r, 'mimi', `Chưa dùng AI (${lyDo}). ${luat.tra_loi} (${moTaDem(luat.do_thi, r.phuong_an)})`);
    return;
  }
  await ghiTin(db, r, 'mimi', `Chưa sửa được và workflow giữ nguyên — lý do: ${lyDo}; lời nhắn cũng chưa khớp cách sửa nào tôi làm được không cần AI. Thử nói rõ: "bỏ bước <tên>" hoặc "thêm bước <đọc sao kê / quét bất thường / hoá đơn chưa thu / xem lịch thuế / báo cáo / nhắc khách>", hoặc bấm bước trên khung để chỉnh tay.`);
}

export async function suaTay(db: Db, userId: string, id: string, b: Record<string, unknown>): Promise<void> {
  const { r } = await docRow(db, userId, id);
  const reset = choSua(r);
  let moi: DoThi;
  try { moi = apThaoTac(chuanHoa(r.do_thi), docThaoTac(b)); }
  catch (e) { throw new LoiQuyTrinh(400, 'SUA_TAY', e instanceof Error ? e.message : 'Không sửa được.'); }
  await capNhat(db, r.id, { ...reset, do_thi: moi });
}

export async function doiPhuongAn(db: Db, userId: string, id: string, pa: unknown): Promise<void> {
  if (!(PHUONG_AN as readonly string[]).includes(String(pa))) throw new LoiQuyTrinh(400, 'THAM_SO', 'Phương án không hợp lệ.');
  const { r } = await docRow(db, userId, id);
  await capNhat(db, r.id, { ...choSua(r), phuong_an: pa });
}

export async function ganEmail(db: Db, userId: string, id: string, nutId: unknown, email: unknown): Promise<void> {
  const { r } = await docRow(db, userId, id);
  const nid = String(nutId ?? '');
  if (!/^[a-z0-9_]{1,24}$/.test(nid)) throw new LoiQuyTrinh(400, 'THAM_SO', 'Không có bước này.');
  const e = String(email ?? '').trim().toLowerCase();
  if (e && !laEmail(e)) throw new LoiQuyTrinh(400, 'THAM_SO', 'Email không hợp lệ.');
  const tn: Record<string, GanTaiNguyen> = { ...(r.tai_nguyen ?? {}) };
  if (e) tn[nid] = { email: e }; else delete tn[nid];
  await capNhat(db, r.id, { tai_nguyen: tn });
}

export async function ganKetNoi(db: Db, userId: string, id: string, b: Record<string, unknown>, khoaCongKhai: string | undefined): Promise<void> {
  const { r } = await docRow(db, userId, id);
  try { await luuKetNoi(db, String(r.company_id), userId, b, khoaCongKhai); }
  catch (e) {
    const m = e instanceof Error ? e.message : '';
    if (m.startsWith('THAM_SO:')) throw new LoiQuyTrinh(400, 'THAM_SO', m.slice(8));
    throw e;
  }
}

// ── Chạy ────────────────────────────────────────────────────────────────────

async function luuLanChay(db: Db, r: Row, l: LanChay, kn: Map<string, KetNoi>) {
  const hien = hienCua(r, r.phuong_an, kn);
  const tt = trangThai(hien, l);
  const ketThuc = tt === 'xong' || tt === 'dung';
  await capNhat(db, r.id, { lan_chay: l, trang_thai: ketThuc ? tt : 'dang_chay' });
  if (ketThuc) {
    const { error } = await db.from('lan_chay_quy_trinh').insert({
      quy_trinh_id: r.id, company_id: r.company_id, phuong_an: r.phuong_an, trang_thai: tt,
      bat_dau: l.bat_dau, ket_thuc: l.ket_thuc ?? new Date().toISOString(), hieu_suat: hieuSuat(hien, l),
    });
    if (error) throw new Error(`Không lưu được lần chạy: ${error.message}`);
  }
}

/**
 * Nhóm chat của workflow (kiểu Zalo): mèo nào làm xong việc thì tự lên tiếng trong nhóm; bước bị chặn thì báo; đến lượt
 * người thì Mèo Thư ký nhắc. Chỉ báo CHUYỂN TRẠNG THÁI so với lần trước, nên bấm lại không lặp tin.
 */
export async function baoTienDo(db: Db, r: Row, truoc: LanChay | null, sau: LanChay, hien: ReturnType<typeof apPhuongAn>, tongHop?: TongHopFn): Promise<void> {
  const tin: { meo: string; noi: string; dn?: DongNghiep; tl?: readonly TaiLieuRef[] }[] = [];
  for (const n of hien.nut) {
    if (n.loai === 'kich_hoat') continue;
    const b = sau.buoc[n.id];
    if (!b || truoc?.buoc[n.id]?.tt === b.tt) continue;
    const meo = n.meo ?? 'thu_ky';
    if (b.tt === 'xong' && b.ai_lam === 'agent') tin.push({ meo, noi: `✓ ${n.ten}${b.ket_qua ? ` — ${b.ket_qua}` : ''}`, dn: sauBuoc(hien, n, 'xong'), tl: b.tai_lieu });
    else if (b.tt === 'chan') tin.push({ meo, noi: `⚠ ${n.ten}: ${b.ket_qua ?? 'đang bị chặn'}`, dn: sauBuoc(hien, n, 'chan') });
    else if (b.tt === 'can_nguoi') {
      // Bước NGƯỜI nhận tài liệu hỗ trợ của các bước trước và được nói rõ người phải tự làm (MIMI không làm thay).
      const hoTro = tepCuaTienBoi(hien, sau, n.id);
      tin.push({ meo: 'thu_ky', tl: hoTro, noi: `Đến lượt ${n.vai_tro ? `anh/chị (${n.vai_tro})` : 'người phụ trách'}: "${n.ten}"${n.loai === 'duyet' ? ' — cần duyệt' : ''}.${hoTro.length ? ` Tài liệu hỗ trợ đã chuẩn bị: ${hoTro.slice(0, 5).map((d) => d.ten).join('; ')}${hoTro.length > 5 ? '…' : ''}. Anh/chị tự làm bước này, MIMI không làm thay.` : ''}` });
    }
  }
  for (const t of tin) {
    await ghiTin(db, r, 'mimi', t.noi, t.meo, t.dn?.phan_ung, t.tl);
    if (t.dn?.tra) await ghiTin(db, r, 'mimi', t.dn.tra.noi, t.dn.tra.meo);
  }
  // Cả quy trình vừa xong (lần trước chưa xong) → ăn mừng.
  if (trangThai(hien, sau) === 'xong' && (!truoc || trangThai(hien, truoc) !== 'xong')) {
    const kt = ketThuc(hien);
    if (kt.tra) await ghiTin(db, r, 'mimi', kt.tra.noi, kt.tra.meo, kt.phan_ung);
    await baoBoTaiLieu(db, r, sau, hien, tongHop);
  }
}

/** Mọi tài liệu các bước agent đã tạo, theo thứ tự chạy của đồ thị. */
export function moiTep(hien: ReturnType<typeof apPhuongAn>, l: LanChay): TaiLieuRef[] {
  return thuTu(hien).flatMap((id) => l.buoc[id]?.tai_lieu ?? []);
}

/** Tệp của các bước đứng TRƯỚC `nutId` (theo cạnh) — thứ người làm bước đó dùng để hỗ trợ. */
function tepCuaTienBoi(hien: ReturnType<typeof apPhuongAn>, l: LanChay, nutId: string): TaiLieuRef[] {
  const truoc = new Set<string>();
  const dem = [nutId];
  while (dem.length) { const x = dem.pop()!; for (const c of hien.canh) if (c.den === x && !truoc.has(c.tu)) { truoc.add(c.tu); dem.push(c.tu); } }
  return thuTu(hien).filter((id) => truoc.has(id)).flatMap((id) => l.buoc[id]?.tai_lieu ?? []);
}

/** Cả quy trình xong: tạo "Báo cáo tổng hợp đầu cuối" và Mèo Thư ký báo kèm danh sách tệp. Lỗi tạo báo cáo thì nói thật, vẫn kèm các tệp đã có. */
async function baoBoTaiLieu(db: Db, r: Row, l: LanChay, hien: ReturnType<typeof apPhuongAn>, tongHop?: TongHopFn): Promise<void> {
  const ds = moiTep(hien, l);
  let tong: TaiLieuRef | null = null, loiTong = '';
  if (tongHop && (ds.length || hien.nut.some((n) => n.lam === 'agent'))) {
    try { tong = await tongHop(r, l, hien); } catch (e) { loiTong = e instanceof Error ? e.message.slice(0, 160) : 'lỗi không rõ'; }
  }
  const tatCa = tong ? [...ds, tong] : ds;
  if (!tatCa.length && !loiTong) return;
  await ghiTin(db, r, 'mimi',
    `Bộ tài liệu của quy trình (${tatCa.length} tệp, đều là bản nháp — nộp, gửi, chuyển tiền vẫn do người làm): ${tatCa.slice(0, 10).map((d) => d.ten).join('; ')}${tatCa.length > 10 ? '…' : ''}.${loiTong ? ` ⚠ Chưa tạo được báo cáo tổng hợp: ${loiTong}.` : ''}`,
    'thu_ky', undefined, tatCa);
}

/** Tạo báo cáo tổng hợp đầu cuối khi xong cả quy trình (nơi gọi cấp: cần Storage + SheetJS). */
export type TongHopFn = (r: Row, l: LanChay, hien: ReturnType<typeof apPhuongAn>) => Promise<TaiLieuRef>;

/** Tạo bộ thực thi cho một workflow; `tongHop` (tuỳ chọn) tạo báo cáo tổng hợp khi xong cả quy trình. */
export type TaoThucThi = ((r: Row, kn: Map<string, KetNoi>) => ThucThi) & { tongHop?: TongHopFn };

/** Chốt & chạy (hoặc chạy lại sau khi xong / dừng). Bước người chưa gán Gmail → gán người tạo. */
export async function chayQuyTrinh(db: Db, userId: string, id: string, emailNguoiTao: string | null, thucThi: TaoThucThi): Promise<void> {
  const { r } = await docRow(db, userId, id);
  if (r.trang_thai === 'dang_chay') throw new LoiQuyTrinh(409, 'DANG_CHAY', 'Workflow đang chạy.');
  const kn = await docKetNoi(db, String(r.company_id));
  const hien = hienCua(r, r.phuong_an, kn);
  const loiLuat = viPhamLuat(hien);
  if (loiLuat.length) throw new LoiQuyTrinh(400, 'VI_PHAM_LUAT', `Workflow vi phạm luật an toàn: ${loiLuat.join('; ')}`);
  const tn: Record<string, GanTaiNguyen> = { ...(r.tai_nguyen ?? {}) };
  for (const t of taiNguyenCan(hien, tn)) if (t.kieu === 'gmail' && !t.co_san && emailNguoiTao && laEmail(emailNguoiTao)) tn[t.nut_id] = { email: emailNguoiTao.toLowerCase() };
  const l = await diTiep(hien, lanChayMoi(hien, new Date().toISOString()), thucThi(r, kn));
  await capNhat(db, r.id, { tai_nguyen: tn });
  await luuLanChay(db, { ...r, tai_nguyen: tn }, l, kn);
  await baoTienDo(db, r, null, l, hien, thucThi.tongHop);
}

/**
 * "Làm tiếp sau khi người đã bổ sung dữ liệu" (ví dụ vừa tải sao kê lên): chạy LẠI các bước agent chỉ đọc / đề xuất (cả bước đang kẹt lẫn các
 * bước đã chạy khi chưa có dữ liệu) để số liệu mới được dùng; bước người / duyệt giữ nguyên. Chỉ khi workflow đang chạy.
 */
export async function thuLaiBuocDoc(db: Db, userId: string, id: string, thucThi: TaoThucThi): Promise<void> {
  const { r } = await docRow(db, userId, id);
  if (r.trang_thai !== 'dang_chay' || !r.lan_chay) throw new LoiQuyTrinh(409, 'KHONG_CHAY', 'Workflow không đang chạy.');
  const kn = await docKetNoi(db, String(r.company_id));
  const hien = hienCua(r, r.phuong_an, kn);
  const dsDoc = new Set(hien.nut.filter((n) => n.lam === 'agent' && n.loai !== 'duyet' && (n.tac_dong === 'doc' || n.tac_dong === 'de_xuat')).map((n) => n.id));
  const l0: LanChay = { ...r.lan_chay, buoc: Object.fromEntries(Object.entries(r.lan_chay.buoc as Record<string, { tt: string }>).map(([k, v]) => [k, dsDoc.has(k) && (v.tt === 'chan' || v.tt === 'xong') ? { tt: 'cho' } : v])) } as LanChay;
  const l = await diTiep(hien, l0, thucThi(r, kn));
  await luuLanChay(db, r, l, kn);
  await baoTienDo(db, r, l0, l, hien, thucThi.tongHop);
}

export async function xuLyBuoc(db: Db, userId: string, id: string, nutId: unknown, quyet: unknown, ghiChu: unknown, thucThi: TaoThucThi): Promise<void> {
  const q = String(quyet);
  if (!['xong', 'duyet', 'tu_choi'].includes(q)) throw new LoiQuyTrinh(400, 'THAM_SO', 'Quyết định không hợp lệ.');
  const { r } = await docRow(db, userId, id);
  if (r.trang_thai !== 'dang_chay' || !r.lan_chay) throw new LoiQuyTrinh(409, 'KHONG_CHAY', 'Workflow không đang chạy.');
  const kn = await docKetNoi(db, String(r.company_id));
  const hien = hienCua(r, r.phuong_an, kn);
  let l: LanChay;
  try { l = nguoiXuLy(hien, r.lan_chay, String(nutId ?? ''), q as 'xong', ghiChu == null ? null : String(ghiChu), new Date().toISOString(), userId); }
  catch (e) { throw new LoiQuyTrinh(409, 'BUOC', e instanceof Error ? e.message : 'Không xử lý được bước này.'); }
  if (q !== 'tu_choi') l = await diTiep(hien, l, thucThi(r, kn));
  await luuLanChay(db, r, l, kn);
  // Người quyết → hiện trong nhóm như một người thật, Mèo Thư ký ghi nhận (không gọi AI).
  const nut = hien.nut.find((n) => n.id === String(nutId ?? ''));
  const dn = sauNguoi(q as 'xong' | 'duyet' | 'tu_choi');
  const ghi = ghiChu == null || String(ghiChu).trim() === '' ? '' : ` — ${String(ghiChu).slice(0, 200)}`;
  await ghiTin(db, r, 'nguoi', `${q === 'duyet' ? '✓ Đã duyệt' : q === 'tu_choi' ? '↩ Cần sửa' : '✓ Đã làm xong'}: ${nut?.ten ?? 'bước'}${ghi}`, undefined, dn.phan_ung);
  if (dn.tra) await ghiTin(db, r, 'mimi', dn.tra.noi, dn.tra.meo);
  await baoTienDo(db, r, r.lan_chay, l, hien, thucThi.tongHop);
}

// ── Đọc ─────────────────────────────────────────────────────────────────────

export async function dsQuyTrinh(db: Db, userId: string): Promise<Row[]> {
  const k = await khach(db, userId);
  const ids = [...k.keys()];
  if (!ids.length) return [];
  const { data, error } = await db.from('quy_trinh').select('id, company_id, tieu_de, linh_vuc, nguon, phuong_an, trang_thai, do_thi, lan_chay, cap_nhat_luc')
    .in('company_id', ids).order('cap_nhat_luc', { ascending: false }).limit(100);
  if (error) throw new Error(`Không đọc được workflow: ${error.message}`);
  return (data ?? []).filter((r: Row) => k.has(String(r.company_id))).map((r: Row) => {
    const { do_thi, lan_chay, ...con } = r;
    let dem = null, meo: string[] = [], tt = null;
    try {
      const h = apPhuongAn(chuanHoa(do_thi), r.phuong_an, { linhVuc: r.linh_vuc });
      dem = demBuoc(h);
      meo = [...new Set(h.nut.map((n) => n.meo).filter(Boolean) as string[])];
      tt = lan_chay ? trangThai(h, lan_chay) : null;
    } catch { /* đồ thị hỏng: không đếm */ }
    return { ...con, ten_khach: k.get(String(r.company_id)), dem, meo, trang_thai_chay: tt };
  });
}

export async function xemQuyTrinh(db: Db, userId: string, id: string): Promise<Row> {
  const { r, tenKhach } = await docRow(db, userId, id);
  const kn = await docKetNoi(db, String(r.company_id));
  const goc = chuanHoa(r.do_thi);
  const hien = hienCua(r, r.phuong_an, kn);
  const [{ data: tin, error: e1 }, { data: lich, error: e2 }] = await Promise.all([
    db.from('tin_quy_trinh').select('id, vai, noi_dung, luc, meo, phan_ung, tai_lieu').eq('quy_trinh_id', r.id).order('id', { ascending: true }).limit(300),
    db.from('lan_chay_quy_trinh').select('phuong_an, trang_thai, bat_dau, ket_thuc, hieu_suat').eq('quy_trinh_id', r.id).order('ket_thuc', { ascending: false }).limit(30),
  ]);
  if (e1 || e2) throw new Error(`Không đọc được workflow: ${(e1 ?? e2).message}`);
  const lan = r.trang_thai === 'nhap' ? null : r.lan_chay;
  return {
    id: r.id, company_id: r.company_id, ten_khach: tenKhach, tieu_de: r.tieu_de, linh_vuc: r.linh_vuc, nguon: r.nguon,
    cau_goc: r.cau_goc, phuong_an: r.phuong_an, trang_thai: r.trang_thai,
    do_thi: hien,
    so_sanh: Object.fromEntries(PHUONG_AN.map((pa) => [pa, demBuoc(hienCua(r, pa, kn))])),
    tai_nguyen: taiNguyenCan(hien, r.tai_nguyen ?? {}, new Set(kn.keys())),
    ket_noi: [...kn.values()].map((k) => ({ cong_cu: k.cong_cu, kieu: k.kieu, url: k.url, khoa_hien: k.khoa_hien, cong_cu_mcp: k.cong_cu_mcp })),
    lan_chay: lan, trang_thai_chay: lan ? trangThai(hien, lan) : null,
    hieu_suat: lan ? hieuSuat(hien, lan) : null,
    goi_y: goiYDieuChinh(hien, r.phuong_an, lan, lich ?? []),
    chuan: kiemChuan(hien, r.linh_vuc as LinhVuc),
    kien_thuc: KIEN_THUC[r.linh_vuc as LinhVuc]?.chuan ?? [],
    lich_su: lich ?? [], tin: tin ?? [],
    tai_lieu: await dsTaiLieu(db, r.id), sua_cho: Array.isArray(r.sua_cho) ? r.sua_cho : [],
    ky_thuat: nguonKyThuat(THU_VIEN.find((m) => m.tieu_de === r.tieu_de)?.khoa, String(r.linh_vuc)),
    _goc_so_buoc: goc.nut.length,
  };
}

export const THU_VIEN_GON = THU_VIEN.map((m) => ({ khoa: m.khoa, linh_vuc: m.linh_vuc, tieu_de: m.tieu_de, mo_ta: m.mo_ta, khung: m.khung, so_buoc: m.do_thi.nut.length - 1 }));

// ── Chat tự do trong nhóm (02/12/2026) ──────────────────────────────────────

export const TOI_DA_TIN_NHOM = 1000;

/**
 * Người nhắn bình thường trong nhóm. Tin LUÔN được lưu và hiện (không nuốt, không 409). Phân loại ý định bằng luật (`tro-chuyen.ts`):
 *   hỏi / xã giao → mèo trả lời bằng dữ liệu thật (trạng thái bước, tài liệu…);
 *   sửa workflow → áp ngay khi không chạy; đang chạy thì GHI LẠI đề xuất, áp sau khi người nhắn "áp dụng sửa";
 *   chạy lại → làm thật (như bấm nút); duyệt / chuyển tiền / nộp / gửi / xoá bằng lời → KHÔNG làm, chỉ đúng nút / bước người.
 */
export async function nhanTinNhom(db: Db, userId: string, id: string, tho: unknown, o: { hoi?: HoiMoHinh; thucThi?: TaoThucThi; emailNguoiTao?: string | null } = {}): Promise<{ y: string }> {
  const tin = String(tho ?? '').replace(/\s+/g, ' ').trim();
  if (tin.length < 1 || tin.length > TOI_DA_TIN_NHOM) throw new LoiQuyTrinh(400, 'THAM_SO', `Tin nhắn dài 1–${TOI_DA_TIN_NHOM} ký tự.`);
  const { r } = await docRow(db, userId, id);
  await ghiTin(db, r, 'nguoi', tin); // lưu trước: dù sau đó lỗi gì, tin của người vẫn còn
  const k = phanLoaiY(tin);
  const mimi = (meo: string, noi: string, tl?: readonly TaiLieuTom[]) => ghiTin(db, r, 'mimi', noi, meo, undefined, tl);
  try {
    if (k.y === 'sua') {
      if (r.trang_thai === 'dang_chay') {
        const cho = [...(Array.isArray(r.sua_cho) ? r.sua_cho : []).map(String), tin].slice(-5);
        await capNhat(db, r.id, { sua_cho: cho });
        await mimi(k.meo ?? 'thu_ky', `Quy trình đang chạy nên em chưa sửa ngay (đổi giữa chừng dễ làm hỏng lượt chạy). Em đã ghi lại đề xuất: "${tin.slice(0, 160)}" (đang chờ ${cho.length}). Chạy xong anh/chị nhắn "áp dụng sửa" là em áp.`);
      } else await apDungSua(db, r, choSua(r), tin, o.hoi);
      return { y: k.y };
    }
    if (k.y === 'ap_dung_sua') {
      const cho = (Array.isArray(r.sua_cho) ? r.sua_cho : []).map(String);
      if (r.trang_thai === 'dang_chay') await mimi('thu_ky', 'Quy trình vẫn đang chạy ạ — chạy xong anh/chị nhắn lại "áp dụng sửa", em áp ngay.');
      else if (!cho.length) await mimi('thu_ky', 'Hiện chưa có đề xuất sửa nào đang chờ ạ.');
      else {
        await capNhat(db, r.id, { sua_cho: [] });
        for (const loi of cho) { const { r: moi } = await docRow(db, userId, id); await apDungSua(db, moi, choSua(moi), loi, o.hoi); }
      }
      return { y: k.y };
    }
    if (k.y === 'lenh_chay') {
      if (!o.thucThi) await mimi('thu_ky', 'Anh/chị bấm nút "Chạy lại" ở đầu nhóm là em chạy ngay ạ.');
      else if (r.trang_thai === 'dang_chay') {
        const co = Object.values((r.lan_chay?.buoc ?? {}) as Record<string, { tt: string }>).some((b) => b.tt === 'chan');
        if (co) { await mimi('thu_ky', 'Em thử lại các bước đang kẹt ngay ạ.'); await thuLaiBuocDoc(db, userId, id, o.thucThi); }
        else await mimi('thu_ky', 'Quy trình đang chạy rồi ạ — em báo ngay khi có bước xong hoặc tới lượt anh/chị.');
      } else { await mimi('thu_ky', r.trang_thai === 'nhap' ? 'Em chạy ngay ạ.' : 'Em chạy lại từ đầu ngay ạ.'); await chayQuyTrinh(db, userId, id, o.emailNguoiTao ?? null, o.thucThi); }
      return { y: k.y };
    }
    const kn = await docKetNoi(db, String(r.company_id));
    const hien = hienCua(r, r.phuong_an, kn);
    const tl = await dsTaiLieu(db, r.id).catch(() => []);
    const bc: BoiCanhChat = {
      tieu_de: String(r.tieu_de), trang_thai: r.trang_thai, hien, lan: r.trang_thai === 'nhap' ? null : r.lan_chay ?? null,
      tai_lieu: tl as TaiLieuTom[], sua_cho: Array.isArray(r.sua_cho) ? r.sua_cho : [], la_demo: tl.some((d: Row) => d.du_lieu_mau === true),
    };
    const t = traLoi(k, tin, bc);
    await mimi(t.meo, t.noi, t.tai_lieu);
  } catch (e) {
    // Chat không bao giờ ném lỗi đỏ: nói thật điều gì chưa làm được, tin của người đã lưu.
    const noi = e instanceof LoiQuyTrinh ? e.message : 'Em chưa làm được việc này lúc này ạ. Anh/chị thử lại sau ít phút, hoặc bấm nút tương ứng ở đầu nhóm.';
    if (!(e instanceof LoiQuyTrinh)) console.error('nhanTinNhom:', e instanceof Error ? e.message : String(e));
    await ghiTin(db, r, 'mimi', noi, 'thu_ky');
  }
  return { y: k.y };
}

/** URL tải có hạn ngắn của một tài liệu — chỉ khi người gọi làm sổ cho công ty đó. */
export async function taiLieuUrl(db: Db, userId: string, tlId: unknown): Promise<{ url: string; het_han_giay: number; ten: string }> {
  const id = String(tlId ?? '');
  if (!UUID_RE.test(id)) throw new LoiQuyTrinh(400, 'THAM_SO', 'id tài liệu không hợp lệ.');
  const k = await khach(db, userId);
  const { data, error } = await db.from('tai_lieu_quy_trinh').select('id, company_id, duong_dan, ten, loai').eq('id', id).maybeSingle();
  if (error) throw new Error(`Không đọc được tài liệu: ${error.message}`);
  if (!data || !k.has(String(data.company_id))) throw new LoiQuyTrinh(404, 'KHONG_THAY', 'Không thấy tài liệu này.');
  return { ...(await urlTai(db, data as { duong_dan: string; ten: string; loai: string })), ten: `${data.ten}.${data.loai}` };
}
