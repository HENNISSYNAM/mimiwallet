/**
 * "Nhóm workflow" + "Mèo agent" trong thanh bên Trò chuyện (01/12/2026): MỘT danh sách cho mọi cuộc trò chuyện —
 * cuộc hỏi MIMI (bên dưới), nhóm workflow và chat riêng từng mèo (ở đây) — thay cho hai danh sách tách rời (thanh Lịch sử và
 * danh bạ riêng trong Space). Bấm một mục là mở ngay khung chat trong Space (`?meo=` / `?nhom=` / `?moi=1`); không có màn trung gian.
 * Gọn: mèo ghim / có tin chưa đọc lên đầu; mặc định chỉ hiện vài mục, "Xem tất cả" mở hết; có thể thu cả mục mèo lại.
 */
import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ChevronDown, ChevronRight, Pin, Plus, Users } from 'lucide-react';
import { Meo } from '@/components/agent/AvatarMeo';
import { meoDs, type LienHe } from '@/lib/goiChatMeo';
import { dsQuyTrinh, type DongQuyTrinh } from '@/lib/goiQuyTrinh';
import { idCongTyDangDung } from '@/lib/congTyDangDung';
import { chuaDoc, useDanhBa } from '@/lib/danhBaMeo';

const DUONG_SPACE = '/dashboard/space';
const TOI_DA_GON = 5;

const TEN_CHAY: Record<string, string> = { dang: 'Đang chạy', can_ban: 'Chờ bạn', chan: 'Bị chặn' };
const nhanNhom = (q: DongQuyTrinh) => (q.trang_thai === 'dang_chay' ? TEN_CHAY[q.trang_thai_chay ?? 'dang'] ?? 'Đang chạy' : q.trang_thai === 'xong' ? 'Xong' : q.trang_thai === 'dung' ? 'Đã dừng' : 'Bản nháp');

