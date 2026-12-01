-- Agent mẫu cho công ty minh hoạ (01/12/2026) — để quay màn hình "ví cho agent" mà không phải tạo tay.
--
-- CHƯA ÁP. Chỉ chạm công ty `la_demo` (cờ do máy chủ đặt, trình duyệt không sửa được); khách thật không bị đụng.
-- Hàm tự từ chối công ty không phải demo, và chỉ service_role gọi được (cùng khuôn `nap_du_lieu_minh_hoa`).
--
-- Dữ liệu là DỮ LIỆU THẬT trong các bảng thật của lớp kiểm soát chi (không phải giao diện giả): nút Duyệt / Từ chối /
-- Huỷ trên các dòng này chạy qua đúng edge function `tac-tu`. Điểm khác duy nhất với agent thật: khoá của agent mẫu là
-- chuỗi băm ngẫu nhiên, không ai giữ khoá gốc — nên không gọi API bằng khoá được (muốn thử gọi API thì tạo agent mới).
--
-- Mỗi đêm nạp lại (cùng giờ làm mới demo) để thời điểm luôn "mới" và lệnh trả chưa quá hạn 72 giờ.
-- Bốn yêu cầu, bốn kết cục có thật của bộ luật `_shared/tac-tu/chinh-sach.ts`:
--   1. đã duyệt tự động (dưới ngưỡng, người nhận quen) → có lệnh trả VietQR;
--   2. chờ người duyệt (trên ngưỡng 500.000đ);
--   3. bị từ chối (người nhận chưa có trong danh sách + nhóm chi không được phép);
--   4. đã chi (sao kê đã xác nhận) — khoản tháng trước của cùng nhà cung cấp.

