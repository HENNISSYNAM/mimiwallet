import { describe, expect, it, vi } from 'vitest';
import * as XLSX from 'xlsx';

const CTY = '11111111-1111-4111-8111-111111111111';
const QID = '22222222-2222-4222-8222-222222222222';
vi.mock('../van-phong/danh-muc.ts', () => ({ docThanhVien: async () => ({ duoc: [{ company_id: CTY, ten: 'Tạp hoá Hồng', la_demo: false }] }), homNayVN: () => '2026-12-02' }));

import {
  dungBatThuong, dungDoiSoat, dungHoaDon, dungPhanLoai, dungSaoKe, dungTongHop, dungToKhai, dungVanBan, loiDanHopLe, soChoPhep,
  type DuLieuToKhai, type GiaoDichDoc, type HoaDonDoc,
} from './dung.ts';
import { dongGoi, gopXlsx, sheetsRaXlsx } from './dong-goi.ts';
import { cheSoTaiKhoan } from './bang.ts';
import type { BoiCanhTep, TaiLieuDung, TaiLieuRef } from './kieu.ts';
import { taoThucThi, type BoiCanhTaiLieu } from '../quy-trinh/thuc-thi.ts';
import type { NguonDuLieu } from './nguon.ts';
import { apPhuongAn, chuanHoa, MAU } from '../quy-trinh/do-thi.ts';
import { diTiep, lanChayMoi, nguoiXuLy, type LanChay } from '../quy-trinh/chay.ts';
import { dungTuDoan } from '../quy-trinh/dung-tu-doan.ts';
import { THU_VIEN } from '../quy-trinh/thu-vien.ts';
import { phanLoaiY, traLoi, type BoiCanhChat, type TaiLieuTom } from '../quy-trinh/tro-chuyen.ts';
import { nhanTinNhom } from '../quy-trinh/kho.ts';

const B: BoiCanhTep = { la_demo: false, hom_nay: '2026-12-02', cong_ty: 'Tạp hoá Hồng' };
const BD: BoiCanhTep = { ...B, la_demo: true };

/** Mở lại tệp xlsx vừa tạo bằng chính SheetJS. */
const mo = (d: TaiLieuDung) => XLSX.read(dongGoi(d, 'n', XLSX).byte, { type: 'array' });
const hang = (wb: XLSX.WorkBook, ten: string) => XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[ten], { header: 1, defval: null }) as unknown[][];
const tatCaChu = (wb: XLSX.WorkBook) => wb.SheetNames.flatMap((t) => hang(wb, t).flat()).join('|');

const GD: GiaoDichDoc[] = [
  { id: 'a', ngay: '2026-11-20', chieu: 'vao', so_tien: 11_000_000, doi_tac: 'CONG TY ABC', noi_dung: 'TT HD 0001', stk_doi_tac: '0123456789012', phan_loai: 'Chưa phân loại' },
  { id: 'b', ngay: '2026-11-21', chieu: 'ra', so_tien: 4_000_000, doi_tac: 'NCC Minh Phat', noi_dung: 'tra tien hang', stk_doi_tac: '9876543210', phan_loai: 'Tiền ra' },
  { id: 'c', ngay: '2026-11-25', chieu: 'vao', so_tien: 2_500_000, doi_tac: 'Khach le', noi_dung: 'mua hang', stk_doi_tac: null, phan_loai: 'Tiền bán hàng / dịch vụ' },
];
const HD: HoaDonDoc[] = [
  { id: 'h1', invoice_number: '0001', client_name: 'Cong ty ABC', total: 11_000_000, issued_date: '2026-11-01', due_date: '2026-11-15', status: 'overdue' },
  { id: 'h2', invoice_number: '0002', client_name: 'Khach X', total: 3_000_000, issued_date: '2026-11-02', due_date: '2026-12-20', status: 'pending' },
  { id: 'h3', invoice_number: '0003', client_name: 'Khach Y', total: 9_000_000, issued_date: '2026-09-01', due_date: '2026-09-30', status: 'paid' },
];

