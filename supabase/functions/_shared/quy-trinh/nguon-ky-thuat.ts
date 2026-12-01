/**
 * NGUỒN KỸ THUẬT của workflow (01/12/2026): mỗi mẫu gắn với kỹ thuật / chuẩn / giáo trình CÔNG KHAI của tổ chức đã đặt ra nó
 * (COSO, NIST, ISO/IEC, IAASB, FATF, FBI IC3, cơ quan nhà nước…), để người dùng biết quy trình này dựa trên đâu và tra cứu được.
 *
 * KHÔNG nói "do Big 4 / trường đại học nào đó phát triển" và KHÔNG dùng logo của ai: chỉ dẫn tên chuẩn công khai và tổ chức ban hành.
 * Kỹ thuật không thuộc một tổ chức cụ thể thì ghi đúng như vậy ("kỹ thuật kinh điển") — không gán nguồn cho đẹp.
 * Đây là THAM CHIẾU để tra cứu, không phải tuyên bố workflow đã được tổ chức đó chứng nhận hay xác nhận.
 */
export interface NguonKyThuat { ten: string; to_chuc: string; ghi_chu?: string }

const COSO: NguonKyThuat = { ten: 'Internal Control — Integrated Framework (2013)', to_chuc: 'COSO', ghi_chu: 'phân tách người lập / người duyệt / người chi' };
const NIST_61: NguonKyThuat = { ten: 'NIST SP 800-61 Rev.2 — Computer Security Incident Handling Guide', to_chuc: 'NIST (Hoa Kỳ)', ghi_chu: 'chuẩn bị · phát hiện & phân tích · ngăn chặn, loại bỏ, khôi phục · rút kinh nghiệm' };
const ISO27001: NguonKyThuat = { ten: 'ISO/IEC 27001 — kiểm soát truy cập', to_chuc: 'ISO/IEC' };
const NIST_AC6: NguonKyThuat = { ten: 'NIST SP 800-53 AC-6 — quyền tối thiểu (least privilege)', to_chuc: 'NIST (Hoa Kỳ)' };
const ISA_500: NguonKyThuat = { ten: 'ISA 500 — Bằng chứng kiểm toán', to_chuc: 'IAASB (IFAC)', ghi_chu: 'đối chiếu số liệu với bằng chứng độc lập' };
const FATF: NguonKyThuat = { ten: 'FATF Recommendations — nhận biết khách hàng (CDD)', to_chuc: 'FATF' };
const FBI_BEC: NguonKyThuat = { ten: 'Business Email Compromise — định nghĩa và khuyến nghị xác minh ngoài kênh', to_chuc: 'FBI IC3 (Hoa Kỳ)' };
const TT200: NguonKyThuat = { ten: 'Chế độ kế toán doanh nghiệp — Thông tư 200/2014/TT-BTC', to_chuc: 'Bộ Tài chính (Việt Nam)' };
const LQLT: NguonKyThuat = { ten: 'Luật Quản lý thuế 38/2019/QH14', to_chuc: 'Quốc hội (Việt Nam)' };
const BLLD: NguonKyThuat = { ten: 'Bộ luật Lao động 45/2019/QH14', to_chuc: 'Quốc hội (Việt Nam)' };
const PCRT: NguonKyThuat = { ten: 'Luật Phòng, chống rửa tiền 14/2022/QH15', to_chuc: 'Quốc hội (Việt Nam)' };
const KINH_DIEN = (ten: string): NguonKyThuat => ({ ten, to_chuc: 'kỹ thuật kinh điển (không thuộc một tổ chức cụ thể)' });

/** Khoá mẫu thư viện → nguồn. */
export const NGUON_KY_THUAT: Record<string, NguonKyThuat[]> = {
  dong_so_thang: [COSO, TT200, ISA_500],
  chot_quy_thue: [LQLT, TT200, COSO],
  doi_chieu_ngan_hang: [ISA_500, COSO, KINH_DIEN('Đối chiếu ngân hàng (bank reconciliation)')],
  tra_ncc: [COSO, KINH_DIEN('Khớp 3 bên: đơn hàng – phiếu nhập – hoá đơn (three-way match)')],
  hoan_ung: [COSO, TT200],
  thu_no: [KINH_DIEN('Phân tích tuổi nợ và nhắc nợ theo bậc (ageing / dunning)'), COSO],
  bec: [FBI_BEC, COSO],
  su_co: [NIST_61, ISO27001],
  ra_soat_quyen: [ISO27001, NIST_AC6],
  kyc: [FATF, PCRT],
  ho_so_vay: [KINH_DIEN('Phân tích tín dụng: dòng tiền, tài sản bảo đảm, năng lực trả nợ')],
  giai_trinh_thue: [LQLT],
  vao_lam: [ISO27001, BLLD],
  nghi_viec: [ISO27001, NIST_AC6, BLLD],
  tra_luong: [BLLD, COSO],
  du_toan: [COSO, KINH_DIEN('Phê duyệt ngân sách theo hạn mức phân quyền')],
  rfq: [COSO, KINH_DIEN('Sourcing / RFQ — so báo giá theo tổng chi phí sở hữu (TCO)')],
  pr_po: [COSO, KINH_DIEN('Ma trận phân quyền phê duyệt (Delegation of Authority)')],
  chiet_khau_som: [KINH_DIEN('Chiết khấu thanh toán sớm — kỹ thuật vốn lưu động'), COSO],
  chong_tra_trung: [COSO, KINH_DIEN('Phát hiện thanh toán trùng và hoá đơn bất thường')],
};

/** Khi không rõ mẫu (workflow AI dựng / ghép đoạn): nguồn chung theo lĩnh vực. */
export const NGUON_THEO_LINH_VUC: Record<string, NguonKyThuat[]> = {
  tai_chinh: [COSO, TT200],
  thanh_toan: [COSO],
  bao_mat: [NIST_61, ISO27001],
  ho_so: [PCRT, LQLT],
  nhan_su: [BLLD, ISO27001],
  cong_viec: [],
};

export function nguonKyThuat(khoaMau: string | null | undefined, linhVuc: string): NguonKyThuat[] {
  return (khoaMau && NGUON_KY_THUAT[khoaMau]) || NGUON_THEO_LINH_VUC[linhVuc] || [];
}

export const noiNguon = (ds: readonly NguonKyThuat[]) => ds.map((n) => `${n.ten.split(' — ')[0]} (${n.to_chuc.replace(/ \(.*\)$/, '')})`).join('; ');
