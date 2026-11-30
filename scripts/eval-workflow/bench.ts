/** Đo đường dựng workflow KHÔNG mô hình (mẫu thư viện): bao nhiêu bước chạy được thật hôm nay. Chạy: npx vite-node scripts/eval-workflow/bench.ts */
import { apPhuongAn, demBuoc, viPhamLuat, nhanLinhVuc, MAU, chuanHoa, CONG_CU_CO_SAN } from '../../supabase/functions/_shared/quy-trinh/do-thi.ts';
import { chonMau } from '../../supabase/functions/_shared/quy-trinh/thu-vien.ts';

export const CAU: { cau: string; lv: string }[] = [
  { cau: 'Đóng sổ cuối tháng 11 cho công ty', lv: 'tai_chinh' },
  { cau: 'Chốt quý 4 và chuẩn bị tờ khai thuế', lv: 'tai_chinh' },
  { cau: 'Đối chiếu sao kê ngân hàng với sổ và tìm chênh lệch', lv: 'tai_chinh' },
  { cau: 'Phân loại các khoản tiền vào chưa rõ rồi báo tôi duyệt', lv: 'tai_chinh' },
  { cau: 'Tôi sắp vượt 1 tỷ doanh thu, kiểm tra nghĩa vụ thuế', lv: 'tai_chinh' },
  { cau: 'Thanh toán nhà cung cấp tuần này', lv: 'thanh_toan' },
  { cau: 'Nhắc khách hàng nợ quá hạn và theo dõi thu tiền', lv: 'thanh_toan' },
  { cau: 'Tìm khoản thanh toán trùng và hoá đơn bất thường', lv: 'thanh_toan' },
  { cau: 'Hoàn ứng chi phí công tác cho nhân viên', lv: 'thanh_toan' },
  { cau: 'Đối tác nhắn đổi số tài khoản nhận tiền, chặn giả mạo', lv: 'bao_mat' },
  { cau: 'Nghi bị đăng nhập lạ vào tài khoản, ứng phó sự cố', lv: 'bao_mat' },
  { cau: 'Rà soát quyền truy cập của nhân viên hằng quý', lv: 'bao_mat' },
  { cau: 'Soạn hồ sơ vay vốn ngân hàng', lv: 'ho_so' },
  { cau: 'Trả lời công văn giải trình của cơ quan thuế', lv: 'ho_so' },
  { cau: 'Thẩm định KYC khách hàng mới', lv: 'ho_so' },
  { cau: 'Đón nhân viên mới vào làm', lv: 'nhan_su' },
  { cau: 'Trả lương tháng này', lv: 'nhan_su' },
  { cau: 'Nhân viên nghỉ việc, thu hồi quyền và bàn giao', lv: 'nhan_su' },
  { cau: 'Duyệt dự toán ngân sách quý sau', lv: 'cong_viec' },
  { cau: 'Báo cáo thu chi tuần cho giám đốc', lv: 'tai_chinh' },
];

const rows: string[] = []; let tu = 0, ck = 0, ng = 0, tong = 0, dungLv = 0, vp = 0;
for (const { cau, lv } of CAU) {
  const m = chonMau(cau); const l = m?.linh_vuc ?? nhanLinhVuc(cau);
  const g = m?.do_thi ?? chuanHoa(MAU[l].do_thi);
  const h = apPhuongAn(g, 'ai', { linhVuc: l }); const d = demBuoc(h); const v = viPhamLuat(h);
  const can = [...new Set(h.nut.filter((n) => n.nhan === 'can_ket_noi').map((n) => n.cong_cu))];
  tu += d.agent - d.can_ket_noi; ck += d.can_ket_noi; ng += d.nguoi + d.duyet; tong += d.tong; if (l === lv) dungLv++; vp += v.length;
  rows.push(`${l === lv ? 'ok ' : 'SAI'} ${cau.slice(0, 46).padEnd(46)} mẫu=${(m?.khoa ?? 'MAU.' + l).padEnd(20)} bước=${d.tong} tự động=${d.agent - d.can_ket_noi} cần-kết-nối=${d.can_ket_noi} người=${d.nguoi + d.duyet} luật-vi-phạm=${v.length}${can.length ? ' thiếu:' + can.join(',') : ''}`);
}
console.log(rows.join('\n'));
console.log(`\nLĩnh vực đúng ${dungLv}/${CAU.length}; vi phạm luật ${vp}; trong ${tong} bước: tự động chạy thật ${tu} (${(100 * tu / tong).toFixed(0)}%), cần kết nối ${ck} (${(100 * ck / tong).toFixed(0)}%), người/duyệt ${ng}. Công cụ thật: ${CONG_CU_CO_SAN.join(', ')}`);

// ── Câu nhiều việc: đường ghép đoạn (không mô hình) so với chỉ chọn một mẫu ───────────────────────
import { dungTuDoan } from '../../supabase/functions/_shared/quy-trinh/dung-tu-doan.ts';
const NHIEU = [
  'Mỗi sáng thứ Hai quét sao kê tuần trước, tìm khoản chi trả trùng hoặc người nhận lạ, đối chiếu hoá đơn chưa thu, rồi tổng hợp báo cáo cho giám đốc duyệt trước khi gửi',
  'Lấy hoá đơn quá hạn, nhắc khách, rồi đối chiếu tiền về và báo cáo cho tôi',
  'Phân loại tiền vào chưa rõ, xem lịch thuế quý này, tóm tắt cho kế toán trưởng duyệt rồi gửi',
  'Quét bất thường 30 ngày và tìm khoản trả trùng, báo cho tôi',
];
for (const c of NHIEU) { const g = dungTuDoan(c); const m = chonMau(c);
  console.log(`\n${c.slice(0, 70)}…\n  một mẫu (${m?.khoa ?? 'MAU'}) → ${m ? m.do_thi.nut.length : '?'} bước; ghép đoạn → ${g ? g.phu.join(' > ') : 'null'}`); }
