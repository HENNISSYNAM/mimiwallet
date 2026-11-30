import { describe, it, expect } from 'vitest';
import { tomTatHoaDon, tomTatDoiSoat, timTraTrung, tomTatTraTrung, chayCongCuThat, ThieuDuLieu } from './cong-cu-that.ts';
import { taoThucThi } from './thuc-thi.ts';
import { apPhuongAn, CONG_CU_CO_SAN, demBuoc } from './do-thi.ts';
import { THU_VIEN } from './thu-vien.ts';

const H = '2026-11-30';
const hd = (id: string, so: string, ten: string, total: number, due: string, status = 'pending') => ({ id, invoice_number: so, client_name: ten, total, issued_date: '2026-10-01', due_date: due, status });

describe('công cụ thật của workflow', () => {
  it('hoá đơn: đếm quá hạn và nêu khoản lớn nhất', () => {
    const t = tomTatHoaDon([hd('a', '1', 'Khách A', 20_000_000, '2026-10-30'), hd('b', '2', 'Khách B', 5_000_000, '2026-12-20'), hd('c', '3', 'Khách C', 9_000_000, '2026-09-01', 'paid')], H);
    expect(t).toContain('2 hoá đơn bán ra chưa thu');
    expect(t).toContain('quá hạn 1 hoá đơn');
    expect(t).toContain('Khách A');
    expect(tomTatHoaDon([], H)).toContain('Không có hoá đơn');
  });
  it('đối soát: khớp chắc theo số tiền, số hoá đơn, tên; thiếu tiền vào thì báo thiếu dữ liệu', () => {
    const t = tomTatDoiSoat([{ id: 't1', so_tien: 11_000_000, ngay: '2026-11-20', ten_nguoi_chuyen: 'CONG TY ABC', noi_dung: 'TT HD 0001' }],
      [{ id: 'h1', so_hoa_don: '0001', ten_khach: 'Cong ty ABC', tong: 11_000_000, ngay_lap: '2026-11-01' }, { id: 'h2', so_hoa_don: '0002', ten_khach: 'Khach X', tong: 3_000_000, ngay_lap: '2026-11-02' }]);
    expect(t).toContain('1 cặp khớp chắc');
    expect(t).toContain('1 hoá đơn chưa thấy tiền về');
    expect(() => tomTatDoiSoat([], [])).toThrow(ThieuDuLieu);
  });
  it('trả trùng: cùng người nhận và số tiền trong 7 ngày; khác số tiền hoặc quá 7 ngày thì không', () => {
    const k = (id: string, ngay: string, so: number, ten = 'NCC Minh Phat') => ({ id, so_tien: so, ngay, ten_nguoi_nhan: ten, so_tai_khoan: null, noi_dung: null });
    expect(timTraTrung([k('1', '2026-11-01', 5e6), k('2', '2026-11-04', 5e6)])).toHaveLength(1);
    expect(timTraTrung([k('1', '2026-11-01', 5e6), k('2', '2026-11-04', 5.1e6)])).toHaveLength(0);
    expect(timTraTrung([k('1', '2026-11-01', 5e6), k('2', '2026-11-20', 5e6)])).toHaveLength(0);
    expect(tomTatTraTrung([])).toContain('Không thấy');
  });
  it('công cụ lạ bị từ chối, không giả vờ chạy', async () => {
    await expect(chayCongCuThat('erp', {}, 'c')).rejects.toThrow('không có');
  });
  it('luật cứng giữ nguyên: bước ghi dùng doi_soat_sao_ke vẫn có người duyệt, và bước agent chỉ đọc', () => {
    const m = THU_VIEN.find((x) => x.khoa === 'thu_no')!;
    const h = apPhuongAn(m.do_thi, 'ai');
    expect(demBuoc(h).can_ket_noi).toBeLessThan(3);
    for (const c of ['hoa_don', 'doi_soat_sao_ke', 'quet_bat_thuong', 'tim_tra_trung']) expect(CONG_CU_CO_SAN).toContain(c);
  });
  it('bộ thực thi gọi công cụ thật và báo lỗi thật khi thiếu dữ liệu', async () => {
    const q: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'in', 'gte', 'order', 'range']) q[m] = () => q;
    q.limit = async () => ({ data: [], error: null });
    q.maybeSingle = async () => ({ data: { la_demo: false } });
    const db = { from: () => q };
    const run = taoThucThi(db, 'u', 'c', 'x');
    const kq = await run({ id: 'a', loai: 'agent', ten: 'ds', mo_ta: '', ai_duoc: true, tac_dong: 'doc', cong_cu: 'hoa_don', lam: 'agent', nhan: 'tu_dong' });
    expect(kq).toContain('Không có hoá đơn');
  });
});

import { tenCongCu } from './chay.ts';
describe('thông báo công cụ chưa kết nối', () => {
  it('không lộ mã nội bộ', () => {
    expect(tenCongCu('doc_chung_tu')).toBe('bộ đọc chứng từ (OCR)');
    expect(tenCongCu('cong_cu_la')).toBe('cong cu la');
    expect(tenCongCu(null)).toBe('công cụ');
  });
});
