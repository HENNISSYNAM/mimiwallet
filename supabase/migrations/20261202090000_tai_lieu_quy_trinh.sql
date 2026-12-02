-- TÀI LIỆU THẬT CỦA BƯỚC AGENT TRONG WORKFLOW (02/12/2026).
-- Mỗi bước agent tạo tệp thật (xlsx / html in được / txt) từ số liệu thật của công ty; tệp ở Storage (bucket RIÊNG TƯ), danh sách ở bảng này.
-- Chỉ edge function `agentic-space` (service role) ghi; người dùng tải qua URL KÝ hết hạn sau 10 phút, sau khi máy chủ kiểm họ làm sổ cho công ty đó.
-- MỌI tệp là BẢN NHÁP / ĐỀ XUẤT — MIMI không nộp, không gửi, không chuyển tiền, không xoá.
-- THỨ TỰ ĐẨY: áp migration này TRƯỚC khi deploy lại `agentic-space` (hàm mới đọc cột `tai_lieu` / `sua_cho` và ghi bảng này).

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('tai-lieu-quy-trinh', 'tai-lieu-quy-trinh', false, 10485760, ARRAY[
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'text/html', 'text/plain', 'text/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/pdf'
])
ON CONFLICT (id) DO NOTHING;
-- Cố ý KHÔNG có policy nào trên storage.objects cho bucket này: client không đọc / ghi trực tiếp, chỉ URL ký do máy chủ cấp.

CREATE TABLE IF NOT EXISTS public.tai_lieu_quy_trinh (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  quy_trinh_id uuid NOT NULL REFERENCES public.quy_trinh(id) ON DELETE CASCADE,
  nut_id text NOT NULL CHECK (nut_id ~ '^[a-z0-9_]{1,24}$'),
  ten text NOT NULL CHECK (char_length(ten) BETWEEN 1 AND 200),
  loai text NOT NULL CHECK (loai IN ('xlsx', 'csv', 'docx', 'html', 'pdf', 'txt')),
  duong_dan text NOT NULL CHECK (char_length(duong_dan) BETWEEN 10 AND 400),
  kich_thuoc integer NOT NULL CHECK (kich_thuoc >= 0 AND kich_thuoc <= 10485760),
  tom_tat text NOT NULL DEFAULT '' CHECK (char_length(tom_tat) <= 600),
  nguon text NOT NULL DEFAULT '' CHECK (char_length(nguon) <= 80),
  -- Con số chính của tệp (để bước sau dùng đúng số trong tệp). Không chứa bí mật.
  so_lieu jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(so_lieu) = 'object' AND pg_column_size(so_lieu) < 4096),
  ban_nhap boolean NOT NULL DEFAULT true,
  du_lieu_mau boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (quy_trinh_id, duong_dan)
);
CREATE INDEX IF NOT EXISTS tai_lieu_quy_trinh_qt_idx ON public.tai_lieu_quy_trinh (quy_trinh_id, created_at);
CREATE INDEX IF NOT EXISTS tai_lieu_quy_trinh_cty_idx ON public.tai_lieu_quy_trinh (company_id, created_at DESC);

ALTER TABLE public.tai_lieu_quy_trinh ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tai_lieu_quy_trinh FROM anon, authenticated;
GRANT SELECT ON public.tai_lieu_quy_trinh TO authenticated;
DROP POLICY IF EXISTS "Thành viên đọc tài liệu quy trình công ty mình" ON public.tai_lieu_quy_trinh;
CREATE POLICY "Thành viên đọc tài liệu quy trình công ty mình" ON public.tai_lieu_quy_trinh FOR SELECT TO authenticated
USING (public.la_thanh_vien(company_id) OR company_id IN (SELECT id FROM public.companies WHERE user_id = auth.uid()));

-- Tin của mèo trong nhóm mang danh sách tệp (chip "Tài liệu").
ALTER TABLE public.tin_quy_trinh
  ADD COLUMN IF NOT EXISTS tai_lieu jsonb CHECK (tai_lieu IS NULL OR (jsonb_typeof(tai_lieu) = 'array' AND pg_column_size(tai_lieu) < 8192));

-- Đề xuất sửa workflow gõ trong lúc đang chạy: xếp hàng chờ người nhắn "áp dụng sửa" (không sửa giữa chừng, không báo lỗi).
ALTER TABLE public.quy_trinh
  ADD COLUMN IF NOT EXISTS sua_cho jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(sua_cho) = 'array' AND pg_column_size(sua_cho) < 4096);

COMMENT ON TABLE public.tai_lieu_quy_trinh IS 'Tệp thật (bản nháp) do bước agent của workflow tạo; tệp ở bucket riêng tư tai-lieu-quy-trinh, tải bằng URL ký ngắn hạn.';