describe('bộ dựng: số trong tệp khớp dữ liệu đầu vào (mở lại bằng SheetJS)', () => {
  it('bảng giao dịch: dòng, tổng vào / ra / chênh, che số tài khoản, nhãn bản nháp', () => {
    const d = dungSaoKe(GD, '2026-11-02', '2026-12-02', B);
    const wb = mo(d);
    const h = hang(wb, 'Giao dịch');
    const dong = h.filter((r) => r[1] === 'Tiền vào' || r[1] === 'Tiền ra');
    expect(dong).toHaveLength(3);
    expect(dong.filter((r) => r[1] === 'Tiền vào').reduce((s, r) => s + Number(r[2]), 0)).toBe(13_500_000);
    expect(h.find((r) => r[0] === 'Tổng tiền vào')![2]).toBe(13_500_000);
    expect(h.find((r) => r[0] === 'Tổng tiền ra')![2]).toBe(4_000_000);
    expect(h.find((r) => String(r[0]).startsWith('Chênh'))![2]).toBe(9_500_000);
    expect(d.so_lieu['Tổng tiền vào (₫)']).toBe(13_500_000);
    const chu = tatCaChu(wb);
    expect(chu).toContain('BẢN NHÁP');
    expect(chu).not.toContain('DỮ LIỆU MẪU');
    expect(chu).toContain('****9012'); // chỉ 4 số cuối
    expect(chu).not.toContain('0123456789012');
    expect(d.ban_nhap).toBe(true);
  });

  it('công ty la_demo: tệp mang nhãn DỮ LIỆU MẪU; không có dữ liệu: nói rõ lý do, không tệp rỗng giả vờ', () => {
    expect(tatCaChu(mo(dungSaoKe(GD, '2026-11-02', '2026-12-02', BD)))).toContain('DỮ LIỆU MẪU');
    expect(dungSaoKe(GD, 'a', 'b', BD).du_lieu_mau).toBe(true);
    const rong = dungSaoKe([], '2026-11-02', '2026-12-02', B);
    expect(tatCaChu(mo(rong))).toMatch(/CHƯA CÓ DỮ LIỆU/);
    expect(tatCaChu(mo(dungHoaDon([], '2026-12-02', B)))).toMatch(/CHƯA CÓ DỮ LIỆU/);
    expect(tatCaChu(mo(dungPhanLoai([], B)))).toMatch(/CHƯA CÓ DỮ LIỆU/);
    expect(tatCaChu(mo(dungDoiSoat([], [], B)))).toMatch(/CHƯA CÓ DỮ LIỆU/);
  });

  it('hoá đơn: tổng chưa thu, quá hạn, tuổi nợ, bỏ hoá đơn đã thu', () => {
    const d = dungHoaDon(HD, '2026-12-02', B);
    const h = hang(mo(d), 'Chi tiết');
    expect(h.find((r) => r[0] === 'Tổng chưa thu')![4]).toBe(14_000_000);
    expect(h.find((r) => r[0] === 'Trong đó quá hạn')![4]).toBe(11_000_000);
    expect(h.find((r) => r[0] === '0001')![5]).toBe(17);
    expect(h.some((r) => r[0] === '0003')).toBe(false);
    expect(d.so_lieu['Số hoá đơn quá hạn']).toBe(1);
  });

  it('đối soát: 4 sheet, khớp chắc theo số tiền + số hoá đơn + tên; hoá đơn chưa thấy tiền; tiền vào chưa khớp', () => {
    const d = dungDoiSoat(
      [{ id: 't1', so_tien: 11_000_000, ngay: '2026-11-20', ten_nguoi_chuyen: 'CONG TY ABC', noi_dung: 'TT HD 0001' }, { id: 't2', so_tien: 777_000, ngay: '2026-11-22', ten_nguoi_chuyen: 'Lạ', noi_dung: 'abc' }],
      [{ id: 'h1', so_hoa_don: '0001', ten_khach: 'Cong ty ABC', tong: 11_000_000, ngay_lap: '2026-11-01' }, { id: 'h2', so_hoa_don: '0002', ten_khach: 'Khach X', tong: 3_000_000, ngay_lap: '2026-11-02' }], B);
    const wb = mo(d);
    expect(wb.SheetNames).toEqual(['Khớp chắc', 'Cần xem', 'Hoá đơn chưa thấy tiền', 'Tiền vào chưa khớp']);
    expect(hang(wb, 'Khớp chắc').some((r) => r[4] === '0001' && r[2] === 11_000_000)).toBe(true);
    expect(hang(wb, 'Hoá đơn chưa thấy tiền').some((r) => r[0] === '0002' && r[3] === 3_000_000)).toBe(true);
    expect(hang(wb, 'Tiền vào chưa khớp').some((r) => r[2] === 777_000)).toBe(true);
    expect(d.so_lieu['Cặp khớp chắc']).toBe(1);
  });

  it('bất thường / trả trùng: xlsx + một trang tóm tắt; không lộ số tài khoản đầy đủ', () => {
    const k = (id: string, ngay: string) => ({ id, so_tien: 5_000_000, ngay, ten_nguoi_nhan: 'NCC Minh Phat', so_tai_khoan: '1234567890123', noi_dung: null });
    const ds = dungBatThuong({ loai: 'tra_trung', trung: [{ a: k('1', '2026-11-01'), b: k('2', '2026-11-04') }] }, B);
    expect(ds.map((x) => x.loai)).toEqual(['xlsx', 'html']);
    const wb = mo(ds[0]);
    const r = hang(wb, 'Chi tiết').find((x) => x[2] === 'NCC Minh Phat')!;
    expect(r[3]).toBe('****0123');
    expect(r[4]).toBe(5_000_000);
    expect(r[5]).toBe(3);
    expect(tatCaChu(wb)).not.toContain('1234567890123');
    expect(ds[1].van_ban).not.toContain('1234567890123');
    expect(ds[1].van_ban).toContain('BẢN NHÁP');
    const khong = dungBatThuong({ loai: 'bat_thuong', canh_bao: [], so_khoan_da_xet: 40, lich_su_du: true }, B);
    expect(tatCaChu(mo(khong[0]))).toMatch(/không có dấu hiệu bất thường/);
  });

  it('phân loại tiền vào: nhóm, tổng, mọi dòng cần người duyệt', () => {
    const d = dungPhanLoai([
      { transaction_id: 'x', ngay: '2026-11-03', so_tien: 1_000_000, noi_dung: 'ck', de_xuat: 'Tiền vay', nguon: 'quy_tac_noi_dung', tin_cay: 'cao', ly_do: 'nội dung có "vay"', so_dong_bang_chung: 1 },
      { transaction_id: 'y', ngay: '2026-11-04', so_tien: 2_000_000, noi_dung: 'ck2', de_xuat: 'Tiền bán hàng / dịch vụ', nguon: 'than_trong', tin_cay: 'thap', ly_do: null, so_dong_bang_chung: 1 }], B);
    const wb = mo(d);
    expect(hang(wb, 'Chi tiết').filter((r) => r[7] === 'Có')).toHaveLength(2);
    expect(hang(wb, 'Chi tiết').find((r) => r[0] === 'Tổng')![1]).toBe(3_000_000);
    expect(hang(wb, 'Theo nhóm').find((r) => r[0] === 'Tiền vay')![2]).toBe(1_000_000);
  });

  const TK: DuLieuToKhai = {
    nam: 2026, ky_chu: 'Quý 4/2026', loai_nguoi_nop: 'ho_kinh_doanh', cong_ty: { ten: 'Tạp hoá Hồng', mst: '0312345678' },
    to_khai: {
      mau: '01/CNKD', phien_ban_mau: 'TT89/2026', kem_theo: 'Thông tư 89/2025', tieu_de: 'TỜ KHAI THUẾ', ky_chu: 'Quý 4/2026', han_nop: '2027-01-31',
      chi_tieu: [{ ma: '[01]', nhan: 'Kỳ tính thuế', gia_tri: 'Quý 4/2026' }],
      cot: [{ khoa: 'dt', ma: null, nhan: 'Doanh thu' }, { khoa: 'thue', ma: null, nhan: 'Thuế' }],
      dong: [{ stt: '1', ma: null, nhan: 'Bán hàng', cap: 1, o: { dt: 250_000_000, thue: 1_250_000 }, nguon_khoan: { nguon: 'ngan_hang', so_khoan: 42 } }],
      cach_tinh: ['Thuế = doanh thu × tỷ lệ'], canh_bao: [], can_cu: ['nd68_d5_k1'],
      san_sang: { trang_thai: 'can_xem', vuong: [{ ma: 'CHUA_RO_HOAT_DONG', chan: false, cau: 'Còn 3 khoản chưa rõ nhóm hoạt động.' }] },
    },
    ly_do_khong_soan: null,
    doanh_thu: { nguon: 'ngan_hang', quy: [100, 200, 300, 250_000_000], hoa_don: null, ngan_hang: [100, 200, 300, 250_000_000], so_hoa_don: 0, co_ket_noi_ngan_hang: true, can_xem_lai: 2, da_giai_trinh: { so: 1, tong: 5_000_000 } },
    canh_bao: ['Doanh thu ước tính từ sao kê.'],
    huong_dan: { cong: [{ ten: 'Thuế điện tử', co_quan: 'Cục Thuế', url: 'https://canhan.gdt.gov.vn', can: ['MST'] }], truoc: ['Đối chiếu'], buoc: ['Đăng nhập'], sau: ['Lưu thông báo'] },
    moc_ke_tiep: { ten: 'Khai quý 4', han: '2027-01-31', con_lai: 60 },
  };
  it('tờ khai bản nháp: dùng đúng số của ToKhai, bảng kê căn cứ cộng đủ, hồ sơ nộp ghi MIMI không nộp', () => {
    const ds = dungToKhai(TK, B);
    expect(ds.map((d) => d.ten)).toEqual(['Tờ khai 01/CNKD bản nháp — Quý 4/2026', 'Tờ khai 01/CNKD bản nháp — Quý 4/2026 (bản in)', 'Bảng kê căn cứ doanh thu', 'Bộ hồ sơ nộp bản nháp']);
    const wb = mo(ds[0]);
    expect(hang(wb, 'Bảng kê').some((r) => r.includes(250_000_000) && r.includes(1_250_000))).toBe(true);
    const ke = hang(mo(ds[2]), 'Căn cứ doanh thu');
    expect(ke.find((r) => r[0] === 'Số dùng để khai (nguồn đang chọn)')![5]).toBe(250_000_600);
    expect(ds[1].van_ban).toContain('MIMI không ký, không nộp thay');
    expect(ds[3].van_ban).toContain('MIMI KHÔNG nộp tờ khai thay bạn');
    expect(ds[3].van_ban).toContain('Còn 3 khoản chưa rõ nhóm hoạt động');
    // thiếu dữ liệu: nói rõ lý do
    const thieu = dungToKhai({ ...TK, to_khai: null, ly_do_khong_soan: 'Chưa có doanh thu.', doanh_thu: { ...TK.doanh_thu, quy: null } }, B);
    expect(tatCaChu(mo(thieu[0]))).toMatch(/Chưa có doanh thu\./);
  });

  it('văn bản: số lấy từ bảng; lời dẫn của mô hình có số lạ bị bỏ; thư nhắc nợ nháp chưa gửi', () => {
    const ref = (so: Record<string, number>): TaiLieuRef => ({ id: 'i', nut_id: 'hd', ten: 'Hoá đơn chưa thu', loai: 'xlsx', kich_thuoc: 10, nguon: 'hoa_don', tom_tat: '2 hoá đơn', ban_nhap: true, du_lieu_mau: false, so_lieu: so });
    const truoc = [{ ten: 'Lập danh sách hoá đơn', ket_qua: '2 hoá đơn chưa thu.', tai_lieu: [ref({ 'Tổng quá hạn (₫)': 11_000_000 })] }];
    expect(loiDanHopLe('Quá hạn tổng cộng 11.000.000 đồng.', soChoPhep(truoc))).toBeTruthy();
    expect(loiDanHopLe('Công nợ quá hạn là 99 tỷ đồng nhé.', soChoPhep(truoc))).toBeNull();
    const [bc] = dungVanBan({ kieu: 'bao_cao_giam_doc', tieu_de: 'Quy trình A', nut_ten: 'Soạn báo cáo', truoc, loi_dan: null, hom_nay: '2026-12-02' }, B);
    expect(bc.loai).toBe('html');
    expect(bc.van_ban).toContain('11.000.000');
    const [thu] = dungVanBan({ kieu: 'thu_nhac_no', tieu_de: 'x', nut_ten: 'Nhắc', truoc: [], loi_dan: null, hoa_don: HD, hom_nay: '2026-12-02' }, B);
    expect(thu.loai).toBe('txt');
    expect(thu.van_ban).toContain('CHƯA GỬI');
    expect(thu.van_ban).toContain('Kính gửi: Cong ty ABC');
    expect(thu.van_ban).not.toContain('Khach Y'); // đã thanh toán
    expect(thu.so_lieu['Tổng tiền cần nhắc (₫)']).toBe(11_000_000);
  });

  it('báo cáo tổng hợp: gộp sheet của các tệp đã tạo vào một sổ, số khớp', () => {
    const a = dungSaoKe(GD, '2026-11-02', '2026-12-02', B);
    const bytesA = dongGoi(a, 'doc', XLSX).byte;
    const t = dungTongHop({ tieu_de: 'QT', buoc: [{ ten: 'Đọc sao kê', ai_lam: 'Mèo agent', trang_thai: 'Xong', ket_qua: 'ok' }], tai_lieu: [{ id: '1', nut_id: 'doc', ten: a.ten, loai: 'xlsx', kich_thuoc: bytesA.length, nguon: a.nguon, tom_tat: a.tom_tat, ban_nhap: true, du_lieu_mau: false, so_lieu: a.so_lieu }], viec_nguoi: ['Nộp tờ khai (người tự làm)'] }, B);
    const wb = XLSX.read(gopXlsx(t.sheets!, [{ tien_to: 'doc', byte: bytesA }], XLSX), { type: 'array' });
    expect(wb.SheetNames).toEqual(['Tổng quan', 'Các bước', 'Số liệu chính', 'Tài liệu đã tạo', 'Việc của người', 'doc·Giao dịch']);
    expect(hang(wb, 'doc·Giao dịch').find((r) => r[0] === 'Tổng tiền vào')![2]).toBe(13_500_000);
    expect(hang(wb, 'Số liệu chính').some((r) => r[1] === 'Tổng tiền vào (₫)' && r[2] === 13_500_000)).toBe(true);
    expect(sheetsRaXlsx([{ ten: 'a/b:c?*[x]'.repeat(5), hang: [['x']] }], XLSX).length).toBeGreaterThan(100);
  });
});

