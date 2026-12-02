/**
 * BỘ DỰNG TÀI LIỆU — hàm THUẦN: dữ liệu có cấu trúc (đã đọc từ CSDL) → `TaiLieuDung`. Không chạm CSDL, không gọi mô hình,
 * nên số trong tệp luôn là số của dữ liệu đầu vào (có test mở lại tệp và cộng lại). Thiếu dữ liệu → tệp nói rõ "chưa có dữ liệu".
 * Mọi tệp là BẢN NHÁP; số tài khoản đối tác chỉ còn 4 số cuối; không có số tài khoản nguồn, khoá hay token.
 */
import { ghepTienVe, type HoaDonCho, type TienVe } from '../doi-soat/cham-diem.ts';
import type { CanhBao, KhoanRa } from '../bat-thuong/phat-hien.ts';
import { cheSoTaiKhoan, dauSheet, esc, ngayDMY, sheetChuaCoDuLieu, soNgay, tien } from './bang.ts';
import { bangHtml, doanHtml, trangIn } from './html.ts';
import type { BoiCanhTep, O, Sheet, SoLieu, TaiLieuDung, TaiLieuRef } from './kieu.ts';

const goc = (b: BoiCanhTep) => ({ ban_nhap: true, du_lieu_mau: b.la_demo });

// ── 1. Bảng giao dịch ngân hàng ─────────────────────────────────────────────

export interface GiaoDichDoc {
  id: string; ngay: string; chieu: 'vao' | 'ra'; so_tien: number; doi_tac: string; noi_dung: string; stk_doi_tac: string | null; phan_loai: string;
}

export function dungSaoKe(gd: readonly GiaoDichDoc[], tu: string, den: string, b: BoiCanhTep): TaiLieuDung {
  const ten = 'Bảng giao dịch ngân hàng';
  if (!gd.length) {
    return { ten, loai: 'xlsx', nguon: 'doc_sao_ke', tom_tat: `Không có giao dịch ngân hàng ${ngayDMY(tu)}–${ngayDMY(den)}.`, so_lieu: { 'Số giao dịch': 0 }, ...goc(b),
      sheets: [sheetChuaCoDuLieu(ten, b, `Không có giao dịch nào từ ${ngayDMY(tu)} đến ${ngayDMY(den)} trong sao kê đã liên kết. Liên kết ngân hàng hoặc tải sao kê lên rồi chạy lại.`)] };
  }
  const ds = [...gd].sort((x, y) => x.ngay.localeCompare(y.ngay) || x.id.localeCompare(y.id));
  const vao = ds.filter((x) => x.chieu === 'vao').reduce((s, x) => s + x.so_tien, 0);
  const ra = ds.filter((x) => x.chieu === 'ra').reduce((s, x) => s + x.so_tien, 0);
  const dau = dauSheet(ten, b, [`Khoảng ngày: ${ngayDMY(tu)} – ${ngayDMY(den)} · Số tài khoản đối tác chỉ hiện 4 số cuối`]);
  const hang: O[][] = [
    ...dau,
    ['Ngày', 'Loại', 'Số tiền (₫)', 'Đối tác', 'Số TK đối tác', 'Nội dung', 'Trạng thái phân loại'],
    ...ds.map((x): O[] => [ngayDMY(x.ngay), x.chieu === 'vao' ? 'Tiền vào' : 'Tiền ra', x.so_tien, x.doi_tac, cheSoTaiKhoan(x.stk_doi_tac), x.noi_dung, x.phan_loai]),
    [],
    ['Tổng tiền vào', '', vao], ['Tổng tiền ra', '', ra], ['Chênh lệch (vào − ra)', '', vao - ra],
  ];
  const tomTat = `${ngayDMY(tu)}–${ngayDMY(den)}: ${ds.length} giao dịch, vào ${tien(vao)}, ra ${tien(ra)}, chênh ${tien(vao - ra)}.`;
  return {
    ten, loai: 'xlsx', nguon: 'doc_sao_ke', tom_tat: tomTat, ...goc(b),
    so_lieu: { 'Số giao dịch': ds.length, 'Tổng tiền vào (₫)': Math.round(vao), 'Tổng tiền ra (₫)': Math.round(ra), 'Chênh lệch (₫)': Math.round(vao - ra) },
    sheets: [{ ten: 'Giao dịch', hang, rong: [12, 10, 16, 28, 14, 44, 30] }],
  };
}

// ── 2. Phân loại tiền vào kèm bằng chứng ────────────────────────────────────

export interface DongPhanLoai {
  transaction_id: string; ngay: string; so_tien: number; noi_dung: string; de_xuat: string; nguon: string; tin_cay: string; ly_do: string | null; so_dong_bang_chung: number;
}
const NGUON_PL: Record<string, string> = {
  quy_tac_noi_dung: 'Quy tắc đọc nội dung chuyển khoản', than_trong: 'Nguyên tắc thận trọng (mặc định khi không có dấu hiệu rõ)',
  lich_thue: 'Lịch thuế', so_lieu: 'Số liệu doanh thu', agent_ngoai: 'Agent ngoài đọc và đề xuất',
};
const TIN_CAY: Record<string, string> = { cao: 'Cao', trung_binh: 'Trung bình', thap: 'Thấp' };
export const tenNguonPhanLoai = (n: string) => NGUON_PL[n] ?? n;
export const tenTinCay = (t: string) => TIN_CAY[t] ?? t;

