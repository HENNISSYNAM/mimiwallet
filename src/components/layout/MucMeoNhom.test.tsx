import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';

const gia = vi.hoisted(() => ({ ds: vi.fn(), qt: vi.fn(), id: vi.fn() }));
vi.mock('@/lib/goiChatMeo', () => ({ meoDs: gia.ds }));
vi.mock('@/lib/goiQuyTrinh', () => ({ dsQuyTrinh: gia.qt }));
vi.mock('@/lib/congTyDangDung', () => ({ idCongTyDangDung: gia.id }));

import { MucMeoNhom } from './MucMeoNhom';

const MEO = ['phan_loai', 'thue', 'dong_tien', 'ho_so', 'bao_ve', 'doi_soat', 'cong_no'];
const TEN: Record<string, string> = { phan_loai: 'Mèo Phân loại', thue: 'Mèo Thuế', dong_tien: 'Mèo Dòng tiền', ho_so: 'Mèo Hồ sơ', bao_ve: 'Mèo Bảo vệ', doi_soat: 'Mèo Đối soát', cong_no: 'Mèo Công nợ' };
const ds = MEO.map((m) => ({ meo: m, ten: TEN[m], viec: `việc của ${m}`, nang_luc: { loai: 'du_lieu', that: '', thieu: null, mau: [] },
  tin_cuoi: m === 'thue' ? { vai: 'meo', noi_dung: 'Hạn khai còn 70 ngày', luc: '2026-11-30T03:00:00Z' } : null }));
const CTY = '11111111-1111-4111-8111-111111111111';
function Dia() { const l = useLocation(); return <p data-testid="dia">{l.pathname}{l.search}</p>; }
const ve = (tim = '', url = '/dashboard') => render(<MemoryRouter initialEntries={[url]}><MucMeoNhom tim={tim} /><Dia /></MemoryRouter>);

describe('thanh bên Trò chuyện: nhóm workflow + mèo agent chung một danh sách', () => {
  beforeEach(() => {
    localStorage.clear();
    Object.values(gia).forEach((f) => f.mockReset());
    gia.id.mockResolvedValue(CTY);
    gia.ds.mockResolvedValue(ds);
    gia.qt.mockResolvedValue([{ id: 'q1', company_id: CTY, tieu_de: 'Đóng sổ cuối tháng', trang_thai: 'dang_chay', trang_thai_chay: 'chan', cap_nhat_luc: '2026-11-30T01:00:00Z' }]);
  });

  it('gọn: chỉ vài mèo đầu, "Xem tất cả" mở hết; nhóm hiện nhãn trạng thái thật (Bị chặn, không phải Đang chạy)', async () => {
    ve();
    const meo = await screen.findByRole('region', { name: 'Mèo agent' });
    expect(within(meo).getAllByRole('button', { name: /^Mèo (?!agent)/ })).toHaveLength(5);
    fireEvent.click(within(meo).getByRole('button', { name: /Xem tất cả 7 mèo/ }));
    expect(within(meo).getAllByRole('button', { name: /^Mèo (?!agent)/ })).toHaveLength(7);
    expect(within(screen.getByRole('region', { name: 'Nhóm workflow' })).getByText('Bị chặn')).toBeTruthy();
  });

  it('mèo có tin chưa đọc lên đầu, có chấm đỏ và số tổng; bấm mèo → mở chat trong Space (?meo=)', async () => {
    ve();
    const meo = await screen.findByRole('region', { name: 'Mèo agent' });
    const dau = within(meo).getAllByRole('button', { name: /^Mèo (?!agent)/ })[0];
    expect(dau.textContent).toMatch(/Mèo Thuế/);
    expect(within(dau).getByLabelText('Chưa đọc')).toBeTruthy();
    expect(within(meo).getByLabelText('1 chưa đọc')).toBeTruthy();
    fireEvent.click(dau);
    await waitFor(() => expect(screen.getByTestId('dia').textContent).toBe('/dashboard/space?meo=thue'));
  });

  it('bấm nhóm → ?nhom=; bấm + → ?moi=1', async () => {
    ve();
    fireEvent.click(await screen.findByRole('button', { name: /Đóng sổ cuối tháng/ }));
    await waitFor(() => expect(screen.getByTestId('dia').textContent).toBe('/dashboard/space?nhom=q1'));
    fireEvent.click(screen.getByRole('button', { name: 'Nhóm mới' }));
    await waitFor(() => expect(screen.getByTestId('dia').textContent).toBe('/dashboard/space?moi=1'));
  });

  it('ô tìm của thanh bên lọc cả mèo lẫn nhóm; mèo đang mở được đánh dấu', async () => {
    ve('thuế', '/dashboard/space?meo=thue');
    const meo = await screen.findByRole('region', { name: 'Mèo agent' });
    const hang = within(meo).getAllByRole('button', { name: /^Mèo (?!agent)/ });
    expect(hang).toHaveLength(1);
    expect(hang[0].getAttribute('aria-current')).toBe('page');
    expect(screen.queryByRole('button', { name: /Đóng sổ cuối tháng/ })).toBeNull();
  });

  it('lỗi tải (chưa đăng nhập…) → không hiện gì, không vỡ thanh bên', async () => {
    gia.qt.mockRejectedValue(new Error('x'));
    const { container } = ve();
    await waitFor(() => expect(gia.qt).toHaveBeenCalled());
    expect(container.querySelector('[data-testid="muc-meo-nhom"]')).toBeNull();
  });
});