export function MucMeoNhom({ tim = '', onDaChon }: { tim?: string; onDaChon?: () => void }) {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const thamSo = useMemo(() => new URLSearchParams(search), [search]);
  const tren = pathname === DUONG_SPACE;
  const meoMo = tren ? thamSo.get('meo') : null;
  const nhomMo = tren ? thamSo.get('nhom') : null;
  const { ghim, daDoc } = useDanhBa();
  const [ds, setDs] = useState<LienHe[]>([]);
  const [nhom, setNhom] = useState<DongQuyTrinh[]>([]);
  const [hetMeo, setHetMeo] = useState(false);
  const [dongMeo, setDongMeo] = useState(false);

  useEffect(() => {
    let huy = false;
    (async () => {
      try {
        const [id, q] = await Promise.all([idCongTyDangDung(), dsQuyTrinh()]);
        if (!id || huy) return;
        setNhom(q.filter((x) => x.company_id === id).sort((a, b) => b.cap_nhat_luc.localeCompare(a.cap_nhat_luc)));
        const d = await meoDs(id);
        if (!huy) setDs(d);
      } catch { /* chưa đăng nhập / chưa có công ty: không hiện mục này, thanh bên vẫn dùng bình thường */ }
    })();
    return () => { huy = true; };
    // Mở một nhóm / mèo (đổi URL) là lúc dữ liệu có thể đã đổi → đọc lại nhẹ.
  }, [pathname, meoMo, nhomMo]);

  const q = tim.trim().toLowerCase();
  const diem = (l: LienHe) => Number(ghim.includes(l.meo)) * 2 + Number(chuaDoc(l, daDoc, meoMo));
  const meoLoc = useMemo(() => ds
    .filter((l) => !q || `${l.ten} ${l.viec}`.toLowerCase().includes(q))
    .sort((a, b) => diem(b) - diem(a)),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [ds, q, ghim, daDoc, meoMo]);
  const nhomLoc = nhom.filter((g) => !q || g.tieu_de.toLowerCase().includes(q)).slice(0, q ? 20 : 4);
  const hien = q || hetMeo ? meoLoc : meoLoc.filter((l, i) => i < TOI_DA_GON || l.meo === meoMo);
  const soChua = ds.filter((l) => chuaDoc(l, daDoc, meoMo)).length;
  if (!ds.length && !nhom.length) return null;

  const di = (duong: string) => { navigate(`${DUONG_SPACE}${duong}`); onDaChon?.(); };
  const HANG = 'flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm transition-colors';
  const hangMau = (dangXem: boolean) => (dangXem ? 'bg-accent font-medium text-foreground' : 'text-slate-700 hover:bg-accent/70 dark:text-muted-foreground');

  return (
    <div className="pb-1" data-testid="muc-meo-nhom">
      <section aria-label="Nhóm workflow" className="pt-1">
        <div className="flex items-center justify-between px-2.5 pb-1">
          <h3 className="text-xs font-medium text-muted-foreground">Nhóm workflow</h3>
          <button type="button" onClick={() => di('?moi=1')} aria-label="Nhóm mới" title="Nhóm mới" className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"><Plus size={14} /></button>
        </div>
        <ul className="space-y-0.5">
          {nhomLoc.map((g) => (
            <li key={g.id}>
              <button type="button" onClick={() => di(`?nhom=${g.id}`)} aria-current={nhomMo === g.id ? 'page' : undefined} title={g.tieu_de} className={`${HANG} ${hangMau(nhomMo === g.id)}`}>
                <Users size={16} className="shrink-0 text-muted-foreground" aria-hidden />
                <span className="min-w-0 flex-1 truncate">{g.tieu_de}</span>
                <span className="shrink-0 text-[11px] text-muted-foreground">{nhanNhom(g)}</span>
              </button>
            </li>
          ))}
          {!nhomLoc.length && !q && <li className="px-2.5 pb-1 text-xs text-muted-foreground">Chưa có nhóm. Bấm + để lập nhóm mới.</li>}
        </ul>
      </section>

      {ds.length > 0 && (
        <section aria-label="Mèo agent" className="pt-2">
          <button type="button" onClick={() => setDongMeo((v) => !v)} aria-expanded={!dongMeo} className="flex w-full items-center gap-1 px-2.5 pb-1 text-left text-xs font-medium text-muted-foreground hover:text-foreground">
            {dongMeo ? <ChevronRight size={12} aria-hidden /> : <ChevronDown size={12} aria-hidden />} Mèo agent
            {soChua > 0 && <span className="ml-1 rounded-full bg-red-500 px-1.5 text-[10px] font-semibold text-white" aria-label={`${soChua} chưa đọc`}>{soChua}</span>}
          </button>
          {!dongMeo && (
            <ul className="space-y-0.5">
              {hien.map((l) => (
                <li key={l.meo}>
                  <button type="button" onClick={() => di(`?meo=${l.meo}`)} aria-current={meoMo === l.meo ? 'page' : undefined} title={`${l.ten} — ${l.viec}`} className={`${HANG} ${hangMau(meoMo === l.meo)}`}>
                    <Meo khoa={l.meo} co={22} ten={l.ten} />
                    <span className={`min-w-0 flex-1 truncate ${chuaDoc(l, daDoc, meoMo) ? 'font-semibold text-foreground' : ''}`}>{l.ten}</span>
                    {ghim.includes(l.meo) && <Pin size={11} className="shrink-0 text-muted-foreground" aria-label="Đã ghim" />}
                    {chuaDoc(l, daDoc, meoMo) && <span aria-label="Chưa đọc" className="h-2 w-2 shrink-0 rounded-full bg-red-500" />}
                  </button>
                </li>
              ))}
              {!q && meoLoc.length > TOI_DA_GON && (
                <li><button type="button" onClick={() => setHetMeo((v) => !v)} className="px-2.5 py-1 text-xs text-primary hover:underline">{hetMeo ? 'Thu gọn' : `Xem tất cả ${meoLoc.length} mèo`}</button></li>
              )}
              {!hien.length && <li className="px-2.5 text-xs text-muted-foreground">Không có mèo nào khớp.</li>}
            </ul>
          )}
        </section>
      )}
      <h3 className="px-2.5 pb-0 pt-3 text-xs font-medium text-muted-foreground">Cuộc hỏi MIMI</h3>
    </div>
  );
}