export function dungPhanLoai(ds: readonly DongPhanLoai[], b: BoiCanhTep): TaiLieuDung {
  const ten = 'Bảng phân loại tiền vào kèm bằng chứng';
  if (!ds.length) {
    return { ten, loai: 'xlsx', nguon: 'phan_loai_tien_vao', tom_tat: 'Không còn khoản tiền vào nào chờ phân loại.', so_lieu: { 'Số khoản chờ': 0 }, ...goc(b),
      sheets: [sheetChuaCoDuLieu(ten, b, 'Không có khoản tiền vào nào chưa ai quyết (hoặc chưa liên kết ngân hàng). Không có gì để đề xuất.')] };
  }
  const tong = ds.reduce((s, x) => s + x.so_tien, 0);
  const theoNhom = new Map<string, { so: number; tong: number }>();
  for (const x of ds) { const g = theoNhom.get(x.de_xuat) ?? { so: 0, tong: 0 }; g.so++; g.tong += x.so_tien; theoNhom.set(x.de_xuat, g); }
  const chiTiet: O[][] = [
    ...dauSheet(ten, b, ['Mọi dòng dưới đây chỉ là ĐỀ XUẤT: sổ chỉ đổi khi người bấm duyệt ở hàng duyệt.']),
    ['Ngày', 'Số tiền (₫)', 'Nội dung chuyển khoản', 'Nhóm đề xuất', 'Nguồn bằng chứng', 'Mức chắc chắn', 'Lý do', 'Cần người duyệt'],
    ...[...ds].sort((x, y) => x.ngay.localeCompare(y.ngay)).map((x): O[] => [ngayDMY(x.ngay), x.so_tien, x.noi_dung, x.de_xuat, tenNguonPhanLoai(x.nguon), tenTinCay(x.tin_cay), x.ly_do ?? '', 'Có']),
    [], ['Tổng', tong],
  ];
  const nhom: O[][] = [...dauSheet(ten, b), ['Nhóm đề xuất', 'Số khoản', 'Tổng tiền (₫)'], ...[...theoNhom].map(([k, v]): O[] => [k, v.so, v.tong]), [], ['Tổng', ds.length, tong]];
  return {
    ten, loai: 'xlsx', nguon: 'phan_loai_tien_vao', ...goc(b),
    tom_tat: `${ds.length} khoản tiền vào (${tien(tong)}) có đề xuất phân loại kèm bằng chứng, chờ người duyệt.`,
    so_lieu: { 'Số khoản chờ duyệt': ds.length, 'Tổng tiền (₫)': Math.round(tong), 'Số nhóm đề xuất': theoNhom.size },
    sheets: [{ ten: 'Chi tiết', hang: chiTiet, rong: [12, 16, 40, 30, 36, 14, 44, 12] }, { ten: 'Theo nhóm', hang: nhom, rong: [34, 10, 18] }],
  };
}

// ── 3. Hoá đơn chưa thu & quá hạn ───────────────────────────────────────────

export interface HoaDonDoc { id: string; invoice_number: string; client_name: string; total: number; issued_date: string; due_date: string; status: string }

export const tuoiNo = (due: string, homNay: string): number => soNgay(homNay, due);

export function dungHoaDon(ds: readonly HoaDonDoc[], homNay: string, b: BoiCanhTep): TaiLieuDung {
  const ten = 'Hoá đơn chưa thu và quá hạn';
  const cho = ds.filter((h) => h.status === 'pending' || h.status === 'overdue');
  if (!cho.length) {
    return { ten, loai: 'xlsx', nguon: 'hoa_don', tom_tat: 'Không có hoá đơn bán ra nào chưa thu.', so_lieu: { 'Số hoá đơn chưa thu': 0 }, ...goc(b),
      sheets: [sheetChuaCoDuLieu(ten, b, 'Không có hoá đơn bán ra nào ở trạng thái chưa thu / quá hạn trong dữ liệu của công ty.')] };
  }
  const dong = cho.map((h) => ({ h, tuoi: tuoiNo(h.due_date, homNay) })).map((x) => ({ ...x, qua: x.h.status === 'overdue' || x.tuoi > 0 }))
    .sort((a, c) => c.tuoi - a.tuoi || c.h.total - a.h.total);
  const tong = cho.reduce((s, h) => s + h.total, 0);
  const quaHan = dong.filter((x) => x.qua);
  const tongQH = quaHan.reduce((s, x) => s + x.h.total, 0);
  const thuTuBac = ['Chưa đến hạn', 'Quá hạn 1–30 ngày', 'Quá hạn 31–60 ngày', 'Quá hạn 61–90 ngày', 'Quá hạn trên 90 ngày'];
  const bac = (t: number, qua: boolean) => (t <= 0 ? (qua ? thuTuBac[1] : thuTuBac[0]) : t <= 30 ? thuTuBac[1] : t <= 60 ? thuTuBac[2] : t <= 90 ? thuTuBac[3] : thuTuBac[4]);
  const gb = new Map<string, { so: number; tong: number }>();
  for (const x of dong) { const k = bac(x.tuoi, x.qua); const g = gb.get(k) ?? { so: 0, tong: 0 }; g.so++; g.tong += x.h.total; gb.set(k, g); }
  const chiTiet: O[][] = [
    ...dauSheet(ten, b, [`Tính tuổi nợ tới ngày ${ngayDMY(homNay)}`]),
    ['Số hoá đơn', 'Khách hàng', 'Ngày lập', 'Hạn thanh toán', 'Số tiền (₫)', 'Tuổi nợ (ngày quá hạn)', 'Tình trạng'],
    ...dong.map((x): O[] => [x.h.invoice_number, x.h.client_name, ngayDMY(x.h.issued_date), ngayDMY(x.h.due_date), x.h.total, x.tuoi > 0 ? x.tuoi : 0, x.qua ? 'Quá hạn' : 'Chưa đến hạn']),
    [], ['Tổng chưa thu', '', '', '', tong], ['Trong đó quá hạn', '', '', '', tongQH],
  ];
  const tuoi: O[][] = [...dauSheet(ten, b), ['Nhóm tuổi nợ', 'Số hoá đơn', 'Tổng tiền (₫)'], ...thuTuBac.filter((k) => gb.has(k)).map((k): O[] => [k, gb.get(k)!.so, gb.get(k)!.tong]), [], ['Tổng', cho.length, tong]];
  return {
    ten, loai: 'xlsx', nguon: 'hoa_don', ...goc(b),
    tom_tat: `${cho.length} hoá đơn bán ra chưa thu, tổng ${tien(tong)}; quá hạn ${quaHan.length} hoá đơn, ${tien(tongQH)}.`,
    so_lieu: { 'Số hoá đơn chưa thu': cho.length, 'Tổng chưa thu (₫)': Math.round(tong), 'Số hoá đơn quá hạn': quaHan.length, 'Tổng quá hạn (₫)': Math.round(tongQH) },
    sheets: [{ ten: 'Chi tiết', hang: chiTiet, rong: [14, 30, 12, 14, 16, 18, 14] }, { ten: 'Theo tuổi nợ', hang: tuoi, rong: [26, 12, 18] }],
  };
}

