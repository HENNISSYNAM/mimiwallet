import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const gia = vi.hoisted(() => ({ xem: vi.fn(), chay: vi.fn(), buoc: vi.fn(), sua: vi.fn(), lai: vi.fn(), chat: vi.fn(), url: vi.fn() }));
vi.mock('@/lib/goiQuyTrinh', () => ({ xemQuyTrinh: gia.xem, chayQuyTrinh: gia.chay, xuLyBuoc: gia.buoc, suaQuyTrinh: gia.sua, thuLaiBuocDoc: gia.lai, nhanTinNhom: gia.chat, urlTaiLieu: gia.url }));
vi.mock('@/components/sao-ke/NhapSaoKe', () => ({ NhapSaoKe: ({ onXong }: { onXong?: (k: { moi: number; trung: number; hong: number }) => void }) => <button type="button" onClick={() => onXong?.({ moi: 40, trung: 0, hong: 0 })}>chon tep sao ke</button> }));

import NhomChat from './NhomChat';

const nut = (id: string, ten: string, meo: string | null, loai = 'agent') => ({ id, ten, meo, loai, lam: loai === 'agent' ? 'agent' : 'nguoi', vai_tro: loai === 'duyet' ? 'CFO' : null });
const qt = (trang: string, tin: unknown[], buoc: Record<string, { tt: string }> = {}) => ({
  id: 'q1', tieu_de: 'Thanh toán nhà cung cấp', trang_thai: trang, lan_chay: trang === 'nhap' ? null : { buoc },
  do_thi: { nut: [nut('k', 'Bắt đầu', null, 'kich_hoat'), nut('a', 'Khớp 3 bên', 'doi_soat'), nut('d', 'CFO duyệt', null, 'duyet')], canh: [] }, tin,
});
const ve = () => render(<NhomChat id="q1" onVe={vi.fn()} onMoKhung={vi.fn()} />);

