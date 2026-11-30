/**
 * Danh bạ mèo + nhóm workflow dùng CHUNG giữa thanh bên "Trò chuyện" (một danh sách duy nhất, như Zalo) và phòng chat trong Space.
 * Ghim và "đã đọc" lưu trên trình duyệt này (tiện cho riêng người xem). Hai nơi báo cho nhau bằng sự kiện cùng tab.
 */
import { useEffect, useState } from 'react';

export const KHOA_GHIM = 'mimi.meo.ghim';
export const KHOA_DA_DOC = 'mimi.meo.dadoc';
const SU_KIEN = 'mimi:danh-ba-doi';
const KHOA_MO_LICH_SU = 'mimi.thanhLichSu.mo';
export const SU_KIEN_LICH_SU = 'mimi:lich-su-doi';

export const docLs = <T,>(k: string, mac: T): T => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : mac; } catch { return mac; } };
export const ghiLs = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* chế độ riêng tư: bỏ qua */ } };
export const baoDoi = () => { try { window.dispatchEvent(new Event(SU_KIEN)); } catch { /* môi trường không có window */ } };

export interface DanhBa { ghim: string[]; daDoc: Record<string, string> }
export const docDanhBa = (): DanhBa => ({ ghim: docLs<string[]>(KHOA_GHIM, []), daDoc: docLs<Record<string, string>>(KHOA_DA_DOC, {}) });

/** Đọc lại mỗi khi nơi khác (cùng tab) đổi ghim / đã đọc. */
export function useDanhBa(): DanhBa {
  const [d, setD] = useState<DanhBa>(docDanhBa);
  useEffect(() => {
    const cap = () => setD(docDanhBa());
    window.addEventListener(SU_KIEN, cap);
    window.addEventListener('storage', cap);
    return () => { window.removeEventListener(SU_KIEN, cap); window.removeEventListener('storage', cap); };
  }, []);
  return d;
}

/** Tin cuối của mèo chưa đọc: do mèo nói, mới hơn lần mở gần nhất. */
export const chuaDoc = (l: { meo: string; tin_cuoi: { vai: string; luc: string } | null }, daDoc: Record<string, string>, dangMo?: string | null) =>
  l.meo !== dangMo && l.tin_cuoi?.vai === 'meo' && (!daDoc[l.meo] || l.tin_cuoi.luc > daDoc[l.meo]);

/** Thanh bên "Trò chuyện" đang mở không? (Space chỉ hiện danh sách riêng khi thanh bên đóng hoặc màn hẹp.) */
export function useThanhBenMo(): boolean {
  const doc = () => { try { return localStorage.getItem(KHOA_MO_LICH_SU) !== '0'; } catch { return true; } };
  const [mo, setMo] = useState(doc);
  useEffect(() => {
    const cap = () => setMo(doc());
    window.addEventListener(SU_KIEN_LICH_SU, cap);
    window.addEventListener('storage', cap);
    return () => { window.removeEventListener(SU_KIEN_LICH_SU, cap); window.removeEventListener('storage', cap); };
  }, []);
  return mo;
}
