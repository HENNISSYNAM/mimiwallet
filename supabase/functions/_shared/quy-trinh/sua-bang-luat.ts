/**
 * Sửa workflow bằng lời KHÔNG cần mô hình (30/11/2026) — thuần. Dùng khi chưa có cổng AI, hoặc mô hình không trả lời / trả sai khuôn,
 * để lời nhắn thường gặp vẫn chạy được:
 *   "bỏ / xoá / loại <tên bước>, <tên bước>"   → gỡ các bước khớp tên (không gỡ được bước bắt đầu, cổng duyệt do luật tự thêm)
 *   "thêm / bổ sung <việc>"                    → chèn bước có công cụ thật theo `DOAN` (xem dung-tu-doan.ts), trước cổng duyệt / bước gửi
 * Chỉ dùng `apThaoTac` nên luật cứng vẫn nguyên: bước gửi ra ngoài luôn có người duyệt trước (do `apPhuongAn` áp lại khi chạy).
 */
import type { DoThi, Nut } from './do-thi.ts';
import { bo, DOAN, nhanDoan } from './dung-tu-doan.ts';
import { apThaoTac } from './sua-tay.ts';

const BO = /\b(bo|xoa|loai|bot|remove|delete|drop)\b/;
const THEM = /\b(them|bo sung|add|include)\b/;
const CHUNG = new Set(['cac', 'buoc', 'cua', 'va', 'het', 'nhung', 'step', 'steps', 'the', 'and', 'cho', 'toi', 'di', 'ra', 'nay', 'do', 'mot', 'viec']);

/** Tách lời thành các mệnh đề, mỗi mệnh đề bắt đầu bằng động từ bỏ / thêm. */
function menhDe(loi: string): { kieu: 'bo' | 'them'; noi: string }[] {
  const c = bo(loi).replace(/[.;!?]/g, ' | ');
  const out: { kieu: 'bo' | 'them'; noi: string }[] = [];
  for (const p of c.split('|')) {
    const t = p.trim();
    if (!t) continue;
    const mb = t.search(BO), mt = t.search(THEM);
    if (mb < 0 && mt < 0) continue;
    // "bỏ A. Thêm B" đã được tách bằng dấu chấm; trong cùng mệnh đề lấy động từ đứng trước.
    if (mb >= 0 && (mt < 0 || mb < mt)) out.push({ kieu: 'bo', noi: t.slice(mb).replace(BO, ' ') });
    else out.push({ kieu: 'them', noi: t.slice(mt).replace(THEM, ' ') });
  }
  return out;
}

const tokens = (s: string) => s.split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !CHUNG.has(w));

/** Từ gần nghĩa trong ngữ cảnh bước công việc: "gọi khách" ≈ "nhắc khách", "thư" ≈ email / Gmail. */
const GAN_NGHIA: Record<string, string[]> = { goi: ['goi', 'nhac', 'lien he'], thu: ['thu', 'email', 'gmail', 'nhac'], mail: ['mail', 'email', 'gmail'], email: ['email', 'gmail', 'mail'] };

/** Nút khớp một cụm ("gui thu nhac", "goi khach"): MỌI từ khoá có nghĩa của cụm (hoặc từ gần nghĩa) nằm trong tên/mô tả/công cụ của nút. */
function nutKhop(nut: Nut[], cum: string): Nut[] {
  const tk = tokens(cum);
  if (!tk.length) return [];
  return nut.filter((n) => {
    if (n.loai === 'kich_hoat' || n.id.startsWith('duyet_')) return false;
    const kho = bo(`${n.ten} ${n.mo_ta} ${n.cong_cu ?? ''} ${n.id}`);
    return tk.every((w) => (GAN_NGHIA[w] ?? [w]).some((x) => kho.includes(x)));
  });
}

export function suaBangLuat(goc: DoThi, loi: string): { do_thi: DoThi; tra_loi: string; khong_lam: string[] } | null {
  const mds = menhDe(loi);
  if (!mds.length) return null;
  let dt = goc;
  const lam: string[] = [];
  const khong: string[] = [];

  for (const m of mds) {
    if (m.kieu === 'bo') {
      // Mỗi cụm cách nhau bởi "va", dấu phẩy: "gui thu nhac va goi khach"
      for (const cum of m.noi.split(/,| va | and | & /).map((x) => x.trim()).filter(Boolean)) {
        const ds = nutKhop(dt.nut, cum);
        if (!ds.length) { if (tokens(cum).length) khong.push(`không thấy bước nào khớp “${cum.trim()}”`); continue; }
        for (const n of ds) {
          try { dt = apThaoTac(dt, { thao_tac: 'xoa', nut_id: n.id }); lam.push(`bỏ “${n.ten}”`); }
          catch (e) { khong.push(`không bỏ được “${n.ten}” (${e instanceof Error ? e.message : 'lỗi'})`); }
        }
      }
    } else {
      for (const d of nhanDoan(m.noi)) {
        if (dt.nut.some((n) => n.cong_cu === d.cong_cu && n.id === d.khoa)) { khong.push(`đã có bước “${d.ten}”`); continue; }
        // Chèn sau bước dữ liệu cuối cùng, trước cổng duyệt / bước gửi ra ngoài.
        const truocGui = dt.nut.findIndex((n) => n.loai === 'duyet' || n.loai === 'thong_bao' || n.tac_dong === 'gui_ra_ngoai');
        const ung = (truocGui < 0 ? dt.nut : dt.nut.slice(0, truocGui));
        const moc = ung[ung.length - 1];
        if (!moc) continue;
        const sau = apThaoTac(dt, { thao_tac: 'them_sau', nut_id: moc.id, ten: d.ten, lam: 'agent' });
        const moi = sau.nut.find((n) => !dt.nut.some((o) => o.id === n.id))!;
        let x = apThaoTac(sau, { thao_tac: 'doi_cong_cu', nut_id: moi.id, cong_cu: d.cong_cu });
        x = apThaoTac(x, { thao_tac: 'doi_ten', nut_id: moi.id, ten: d.ten, mo_ta: d.mo_ta });
        x = apThaoTac(x, { thao_tac: 'doi_tac_dong', nut_id: moi.id, tac_dong: d.tac_dong ?? (d.khoa === 'bao_cao' ? 'de_xuat' : 'doc') });
        dt = x; lam.push(`thêm “${d.ten}”`);
      }
      if (!nhanDoan(m.noi).length) khong.push(`chưa hiểu việc cần thêm: “${m.noi.trim().slice(0, 50)}”`);
    }
  }
  if (!lam.length) return null;
  void DOAN;
  return { do_thi: dt, tra_loi: `Đã ${lam.join(', ')} (sửa bằng luật, không dùng AI).${khong.length ? ` Chưa làm: ${khong.join('; ')}.` : ''}`, khong_lam: khong };
}