describe('nhóm chat của workflow', () => {
  beforeEach(() => Object.values(gia).forEach((f) => f.mockReset()));

  it('mèo lên tiếng, mèo khác thả cảm xúc, người được ghi nhận; có ngăn cách ngày', async () => {
    gia.xem.mockResolvedValue(qt('xong', [
      { id: 1, vai: 'mimi', meo: 'doi_soat', noi_dung: '✓ Khớp 3 bên — 12 hoá đơn', luc: '2026-11-20T03:00:00Z', phan_ung: [{ meo: 'dong_tien', emoji: '👍' }] },
      { id: 2, vai: 'mimi', meo: 'dong_tien', noi_dung: 'Nhận rồi, em làm tiếp nhé 👌', luc: '2026-11-20T03:00:01Z', phan_ung: [] },
      { id: 3, vai: 'nguoi', noi_dung: '✓ Đã duyệt: CFO duyệt', luc: '2026-11-20T03:05:00Z', phan_ung: [{ meo: 'thu_ky', emoji: '❤️' }] },
    ]));
    ve();
    expect(await screen.findByText('✓ Khớp 3 bên — 12 hoá đơn')).toBeTruthy();
    expect(screen.getByLabelText('Mèo Dòng tiền thả 👍')).toBeTruthy();
    expect(screen.getByLabelText('Mèo Thư ký thả ❤️')).toBeTruthy();
    expect(screen.getByText('20/11/2026')).toBeTruthy();
    expect(screen.getByText('Nhận rồi, em làm tiếp nhé 👌')).toBeTruthy();
  });

  it('bước cần người hiện thẻ ngay trên ô nhắn; bấm Duyệt gọi đúng bước', async () => {
    gia.xem.mockResolvedValue(qt('dang_chay', [], { a: { tt: 'xong' }, d: { tt: 'can_nguoi' } }));
    gia.buoc.mockResolvedValue(undefined);
    ve();
    const the = await screen.findByTestId('viec-can-ban');
    expect(the.textContent).toMatch(/CFO duyệt/);
    fireEvent.click(within(the).getByRole('button', { name: /Duyệt/ }));
    await waitFor(() => expect(gia.buoc).toHaveBeenCalledWith('q1', 'd', 'duyet'));
  });

  it('bản nháp có nút Chốt & chạy; nhắn vào nhóm để sửa quy trình', async () => {
    gia.xem.mockResolvedValue(qt('nhap', []));
    gia.chay.mockResolvedValue(undefined); gia.chat.mockResolvedValue(undefined);
    ve();
    fireEvent.click(await screen.findByRole('button', { name: /Chốt & chạy/ }));
    await waitFor(() => expect(gia.chay).toHaveBeenCalledWith('q1'));
    fireEvent.change(screen.getByLabelText('Nhắn vào nhóm'), { target: { value: 'thêm bước CFO duyệt' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi' }));
    await waitFor(() => expect(gia.chat).toHaveBeenCalledWith('q1', 'thêm bước CFO duyệt'));
  });

  it('chat luôn bật ở mọi trạng thái (kể cả đang chạy); gợi ý nhanh gửi đúng câu', async () => {
    gia.xem.mockResolvedValue(qt('dang_chay', [], { a: { tt: 'xong' }, d: { tt: 'can_nguoi' } }));
    gia.chat.mockResolvedValue(undefined);
    ve();
    const o = (await screen.findByLabelText('Nhắn vào nhóm')) as HTMLTextAreaElement;
    expect(o.disabled).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Xong được những gì?' }));
    await waitFor(() => expect(gia.chat).toHaveBeenCalledWith('q1', 'Xong được những gì?'));
    expect((screen.getByLabelText('Nhắn vào nhóm') as HTMLTextAreaElement).disabled).toBe(false);
  });

  it('tin của mèo mang chip tài liệu có Tải xuống (nhãn Bản nháp / Dữ liệu mẫu); bấm tải lấy URL ký; panel liệt kê theo bước', async () => {
    const tep = { id: 'tl1', ten: 'Bảng giao dịch ngân hàng', loai: 'xlsx', kich_thuoc: 20480, ban_nhap: true, du_lieu_mau: true };
    const q = qt('dang_chay', [{ id: 1, vai: 'mimi', meo: 'doi_soat', noi_dung: 'Đã xong', luc: '2026-12-02T03:00:00Z', tai_lieu: [tep] }], { a: { tt: 'xong' } }) as Record<string, unknown>;
    q.tai_lieu = [{ ...tep, nut_id: 'a', tom_tat: '', nguon: 'doc_sao_ke', created_at: '2026-12-02T03:00:00Z' }];
    gia.xem.mockResolvedValue(q);
    gia.url.mockResolvedValue({ url: 'https://kho.example/ky?token=abc', het_han_giay: 600, ten: 'Bảng giao dịch ngân hàng.xlsx' });
    ve();
    const chip = await screen.findByTestId('chip-tai-lieu');
    expect(chip.textContent).toMatch(/Bảng giao dịch ngân hàng/);
    expect(chip.textContent).toMatch(/Dữ liệu mẫu/);
    fireEvent.click(within(chip).getByRole('button', { name: /Tải xuống/ }));
    await waitFor(() => expect(gia.url).toHaveBeenCalledWith('tl1'));
    fireEvent.click(screen.getByRole('button', { name: /Tài liệu của quy trình \(1\)/ }));
    expect((await screen.findByTestId('panel-tai-lieu')).textContent).toMatch(/Khớp 3 bên/);
  });

  it('bước đọc kẹt vì thiếu sao kê → thẻ "Cần sao kê của bạn" có nút tải lên; tải xong thì chạy lại các bước đọc', async () => {
    const q = qt('dang_chay', [], { a: { tt: 'chan' }, d: { tt: 'cho' } });
    q.do_thi.nut[1] = { ...q.do_thi.nut[1], cong_cu: 'quet_bat_thuong' } as never;
    gia.xem.mockResolvedValue(q);
    gia.lai.mockResolvedValue(undefined);
    ve();
    const the = await screen.findByTestId('viec-can-tai');
    expect(the.textContent).toMatch(/Cần sao kê của bạn/);
    fireEvent.click(within(the).getByRole('button', { name: 'Tải sao kê lên' }));
    fireEvent.click(await within(the).findByRole('button', { name: 'chon tep sao ke' }));
    await waitFor(() => expect(gia.lai).toHaveBeenCalledWith('q1'));
  });
});