// ── 4. Đối soát tiền về ↔ hoá đơn ───────────────────────────────────────────

export function dungDoiSoat(tienVe: readonly TienVe[], hoaDon: readonly HoaDonCho[], b: BoiCanhTep): TaiLieuDung {
  const ten = 'Bảng đối soát tiền về và hoá đơn';
  if (!tienVe.length) {
    return { ten, loai: 'xlsx', nguon: 'doi_soat_sao_ke', tom_tat: 'Chưa có giao dịch tiền vào để đối soát.', so_lieu: { 'Số khoản tiền vào': 0 }, ...goc(b),
      sheets: [sheetChuaCoDuLieu(ten, b, 'Chưa có giao dịch tiền vào trong 90 ngày để đối soát — liên kết ngân hàng hoặc tải sao kê lên.')] };
  }
  const g = hoaDon.length ? ghepTienVe(tienVe, hoaDon) : { chac: [], can_xem: [] };
  const capDong = (c: (typeof g.chac)[number]): O[] => [ngayDMY(c.tien.ngay), c.tien.ten_nguoi_chuyen ?? '', c.tien.so_tien, c.tien.noi_dung ?? '', c.hoa_don.so_hoa_don, c.hoa_don.ten_khach, c.hoa_don.tong, c.diem, c.ly_do.join('; ')];
  const dauCap = ['Ngày tiền về', 'Người chuyển', 'Số tiền về (₫)', 'Nội dung', 'Số hoá đơn', 'Khách', 'Tổng hoá đơn (₫)', 'Điểm khớp', 'Vì sao khớp'];
  const daKhopHd = new Set([...g.chac, ...g.can_xem].map((c) => c.hoa_don.id));
  const daKhopTien = new Set([...g.chac, ...g.can_xem].map((c) => c.tien.id));
  const chuaThay = hoaDon.filter((h) => !daKhopHd.has(h.id));
  const tienLe = tienVe.filter((t) => !daKhopTien.has(t.id));
  const lo = (tieu: string, dau: string[], hang: O[][], ghiChu: string): Sheet => ({
    ten: tieu, hang: [...dauSheet(`${ten} — ${tieu}`, b, [ghiChu]), dau, ...(hang.length ? hang : [['(không có dòng nào)']])], rong: [14, 28, 16, 36, 14, 28, 16, 10, 40],
  });
  const sheets: Sheet[] = [
    lo('Khớp chắc', dauCap, g.chac.map(capDong), 'Đề xuất: sổ chỉ đổi khi bạn duyệt.'),
    lo('Cần xem', dauCap, g.can_xem.map(capDong), 'Khớp chưa chắc hoặc tranh nhau — cần người chọn.'),
    lo('Hoá đơn chưa thấy tiền', ['Số hoá đơn', 'Khách', 'Ngày lập', 'Tổng (₫)'], chuaThay.map((h): O[] => [h.so_hoa_don, h.ten_khach, ngayDMY(h.ngay_lap), h.tong]), 'Hoá đơn chưa có khoản tiền về nào khớp.'),
    lo('Tiền vào chưa khớp', ['Ngày', 'Người chuyển', 'Số tiền (₫)', 'Nội dung'], tienLe.map((t): O[] => [ngayDMY(t.ngay), t.ten_nguoi_chuyen ?? '', t.so_tien, t.noi_dung ?? '']), 'Khoản tiền vào không khớp hoá đơn nào.'),
  ];
  return {
    ten, loai: 'xlsx', nguon: 'doi_soat_sao_ke', ...goc(b), sheets,
    tom_tat: `${g.chac.length} cặp khớp chắc, ${g.can_xem.length} cặp cần xem, ${chuaThay.length} hoá đơn chưa thấy tiền về, ${tienLe.length} khoản tiền vào chưa khớp.`,
    so_lieu: {
      'Cặp khớp chắc': g.chac.length, 'Cặp cần xem': g.can_xem.length, 'Hoá đơn chưa thấy tiền về': chuaThay.length, 'Tổng hoá đơn chưa thấy tiền (₫)': Math.round(chuaThay.reduce((s, h) => s + h.tong, 0)),
      'Tiền vào chưa khớp': tienLe.length, 'Tổng tiền vào chưa khớp (₫)': Math.round(tienLe.reduce((s, t) => s + t.so_tien, 0)),
    },
  };
}

// ── 5. Báo cáo khoản chi bất thường / trả trùng ─────────────────────────────

const MA_DAU_HIEU: Record<string, { ten: string; viec: string }> = {
  doi_so_tai_khoan: { ten: 'Đổi số tài khoản người nhận', viec: 'Gọi người nhận bằng số điện thoại đã biết từ trước để xác nhận số tài khoản mới, rồi mới chuyển.' },
  nguoi_nhan_moi_so_lon: { ten: 'Người nhận mới, số tiền lớn', viec: 'Kiểm hợp đồng / hoá đơn gốc và xác minh người nhận trước khi chuyển.' },
  vuot_muc_quen: { ten: 'Vượt mức quen với người nhận này', viec: 'Đối chiếu với đơn mua / hoá đơn của kỳ này; hỏi người đề nghị chi lý do tăng.' },
  tach_nho: { ten: 'Nhiều khoản nhỏ liền nhau', viec: 'Xem các khoản có thuộc một lần chi bị tách nhỏ để tránh duyệt không.' },
  noi_dung_lua_dao: { ten: 'Nội dung có dấu hiệu mạo danh', viec: 'Không chuyển; xác minh qua kênh khác với người đề nghị.' },
  bi_ep_buoc: { ten: 'Có dấu hiệu bị thúc ép', viec: 'Dừng lại, báo người có thẩm quyền; không chuyển khi chưa xác minh.' },
};
export const tenDauHieu = (ma: string) => MA_DAU_HIEU[ma]?.ten ?? ma;

export interface CapTrung { a: KhoanRa; b: KhoanRa }

