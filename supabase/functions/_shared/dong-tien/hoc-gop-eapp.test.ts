import { describe, it, expect } from 'vitest';
import { canDuoiWilson, mucTuChu, demCongTy, gopNhom, duDoanEapp } from './hoc-gop-eapp.ts';
import { dacTrung, type MauHoc } from './hoc-phan-loai.ts';

const m = (nd: string, nhan: string): MauHoc => ({ chieu: 'vao', noi_dung: nd, so_tien: 5_000_000, tan_suat_doi_tac: 1, nhan });
describe('EAPP', () => {
  it('cận dưới Wilson tăng theo bằng chứng và không vượt tỉ lệ quan sát', () => {
    expect(canDuoiWilson(0, 0)).toBe(0);
    expect(canDuoiWilson(10, 10)).toBeLessThan(canDuoiWilson(40, 40));
    expect(canDuoiWilson(18, 20)).toBeLessThan(0.9);
  });
  it('mức tự chủ: ít bằng chứng thì hỏi từng khoản', () => {
    expect(mucTuChu(5, 5)).toBe('hoi_tung_khoan');
    expect(mucTuChu(12, 12)).toBe('gom_hoi_mot_lan');
    expect(mucTuChu(40, 40)).toBe('dien_san_cho_duyet');
    expect(mucTuChu(25, 30)).toBe('hoi_tung_khoan');
  });
  it('công ty chưa có nhãn nào vẫn dự đoán nhờ nhóm (khởi đầu nguội)', () => {
    const khac = [0, 1, 2].map(() => demCongTy([m('VAY NGAN HANG', 'loan'), m('VAY VON', 'loan'), m('BAN HANG', 'business_revenue'), m('THANH TOAN DON', 'business_revenue')]));
    const g = gopNhom(khac);
    const d = duDoanEapp(null, g, dacTrung('VAY NGAN HANG', 5_000_000, 1));
    expect(d?.nhan).toBe('loan');
  });
  it('nhiễu Gauss không làm hỏng dự đoán rõ ràng', () => {
    const khac = [0, 1, 2, 3].map(() => demCongTy(Array.from({ length: 8 }, (_, i) => m(i % 2 ? 'VAY NGAN HANG' : 'BAN HANG LE', i % 2 ? 'loan' : 'business_revenue'))));
    let s = 1; const rng = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    expect(duDoanEapp(null, gopNhom(khac, 0.02, rng), dacTrung('VAY NGAN HANG', 5_000_000, 1))?.nhan).toBe('loan');
  });
});