CREATE OR REPLACE FUNCTION public.nap_agent_minh_hoa(p_company uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_agent uuid;
  v_nn_bin constant text := '970422';          -- MB Bank
  v_nn_stk constant text := '0000000101';      -- số tài khoản minh hoạ, không phải tài khoản thật
  v_nn_ten constant text := 'CONG TY TNHH PHAN MEM VI DU';
  v_xa_stk constant text := '0000000909';      -- người nhận CHƯA có trong danh sách
  v_y1 uuid; v_y2 uuid; v_y3 uuid; v_y4 uuid;
  v_hau text := upper(left(replace(p_company::text, '-', ''), 4));  -- mã tham chiếu là UNIQUE toàn bảng: nhiều công ty demo không đụng nhau
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.companies WHERE id = p_company AND la_demo) THEN
    RAISE EXCEPTION 'Chỉ nạp agent mẫu vào công ty demo.';
  END IF;

  -- Làm sạch bản mẫu cũ (chỉ agent mẫu của công ty này).
  DELETE FROM public.nhat_ky_tac_tu
   WHERE company_id = p_company
     AND (tac_tu_id IN (SELECT id FROM public.tac_tu WHERE company_id = p_company AND ten = 'Agent mua phần mềm')
          OR chi_tiet ->> 'mau' = 'minh_hoa');
  DELETE FROM public.yeu_cau_chi
   WHERE company_id = p_company
     AND tac_tu_id IN (SELECT id FROM public.tac_tu WHERE company_id = p_company AND ten = 'Agent mua phần mềm');
  DELETE FROM public.tac_tu WHERE company_id = p_company AND ten = 'Agent mua phần mềm';  -- chính sách xoá theo (ON DELETE CASCADE)
  DELETE FROM public.nguoi_nhan_duoc_phep
   WHERE company_id = p_company AND ngan_hang_bin = v_nn_bin AND so_tai_khoan = v_nn_stk;

  INSERT INTO public.tac_tu (company_id, ten, mo_ta, trang_thai, khoa_bam, khoa_hien, dung_lan_cuoi, created_at)
  VALUES (
    p_company, 'Agent mua phần mềm',
    'Agent mẫu: gia hạn thuê bao và mua chỗ phần mềm cho nhóm, chỉ trả cho nhà cung cấp đã duyệt.',
    'hoat_dong',
    md5(random()::text || clock_timestamp()::text) || md5(random()::text || p_company::text),
    'mimi_ak_mẫu…', now() - interval '20 minutes', now() - interval '12 days'
  )
  RETURNING id INTO v_agent;

  INSERT INTO public.chinh_sach_chi (
    tac_tu_id, company_id, han_muc_moi_lan, han_muc_ngay, han_muc_thang, nguong_can_duyet,
    nhom_chi_duoc_phep, chi_tra_nguoi_nhan_da_duyet, het_han, so_yeu_cau_moi_gio, updated_at
  ) VALUES (
    v_agent, p_company, 2000000, 5000000, 30000000, 500000,
    ARRAY['phan_mem', 'ha_tang_ai'], true, NULL, 30, now() - interval '12 days'
  );

  INSERT INTO public.nguoi_nhan_duoc_phep (company_id, ngan_hang_bin, so_tai_khoan, ten_chu_tai_khoan, ghi_chu, created_at)
  VALUES (p_company, v_nn_bin, v_nn_stk, v_nn_ten, 'Nhà cung cấp phần mềm quen (minh hoạ)', now() - interval '11 days')
  ON CONFLICT (company_id, ngan_hang_bin, so_tai_khoan) DO NOTHING;

  -- 4. Đã chi (tháng trước, đã khớp sao kê).
  INSERT INTO public.yeu_cau_chi (
    company_id, tac_tu_id, ma_yeu_cau, so_tien, ngan_hang_bin, so_tai_khoan, ten_nguoi_nhan, muc_dich, nhom_chi,
    trang_thai, cach_quyet, ly_do, ma_tham_chieu, quyet_luc, so_tien_thuc_chi, da_chi_luc, created_at, updated_at
  ) VALUES (
    p_company, v_agent, 'mau-da-chi', 450000, v_nn_bin, v_nn_stk, v_nn_ten,
    'Gia hạn thuê bao phần mềm quản lý dự án tháng trước', 'phan_mem',
    'da_chi', 'tu_dong',
    '[{"ma":"TRONG_CHINH_SACH","cau":"Trong hạn mức, đúng nhóm chi, người nhận đã được phép, dưới ngưỡng cần duyệt."}]'::jsonb,
    'MIMIMAUDACHI1' || v_hau, now() - interval '9 days', 450000, now() - interval '8 days 20 hours',
    now() - interval '9 days', now() - interval '8 days 20 hours'
  ) RETURNING id INTO v_y4;

  -- 1. Đã duyệt tự động, đang chờ người trả bằng app ngân hàng (có lệnh trả VietQR).
  INSERT INTO public.yeu_cau_chi (
    company_id, tac_tu_id, ma_yeu_cau, so_tien, ngan_hang_bin, so_tai_khoan, ten_nguoi_nhan, muc_dich, nhom_chi,
    trang_thai, cach_quyet, ly_do, ma_tham_chieu, quyet_luc, het_han_luc, created_at, updated_at
  ) VALUES (
    p_company, v_agent, 'mau-da-duyet', 450000, v_nn_bin, v_nn_stk, v_nn_ten,
    'Gia hạn thuê bao phần mềm quản lý dự án tháng 12', 'phan_mem',
    'da_duyet', 'tu_dong',
    '[{"ma":"TRONG_CHINH_SACH","cau":"Trong hạn mức, đúng nhóm chi, người nhận đã được phép, dưới ngưỡng cần duyệt."}]'::jsonb,
    'MIMIMAUDUYET1' || v_hau, now() - interval '3 hours', now() + interval '69 hours',
    now() - interval '3 hours', now() - interval '3 hours'
  ) RETURNING id INTO v_y1;

  -- 2. Chờ người duyệt: trên ngưỡng 500.000đ.
  INSERT INTO public.yeu_cau_chi (
    company_id, tac_tu_id, ma_yeu_cau, so_tien, ngan_hang_bin, so_tai_khoan, ten_nguoi_nhan, muc_dich, nhom_chi,
    trang_thai, ly_do, ma_tham_chieu, created_at, updated_at
  ) VALUES (
    p_company, v_agent, 'mau-cho-duyet', 1800000, v_nn_bin, v_nn_stk, v_nn_ten,
    'Mua thêm 5 chỗ phần mềm thiết kế cho nhóm', 'phan_mem',
    'cho_duyet',
    '[{"ma":"TREN_NGUONG_DUYET","cau":"Khoản trên 500.000đ phải có người duyệt."}]'::jsonb,
    'MIMIMAUCHODUYET1' || v_hau, now() - interval '25 minutes', now() - interval '25 minutes'
  ) RETURNING id INTO v_y2;

  -- 3. Bị từ chối: ngoài danh sách người nhận và ngoài nhóm chi được phép.
  INSERT INTO public.yeu_cau_chi (
    company_id, tac_tu_id, ma_yeu_cau, so_tien, ngan_hang_bin, so_tai_khoan, ten_nguoi_nhan, muc_dich, nhom_chi,
    trang_thai, cach_quyet, ly_do, ma_tham_chieu, quyet_luc, created_at, updated_at
  ) VALUES (
    p_company, v_agent, 'mau-tu-choi', 900000, v_nn_bin, v_xa_stk, 'TAI KHOAN LA',
    'Nạp tiền quảng cáo cho một chiến dịch mới', 'quang_cao',
    'tu_choi', 'tu_dong',
    jsonb_build_array(
      jsonb_build_object('ma', 'NHOM_CHI_KHONG_DUOC_PHEP', 'cau', 'Agent này không được chi cho nhóm "Quảng cáo".'),
      jsonb_build_object('ma', 'NGUOI_NHAN_CHUA_DUYET', 'cau', 'Người nhận chưa có trong danh sách được phép. Chủ doanh nghiệp thêm vào thì agent mới chi được.')
    ),
    'MIMIMAUTUCHOI1' || v_hau, now() - interval '90 minutes', now() - interval '90 minutes', now() - interval '90 minutes'
  ) RETURNING id INTO v_y3;

  -- Nhật ký (chỉ thêm). Gắn nhãn `mau` để lần nạp sau dọn sạch.
  INSERT INTO public.nhat_ky_tac_tu (company_id, tac_tu_id, yeu_cau_id, su_kien, nguoi, chi_tiet, created_at) VALUES
    (p_company, v_agent, NULL, 'tao_tac_tu', 'nguoi_dung', '{"ten":"Agent mua phần mềm","mau":"minh_hoa"}', now() - interval '12 days'),
    (p_company, v_agent, v_y4, 'xin_chi', 'tac_tu', '{"ket_qua":"tu_dong_duyet","so_tien":450000,"nhom_chi":"phan_mem","ly_do":["TRONG_CHINH_SACH"],"mau":"minh_hoa"}', now() - interval '9 days'),
    (p_company, v_agent, v_y4, 'da_chi', 'he_thong', '{"so_tien":450000,"can_cu":"ma_tham_chieu_trong_sao_ke","mau":"minh_hoa"}', now() - interval '8 days 20 hours'),
    (p_company, v_agent, v_y3, 'xin_chi', 'tac_tu', '{"ket_qua":"tu_choi","so_tien":900000,"nhom_chi":"quang_cao","ly_do":["NHOM_CHI_KHONG_DUOC_PHEP","NGUOI_NHAN_CHUA_DUYET"],"mau":"minh_hoa"}', now() - interval '90 minutes'),
    (p_company, v_agent, v_y1, 'xin_chi', 'tac_tu', '{"ket_qua":"tu_dong_duyet","so_tien":450000,"nhom_chi":"phan_mem","ly_do":["TRONG_CHINH_SACH"],"mau":"minh_hoa"}', now() - interval '3 hours'),
    (p_company, v_agent, v_y2, 'xin_chi', 'tac_tu', '{"ket_qua":"cho_duyet","so_tien":1800000,"nhom_chi":"phan_mem","ly_do":["TREN_NGUONG_DUYET"],"mau":"minh_hoa"}', now() - interval '25 minutes');
END;
$$;

REVOKE ALL ON FUNCTION public.nap_agent_minh_hoa(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.nap_agent_minh_hoa(uuid) TO service_role;

-- Nạp ngay cho các công ty demo hiện có, rồi mỗi đêm cùng giờ làm mới demo.
SELECT public.nap_agent_minh_hoa(id) FROM public.companies WHERE la_demo;

DO $$
BEGIN
  PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'mimi-lam-moi-agent-demo';
END $$;

SELECT cron.schedule('mimi-lam-moi-agent-demo', '20 19 * * *', $$
  SELECT public.nap_agent_minh_hoa(id) FROM public.companies WHERE la_demo;
$$);