export function dungBatThuong(o: { canh_bao?: readonly CanhBao[]; trung?: readonly CapTrung[]; so_khoan_da_xet?: number; lich_su_du?: boolean; loai: 'bat_thuong' | 'tra_trung' }, bc: BoiCanhTep): TaiLieuDung[] {
  const ten = o.loai === 'bat_thuong' ? 'Báo cáo khoản chi bất thường' : 'Báo cáo khoản chi nghi trả trùng';
  const nguon = o.loai === 'bat_thuong' ? 'quet_bat_thuong' : 'tim_tra_trung';
  const cb = o.canh_bao ?? [], tr = o.trung ?? [];
  const soMuc = (m: string) => cb.filter((c) => c.muc_do === m).length;
  const tongTien = o.loai === 'bat_thuong' ? cb.reduce((s, c) => s + c.khoan.so_tien, 0) : tr.reduce((s, p) => s + p.b.so_tien, 0);
  const soMuc_ = o.loai === 'bat_thuong' ? cb.length : tr.length;
  const duLieu: SoLieu = o.loai === 'bat_thuong'
    ? { 'Số giao dịch đã xét': o.so_khoan_da_xet ?? 0, 'Số cảnh báo': cb.length, 'Cảnh báo mức cao': soMuc('cao'), 'Tổng tiền các khoản bị cảnh báo (₫)': Math.round(tongTien) }
    : { 'Số cặp nghi trả trùng': tr.length, 'Tổng tiền khoản thứ hai của các cặp (₫)': Math.round(tongTien) };
  const khongCo = soMuc_ === 0;
  const tomTat = o.loai === 'bat_thuong'
    ? (khongCo ? `Đã xét ${o.so_khoan_da_xet ?? 0} giao dịch 30 ngày: không có dấu hiệu bất thường theo luật.${o.lich_su_du === false ? ' Lịch sử chưa đủ dài nên kết quả có thể thiếu.' : ''}` : `${cb.length} cảnh báo (${soMuc('cao')} mức cao) trong ${o.so_khoan_da_xet ?? 0} giao dịch 30 ngày.`)
    : (khongCo ? 'Không thấy khoản chi nào trùng người nhận và số tiền trong 7 ngày.' : `${tr.length} cặp khoản chi nghi trả trùng.`);

  const chiTiet: O[][] = o.loai === 'bat_thuong'
    ? [['Ngày', 'Người nhận', 'Số TK người nhận', 'Số tiền (₫)', 'Mức độ', 'Dấu hiệu', 'Lý do (số cụ thể)', 'Hành động khuyến nghị'],
      ...cb.map((c): O[] => [ngayDMY(c.khoan.ngay), c.khoan.ten_nguoi_nhan ?? '', cheSoTaiKhoan(c.khoan.so_tai_khoan), c.khoan.so_tien, c.muc_do === 'cao' ? 'Cao' : 'Trung bình',
        c.dau_hieu.map((d) => tenDauHieu(d.ma)).join('; '), c.dau_hieu.map((d) => d.cau).join(' '), [...new Set(c.dau_hieu.map((d) => MA_DAU_HIEU[d.ma]?.viec ?? 'Người kiểm hoá đơn gốc trước khi chuyển.'))].join(' ')])]
    : [['Ngày khoản 1', 'Ngày khoản 2', 'Người nhận', 'Số TK người nhận', 'Số tiền (₫)', 'Cách nhau (ngày)', 'Hành động khuyến nghị'],
      ...tr.map((p): O[] => [ngayDMY(p.a.ngay), ngayDMY(p.b.ngay), p.b.ten_nguoi_nhan ?? '', cheSoTaiKhoan(p.b.so_tai_khoan), p.b.so_tien, soNgay(p.b.ngay, p.a.ngay),
        'Kiểm hoá đơn gốc của cả hai khoản; nếu trả trùng thì đề nghị nhà cung cấp hoàn hoặc cấn trừ kỳ sau. Chưa kết luận khi chưa kiểm.'])];
  const sheets: Sheet[] = [
    { ten: 'Tóm tắt', hang: [...dauSheet(ten, bc), ...Object.entries(duLieu).map(([k, v]): O[] => [k, v]), [], [tomTat]], rong: [48, 22] },
    khongCo
      ? sheetChuaCoDuLieu(ten, bc, `${tomTat} (Không có dòng nào để liệt kê — đây là kết quả, không phải lỗi.)`)
      : { ten: 'Chi tiết', hang: [...dauSheet(ten, bc, ['Mô tả "dấu hiệu", không kết luận gian lận; người kiểm tra quyết định.']), ...chiTiet], rong: [12, 28, 14, 16, 12, 34, 56, 56] },
  ];
  const lyDo = o.loai === 'bat_thuong'
    ? cb.slice(0, 15).map((c) => `<li><b>${esc(c.khoan.ten_nguoi_nhan ?? 'không rõ')}</b> ${esc(tien(c.khoan.so_tien))} (${esc(ngayDMY(c.khoan.ngay))}) — ${esc(c.dau_hieu.map((d) => tenDauHieu(d.ma)).join('; '))}</li>`).join('')
    : tr.slice(0, 15).map((p) => `<li><b>${esc(p.b.ten_nguoi_nhan ?? 'không rõ')}</b> ${esc(tien(p.b.so_tien))} — ${esc(ngayDMY(p.a.ngay))} và ${esc(ngayDMY(p.b.ngay))}</li>`).join('');
  const html = trangIn(`${ten} — tóm tắt một trang`, bc,
    `<h2>Kết luận</h2>${doanHtml(tomTat)}${lyDo ? `<h2>Các khoản cần xem</h2><ul>${lyDo}</ul>` : ''}<h2>Việc người cần làm</h2>${doanHtml(khongCo ? 'Chưa có việc phải làm từ báo cáo này.' : 'Kiểm hoá đơn gốc / xác minh người nhận cho từng khoản trước khi chuyển hoặc kết luận. Chi tiết và hành động từng khoản nằm trong tệp bảng tính kèm.')}<p class="nho">Báo cáo chỉ mô tả dấu hiệu theo luật; MIMI không chặn, không huỷ, không chuyển tiền.</p>`);
  return [
    { ten, loai: 'xlsx', nguon, tom_tat: tomTat, so_lieu: duLieu, ...goc(bc), sheets },
    { ten: `${ten} (tóm tắt một trang)`, loai: 'html', nguon, tom_tat: tomTat, so_lieu: duLieu, ...goc(bc), van_ban: html },
  ];
}