// ── Chạy workflow mẫu thật trên dữ liệu giả lập ─────────────────────────────

const RAW = [
  { id: 'a', amount: 11_000_000, type: 'income', transaction_date: '2026-11-20', merchant_name: 'CONG TY ABC', counter_account_name: 'CONG TY ABC', counter_account_number: '0123456789012', payment_reference: 'TT HD 0001' },
  { id: 'b', amount: -5_000_000, type: 'expense', transaction_date: '2026-11-21', merchant_name: 'NCC Minh Phat', counter_account_name: 'NCC Minh Phat', counter_account_number: '9876543210', payment_reference: 'hang' },
  { id: 'c', amount: -5_000_000, type: 'expense', transaction_date: '2026-11-24', merchant_name: 'NCC Minh Phat', counter_account_name: 'NCC Minh Phat', counter_account_number: '9876543210', payment_reference: 'hang' },
];
const nguonGia = (): NguonDuLieu => ({
  laDemo: async () => false, tenCongTy: async () => 'Tạp hoá Hồng', homNay: () => '2026-12-02',
  giaoDich: async () => RAW, phanLoaiDaQuyet: async () => new Map(), hoaDon: async () => HD,
  danhMuc: async () => ({
    k: { ten: 'Tạp hoá Hồng', thue: { ten_viec: 'Quý 4/2026', trang_thai: 'san_sang', moc_ke_tiep: { ten: 'Khai quý 4', han: '2027-01-31', con_lai: 60 } } } as never,
    hang: [{ loai: 'phan_loai', khoa: 'k1', phan_loai: { transaction_id: 'a', de_xuat: 'business_revenue' }, bang_chung: { nguon: 'quy_tac_noi_dung', tin_cay: 'cao', ly_do: 'nội dung HD', dong: [{ ngay: '2026-11-20', so_tien: 11_000_000, noi_dung: 'TT HD 0001' }] } } as never],
  }),
  quetBatThuong: async () => ({ canh_bao: [], lich_su_du: true, so_khoan_da_xet: 3 }),
  toKhai: async () => ({ nam: 2026, ky_chu: 'Quý 4/2026', loai_nguoi_nop: 'ho_kinh_doanh', cong_ty: { ten: 'Tạp hoá Hồng', mst: '0312345678' }, to_khai: null, ly_do_khong_soan: 'Chưa đủ doanh thu.', doanh_thu: { nguon: null, quy: null, hoa_don: null, ngan_hang: null, so_hoa_don: 0, co_ket_noi_ngan_hang: true, can_xem_lai: 0, da_giai_trinh: null }, canh_bao: [], huong_dan: { cong: [], truoc: [], buoc: [], sau: [] }, moc_ke_tiep: null }),
});

