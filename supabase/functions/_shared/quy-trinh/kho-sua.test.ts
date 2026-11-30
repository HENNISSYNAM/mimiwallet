import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../van-phong/danh-muc.ts', () => ({ docThanhVien: async () => ({ duoc: [{ company_id: CTY, ten: 'Cửa hàng thử' }] }), homNayVN: () => '2026-11-30' }));
const CTY = '11111111-1111-4111-8111-111111111111';
const QID = '22222222-2222-4222-8222-222222222222';

import { suaQuyTrinh, taoQuyTrinh } from './kho.ts';
import { dungTuDoan } from './dung-tu-doan.ts';

/** CSDL giả vừa đủ cho hai hàm: quy_trinh (insert/select/update) và tin_quy_trinh (insert). */
function giaDb() {
  const bang = { quy_trinh: [] as Record<string, unknown>[], tin: [] as { vai: string; noi_dung: string }[] };
  const db = {
    from(ten: string) {
      if (ten === 'tin_quy_trinh') return { insert: async (r: { vai: string; noi_dung: string }) => { bang.tin.push(r); return { error: null }; } };
      return {
        insert: (r: Record<string, unknown>) => ({ select: () => ({ single: async () => { const x = { id: QID, trang_thai: 'nhap', ...r }; bang.quy_trinh = [x]; return { data: x, error: null }; } }) }),
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: bang.quy_trinh[0] ?? null, error: null }) }) }),
        update: (u: Record<string, unknown>) => ({ eq: async () => { bang.quy_trinh[0] = { ...bang.quy_trinh[0], ...u }; return { error: null }; } }),
      };
    },
  };
  return { db, bang };
}

describe('dựng / sửa workflow: không thất bại im lặng', () => {
  let g: ReturnType<typeof giaDb>;
  beforeEach(() => { g = giaDb(); });

  it('dựng không có mô hình: tin đầu nói rõ lý do và ghép các bước đúng việc nêu', async () => {
    await taoQuyTrinh(g.db, 'u1', { company_id: CTY, cau: 'Quét sao kê tuần trước, tìm khoản chi trả trùng rồi tổng hợp báo cáo' });
    const mimi = g.bang.tin.find((t) => t.vai === 'mimi')!.noi_dung;
    expect(mimi).toMatch(/Chưa dùng AI \(chưa có mô hình AI/);
    expect(mimi).toMatch(/Đọc sao kê/);
  });

  it('mẫu thư viện chỉ phủ một phần: tin đầu liệt kê việc KHÔNG được phủ', async () => {
    await taoQuyTrinh(g.db, 'u1', { company_id: CTY, cau: 'Chuẩn bị tờ khai quý này và nhắc khách còn nợ' });
    const mimi = g.bang.tin.find((t) => t.vai === 'mimi')!.noi_dung;
    expect(mimi).toMatch(/CHƯA phủ|Nhắc khách trả nợ/);
  });

  it('sửa không mô hình: "bỏ bước nhắc khách" chạy bằng luật và nói lý do', async () => {
    const g0 = dungTuDoan('Quét sao kê, tìm khoản chi trả trùng, nhắc khách còn nợ')!;
    await taoQuyTrinh(g.db, 'u1', { company_id: CTY, cau: 'Quét sao kê, tìm khoản chi trả trùng, nhắc khách còn nợ' });
    expect(g0.phu).toContain('Nhắc khách trả nợ');
    await suaQuyTrinh(g.db, 'u1', QID, 'Bỏ bước nhắc khách');
    const cuoi = g.bang.tin[g.bang.tin.length - 1].noi_dung;
    expect(cuoi).toMatch(/Chưa dùng AI \(chưa có mô hình AI/);
    expect(cuoi).toMatch(/bỏ “Nhắc khách trả nợ”/);
    const dt = g.bang.quy_trinh[0].do_thi as { nut: { id: string }[] };
    expect(dt.nut.some((n) => n.id === 'nhac_khach')).toBe(false);
  });

  it('sửa khi mô hình lỗi: nêu lý do cụ thể (không còn "Chưa sửa được theo lời này" chung chung)', async () => {
    await taoQuyTrinh(g.db, 'u1', { company_id: CTY, cau: 'Quét sao kê, tìm khoản chi trả trùng' });
    await suaQuyTrinh(g.db, 'u1', QID, 'Làm cho tốt hơn nhé', async () => { throw new Error('không cổng mô hình nào trả lời (openrouter 429, stali 504)'); });
    const cuoi = g.bang.tin[g.bang.tin.length - 1].noi_dung;
    expect(cuoi).toMatch(/lý do: không cổng mô hình nào trả lời \(openrouter 429, stali 504\)/);
    expect(cuoi).toMatch(/bỏ bước/);
  });

  it('sửa khi mô hình trả sai khuôn: rơi về luật và nói "mô hình trả sai khuôn"', async () => {
    await taoQuyTrinh(g.db, 'u1', { company_id: CTY, cau: 'Quét sao kê, tìm khoản chi trả trùng, nhắc khách còn nợ' });
    await suaQuyTrinh(g.db, 'u1', QID, 'Bỏ bước nhắc khách', async () => ({ text: 'xin chào', cong: 'x' }));
    const cuoi = g.bang.tin[g.bang.tin.length - 1].noi_dung;
    expect(cuoi).toMatch(/mô hình trả sai khuôn/);
    expect(cuoi).toMatch(/bỏ “Nhắc khách trả nợ”/);
  });
});