// ── 6. Tờ khai bản nháp + bảng kê căn cứ + bộ hồ sơ nộp ───────────────────

/** Phần của kết quả soạn tờ khai mà bộ dựng cần (cấu trúc nhẹ; `ToKhai` của luat/to-khai.ts thoả). */
export interface ToKhaiIn {
  mau: string; phien_ban_mau: string; kem_theo: string; tieu_de: string; ky_chu: string; han_nop: string;
  chi_tieu: { ma: string; nhan: string; gia_tri: string | null }[];
  cot: { khoa: string; ma: string | null; nhan: string; so?: string; kieu?: string }[];
  dong: { stt: string; ma: string | null; nhan: string; cap: number; o: Record<string, number | null>; tieu_de_phan?: boolean; gop?: { cong_thuc: string | null; gia_tri: number | null }; nguon_khoan?: { nguon: string; so_khoan: number } }[];
  cach_tinh: string[]; canh_bao: string[]; can_cu: string[];
  san_sang: { trang_thai: string; vuong: { ma: string; chan: boolean; cau: string }[] };
}
type BonQuy = [number, number, number, number];
export interface DuLieuToKhai {
  nam: number; ky_chu: string | null; loai_nguoi_nop: 'ho_kinh_doanh' | 'doanh_nghiep';
  cong_ty: { ten: string | null; mst: string | null };
  to_khai: ToKhaiIn | null; ly_do_khong_soan: string | null;
  doanh_thu: { nguon: string | null; quy: BonQuy | null; hoa_don: BonQuy | null; ngan_hang: BonQuy | null; so_hoa_don: number; co_ket_noi_ngan_hang: boolean; can_xem_lai: number; da_giai_trinh: { so: number; tong: number } | null };
  canh_bao: string[];
  /** Việc người nộp phải làm trên cổng (lấy từ danh bạ cổng cơ quan). */
  huong_dan: { cong: { ten: string; co_quan: string; url: string; can: string[] }[]; truoc: string[]; buoc: string[]; sau: string[] };
  moc_ke_tiep: { ten: string; han: string; con_lai: number } | null;
}

const NHAN_TT: Record<string, string> = { san_sang: 'Đủ căn cứ để soạn', can_xem: 'Cần người xem lại một số điểm', bi_chan: 'Còn vướng — chưa nộp được' };