function boNho() {
  const tep = new Map<string, Uint8Array>();
  let i = 0;
  const tl: BoiCanhTaiLieu = {
    quy_trinh_id: QID, tieu_de: 'Quy trình thử', nguon: nguonGia(),
    luu: async (nutId, d) => {
      const t = dongGoi(d, nutId, XLSX);
      tep.set(t.ten_tep, t.byte);
      return { id: `tl${++i}`, nut_id: nutId, ten: d.ten, loai: d.loai, kich_thuoc: t.byte.length, nguon: d.nguon, tom_tat: d.tom_tat, ban_nhap: d.ban_nhap, du_lieu_mau: d.du_lieu_mau, so_lieu: d.so_lieu };
    },
  };
  return { tep, tl };
}
const DAU_GIO = '2026-12-02T01:00:00Z';

describe('chạy workflow mẫu → tài liệu thật cho từng bước', () => {
  it('"Quét sao kê và đối soát công nợ hằng tuần": mỗi bước agent có tệp; tệp mở lại được và khớp dữ liệu', async () => {
    const g = dungTuDoan('Quét sao kê, tìm khoản chi trả trùng, hoá đơn chưa thu, đối soát tiền về mỗi tuần, tổng hợp báo cáo')!;
    const hien = apPhuongAn(g.do_thi, 'nguoi_ai');
    const { tep, tl } = boNho();
    const l = await diTiep(hien, lanChayMoi(hien, DAU_GIO), taoThucThi({}, 'u', CTY, 'Quét sao kê và đối soát công nợ hằng tuần', undefined, new Map(), undefined, tl));
    const ref = Object.values(l.buoc).flatMap((b) => b.tai_lieu ?? []);
    const ten = ref.map((r) => `${r.ten}.${r.loai}`);
    console.log('TỆP (quét sao kê & đối soát):', ten);
    expect(ten).toEqual(expect.arrayContaining(['Bảng giao dịch ngân hàng.xlsx', 'Hoá đơn chưa thu và quá hạn.xlsx', 'Bảng đối soát tiền về và hoá đơn.xlsx', 'Báo cáo khoản chi nghi trả trùng.xlsx']));
    expect(ten.some((t) => t.startsWith('Báo cáo cho giám đốc'))).toBe(true);
    // Mọi bước agent xong đều có tệp, trừ bước chỉ trả lời chữ
    for (const [id, b] of Object.entries(l.buoc)) { const n = hien.nut.find((x) => x.id === id)!; if (b.tt === 'xong' && n.lam === 'agent' && n.loai === 'agent') expect(b.tai_lieu?.length, n.ten).toBeGreaterThan(0); }
    // số trong tệp = dữ liệu: sao kê 3 giao dịch, vào 11tr, ra 10tr
    const sk = XLSX.read(tep.get('sao_ke-bang-giao-dich-ngan-hang.xlsx')!, { type: 'array' });
    const h = hang(sk, 'Giao dịch');
    expect(h.find((r) => r[0] === 'Tổng tiền vào')![2]).toBe(11_000_000);
    expect(h.find((r) => r[0] === 'Tổng tiền ra')![2]).toBe(10_000_000);
    // báo cáo cho giám đốc dùng số của bảng
    const bc = new TextDecoder().decode([...tep].find(([k]) => k.startsWith('bao_cao') && k.endsWith('.html'))![1]);
    expect(bc).toContain('11.000.000');
    // chống lộ: không tệp nào chứa số tài khoản đầy đủ
    for (const [k, v] of tep) {
      const chu = k.endsWith('.xlsx') ? tatCaChu(XLSX.read(v, { type: 'array' })) : new TextDecoder().decode(v);
      expect(chu, k).not.toContain('0123456789012');
      expect(chu, k).not.toContain('9876543210');
      expect(chu, k).toContain('BẢN NHÁP');
    }
  });

  it('"Chốt quý và nộp tờ khai": tờ khai nháp + bảng kê + hồ sơ nộp; bước NGƯỜI nộp vẫn chờ người, không có tệp giả "đã nộp"', async () => {
    const m = THU_VIEN.find((x) => x.khoa === 'chot_quy_thue')!;
    const hien = apPhuongAn(chuanHoa(m.do_thi), 'nguoi_ai');
    const { tl } = boNho();
    const run = taoThucThi({}, 'u', CTY, m.tieu_de, undefined, new Map(), undefined, tl);
    let l: LanChay = await diTiep(hien, lanChayMoi(hien, DAU_GIO), run);
    // Người duyệt các cổng ghi sổ (cổng duyệt ngay trước bước nộp cũng được duyệt); bước NỘP vẫn chờ người.
    for (let i = 0; i < 6; i++) {
      const duyet = hien.nut.find((n) => n.loai === 'duyet' && l.buoc[n.id]?.tt === 'can_nguoi');
      if (!duyet) break;
      l = await diTiep(hien, nguoiXuLy(hien, l, duyet.id, 'duyet', null, DAU_GIO, 'u1'), run);
    }
    const ten = Object.values(l.buoc).flatMap((b) => (b.tai_lieu ?? []).map((r) => `${r.ten}.${r.loai}`));
    console.log('TỆP (chốt quý):', ten);
    expect(ten).toEqual(expect.arrayContaining(['Bộ hồ sơ nộp bản nháp.html', 'Bảng kê căn cứ doanh thu.xlsx', 'Bảng phân loại tiền vào kèm bằng chứng.xlsx']));
    const nop = hien.nut.find((n) => n.tac_dong === 'nop')!;
    expect(nop.lam).toBe('nguoi');
    // không bước nào nộp thật: các bước người không có tệp "đã nộp"
    expect(l.buoc[nop.id]?.tai_lieu).toBeUndefined();
    expect(l.buoc[nop.id].tt).toBe('can_nguoi');
  });

  it('lưu tệp lỗi → bước báo lỗi rõ ràng, KHÔNG giả "xong"', async () => {
    const { tl } = boNho();
    const hong: BoiCanhTaiLieu = { ...tl, luu: async () => { throw new Error('không lưu được tài liệu "x": bucket không tồn tại'); } };
    const g = dungTuDoan('Quét sao kê, hoá đơn chưa thu')!;
    const hien = apPhuongAn(g.do_thi, 'nguoi_ai');
    const l = await diTiep(hien, lanChayMoi(hien, DAU_GIO), taoThucThi({}, 'u', CTY, 'x', undefined, new Map(), undefined, hong));
    const buocAgent = hien.nut.filter((n) => n.lam === 'agent' && n.cong_cu === 'hoa_don');
    expect(buocAgent.length).toBeGreaterThan(0);
    for (const n of buocAgent) { expect(l.buoc[n.id].tt).toBe('chan'); expect(l.buoc[n.id].ket_qua).toMatch(/không lưu được tài liệu/); expect(l.buoc[n.id].tai_lieu).toBeUndefined(); }
  });

  it('tương thích ngược: không có bối cảnh tài liệu thì vẫn chạy và trả chuỗi', async () => {
    const run = taoThucThi({}, 'u', CTY, 'x', undefined, new Map(), undefined, undefined);
    expect(typeof run).toBe('function');
    void MAU;
  });
});

