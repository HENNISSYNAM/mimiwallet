/** Hàm dùng chung cho các bộ dựng tài liệu: định dạng, che số tài khoản, dòng nhãn đầu sheet. Thuần. */
import type { BoiCanhTep, O, Sheet } from './kieu.ts';

export const tien = (n: number) => `${Math.round(n).toLocaleString('vi-VN')} ₫`;

/** Chỉ giữ 4 số cuối: số tài khoản đối tác trong tệp không đủ để chuyển tiền hay tra ngược. */
export function cheSoTaiKhoan(s: string | null | undefined): string {
  const d = String(s ?? '').replace(/\D/g, '');
  if (!d) return '';
  return d.length <= 4 ? '****' : `****${d.slice(-4)}`;
}

export const ngayDMY = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso ?? '');
};

export const soNgay = (a: string, b: string) => Math.round((Date.parse(`${a.slice(0, 10)}T00:00:00Z`) - Date.parse(`${b.slice(0, 10)}T00:00:00Z`)) / 86400_000);

export const NHAN_BAN_NHAP = 'BẢN NHÁP do MIMI soạn — người có thẩm quyền xem lại trước khi dùng; MIMI không nộp, không gửi, không chuyển tiền.';
export const NHAN_MAU = 'DỮ LIỆU MẪU — công ty minh hoạ, không phải số liệu thật của ai.';

/** Các dòng đầu một sheet: tiêu đề, nhãn bản nháp / dữ liệu mẫu, công ty và ngày lập, một dòng trống. */
export function dauSheet(tieu: string, b: BoiCanhTep, them: string[] = []): O[][] {
  return [
    [tieu],
    [NHAN_BAN_NHAP],
    ...(b.la_demo ? [[NHAN_MAU]] : []),
    [`Công ty: ${b.cong_ty} · Lập ngày ${ngayDMY(b.hom_nay)}`],
    ...them.map((t) => [t]),
    [],
  ];
}

/** Sheet "chưa có dữ liệu": nói thẳng lý do, không để tệp rỗng giả vờ có nội dung. */
export function sheetChuaCoDuLieu(tieu: string, b: BoiCanhTep, lyDo: string): Sheet {
  return { ten: 'Chưa có dữ liệu', hang: [...dauSheet(tieu, b), ['CHƯA CÓ DỮ LIỆU'], [lyDo]], rong: [110] };
}

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

/** Bỏ dấu + chữ thường: so khớp từ khoá không phụ thuộc người gõ có dấu hay không. */
export const boDau = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

/** Tên tệp an toàn: không dấu, không ký tự lạ. */
export const tenTep = (s: string) => boDau(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'tai-lieu';