export function dungToKhai(d: DuLieuToKhai, b: BoiCanhTep): TaiLieuDung[] {
  const tk = d.to_khai;
  const kyChu = tk?.ky_chu ?? d.ky_chu ?? `năm ${d.nam}`;
  const tenToKhai = tk ? `Tờ khai ${tk.mau} bản nháp — ${tk.ky_chu}` : `Tờ khai bản nháp — ${kyChu} (chưa soạn được)`;
  const dt = d.doanh_thu;
  const nhanQuy = (a: BonQuy | null): O[] => (a ? [...a, a.reduce((s, x) => s + x, 0)] : ['chưa có', 'chưa có', 'chưa có', 'chưa có', 'chưa có']);
  const keHang: O[][] = [
    ...dauSheet('Bảng kê căn cứ doanh thu', b, [`Năm tính thuế ${d.nam} · Nguồn doanh thu đang dùng để khai: ${dt.nguon ?? 'chưa có nguồn nào'}`]),
    ['Nguồn', 'Quý 1 (₫)', 'Quý 2 (₫)', 'Quý 3 (₫)', 'Quý 4 (₫)', 'Cả năm (₫)'],
    ['Hoá đơn điện tử', ...nhanQuy(dt.hoa_don)], ['Ước tính từ sao kê ngân hàng', ...nhanQuy(dt.ngan_hang)], ['Số dùng để khai (nguồn đang chọn)', ...nhanQuy(dt.quy)],
    [], ['Số hoá đơn đã đọc', dt.so_hoa_don], ['Đã liên kết ngân hàng', dt.co_ket_noi_ngan_hang ? 'Có' : 'Chưa'],
    ['Khoản người đã xác nhận KHÔNG phải doanh thu (đã trừ): số khoản, tổng tiền', dt.da_giai_trinh?.so ?? 0, dt.da_giai_trinh?.tong ?? 0],
    ['Cặp chuyển khoản nội bộ suy đoán (đã trừ, cần xem lại)', dt.can_xem_lai],
    [], ['Cảnh báo về căn cứ'], ...(d.canh_bao.length ? d.canh_bao.map((c): O[] => [c]) : [['(không có cảnh báo)']]),
    ...(tk ? [[], ['Số khoản cấu thành từng dòng của tờ khai'], ['Dòng', 'Nguồn', 'Số khoản'], ...tk.dong.filter((x) => x.nguon_khoan).map((x): O[] => [`${x.stt} ${x.nhan}`, x.nguon_khoan!.nguon, x.nguon_khoan!.so_khoan])] : []),
  ];
  const keSheet: Sheet = { ten: 'Căn cứ doanh thu', hang: keHang, rong: [58, 16, 16, 16, 16, 18] };
  const thieu: string[] = tk ? tk.san_sang.vuong.map((v) => `${v.chan ? '[CHẶN] ' : '[Xem lại] '}${v.cau}`) : [d.ly_do_khong_soan ?? 'Chưa đủ dữ kiện để soạn tờ khai.'];

  const docs: TaiLieuDung[] = [];
  const soLieuTk: SoLieu = { 'Kỳ': kyChu, 'Mức sẵn sàng': tk ? (NHAN_TT[tk.san_sang.trang_thai] ?? tk.san_sang.trang_thai) : 'Chưa soạn được', 'Số điểm còn vướng / cần xem': thieu.length };
  if (dt.quy) soLieuTk['Doanh thu năm dùng để khai (₫)'] = dt.quy.reduce((s, x) => s + x, 0);
  if (d.moc_ke_tiep) soLieuTk['Hạn mốc kế tiếp'] = `${d.moc_ke_tiep.ten} — ${d.moc_ke_tiep.han}`;

  const sheetsTk: Sheet[] = [];
  if (tk) {
    sheetsTk.push({
      ten: 'Chỉ tiêu', rong: [12, 60, 30],
      hang: [...dauSheet(tenToKhai, b, [`${tk.tieu_de} · Kèm theo ${tk.kem_theo} · Hạn nộp ${ngayDMY(tk.han_nop)}`, 'Bản nháp để đối chiếu; người nộp tự nộp trên cổng thuế.']),
        ['Mã', 'Chỉ tiêu', 'Giá trị'], ...tk.chi_tieu.map((c): O[] => [c.ma, c.nhan, c.gia_tri ?? ''])],
    });
    sheetsTk.push({
      ten: 'Bảng kê', rong: [8, 8, 54, ...tk.cot.map(() => 16)],
      hang: [...dauSheet(`${tenToKhai} — bảng kê`, b), ['STT', 'Mã', 'Ngành / chỉ tiêu', ...tk.cot.map((c) => `${c.so ? `${c.so} ` : ''}${c.nhan}${c.ma ? ` [${c.ma}]` : ''}`)],
        ...tk.dong.map((x): O[] => dongBang(x, tk))],
    });
    sheetsTk.push({ ten: 'Cách tính & căn cứ', rong: [120], hang: [...dauSheet(`${tenToKhai} — cách tính`, b), ['Cách MIMI tính từng con số'], ...tk.cach_tinh.map((c): O[] => [c]), [], ['Cảnh báo'], ...(tk.canh_bao.length ? tk.canh_bao.map((c): O[] => [c]) : [['(không có)']]), [], ['Căn cứ pháp lý (mã căn cứ trong hệ luật MIMI)'], ...tk.can_cu.map((c): O[] => [c])] });
  } else {
    sheetsTk.push(sheetChuaCoDuLieu(tenToKhai, b, d.ly_do_khong_soan ?? 'Chưa đủ dữ kiện để soạn tờ khai theo mẫu.'));
  }
  sheetsTk.push({ ten: 'Phần còn thiếu', rong: [120], hang: [...dauSheet('Phần còn thiếu / cần người xem', b), ...(thieu.length ? thieu.map((t): O[] => [t]) : [['(không còn điểm vướng nào)']])] });
  docs.push({ ten: tenToKhai, loai: 'xlsx', nguon: 'kiem_to_khai', tom_tat: `${tenToKhai}: ${soLieuTk['Mức sẵn sàng']}.`, so_lieu: soLieuTk, ...goc(b), sheets: sheetsTk });

  const bangTk = tk
    ? `<h2>${esc(tk.tieu_de)}</h2><p class="nho">${esc(tk.kem_theo)} · Phiên bản mẫu ${esc(tk.phien_ban_mau)} · Hạn nộp ${esc(ngayDMY(tk.han_nop))}</p>
<h2>Thông tin chung</h2>${bangHtml(['Mã', 'Chỉ tiêu', 'Giá trị'], tk.chi_tieu.map((c): O[] => [c.ma, c.nhan, c.gia_tri ?? '']))}
<h2>Bảng kê</h2>${bangHtml(['STT', 'Mã', 'Chỉ tiêu', ...tk.cot.map((c) => `${c.so ? `${c.so} ` : ''}${c.nhan}`)], tk.dong.map((x): O[] => dongBang(x, tk)))}
<h2>Cách tính</h2><ul>${tk.cach_tinh.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
<h2>Căn cứ pháp lý</h2><ul>${tk.can_cu.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>`
    : `<h2>Chưa soạn được</h2>${doanHtml(d.ly_do_khong_soan ?? 'Chưa đủ dữ kiện để soạn tờ khai theo mẫu.')}`;
  docs.push({
    ten: `${tenToKhai} (bản in)`, loai: 'html', nguon: 'kiem_to_khai', tom_tat: `Bản in được của ${tenToKhai}.`, so_lieu: soLieuTk, ...goc(b),
    van_ban: trangIn(tenToKhai, b, `<div class="nhan">Bản nháp để đối chiếu. Người nộp thuế tự nộp trên cổng thuế điện tử — MIMI không ký, không nộp thay.</div>${bangTk}
<h2>Phần còn thiếu / cần người xem</h2><ul>${thieu.map((t) => `<li>${esc(t)}</li>`).join('') || '<li>Không còn điểm vướng nào.</li>'}</ul>`, `${d.cong_ty.ten ?? ''}${d.cong_ty.mst ? ` · MST ${d.cong_ty.mst}` : ''}`),
  });

  docs.push({
    ten: 'Bảng kê căn cứ doanh thu', loai: 'xlsx', nguon: 'kiem_to_khai', ...goc(b), sheets: [keSheet],
    tom_tat: dt.quy ? `Doanh thu năm ${d.nam} dùng để khai: ${tien(dt.quy.reduce((s, x) => s + x, 0))} (nguồn ${dt.nguon}).` : `Chưa có số doanh thu năm ${d.nam} để khai.`,
    so_lieu: { 'Nguồn doanh thu': dt.nguon ?? 'chưa có', ...(dt.quy ? { 'Doanh thu cả năm (₫)': dt.quy.reduce((s, x) => s + x, 0) } : {}), 'Số hoá đơn đã đọc': dt.so_hoa_don },
  });

  const hd = d.huong_dan;
  const hoSo = `<h2>Việc người nộp phải tự làm</h2><div class="nhan">MIMI KHÔNG nộp tờ khai thay bạn. Bước nộp là bước của người; tài liệu này chỉ để chuẩn bị.</div>
<h2>Nộp ở đâu</h2><ul>${hd.cong.map((c) => `<li><b>${esc(c.ten)}</b> (${esc(c.co_quan)}) — ${esc(c.url)}<br><span class="nho">Cần: ${esc(c.can.join('; '))}</span></li>`).join('')}</ul>
<h2>Chuẩn bị trước</h2><ul>${hd.truoc.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
<h2>Các bước</h2><ol>${hd.buoc.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>
<h2>Sau khi nộp</h2><ul>${hd.sau.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
<h2>Danh mục tệp kèm trong bộ hồ sơ</h2><ul><li>${esc(tenToKhai)} (xlsx + bản in)</li><li>Bảng kê căn cứ doanh thu (xlsx)</li></ul>
<h2>Điểm còn vướng trước khi nộp</h2><ul>${thieu.map((t) => `<li>${esc(t)}</li>`).join('') || '<li>Không còn điểm vướng nào do MIMI phát hiện.</li>'}</ul>
${d.moc_ke_tiep ? `<p>Mốc kế tiếp: <b>${esc(d.moc_ke_tiep.ten)}</b>, hạn ${esc(ngayDMY(d.moc_ke_tiep.han))} (còn ${d.moc_ke_tiep.con_lai} ngày).</p>` : ''}`;
  docs.push({ ten: 'Bộ hồ sơ nộp bản nháp', loai: 'html', nguon: 'kiem_to_khai', tom_tat: 'Hướng dẫn và danh mục để người nộp tự nộp tờ khai trên cổng thuế.', so_lieu: soLieuTk, ...goc(b), van_ban: trangIn('Bộ hồ sơ nộp bản nháp', b, hoSo, kyChu) });
  return docs;
}

