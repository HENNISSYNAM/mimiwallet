/**
 * VĂN PHÒNG CỦA TỤI MÈO (01/12/2026) — màn chào của Agentic AI Space: nơi làm việc của các agent, không phải một đoạn chữ tĩnh.
 * 12 mèo pixel ngồi ở bàn, đổi dáng liên tục (gõ việc, ngủ gật, thắc mắc, mừng) và thỉnh thoảng một con nói một câu; lời chào đổi theo
 * buổi trong ngày, như màn chat với MIMI. Bấm một con để nhắn riêng với nó.
 * Các câu mèo nói là câu CHÀO / SẴN SÀNG của nghề đó, không khẳng định mèo đang làm việc thật — việc thật hiện ở các nhóm workflow.
 * Tôn trọng "giảm chuyển động": máy bật chế độ đó thì mèo đứng yên, không đổi dáng.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Meo, type NetMat } from '@/components/agent/AvatarMeo';
import { tenMeo } from '@/components/quy-trinh/KhungVe';

export const DS_MEO = ['phan_loai', 'thue', 'dong_tien', 'ho_so', 'bao_ve', 'doi_soat', 'cong_no', 'mua_hang', 'luong', 'tuan_thu', 'bao_cao', 'thu_ky'];

/** Câu mỗi nghề có thể nói khi được gọi — lời chào sẵn sàng, không phải báo cáo công việc. */
export const LOI_MEO: Record<string, string> = {
  phan_loai: 'Có khoản tiền vào nào chưa rõ, đưa em xem nhé.',
  thue: 'Hạn tờ khai em canh sẵn rồi ạ.',
  dong_tien: 'Cần xem dòng tiền tuần này thì gọi em.',
  ho_so: 'Giấy tờ cứ để em sắp xếp.',
  bao_ve: 'Khoản nào lạ, em soi trước khi anh/chị chuyển.',
  doi_soat: 'Sao kê với hoá đơn, em khớp được.',
  cong_no: 'Hoá đơn quá hạn em nhắc đúng lúc.',
  mua_hang: 'Cần so giá nhà cung cấp, em sẵn sàng.',
  luong: 'Bảng lương em chuẩn bị, anh/chị duyệt.',
  tuan_thu: 'Quy định mới em đọc giúp ạ.',
  bao_cao: 'Báo cáo tuần em soạn nhanh lắm.',
  thu_ky: 'Có gì cần duyệt, em nhắc anh/chị liền.',
};

export function loiChao(gioVN: number): string {
  return gioVN < 11 ? 'Chào buổi sáng' : gioVN < 14 ? 'Chào buổi trưa' : gioVN < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';
}
const gioHienTai = () => Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())) % 24;

const CAU_PHU = [
  'Cả nhóm mèo đã vào ca. Giao việc nào cho tụi em đây?',
  'Mô tả việc ở dưới, các mèo sẽ chia nhau làm và hỏi lại ở chỗ cần người quyết.',
  'Cần gì cứ bấm một bạn mèo để nhắn riêng, không cần kết nối gì thêm.',
  'Mèo làm phần mèo làm được, phần cần người quyết thì dừng lại hỏi bạn.',
];

const NET_CYCLE: NetMat[] = ['lam', 'lam', 'lam', 'hoi', 'ngu', 'vui', 'lam'];

export function VanPhongMeo({ ten, gio, onChon, dungYen }: { ten?: string | null; gio?: number; onChon?: (khoa: string) => void; dungYen?: boolean }) {
  const giamChuyenDong = useMemo(() => dungYen ?? (typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches), [dungYen]);
  const [net, setNet] = useState<Record<string, NetMat>>(() => Object.fromEntries(DS_MEO.map((k, i) => [k, NET_CYCLE[i % NET_CYCLE.length]])));
  const [noi, setNoi] = useState<string | null>(null);
  const [cau, setCau] = useState(0);
  const dem = useRef(0);

  useEffect(() => {
    if (giamChuyenDong) return;
    // Mỗi nhịp đổi dáng MỘT con ngẫu nhiên; thỉnh thoảng con đó nói một câu chào nghề.
    const h = setInterval(() => {
      const k = DS_MEO[Math.floor(Math.random() * DS_MEO.length)];
      dem.current += 1;
      setNet((n) => ({ ...n, [k]: NET_CYCLE[Math.floor(Math.random() * NET_CYCLE.length)] }));
      if (dem.current % 3 === 0) { setNoi(k); setTimeout(() => setNoi((x) => (x === k ? null : x)), 2800); }
    }, 1500);
    const c = setInterval(() => setCau((x) => (x + 1) % CAU_PHU.length), 6000);
    return () => { clearInterval(h); clearInterval(c); };
  }, [giamChuyenDong]);

  const g = gio ?? gioHienTai();
  return (
    <section aria-label="Văn phòng của tụi mèo" className="mx-auto w-full max-w-3xl text-center" data-testid="van-phong-meo">
      <h2 className="font-display text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
        {loiChao(g)}{ten ? `, ${ten}` : ''}!
      </h2>
      <p className="mx-auto mt-2 min-h-[2.75rem] max-w-xl text-[15px] leading-relaxed text-muted-foreground" aria-live="polite">{CAU_PHU[giamChuyenDong ? 0 : cau]}</p>
      <ul className="mt-5 grid grid-cols-4 gap-x-2 gap-y-6 sm:grid-cols-6">
        {DS_MEO.map((k) => (
          <li key={k} className="relative flex flex-col items-center">
            {noi === k && (
              <span role="status" className="absolute -top-9 z-10 w-36 rounded-xl bg-white px-2 py-1 text-[11px] leading-snug text-foreground shadow-md">
                {LOI_MEO[k]}
                <span className="absolute -bottom-1 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 bg-white" aria-hidden />
              </span>
            )}
            <button type="button" onClick={() => onChon?.(k)} aria-label={`Nhắn ${tenMeo(k)}`} className="rounded-xl p-1 transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
              <Meo khoa={k} net={net[k]} co={44} ten={tenMeo(k)} />
            </button>
            {/* bàn làm việc */}
            <span className="mt-0.5 h-1.5 w-12 rounded-sm bg-amber-900/25" aria-hidden />
            <span className="mt-1 text-[11px] text-muted-foreground">{tenMeo(k).replace('Mèo ', '')}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
