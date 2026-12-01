import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { congCuGoiY, CONG_CU_MAC_DINH, CONG_CU_THEO_KHOA, DANH_MUC_CONG_CU, duongDanCongCu, SO_CONG_CU_TOI_DA, timCongCu } from './congCu';
import { nhanYDinh } from '../../supabase/functions/_shared/tro-ly/y-dinh';

/**
 * Trang có thật = route con của `/dashboard` khai trong `App.tsx`. Đọc thẳng từ router thay
 * vì chép tay: danh sách chép tay đỏ mỗi lần thêm trang thật, và xanh mãi nếu ai đó xoá route
 * mà quên sửa danh sách.
 */
const APP = readFileSync(join(__dirname, '..', 'App.tsx'), 'utf8');
const TRANG_CO_THAT = new Set([
  '/dashboard',
  ...[...APP.matchAll(/<Route path="([a-z0-9-]+)"/g)].map((m) => `/dashboard/${m[1]}`),
  // Route cấp đầu (vd. màn bán tại quầy `/pos` chạy ngoài khung trợ lý).
  ...[...APP.matchAll(/<Route path="(\/[a-z0-9-]+)"/g)].map((m) => m[1]),
]);

describe('danh mục công cụ', () => {
  it('không có công cụ giả: trang phải có thật, câu hỏi phải được trợ lý hiểu', () => {
    // Chốt bộ đọc route: đọc hỏng thì mọi công cụ "trang" đều đỏ, không xanh giả.
    expect(TRANG_CO_THAT.has('/dashboard/tac-tu')).toBe(true);
    expect(TRANG_CO_THAT.has('/dashboard/khong-co-that')).toBe(false);
    expect(TRANG_CO_THAT.has('/pos')).toBe(false); // 21/11/2026: bỏ bán tại quầy (POS) và các trang đóng băng — xoá hẳn, không còn đóng băng.
    for (const c of DANH_MUC_CONG_CU) {
      expect(c.khoa).toMatch(/^[a-z0-9_]{2,40}$/);
      if (c.loai === 'trang') expect(TRANG_CO_THAT.has(c.dich), c.khoa).toBe(true);
      else expect(nhanYDinh(c.dich).length, c.dich).toBeGreaterThan(0);
    }
  });

  it('khoá không trùng; bộ mặc định đều có trong danh mục và không quá giới hạn', () => {
    expect(new Set(DANH_MUC_CONG_CU.map((c) => c.khoa)).size).toBe(DANH_MUC_CONG_CU.length);
    expect(CONG_CU_MAC_DINH.every((k) => CONG_CU_THEO_KHOA[k])).toBe(true);
    /*
     * Soạn tờ khai phải được ghim sẵn, và đứng đầu.
     *
     * 16/11/2026 (đóng băng đợt 2): "Kiểm tra trước khi chuyển tiền" (ghim đầu từ 23/09/2026) đóng băng cùng kiểm
     * soát chi của agent; trang và backend giữ nguyên, test của chính trang đó vẫn chạy. Tờ khai — việc ra tiền
     * đầu tiên — lên đầu; bán tại quầy và hồ sơ vay ngay sau.
     */
    expect(CONG_CU_MAC_DINH[0]).toBe('soan_to_khai');
    // 22/11/2026: gộp danh mục — doanh thu xác minh và cơ hội phát triển vào Vay vốn; bỏ Báo cáo thu chi (trùng tab Tổng quan).
    expect(CONG_CU_MAC_DINH.slice(1, 3)).toEqual(['vay_von', 'thieu_chung_tu']);
    // Công cụ đóng băng không được ghim sẵn (ghim thì người dùng mở ra trang "Tạm dừng").
    for (const k of ['kiem_truoc_khi_chuyen', 'soan_giay_to', 'dang_ky_kinh_doanh']) {
      expect(CONG_CU_MAC_DINH, k).not.toContain(k);
      expect(CONG_CU_THEO_KHOA[k], k).toBeUndefined();
    }
    // 01/12/2026: ví cho agent AI mở lại — có trong kho, KHÔNG ghim sẵn (giữ ngách kế toán dịch vụ), và trỏ tới trang có thật.
    expect(CONG_CU_THEO_KHOA.kiem_soat_agent?.ten).toBe('Ví cho agent AI');
    expect(CONG_CU_THEO_KHOA.kiem_soat_agent?.dich).toBe('/dashboard/tac-tu');
    expect(CONG_CU_THEO_KHOA.chinh_sach_chi?.dich).toBe('/dashboard/chinh-sach');
    expect(CONG_CU_MAC_DINH).not.toContain('kiem_soat_agent');
    expect(CONG_CU_MAC_DINH.length).toBeLessThanOrEqual(SO_CONG_CU_TOI_DA);
  });

  it('tìm không dấu, nhiều từ, theo cả từ khoá', () => {
    expect(timCongCu('hoá đơn').map((c) => c.khoa)).toContain('thieu_chung_tu');
    // "Đọc báo cáo tài chính & tờ khai" đọc tờ khai người dùng tải lên. "Soạn giấy tờ" đóng băng 16/11/2026.
    expect(timCongCu('tờ khai').map((c) => c.khoa)).toEqual(['soan_to_khai', 'doc_bao_cao']);
    expect(timCongCu('bảng cân đối kế toán').map((c) => c.khoa)).toEqual(['doc_bao_cao']);
    // Chi phí AI + Model AI rẻ hơn đóng băng 11/11/2026 (`lib/dongBang.ts`): không tìm thấy, không ghim, không gợi ý.
    expect(timCongCu('claude')).toEqual([]);
    expect(timCongCu('token')).toEqual([]);
    expect(CONG_CU_THEO_KHOA.chi_phi_ai).toBeUndefined();
    expect(CONG_CU_THEO_KHOA.model_re_hon).toBeUndefined();
    expect(CONG_CU_MAC_DINH).not.toContain('chi_phi_ai');
    // Việc ra tiền tìm được bằng chữ thường ngày.
    expect(timCongCu('bán hàng').map((c) => c.khoa)).not.toContain('ban_tai_quay');
    expect(timCongCu('hồ sơ vay').map((c) => c.khoa)).toEqual(['vay_von']);
    expect(timCongCu('doanh thu xác minh').map((c) => c.khoa)).toEqual(['vay_von']);
    expect(DANH_MUC_CONG_CU.some((c) => c.khoa === 'khach_hang')).toBe(false);
    expect(timCongCu('không có gì như vầy')).toEqual([]);
    expect(timCongCu('  ')).toHaveLength(DANH_MUC_CONG_CU.length);
  });

  it('công cụ câu hỏi mở trợ lý với câu hỏi đã mã hoá', () => {
    const hoi = { khoa: 'thu', ten: 'Thử', mo_ta: '', nhom: 'thue' as const, loai: 'hoi' as const, dich: 'Hạn nộp thuế quý này là khi nào?', tu_khoa: [] };
    expect(duongDanCongCu(hoi)).toBe(`/dashboard/tro-ly?hoi=${encodeURIComponent('Hạn nộp thuế quý này là khi nào?')}`);
    expect(duongDanCongCu(CONG_CU_THEO_KHOA.thieu_chung_tu)).toBe('/dashboard/chung-tu');
  });

  it('đã bỏ công cụ trùng trang trợ lý và công cụ không chạy được', () => {
    for (const k of ['doi_soat', 'duyet_chi', 'cong_no', 'dong_tien', 'tra_trung']) {
      expect(CONG_CU_THEO_KHOA[k], k).toBeUndefined();
      expect(CONG_CU_MAC_DINH).not.toContain(k);
    }
  });

  it('không công cụ nào trùng mục chính của thanh điều hướng', () => {
    const mucChinh = ['/dashboard/tro-ly', '/dashboard/thu-vien', '/dashboard/nhac-thue', '/dashboard/ket-noi', '/dashboard'];
    expect(DANH_MUC_CONG_CU.filter((c) => c.loai === 'trang' && mucChinh.includes(c.dich))).toEqual([]);
  });

  it('gợi ý công cụ theo khảo sát: đúng ngành, chỉ công cụ có thật, tối đa 6', () => {
    const ho = congCuGoiY({ loai_nguoi_nop: 'ho_kinh_doanh', nhom_nganh: ['noi_dung_so'], kenh: 'tmdt_khong_thanh_toan', nganh_dac_thu: 'khong' });
    // Việc ra tiền đứng đầu (tờ khai, bán tại quầy, hồ sơ vay); công cụ đóng băng (chi phí AI, kiểm trước khi chuyển,
    // chính sách chi, kiểm soát agent — mở lại 01/12/2026 nhưng không nằm trong bộ gợi ý theo khảo sát) không được gợi ý.
    expect(ho).toEqual(['soan_to_khai', 'vay_von', 'thieu_chung_tu', 'lien_ket_ngan_hang']);
    const dn = congCuGoiY({ loai_nguoi_nop: 'doanh_nghiep', nhom_nganh: ['dich_vu'], kenh: null, nganh_dac_thu: null });
    expect(dn).toEqual(['soan_to_khai', 'vay_von', 'thieu_chung_tu', 'hoa_don_ban', 'lien_ket_ngan_hang']);
    const nhieu = congCuGoiY({ loai_nguoi_nop: 'doanh_nghiep', nhom_nganh: ['noi_dung_so', 'dich_vu', 'khac'], kenh: 'tmdt_co_thanh_toan', nganh_dac_thu: 'cho_thue_bat_dong_san' });
    expect(nhieu.length).toBe(6);
    expect(nhieu).not.toContain('kiem_truoc_khi_chuyen');
    for (const k of nhieu) expect(CONG_CU_THEO_KHOA[k], k).toBeTruthy();
  });
});

describe('danh mục gọn (22/11/2026)', () => {
  it('mỗi công cụ một icon riêng, không công cụ nào rơi về icon mặc định', async () => {
    const { ICON_CONG_CU } = await import('@/components/cong-cu/IconCongCu');
    const { DANH_MUC_CONG_CU } = await import('./congCu');
    const icon = DANH_MUC_CONG_CU.map((c) => ICON_CONG_CU[c.khoa]);
    expect(icon.every(Boolean)).toBe(true);
    expect(new Set(icon).size).toBe(icon.length);
  });
});
