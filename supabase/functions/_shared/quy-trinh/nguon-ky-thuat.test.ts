import { describe, expect, it } from 'vitest';
import { NGUON_KY_THUAT, noiNguon, nguonKyThuat } from './nguon-ky-thuat.ts';
import { THU_VIEN } from './thu-vien.ts';

describe('nguồn kỹ thuật của workflow', () => {
  it('mọi mẫu thư viện đều có nguồn (hoặc ghi rõ là kỹ thuật kinh điển)', () => {
    for (const m of THU_VIEN) expect(NGUON_KY_THUAT[m.khoa], m.khoa).toBeTruthy();
  });
  it('ứng phó sự cố dẫn đúng NIST SP 800-61; BEC dẫn FBI IC3; KYC dẫn FATF', () => {
    expect(noiNguon(nguonKyThuat('su_co', 'bao_mat'))).toMatch(/NIST SP 800-61 Rev\.2 \(NIST/);
    expect(noiNguon(nguonKyThuat('bec', 'bao_mat'))).toMatch(/FBI IC3/);
    expect(noiNguon(nguonKyThuat('kyc', 'ho_so'))).toMatch(/FATF/);
  });
  it('không biết mẫu (AI dựng / ghép đoạn) → nguồn chung theo lĩnh vực, không gán nguồn của một mẫu cụ thể', () => {
    expect(nguonKyThuat(null, 'bao_mat').map((n) => n.to_chuc).join()).toMatch(/NIST/);
    expect(nguonKyThuat(null, 'cong_viec')).toEqual([]);
  });
  it('không gán kỹ thuật cho Big 4 / trường đại học (không có tuyên bố nguồn không kiểm chứng được)', () => {
    const tat = JSON.stringify(NGUON_KY_THUAT);
    for (const ten of ['Deloitte', 'PwC', 'KPMG', 'EY', 'Harvard', 'Stanford', 'NUS']) expect(tat).not.toContain(ten);
  });
});