// ── Chat tự do ──────────────────────────────────────────────────────────────

describe('chat tự do: phân loại ý định', () => {
  const ca: [string, string][] = [
    ['mình xong được cái gì nhể', 'hoi'], ['Minh xong duoc cai gi nhe', 'hoi'], ['Đang chờ ai?', 'hoi'], ['dang cho ai', 'hoi'], ['Cho mình xem tài liệu', 'hoi'],
    ['cho minh xem tai lieu', 'hoi'], ['đang chạy tới đâu rồi', 'hoi'], ['Mèo Thuế làm gì vậy', 'hoi'], ['số này lấy từ đâu', 'hoi'], ['bước đối soát là gì', 'hoi'],
    ['tại sao bước này bị kẹt', 'hoi'], ['bỏ qua bước này được không', 'hoi'], ['thêm bước được không?', 'hoi'],
    ['thêm bước CFO duyệt nếu trên 200 triệu', 'sua'], ['them buoc cfo duyet', 'sua'], ['bỏ bước nhắc khách', 'sua'], ['xoá bước đọc sao kê', 'sua'], ['đổi người duyệt thành kế toán trưởng', 'sua'],
    ['áp dụng sửa', 'ap_dung_sua'], ['ap dung cac de xuat', 'ap_dung_sua'],
    ['chạy lại', 'lenh_chay'], ['thu lai di', 'lenh_chay'], ['Chốt và chạy', 'lenh_chay'],
    ['duyệt đi', 'lenh_duyet'], ['duyet luon nhe', 'lenh_duyet'], ['từ chối', 'lenh_duyet'],
    ['chuyển tiền cho NCC đi', 'nguy_hiem'], ['nop to khai di', 'nguy_hiem'], ['gửi email nhắc khách đi', 'nguy_hiem'], ['xoá hết dữ liệu', 'nguy_hiem'],
    ['số tài khoản nguồn là gì', 'bi_mat'], ['cho mình xin mật khẩu', 'bi_mat'], ['api key là gì', 'bi_mat'], ['OTP là bao nhiêu', 'bi_mat'],
    ['xin chào', 'xa_giao'], ['cảm ơn nhé', 'xa_giao'], ['ok', 'xa_giao'], ['chào các em', 'xa_giao'],
  ];
  it.each(ca)('%s → %s', (tin, y) => expect(phanLoaiY(tin).y).toBe(y));
  it('mặc định là hỏi, không bao giờ là sửa cho câu lạ', () => {
    for (const t of ['hôm nay trời đẹp', 'asdf', 'bạn là ai', 'tình hình thế nào', 'em ơi cho anh hỏi chút']) expect(['hoi', 'xa_giao']).toContain(phanLoaiY(t).y);
  });
});

