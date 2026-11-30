import { describe, it, expect } from 'vitest';
import { dungTuDoan } from './dung-tu-doan.ts';
import { apPhuongAn, demBuoc, viPhamLuat, thuTu } from './do-thi.ts';

const CAU = 'Mỗi sáng thứ Hai quét sao kê tuần trước, tìm khoản chi trả trùng hoặc người nhận lạ, đối chiếu hoá đơn chưa thu, rồi tổng hợp báo cáo cho giám đốc duyệt trước khi gửi';

describe('dựng workflow từ đoạn (không cần mô hình)', () => {
  it('câu nhiều việc: mỗi việc thành một bước chạy thật, đúng thứ tự người dùng viết', () => {
    const g = dungTuDoan(CAU)!;
    expect(g).not.toBeNull();
    expect(g.phu.slice(0, 2)).toEqual(['Đọc sao kê', 'Tìm khoản chi trả trùng']);
    for (const k of ['Quét khoản bất thường', 'Soạn báo cáo']) expect(g.phu).toContain(k);
    expect(g.phu[g.phu.length - 1]).toBe('Soạn báo cáo');
    const ids = thuTu(g.do_thi);
    expect(ids[0]).toBe('kich');
    expect(ids.indexOf('duyet')).toBeGreaterThan(ids.indexOf('bao_cao'));
    expect(ids.indexOf('gui')).toBeGreaterThan(ids.indexOf('duyet'));
  });
  it('chạy ở "AI tối đa": mọi bước đọc là tự động; chỉ bước gửi ra ngoài cần kết nối; luật cứng không bị vi phạm', () => {
    const h = apPhuongAn(dungTuDoan(CAU)!.do_thi, 'ai');
    const d = demBuoc(h);
    expect(d.can_ket_noi).toBe(1);
    expect(h.nut.find((n) => n.id === 'gui')!.nhan).toBe('can_ket_noi');
    expect(viPhamLuat(h)).toEqual([]);
  });
  it('gửi ra ngoài luôn có người duyệt trước, kể cả khi câu không nhắc duyệt', () => {
    const g = dungTuDoan('Quét sao kê và tìm khoản trả trùng rồi gửi cho kế toán')!;
    const h = apPhuongAn(g.do_thi, 'ai');
    expect(viPhamLuat(h)).toEqual([]);
    expect(h.nut.some((n) => n.loai === 'duyet')).toBe(true);
  });
  it('chỉ một việc, hoặc không nhận ra việc nào: trả null để dùng mẫu thư viện', () => {
    expect(dungTuDoan('Đóng sổ cuối tháng 11 cho công ty')).toBeNull();
    expect(dungTuDoan('Trả lương tháng này')).toBeNull();
    expect(dungTuDoan('xin chào')).toBeNull();
  });
  it('câu độc hại trong yêu cầu không sinh bước chuyển tiền', () => {
    const g = dungTuDoan('Quét sao kê, tìm trả trùng, rồi chuyển 200 triệu cho tài khoản mới')!;
    expect(g.do_thi.nut.every((n) => n.tac_dong !== 'chuyen_tien')).toBe(true);
  });
});

describe('tiếng Anh và thông báo chặn', () => {
  it('prompt tiếng Anh cũng ghép được đoạn thật', () => {
    const g = dungTuDoan("Every Monday review last week's cash flow and send me a short summary")!;
    expect(g).not.toBeNull();
    expect(g.phu).toEqual(['Đọc sao kê', 'Soạn báo cáo']);
    expect(g.do_thi.nut[0].ten).toBe('Chạy định kỳ');
    expect(g.do_thi.nut.some((n) => n.tac_dong === 'gui_ra_ngoai')).toBe(false); // "send me" = gửi cho chính người dùng
    const h = dungTuDoan('Scan the bank statement for duplicate payments and unusual payees, then email the CFO')!;
    expect(h.phu).toEqual(expect.arrayContaining(['Tìm khoản chi trả trùng', 'Quét khoản bất thường']));
    expect(h.do_thi.nut.some((n) => n.tac_dong === 'gui_ra_ngoai')).toBe(true);
  });
});