function dongBang(x: ToKhaiIn['dong'][number], tk: ToKhaiIn): O[] {
  if (x.tieu_de_phan) return [x.stt, x.ma ?? '', x.nhan, ...tk.cot.map(() => '')];
  if (x.gop) return [x.stt, x.ma ?? '', `${x.nhan}${x.gop.cong_thuc ? ` (${x.gop.cong_thuc})` : ''}`, x.gop.gia_tri, ...tk.cot.slice(1).map(() => '')];
  return [x.stt, x.ma ?? '', x.nhan, ...tk.cot.map((c) => x.o[c.khoa] ?? '')];
}

// ── 7. Văn bản (báo cáo cho giám đốc / thư nhắc nợ / biên bản) ─────────────

export type KieuVanBan = 'bao_cao_giam_doc' | 'thu_nhac_no' | 'bien_ban';
export interface BuocTruoc { ten: string; ket_qua: string; cong_cu?: string | null; tai_lieu?: readonly TaiLieuRef[] }

/** Lời dẫn của mô hình chỉ được dùng số đã có trong dữ liệu: mọi số trong lời dẫn phải xuất hiện trong `choPhep`, nếu không bỏ lời dẫn. */
export function loiDanHopLe(loi: string | null | undefined, choPhep: string): string | null {
  const t = String(loi ?? '').replace(/\s+/g, ' ').trim();
  if (t.length < 10 || t.length > 700) return null;
  const chuanSo = (s: string) => s.replace(/[.,\s]/g, '');
  const cho = new Set((choPhep.match(/\d[\d.,]*/g) ?? []).map(chuanSo));
  for (const m of t.match(/\d[\d.,]*/g) ?? []) if (chuanSo(m).length > 0 && !cho.has(chuanSo(m))) return null;
  return t;
}

export function loiDanMau(kieu: KieuVanBan, truoc: readonly BuocTruoc[]): string {
  const co = truoc.filter((t) => t.tai_lieu?.length);
  if (kieu === 'thu_nhac_no') return 'Chúng tôi xin phép nhắc các khoản thanh toán dưới đây đã đến hoặc quá hạn. Nếu Quý khách đã thanh toán, xin bỏ qua thư này và vui lòng gửi lại chứng từ để chúng tôi đối chiếu.';
  if (!truoc.length) return 'Chưa có kết quả của bước nào trước đó để tổng hợp.';
  return `Báo cáo tổng hợp kết quả ${truoc.length} bước đã làm; ${co.length} bước có tài liệu kèm theo. Mọi con số dưới đây lấy trực tiếp từ các bảng của từng bước.`;
}

export interface DuLieuVanBan { kieu: KieuVanBan; tieu_de: string; nut_ten: string; truoc: readonly BuocTruoc[]; loi_dan: string | null; hoa_don?: readonly HoaDonDoc[]; hom_nay: string }

/** Chuỗi chứa mọi con số hợp lệ trong dữ liệu — để kiểm lời dẫn của mô hình. */
export const soChoPhep = (truoc: readonly BuocTruoc[]): string =>
  truoc.map((t) => `${t.ket_qua} ${(t.tai_lieu ?? []).map((d) => `${d.tom_tat} ${Object.values(d.so_lieu).join(' ')}`).join(' ')}`).join(' ');

export function dungVanBan(v: DuLieuVanBan, b: BoiCanhTep): TaiLieuDung[] {
  const loiDan = v.loi_dan ?? loiDanMau(v.kieu, v.truoc);
  if (v.kieu === 'thu_nhac_no') return [dungThuNhacNo(v, loiDan, b)];
  const tenDoc = v.kieu === 'bien_ban' ? `Biên bản — ${v.tieu_de}` : `Báo cáo cho giám đốc — ${v.tieu_de}`;
  const phan = v.truoc.map((t) => {
    const so = (t.tai_lieu ?? []).flatMap((d) => Object.entries(d.so_lieu).map(([k, x]): O[] => [d.ten, k, typeof x === 'number' ? x : String(x)]));
    return `<h2>${esc(t.ten)}</h2>${doanHtml(t.ket_qua)}${so.length ? bangHtml(['Tài liệu', 'Chỉ số', 'Giá trị'], so) : ''}${t.tai_lieu?.length ? `<p class="nho">Tài liệu kèm: ${esc(t.tai_lieu.map((d) => `${d.ten}.${d.loai}`).join('; '))}</p>` : ''}`;
  }).join('');
  const html = trangIn(tenDoc, b, `<h2>${v.kieu === 'bien_ban' ? 'Nội dung ghi nhận' : 'Lời dẫn'}</h2>${doanHtml(loiDan)}${phan || doanHtml('Chưa có dữ liệu: chưa bước nào trước đó có kết quả.')}
<h2>Việc cần người quyết</h2>${doanHtml('Mọi đề xuất trong báo cáo này chỉ có hiệu lực khi người có thẩm quyền duyệt; MIMI không tự duyệt, nộp, gửi hay chuyển tiền.')}`, `Soạn từ bước "${v.nut_ten}"`);
  const soLieu: SoLieu = { 'Số bước được tổng hợp': v.truoc.length, 'Số bước có tài liệu kèm': v.truoc.filter((t) => t.tai_lieu?.length).length };
  return [{ ten: tenDoc, loai: 'html', nguon: 'soan_van_ban', tom_tat: `${tenDoc}: tổng hợp ${v.truoc.length} bước.`, so_lieu: soLieu, ...goc(b), van_ban: html }];
}