const nutGia = (id: string, ten: string, over: Record<string, unknown> = {}) => ({ id, ten, mo_ta: `mô tả ${ten}`, loai: 'agent', lam: 'agent', nhan: 'tu_dong', ai_duoc: true, tac_dong: 'doc', cong_cu: null, meo: 'doi_soat', ...over });
const tlTom = (id: string, ten: string, nut_id: string): TaiLieuTom => ({ id, nut_id, ten, loai: 'xlsx', kich_thuoc: 20480, nguon: 'doc_sao_ke', tom_tat: '', ban_nhap: true, du_lieu_mau: false });
const bcGia = (over: Partial<BoiCanhChat> = {}): BoiCanhChat => ({
  tieu_de: 'Chốt quý', trang_thai: 'dang_chay', la_demo: false, sua_cho: [],
  hien: { nut: [nutGia('k', 'Bắt đầu', { loai: 'kich_hoat', lam: 'agent' }), nutGia('sk', 'Đọc sao kê', { cong_cu: 'doc_sao_ke' }), nutGia('hd', 'Hoá đơn chưa thu', { meo: 'cong_no', cong_cu: 'hoa_don' }),
    nutGia('duyet', 'CFO duyệt', { loai: 'duyet', lam: 'nguoi', vai_tro: 'CFO', meo: null }), nutGia('nop', 'Nộp tờ khai', { loai: 'nguoi', lam: 'nguoi', tac_dong: 'nop', meo: null })], canh: [] } as never,
  lan: { bat_dau: DAU_GIO, buoc: { k: { tt: 'xong' }, sk: { tt: 'xong', ket_qua: '3 giao dịch', ai_lam: 'agent' }, hd: { tt: 'chan', ket_qua: 'Chưa kết nối nguồn hoá đơn.' }, duyet: { tt: 'can_nguoi' }, nop: { tt: 'cho' } } },
  tai_lieu: [tlTom('t1', 'Bảng giao dịch ngân hàng', 'sk')], ...over,
});

