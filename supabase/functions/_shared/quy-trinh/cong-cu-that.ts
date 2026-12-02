/**
 * Công cụ THẬT thêm cho agent trong workflow (30/11/2026): hoa_don, doi_soat_sao_ke, quet_bat_thuong, tim_tra_trung.
 * Tất cả CHỈ ĐỌC và báo kết quả; không ghi sổ, không chuyển tiền (bước "ghi" vẫn chờ người duyệt ở hàng duyệt).
 * Phần tính là hàm thuần (có test); phần đọc CSDL tái dùng đúng nguồn của MIMI Assistant (invoices, transactions).
 * Dùng đúng hàm cũ: `ghepTienVe` (đối soát), `quetSaoKe` (bất thường). Không có dữ liệu → nói thẳng, không bịa.
 */
import { ghepTienVe, type HoaDonCho, type TienVe } from '../doi-soat/cham-diem.ts';
import { chuanTen, type KhoanRa } from '../bat-thuong/phat-hien.ts';
import { quetCongTy } from '../bat-thuong/doc-db.ts';
import { congTyLaDemo, locMinhHoa } from '../minh-hoa.ts';
import { chieuTien, doLonTien } from '../tien/chieu-tien.ts';
import { docHet } from '../doc-het.ts';

// deno-lint-ignore no-explicit-any
type Db = any;
// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;

