import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { DS_MEO, LOI_MEO, loiChao, VanPhongMeo } from './VanPhongMeo';

describe('văn phòng của tụi mèo (màn chào Space)', () => {
  it('lời chào đổi theo buổi trong ngày và gọi tên người dùng', () => {
    expect([5, 12, 15, 21].map(loiChao)).toEqual(['Chào buổi sáng', 'Chào buổi trưa', 'Chào buổi chiều', 'Chào buổi tối']);
    render(<VanPhongMeo ten="Nam Đinh" gio={9} dungYen />);
    expect(screen.getByRole('heading').textContent).toBe('Chào buổi sáng, Nam Đinh!');
  });
  it('đủ 12 mèo ở bàn; bấm một con để nhắn riêng', () => {
    const chon = vi.fn();
    render(<VanPhongMeo gio={9} dungYen onChon={chon} />);
    const ds = within(screen.getByTestId('van-phong-meo')).getAllByRole('button');
    expect(ds).toHaveLength(12);
    fireEvent.click(screen.getByRole('button', { name: 'Nhắn Mèo Thuế' }));
    expect(chon).toHaveBeenCalledWith('thue');
  });
  it('câu mèo nói là lời chào sẵn sàng, không khẳng định đang làm việc thật; đủ câu cho mọi mèo', () => {
    for (const k of DS_MEO) expect(LOI_MEO[k], k).toBeTruthy();
    expect(Object.values(LOI_MEO).join(' ')).not.toMatch(/đang (làm|xử lý|chạy)/i);
  });
  it('mèo đổi dáng và nói chuyện theo thời gian; chế độ giảm chuyển động thì đứng yên', () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const { unmount } = render(<VanPhongMeo gio={9} dungYen={false} />);
    act(() => { vi.advanceTimersByTime(1500 * 3 + 10); });
    expect(document.querySelector('[role="status"]')).toBeTruthy();
    unmount();
    render(<VanPhongMeo gio={9} dungYen />);
    act(() => { vi.advanceTimersByTime(20_000); });
    expect(document.querySelectorAll('[role="status"]').length).toBe(0);
    vi.useRealTimers(); vi.restoreAllMocks();
  });
});
