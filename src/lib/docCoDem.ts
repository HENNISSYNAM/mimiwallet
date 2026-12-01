/**
 * Đọc có nhớ ngắn hạn (01/12/2026): thanh bên Trò chuyện, phòng chat và trang Space cùng đọc danh sách mèo / workflow; không nhớ thì mỗi lần
 * mở một mèo là 2–4 lượt đọc, dễ chạm giới hạn 30 lượt đọc / phút của máy chủ (lỗi im lặng → màn trống). Lỗi không được nhớ.
 * Trong test (MODE=test) không nhớ gì để các test độc lập nhau.
 */
import { supabase } from '@/integrations/supabase/client';

const kho = new Map<string, { t: number; p: Promise<unknown> }>();
const TAT = typeof import.meta !== 'undefined' && (import.meta as { env?: { MODE?: string } }).env?.MODE === 'test';

export function docCoDem<T>(khoa: string, ttlMs: number, f: () => Promise<T>, moi = false): Promise<T> {
  const bayGio = Date.now();
  const c = kho.get(khoa);
  if (!TAT && !moi && c && bayGio - c.t < ttlMs) return c.p as Promise<T>;
  const p = f().catch((e) => { if (kho.get(khoa)?.p === p) kho.delete(khoa); throw e; });
  if (!TAT) kho.set(khoa, { t: bayGio, p });
  return p;
}
export const xoaDem = (tienTo = '') => { for (const k of [...kho.keys()]) if (k.startsWith(tienTo)) kho.delete(k); };

// Đổi tài khoản (đăng nhập / đăng xuất / đổi người) → bỏ hết nhớ, để không bao giờ hiện danh sách của tài khoản trước hoặc gửi mã công ty của tài khoản trước.
try { supabase.auth.onAuthStateChange((su_kien) => { if (su_kien === 'SIGNED_IN' || su_kien === 'SIGNED_OUT' || su_kien === 'USER_UPDATED') xoaDem(); }); } catch { /* môi trường test */ }