const tien = (n: number) => `${Math.round(n).toLocaleString('vi-VN')} ₫`;
export const homNayVN = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
export const lui = (homNay: string, ngay: number) => { const d = new Date(`${homNay}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - ngay); return d.toISOString().slice(0, 10); };
const soNgay = (a: string, b: string) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86400_000);

export class ThieuDuLieu extends Error {}

// ── Hàm thuần ───────────────────────────────────────────────────────────────

export interface HoaDonBan { id: string; invoice_number: string; client_name: string; total: number; issued_date: string; due_date: string; status: string }

export function tomTatHoaDon(ds: readonly HoaDonBan[], homNay: string): string {
  const cho = ds.filter((h) => h.status === 'pending' || h.status === 'overdue');
  if (!cho.length) return 'Không có hoá đơn bán ra nào chưa thu.';
  const quaHan = cho.filter((h) => h.status === 'overdue' || h.due_date < homNay);
  const tong = cho.reduce((s, h) => s + h.total, 0);
  const tongQH = quaHan.reduce((s, h) => s + h.total, 0);
  const top = [...quaHan].sort((a, b) => b.total - a.total).slice(0, 3)
    .map((h) => `${h.client_name} ${tien(h.total)} (quá ${Math.max(0, soNgay(homNay, h.due_date))} ngày)`);
  return `${cho.length} hoá đơn bán ra chưa thu, tổng ${tien(tong)}; quá hạn ${quaHan.length} hoá đơn, ${tien(tongQH)}.` + (top.length ? ` Lớn nhất: ${top.join('; ')}.` : '');
}

export function tomTatDoiSoat(tienVe: readonly TienVe[], hoaDon: readonly HoaDonCho[]): string {
  if (!tienVe.length) throw new ThieuDuLieu('chưa có giao dịch tiền vào để đối soát — liên kết ngân hàng trước');
  if (!hoaDon.length) return `${tienVe.length} khoản tiền vào, nhưng không có hoá đơn chưa thu để khớp.`;
  const g = ghepTienVe(tienVe, hoaDon);
  const daKhop = new Set([...g.chac, ...g.can_xem].map((c) => c.hoa_don.id));
  const chuaThay = hoaDon.filter((h) => !daKhop.has(h.id));
  const tienLe = tienVe.length - g.chac.length - g.can_xem.length;
  return `${g.chac.length} cặp khớp chắc (tiền về ↔ hoá đơn), ${g.can_xem.length} cặp cần bạn xem, ${chuaThay.length} hoá đơn chưa thấy tiền về, ${tienLe} khoản tiền vào chưa khớp hoá đơn nào. Chỉ đề xuất: sổ đổi khi bạn duyệt.`;
}

/** Cùng người nhận (chuẩn hoá tên hoặc số tài khoản) + cùng số tiền trong cửa sổ `cuaSo` ngày → nghi trả trùng. */
export function timTraTrung(ra: readonly KhoanRa[], cuaSo = 7): { a: KhoanRa; b: KhoanRa }[] {
  const khoa = (k: KhoanRa) => `${(k.so_tai_khoan ?? '').replace(/\D/g, '') || chuanTen(k.ten_nguoi_nhan) || '?'}|${Math.round(k.so_tien)}`;
  const nhom = new Map<string, KhoanRa[]>();
  for (const k of ra) { if (khoa(k).startsWith('?|')) continue; (nhom.get(khoa(k)) ?? nhom.set(khoa(k), []).get(khoa(k))!).push(k); }
  const out: { a: KhoanRa; b: KhoanRa }[] = [];
  for (const ds of nhom.values()) {
    const x = [...ds].sort((p, q) => p.ngay.localeCompare(q.ngay));
    for (let i = 1; i < x.length; i++) if (soNgay(x[i].ngay.slice(0, 10), x[i - 1].ngay.slice(0, 10)) <= cuaSo) out.push({ a: x[i - 1], b: x[i] });
  }
  return out;
}

export function tomTatTraTrung(ds: ReturnType<typeof timTraTrung>): string {
  if (!ds.length) return 'Không thấy khoản chi nào trùng người nhận và số tiền trong 7 ngày.';
  const top = ds.slice(0, 3).map((p) => `${p.b.ten_nguoi_nhan ?? p.b.so_tai_khoan} ${tien(p.b.so_tien)} (${p.a.ngay.slice(0, 10)} và ${p.b.ngay.slice(0, 10)})`);
  return `${ds.length} cặp khoản chi nghi trả trùng: ${top.join('; ')}. Cần người kiểm hoá đơn gốc trước khi kết luận.`;
}

// ── Đọc CSDL ────────────────────────────────────────────────────────────────

export async function docGiaoDich(db: Db, companyId: string, tu: string) {
  const laDemo = await congTyLaDemo(db, companyId);
  return await docHet((a, b) => locMinhHoa(db.from('transactions')
    .select('id, amount, type, transaction_date, merchant_name, counter_account_name, counter_account_number, payment_reference, is_synthetic')
    .eq('company_id', companyId), laDemo).gte('transaction_date', tu).order('id', { ascending: true }).range(a, b), 'giao dịch') as unknown as Row[];
}
export async function docHoaDon(db: Db, companyId: string): Promise<HoaDonBan[]> {
  const laDemo = await congTyLaDemo(db, companyId);
  const { data, error } = await locMinhHoa(db.from('invoices').select('id, invoice_number, client_name, total, issued_date, due_date, status, is_synthetic')
    .eq('company_id', companyId), laDemo).in('status', ['pending', 'overdue']).limit(1000);
  if (error) throw new Error(`không đọc được hoá đơn: ${error.message}`);
  return ((data ?? []) as Row[]).map((h) => ({ id: String(h.id), invoice_number: String(h.invoice_number), client_name: String(h.client_name), total: Number(h.total), issued_date: String(h.issued_date), due_date: String(h.due_date), status: String(h.status) }));
}


export const tienVaoTu = (gd: readonly Row[]): TienVe[] => gd.filter((x) => chieuTien(x as { type: string; amount: number }) === 'vao').map((x) => ({ id: String(x.id), so_tien: doLonTien(x as { amount: number }), ngay: String(x.transaction_date), ten_nguoi_chuyen: String(x.counter_account_name ?? x.merchant_name ?? ''), noi_dung: x.payment_reference ? String(x.payment_reference) : String(x.merchant_name ?? '') }));
export const khoanRaTu = (gd: readonly Row[]): KhoanRa[] => gd.filter((x) => chieuTien(x as { type: string; amount: number }) === 'ra').map((x) => ({ id: String(x.id), so_tien: doLonTien(x as { amount: number }), ngay: String(x.transaction_date), ten_nguoi_nhan: (x.counter_account_name ?? x.merchant_name ?? null) as string | null, so_tai_khoan: (x.counter_account_number ?? null) as string | null, noi_dung: (x.payment_reference ?? null) as string | null }));
export const hoaDonChoTu = (hd: readonly HoaDonBan[]): HoaDonCho[] => hd.map((h) => ({ id: h.id, so_hoa_don: h.invoice_number, ten_khach: h.client_name, tong: h.total, ngay_lap: h.issued_date }));

export function tomTatBatThuong(r: { canh_bao: { khoan: KhoanRa; muc_do: string; dau_hieu: { ma: string }[] }[]; lich_su_du: boolean; so_khoan_da_xet: number }): string {
  if (!r.so_khoan_da_xet) throw new ThieuDuLieu('chưa có giao dịch ngân hàng để quét — liên kết ngân hàng trước');
  if (!r.canh_bao.length) return `Đã quét ${r.so_khoan_da_xet} giao dịch 30 ngày: không có dấu hiệu bất thường theo luật.${r.lich_su_du ? '' : ' Lịch sử chưa đủ dài, kết quả có thể thiếu.'}`;
  const cao = r.canh_bao.filter((c) => c.muc_do === 'cao').length;
  const top = r.canh_bao.slice(0, 3).map((c) => `${c.khoan.ten_nguoi_nhan ?? c.khoan.so_tai_khoan ?? 'không rõ'} ${tien(c.khoan.so_tien)} (${c.dau_hieu.map((d) => d.ma).join(', ')})`);
  return `Quét ${r.so_khoan_da_xet} giao dịch 30 ngày: ${r.canh_bao.length} cảnh báo (${cao} mức cao). ${top.join('; ')}.`;
}

export const CONG_CU_THAT = ['hoa_don', 'doi_soat_sao_ke', 'quet_bat_thuong', 'tim_tra_trung'] as const;

export async function chayCongCuThat(cc: string, db: Db, companyId: string): Promise<string> {
  const homNay = homNayVN();
  switch (cc) {
    case 'hoa_don': return tomTatHoaDon(await docHoaDon(db, companyId), homNay);
    case 'doi_soat_sao_ke': {
      const [gd, hd] = await Promise.all([docGiaoDich(db, companyId, lui(homNay, 90)), docHoaDon(db, companyId)]);
      return tomTatDoiSoat(tienVaoTu(gd), hoaDonChoTu(hd));
    }
    case 'quet_bat_thuong': {
      const laDemo = await congTyLaDemo(db, companyId);
      return tomTatBatThuong(await quetCongTy(db, companyId, homNay, 30, laDemo));
    }
    case 'tim_tra_trung': {
      const ra = khoanRaTu(await docGiaoDich(db, companyId, lui(homNay, 60)));
      if (!ra.length) throw new ThieuDuLieu('chưa có khoản chi nào trong sao kê 60 ngày');
      return tomTatTraTrung(timTraTrung(ra));
    }
    default: throw new Error(`công cụ "${cc}" không có`);
  }
}
