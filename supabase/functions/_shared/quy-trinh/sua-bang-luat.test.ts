import { describe, expect, it } from 'vitest';
import { apPhuongAn, chuanHoa, thuTu, viPhamLuat } from './do-thi.ts';
import { dungTuDoan } from './dung-tu-doan.ts';
import { suaBangLuat } from './sua-bang-luat.ts';
import { diTiep, lanChayMoi, trangThai } from './chay.ts';

const goc = () => dungTuDoan('Quét sao kê, tìm khoản chi trả trùng, nhắc khách còn nợ rồi gửi báo cáo cho tôi')!.do_thi;

describe('sửa workflow bằng luật (không cần AI)', () => {
  it('"bỏ bước nhắc khách" gỡ đúng bước, giữ các bước còn lại', () => {
    const g = goc();
    expect(g.nut.some((n) => n.id === 'nhac_khach')).toBe(true);
    const k = suaBangLuat(g, 'Bỏ bước nhắc khách')!;
    expect(k.do_thi.nut.some((n) => n.id === 'nhac_khach')).toBe(false);
    expect(k.do_thi.nut.some((n) => n.id === 'sao_ke')).toBe(true);
    expect(k.tra_loi).toMatch(/không dùng AI/);
  });
  it('bỏ nhiều cụm một lần: "gửi thư nhắc và gọi khách"', () => {
    const k = suaBangLuat(goc(), 'Bỏ các bước gửi thư nhắc và gọi khách')!;
    expect(k).not.toBeNull();
    expect(k.do_thi.nut.some((n) => n.id === 'nhac_khach')).toBe(false);
  });
  it('"thêm bước đọc dòng tiền và xem hạn thuế" chèn bước có công cụ thật, trước cổng duyệt / bước gửi', () => {
    const g = dungTuDoan('Quét sao kê, tìm khoản chi trả trùng rồi gửi cho kế toán')!.do_thi;
    const k = suaBangLuat({ nut: g.nut.filter((n) => n.id !== 'sao_ke'), canh: [] } as never, 'Thêm bước xem hạn thuế')
      ?? suaBangLuat(g, 'Thêm bước xem hạn thuế')!;
    expect(k.do_thi.nut.some((n) => n.cong_cu === 'lich_thue')).toBe(true);
    const ids = thuTu(chuanHoa(k.do_thi));
    expect(ids.indexOf(k.do_thi.nut.find((n) => n.cong_cu === 'lich_thue')!.id)).toBeLessThan(ids.indexOf('gui'));
  });
  it('thêm "nhắc khách" → gửi ra ngoài luôn có người duyệt trước (viPhamLuat rỗng) ở mọi phương án', () => {
    const g = dungTuDoan('Quét sao kê và tìm khoản trả trùng')!.do_thi;
    const k = suaBangLuat(g, 'Thêm bước nhắc khách còn nợ')!;
    const nhac = k.do_thi.nut.find((n) => n.cong_cu === 'gmail')!;
    expect(nhac.tac_dong).toBe('gui_ra_ngoai');
    for (const pa of ['nguoi', 'nguoi_ai', 'ai'] as const) {
      const h = apPhuongAn(k.do_thi, pa);
      expect(viPhamLuat(h)).toEqual([]);
      const ids = thuTu(h);
      const iNhac = ids.indexOf(nhac.id);
      expect(h.nut.filter((n) => ids.indexOf(n.id) < iNhac).some((n) => n.loai === 'duyet')).toBe(true);
    }
  });
  it('lời không khớp gì → null (để người gọi nói rõ lý do); không bỏ được bước bắt đầu', () => {
    expect(suaBangLuat(goc(), 'Làm cho đẹp hơn nhé')).toBeNull();
    expect(suaBangLuat(goc(), 'Bỏ bước bắt đầu')).toBeNull();
  });
});

describe('chạy: bước đọc đi tiếp qua chỗ kẹt', () => {
  it('một bước chưa kết nối không chặn các bước đọc sau nó; trạng thái vẫn là "chan" (không phải "đang chạy")', async () => {
    const d = apPhuongAn(dungTuDoan('Quét sao kê, đối chiếu hoá đơn chưa thu, xem hạn thuế rồi tổng hợp báo cáo')!.do_thi, 'ai');
    const chay: string[] = [];
    const l = await diTiep(d, lanChayMoi(d, '2026-11-30T00:00:00Z'), async (n) => { chay.push(n.id); if (n.cong_cu === 'hoa_don') throw new Error('chưa có dữ liệu'); return 'ok'; });
    expect(l.buoc['hoa_don'].tt).toBe('chan');
    expect(l.buoc['thue'].tt).toBe('xong');
    expect(l.buoc['bao_cao'].tt).toBe('xong');
    expect(trangThai(d, l)).toBe('chan');
  });
});