function dungThuNhacNo(v: DuLieuVanBan, loiDan: string, b: BoiCanhTep): TaiLieuDung {
  const cho = (v.hoa_don ?? []).filter((h) => h.status === 'pending' || h.status === 'overdue');
  const qua = cho.filter((h) => h.status === 'overdue' || h.due_date < v.hom_nay);
  const theoKhach = new Map<string, HoaDonDoc[]>();
  for (const h of qua) theoKhach.set(h.client_name, [...(theoKhach.get(h.client_name) ?? []), h]);
  const ds = [...theoKhach].map(([khach, hs]) => ({ khach, hs, tong: hs.reduce((s, h) => s + h.total, 0) })).sort((x, y) => y.tong - x.tong).slice(0, 20);
  const dau = ['THƯ NHẮC NỢ — BẢN NHÁP, CHƯA GỬI', 'MIMI không gửi thư. Người phụ trách xem lại, sửa, rồi tự gửi qua kênh của công ty.', ...(b.la_demo ? ['DỮ LIỆU MẪU — công ty minh hoạ.'] : []), `Công ty: ${b.cong_ty} · Lập ngày ${ngayDMY(v.hom_nay)}`, ''];
  let thu = '';
  if (!ds.length) thu = 'CHƯA CÓ DỮ LIỆU: không có hoá đơn bán ra nào quá hạn để nhắc.\n';
  else {
    thu = ds.map((x, i) => [
      `── Thư ${i + 1}/${ds.length} ──`, `Kính gửi: ${x.khach}`, `Tiêu đề: Nhắc thanh toán ${x.hs.length} hoá đơn quá hạn — ${b.cong_ty}`, '', loiDan, '',
      ...x.hs.map((h) => `  - Hoá đơn ${h.invoice_number}: ${tien(h.total)}, hạn ${ngayDMY(h.due_date)} (quá ${Math.max(0, tuoiNo(h.due_date, v.hom_nay))} ngày)`),
      `  Tổng cần thanh toán: ${tien(x.tong)}`, '', 'Trân trọng,', `${b.cong_ty}`, '',
    ].join('\n')).join('\n');
  }
  const tong = ds.reduce((s, x) => s + x.tong, 0);
  return {
    ten: 'Thư nhắc nợ bản nháp', loai: 'txt', nguon: 'soan_van_ban', ...goc(b), van_ban: `${dau.join('\n')}\n${thu}`,
    tom_tat: ds.length ? `${ds.length} thư nháp cho ${ds.length} khách có hoá đơn quá hạn, tổng ${tien(tong)}; chưa gửi.` : 'Không có hoá đơn quá hạn để nhắc.',
    so_lieu: { 'Số thư nháp': ds.length, 'Tổng tiền cần nhắc (₫)': Math.round(tong) },
  };
}

// ── 8. Báo cáo tổng hợp đầu cuối ────────────────────────────────────────────

export interface BuocTongHop { ten: string; ai_lam: string; trang_thai: string; ket_qua: string; nguoi?: string }
export function dungTongHop(o: { tieu_de: string; buoc: readonly BuocTongHop[]; tai_lieu: readonly TaiLieuRef[]; viec_nguoi: readonly string[] }, b: BoiCanhTep): TaiLieuDung {
  const ten = 'Báo cáo tổng hợp đầu cuối';
  const so: O[][] = o.tai_lieu.flatMap((d) => Object.entries(d.so_lieu).map(([k, x]): O[] => [d.ten, k, x]));
  const sheets: Sheet[] = [
    { ten: 'Tổng quan', rong: [120], hang: [...dauSheet(`${ten} — ${o.tieu_de}`, b),
      [`Quy trình: ${o.tieu_de}`], [`Số bước: ${o.buoc.length} · Tài liệu đã tạo: ${o.tai_lieu.length}`],
      ['Mọi tài liệu là BẢN NHÁP / ĐỀ XUẤT. Nộp tờ khai, gửi thư, chuyển tiền, xoá dữ liệu là việc của người.']] },
    { ten: 'Các bước', rong: [40, 10, 14, 90, 20], hang: [...dauSheet('Các bước và kết quả', b), ['Bước', 'Ai làm', 'Trạng thái', 'Kết quả', 'Người xử lý'], ...o.buoc.map((x): O[] => [x.ten, x.ai_lam, x.trang_thai, x.ket_qua, x.nguoi ?? ''])] },
    { ten: 'Số liệu chính', rong: [44, 44, 22], hang: [...dauSheet('Số liệu chính của từng tài liệu', b), ['Tài liệu', 'Chỉ số', 'Giá trị'], ...(so.length ? so : [['(chưa có tài liệu nào mang số liệu)']])] },
    { ten: 'Tài liệu đã tạo', rong: [44, 8, 16, 60, 24], hang: [...dauSheet('Tài liệu đã tạo trong quy trình', b), ['Tên', 'Loại', 'Kích thước (byte)', 'Tóm tắt', 'Tính chất'], ...(o.tai_lieu.length ? o.tai_lieu.map((d): O[] => [d.ten, d.loai, d.kich_thuoc, d.tom_tat, d.du_lieu_mau ? 'Bản nháp · dữ liệu mẫu' : 'Bản nháp']) : [['(chưa có tài liệu nào)']])] },
    { ten: 'Việc của người', rong: [120], hang: [...dauSheet('Việc người phải tự làm', b), ...(o.viec_nguoi.length ? o.viec_nguoi.map((x): O[] => [x]) : [['(không còn việc nào)']])] },
  ];
  return {
    ten, loai: 'xlsx', nguon: 'tong_hop', ...goc(b), sheets,
    tom_tat: `Báo cáo tổng hợp ${o.buoc.length} bước, ${o.tai_lieu.length} tài liệu.`,
    so_lieu: { 'Số bước': o.buoc.length, 'Số tài liệu': o.tai_lieu.length },
  };
}
