/**
 * Dựng workflow KHÔNG cần mô hình: ghép các "đoạn" có công cụ thật theo đúng những việc người dùng nêu (30/11/2026).
 * Trước đây câu nhiều việc rơi về MỘT mẫu thư viện và mất các việc còn lại. Ở đây mỗi việc nhận ra được thành một bước
 * agent chạy thật, theo thứ tự người dùng viết; có "gửi / duyệt" thì chèn người duyệt rồi bước gửi (luật cứng vẫn do
 * `apPhuongAn` chèn thêm nếu thiếu). Dưới 2 đoạn nhận ra → trả null để người gọi dùng mẫu như cũ.
 */
import { chuanHoa, type DoThi, type Nut, type TacDong } from './do-thi.ts';

export const bo = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

interface Doan { khoa: string; re: RegExp; ten: string; mo_ta: string; cong_cu: string; tac_dong?: TacDong }
export const DOAN: Doan[] = [
  { khoa: 'sao_ke', re: /quet sao ke|doc sao ke|keo sao ke|dong tien|thu chi|cash ?flow|bank statement|statement/, ten: 'Đọc sao kê', mo_ta: 'Tóm tắt tiền vào, tiền ra của kỳ', cong_cu: 'doc_sao_ke' },
  { khoa: 'bat_thuong', re: /bat thuong|nguoi nhan la|lua dao|doi so tai khoan|canh bao|unusual|suspicious|new payee|unknown payee|fraud/, ten: 'Quét khoản bất thường', mo_ta: 'Đổi số tài khoản, người nhận lạ, vượt mức quen, tách nhỏ', cong_cu: 'quet_bat_thuong' },
  { khoa: 'tra_trung', re: /tra trung|chi trung|trung (so tien|hoa don|khoan)|duplicate/, ten: 'Tìm khoản chi trả trùng', mo_ta: 'Cùng người nhận và số tiền trong 7 ngày', cong_cu: 'tim_tra_trung' },
  { khoa: 'hoa_don', re: /hoa don chua thu|cong no|qua han|nhac no|phai thu|overdue|unpaid invoice|receivable/, ten: 'Lập danh sách hoá đơn chưa thu', mo_ta: 'Hoá đơn bán ra chưa thu và quá hạn', cong_cu: 'hoa_don' },
  { khoa: 'doi_soat', re: /doi chieu|doi soat|khop (tien|hoa don|sao ke)|tien ve khop|reconcil|match payments/, ten: 'Đối soát tiền về với hoá đơn', mo_ta: 'Khớp tiền vào với hoá đơn chưa thu', cong_cu: 'doi_soat_sao_ke' },
  { khoa: 'phan_loai', re: /phan loai|tien vao chua ro|chua phan loai|classify|categori[sz]e/, ten: 'Đề xuất phân loại tiền vào', mo_ta: 'Khoản tiền vào chưa ai quyết', cong_cu: 'phan_loai_tien_vao' },
  { khoa: 'thue', re: /thue|to khai|han nop|doanh thu|\btax\b|deadline|filing/, ten: 'Xem lịch thuế', mo_ta: 'Mốc thuế kế tiếp và mức sẵn sàng của tờ khai', cong_cu: 'lich_thue' },
  { khoa: 'luong', re: /bang luong|tra luong|tinh luong|cham cong|payroll|salary/, ten: 'Chuẩn bị bảng lương (đề xuất)', mo_ta: 'Soạn bảng lương để người duyệt; MIMI không trả lương', cong_cu: 'soan_van_ban', tac_dong: 'de_xuat' },
  { khoa: 'nhac_khach', re: /nhac khach|nhac no khach|gui thu nhac|goi khach|goi dien|remind (the )?customer|payment reminder|dunning/, ten: 'Nhắc khách trả nợ', mo_ta: 'Gửi lời nhắc cho khách — là việc gửi ra ngoài nên luôn qua người duyệt trước', cong_cu: 'gmail', tac_dong: 'gui_ra_ngoai' },
  { khoa: 'bao_cao', re: /bao cao|tong hop|tom tat|report|summar/, ten: 'Soạn báo cáo', mo_ta: 'Tóm tắt kết quả các bước trước', cong_cu: 'soan_van_ban' },
];
/** Mọi đoạn nhận ra được trong câu, theo thứ tự xuất hiện (dùng để so với những gì một mẫu thư viện phủ). */
export const nhanDoan = (cau: string): Doan[] => { const c = bo(cau); return DOAN.map((d) => ({ d, vt: c.search(d.re) })).filter((x) => x.vt >= 0).sort((a, b) => a.vt - b.vt).map((x) => x.d); };
const CO_GUI = /\bgui\b|\bemail\b|\bsend\b(?! me)/;
const CO_DUYET = /duyet|xac nhan|dong y|kiem tra truoc/;
const CO_LICH = /moi (sang|ngay|tuan|thang)|hang (tuan|ngay|thang)|dinh ky|every (monday|tuesday|wednesday|thursday|friday|day|week|month|morning)|weekly|daily|monthly/;

