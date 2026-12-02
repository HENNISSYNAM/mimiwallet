/**
 * TÀI LIỆU THẬT CỦA BƯỚC AGENT TRONG WORKFLOW (02/12/2026).
 *
 * Mỗi bước agent tạo ra TỆP tải được (xlsx / html in được / txt) từ số liệu thật của công ty, thay vì chỉ một câu tóm tắt.
 * Mọi tệp chỉ là BẢN NHÁP / ĐỀ XUẤT: MIMI không nộp, không gửi, không chuyển tiền, không xoá — bước đó vẫn do NGƯỜI làm.
 * Công ty `la_demo` thì tệp mang nhãn "DỮ LIỆU MẪU".
 */

export type LoaiTep = 'xlsx' | 'csv' | 'docx' | 'html' | 'pdf' | 'txt';
export type O = string | number | null;

/** Một sheet bảng tính: hàng đầu tiên thường là tiêu đề; số giữ nguyên là số (không phải chữ) để mở ra cộng lại được. */
export interface Sheet { ten: string; hang: O[][]; rong?: number[] }

/** Con số chính của một tệp (nhãn → giá trị) — để bước sau (soạn văn bản, báo cáo tổng hợp) dùng ĐÚNG số trong tệp. */
export type SoLieu = Record<string, string | number>;

/** Tệp do bộ dựng thuần tạo ra, chưa lưu. */
export interface TaiLieuDung {
  /** Tên người đọc được, không phần mở rộng. */
  ten: string;
  loai: LoaiTep;
  tom_tat: string;
  /** Bước nào / công cụ nào tạo ra (ghi lại để truy nguồn). */
  nguon: string;
  so_lieu: SoLieu;
  /** Luôn true: không tệp nào là bản chính thức. */
  ban_nhap: boolean;
  du_lieu_mau: boolean;
  sheets?: Sheet[];
  /** html hoặc txt (khi loai = html | txt). */
  van_ban?: string;
}

/** Tệp đã lưu (Storage + bảng `tai_lieu_quy_trinh`) — thứ đi vào lượt chạy và tin nhắn. */
export interface TaiLieuRef {
  id: string;
  nut_id: string;
  ten: string;
  loai: LoaiTep;
  kich_thuoc: number;
  nguon: string;
  tom_tat: string;
  ban_nhap: boolean;
  du_lieu_mau: boolean;
  so_lieu: SoLieu;
}

export interface BoiCanhTep { la_demo: boolean; hom_nay: string; cong_ty: string }
