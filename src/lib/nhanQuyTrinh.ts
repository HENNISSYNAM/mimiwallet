/** MỘT nhãn trạng thái workflow cho mọi nơi (Home, thanh bên, nhóm chat): đang chạy thì lấy trạng thái chạy thật do máy chủ tính (`trangThai` ở chay.ts). */
const TEN_TT: Record<string, string> = { nhap: 'Bản nháp', dang_chay: 'Đang chạy', xong: 'Xong', dung: 'Đã dừng' };
const TEN_CHAY: Record<string, string> = { dang: 'Đang chạy', can_ban: 'Chờ bạn', chan: 'Bị chặn' };
export const nhanTrangThai = (q: { trang_thai: string; trang_thai_chay?: string | null }) =>
  q.trang_thai === 'dang_chay' ? (TEN_CHAY[q.trang_thai_chay ?? 'dang'] ?? 'Đang chạy') : (TEN_TT[q.trang_thai] ?? q.trang_thai);