export function dungTuDoan(cau: string): { tieu_de: string; linh_vuc: 'tai_chinh' | 'thanh_toan' | 'bao_mat'; do_thi: DoThi; phu: string[] } | null {
  const c = bo(cau);
  // Đoạn xuất hiện theo thứ tự người dùng viết: vị trí khớp đầu tiên của từng đoạn.
  const thay = DOAN.map((d) => ({ d, vt: c.search(d.re) })).filter((x) => x.vt >= 0).sort((a, b) => a.vt - b.vt);
  // "báo cáo" luôn đứng sau các đoạn lấy số liệu; "nhắc khách" (gửi ra ngoài) đứng cuối trước cổng duyệt
  const sx = [...thay.filter((x) => !['bao_cao', 'nhac_khach'].includes(x.d.khoa)), ...thay.filter((x) => x.d.khoa === 'bao_cao'), ...thay.filter((x) => x.d.khoa === 'nhac_khach')].map((x) => x.d);
  // Lấy danh sách hoá đơn chưa thu trước, rồi mới đối soát tiền về với nó.
  const iHd = sx.findIndex((d) => d.khoa === 'hoa_don'), iDs = sx.findIndex((d) => d.khoa === 'doi_soat');
  if (iHd > iDs && iDs >= 0) { const [h] = sx.splice(iHd, 1); sx.splice(iDs, 0, h); }
  const dsDoan = sx;
  const soDoan = dsDoan.filter((d) => d.khoa !== 'bao_cao').length + (dsDoan.some((d) => d.khoa === 'bao_cao') ? 1 : 0);
  if (soDoan < 2) return null;

  const nut: Nut[] = [{ id: 'kich', loai: 'kich_hoat', ten: CO_LICH.test(c) ? 'Chạy định kỳ' : 'Bắt đầu', mo_ta: CO_LICH.test(c) ? 'Theo lịch người dùng nêu (bấm Chốt & chạy để chạy ngay)' : 'Người dùng bấm chạy', ai_duoc: true, tac_dong: 'doc', cong_cu: null }];
  const canh: { tu: string; den: string }[] = [];
  let truoc = 'kich';
  const them = (n: Nut) => { nut.push(n); canh.push({ tu: truoc, den: n.id }); truoc = n.id; };
  for (const d of dsDoan) them({ id: d.khoa, loai: d.khoa === 'nhac_khach' ? 'thong_bao' : 'agent', ten: d.ten, mo_ta: d.mo_ta, ai_duoc: true, tac_dong: d.tac_dong ?? (d.khoa === 'bao_cao' ? 'de_xuat' : 'doc'), cong_cu: d.cong_cu });
  if (CO_GUI.test(c) || CO_DUYET.test(c)) {
    them({ id: 'duyet', loai: 'duyet', ten: 'Người duyệt', mo_ta: 'Xem kết quả trước khi đi tiếp', ai_duoc: false, tac_dong: 'doc', cong_cu: null });
    if (CO_GUI.test(c)) them({ id: 'gui', loai: 'thong_bao', ten: 'Gửi kết quả', mo_ta: 'Gửi báo cáo cho người nhận đã nêu (cần kết nối kênh gửi)', ai_duoc: true, tac_dong: 'gui_ra_ngoai', cong_cu: 'gmail' });
  }
  const bm = dsDoan.some((d) => ['bat_thuong', 'tra_trung'].includes(d.khoa));
  const tt = dsDoan.some((d) => ['hoa_don', 'doi_soat'].includes(d.khoa));
  return {
    tieu_de: dsDoan.slice(0, 3).map((d) => d.ten.toLowerCase()).join(', ').replace(/^./, (x) => x.toUpperCase()).slice(0, 110),
    linh_vuc: bm ? 'bao_mat' : tt ? 'thanh_toan' : 'tai_chinh',
    do_thi: chuanHoa({ nut, canh }),
    phu: dsDoan.map((d) => d.ten),
  };
}