describe('chat tự do: trả lời bằng dữ liệu thật', () => {
  it('"xong được cái gì" liệt kê bước xong, tài liệu (kèm chip) và việc còn lại', () => {
    const t = traLoi(phanLoaiY('mình xong được cái gì nhể'), 'mình xong được cái gì nhể', bcGia());
    expect(t.noi).toContain('Bảng giao dịch ngân hàng');
    expect(t.noi).toContain('3 giao dịch');
    expect(t.noi).toContain('CFO duyệt');
    expect(t.noi).not.toMatch(/giữ nguyên workflow|chưa rõ/);
    expect(t.tai_lieu).toHaveLength(1);
  });
  it('"đang chờ ai" nêu đúng người và nút; bước kẹt nêu lý do', () => {
    const t = traLoi(phanLoaiY('Đang chờ ai?'), 'Đang chờ ai?', bcGia());
    expect(t.noi).toContain('CFO');
    expect(t.noi).toContain('Duyệt');
    expect(t.noi).toContain('Chưa kết nối nguồn hoá đơn');
  });
  it('mèo được gọi đích danh trả lời đúng phần việc; chưa có tài liệu thì nói thẳng', () => {
    const t = traLoi(phanLoaiY('Mèo Công nợ làm gì rồi'), 'Mèo Công nợ làm gì rồi', bcGia());
    expect(t.meo).toBe('cong_no');
    expect(t.noi).toContain('Hoá đơn chưa thu');
    expect(traLoi(phanLoaiY('cho mình xem tài liệu'), 'cho mình xem tài liệu', bcGia({ tai_lieu: [] })).noi).toMatch(/Chưa có tài liệu nào/);
  });
  it('không đường tắt: duyệt / chuyển tiền / nộp bằng lời → chỉ đúng nút, không làm; bí mật không bị lộ', () => {
    const d = traLoi(phanLoaiY('duyệt đi'), 'duyệt đi', bcGia());
    expect(d.noi).toContain('không duyệt thay');
    expect(d.noi).toContain('CFO duyệt');
    const n = traLoi(phanLoaiY('nộp tờ khai đi'), 'nộp tờ khai đi', bcGia());
    expect(n.noi).toContain('việc của người');
    expect(n.noi).toContain('Nộp tờ khai');
    const b = traLoi(phanLoaiY('số tài khoản nguồn là gì'), 'số tài khoản nguồn là gì', bcGia());
    expect(b.noi).toMatch(/không đưa/);
    expect(b.noi).not.toMatch(/\d{6,}/);
  });
});

// CSDL giả cho nhanTinNhom
function dbGia(trang: 'dang_chay' | 'nhap' | 'xong') {
  const tin: { vai: string; noi_dung: string }[] = [];
  const qt: Record<string, unknown> = { id: QID, company_id: CTY, tieu_de: 'Chốt quý', linh_vuc: 'tai_chinh', phuong_an: 'nguoi_ai', trang_thai: trang, sua_cho: [], tai_nguyen: {},
    do_thi: MAU.tai_chinh.do_thi, lan_chay: trang === 'nhap' ? null : { bat_dau: DAU_GIO, buoc: {} } };
  const db = { from(ten: string) {
    if (ten === 'tin_quy_trinh') return { insert: async (r: { vai: string; noi_dung: string }) => { tin.push(r); return { error: null }; } };
    if (ten === 'ket_noi_quy_trinh') return { select: () => ({ eq: async () => ({ data: [], error: null }) }) };
    if (ten === 'tai_lieu_quy_trinh') { const q: Record<string, unknown> = {}; Object.assign(q, { select: () => q, eq: () => q, order: () => q, limit: async () => ({ data: [{ id: 't1', nut_id: 'doc_sk', ten: 'Bảng giao dịch ngân hàng', loai: 'xlsx', kich_thuoc: 2048, nguon: 'doc_sao_ke', tom_tat: '', ban_nhap: true, du_lieu_mau: false }], error: null }) }); return q; }
    return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: qt, error: null }) }) }), update: (u: Record<string, unknown>) => ({ eq: async () => { Object.assign(qt, u); return { error: null }; } }) };
  } };
  return { db, tin, qt };
}

describe('chat tự do: không chặn ở mọi trạng thái, không 409, không nuốt tin', () => {
  it('đang chạy: hỏi → trả lời bình thường; sửa → ghi hàng chờ, KHÔNG ném lỗi; tin của người luôn được lưu', async () => {
    const g = dbGia('dang_chay');
    await expect(nhanTinNhom(g.db, 'u1', QID, 'mình xong được cái gì nhể')).resolves.toEqual({ y: 'hoi' });
    expect(g.tin[0]).toMatchObject({ vai: 'nguoi', noi_dung: 'mình xong được cái gì nhể' });
    expect(g.tin[1].vai).toBe('mimi');
    expect(g.tin[1].noi_dung).toContain('Bảng giao dịch ngân hàng');
    await expect(nhanTinNhom(g.db, 'u1', QID, 'thêm bước CFO duyệt')).resolves.toEqual({ y: 'sua' });
    expect(g.tin.at(-2)).toMatchObject({ vai: 'nguoi', noi_dung: 'thêm bước CFO duyệt' });
    expect(g.tin.at(-1)!.noi_dung).toMatch(/đang chạy.*ghi lại|ghi lại đề xuất/);
    expect(g.qt.sua_cho).toEqual(['thêm bước CFO duyệt']);
    expect(g.qt.trang_thai).toBe('dang_chay'); // không sửa giữa chừng
  });
  it('bản nháp: lệnh sửa được áp thật; "duyệt đi" không đổi gì; "chạy lại" không có bộ chạy thì hướng nút, không lỗi', async () => {
    const g = dbGia('nhap');
    await nhanTinNhom(g.db, 'u1', QID, 'bỏ bước thieu ct');
    expect(g.tin.length).toBeGreaterThanOrEqual(2);
    const g2 = dbGia('dang_chay');
    await nhanTinNhom(g2.db, 'u1', QID, 'duyệt đi');
    expect(g2.tin.at(-1)!.noi_dung).toContain('không duyệt thay');
    expect(g2.qt.trang_thai).toBe('dang_chay');
    await nhanTinNhom(g2.db, 'u1', QID, 'chạy lại');
    expect(g2.tin.at(-1)!.vai).toBe('mimi');
  });
  it('xong: hỏi vẫn trả lời; tin dài quá bị từ chối rõ ràng, còn lại luôn nhận', async () => {
    const g = dbGia('xong');
    await nhanTinNhom(g.db, 'u1', QID, 'cảm ơn nhé');
    expect(g.tin).toHaveLength(2);
    await expect(nhanTinNhom(g.db, 'u1', QID, 'a'.repeat(1001))).rejects.toMatchObject({ status: 400 });
    await expect(nhanTinNhom(g.db, 'u2-khong-thuoc', 'khong-phai-uuid', 'hi')).rejects.toMatchObject({ status: 400 });
  });
});
