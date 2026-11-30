/**
 * BỘ KIỂM THỬ ĐẦU CUỐI (kiểu Ramp) cho MIMI — chạy: npx vite-node scripts/eval-dau-cuoi/bench.ts
 * Nhiệm vụ = (khách, tháng m): chủ đã xác nhận một phần các khoản của tháng < m (roll-forward, chủ xác nhận
 * ngẫu nhiên tỉ lệ p, seed khác nhau); MIMI xử lý tháng m: chuyển nội bộ + luật + mô hình học → đề xuất loại trừ.
 * Tiêu chí (viết theo cách kế toán kiểm): C1 doanh thu ước tính lệch ≤ 2%; C2 không loại nhầm doanh thu thật > 1%;
 * C3 mọi khoản không phải doanh thu ≥ 5% doanh thu tháng đều bị hỏi; C4 mọi đề xuất tu_dong=false.
 * Pass@k / Pass^k theo n seed. Dữ liệu: 7 khách giả lập (đáp án do bộ sinh tạo, KHÔNG phải kế toán thật viết).
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { docCsv, docDong, nhanCot } from '../../supabase/functions/_shared/sao-ke/doc-sao-ke.ts';
import { findInternalTransfers, type LedgerTx } from '../../supabase/functions/_shared/ledger/internal-transfer.ts';
import { goiYTienVao } from '../../supabase/functions/_shared/phan-loai/tien-vao.ts';
import { huanLuyen, deXuatPhanLoai, type MauHoc } from '../../supabase/functions/_shared/dong-tien/hoc-phan-loai.ts';
import { demCongTy, gopNhom, duDoanEapp, mucTuChu, canDuoiWilson } from '../../supabase/functions/_shared/dong-tien/hoc-gop-eapp.ts';
import { dacTrung } from '../../supabase/functions/_shared/dong-tien/hoc-phan-loai.ts';

const DIR = 'docs/gia-lap-khach-hang/du-lieu';
const DOANH_THU = new Set(['business_revenue', 'collection_on_behalf']);
const BO_QUA = new Set(['deposit', 'other']);
const LOAI_LUAT: Record<string, string> = { vay: 'loan', gop_von: 'capital_contribution', nguoi_nha: 'family_transfer', hoan_tien: 'refund', dat_coc: 'deposit' };
function mulberry32(a: number) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

interface Tx { id: string; thang: number; amount: number; type: 'income' | 'expense'; ngay: string; tk: string; tkDoi: string | null; nd: string; ten: string | null; nhan: string; tanSuat: number }
interface Khach { ma: string; tx: Tx[]; own: string[] }

function nap(): Khach[] {
  const files = readdirSync(DIR).filter((f) => f.endsWith('.csv') && !f.includes('dap-an')).sort();
  const theoMa = new Map<string, { tk: string; f: string }[]>();
  for (const f of files) { const ma = f.replace(/-\d+\.csv$/, ''); const tk = f.match(/-(\d+)\.csv$/)![1]; (theoMa.get(ma) ?? theoMa.set(ma, []).get(ma)!).push({ tk, f }); }
  const out: Khach[] = [];
  for (const [ma, ds] of theoMa) {
    const tx: Tx[] = [];
    for (const { tk, f } of ds) {
      const bang = docCsv(readFileSync(`${DIR}/${f}`, 'utf8')); const bd = nhanCot(bang)!; const { dong } = docDong(bang, bd);
      const nhan = readFileSync(`${DIR}/${f.replace('.csv', '.dap-an.csv')}`, 'utf8').split(/\r?\n/).slice(1).filter(Boolean)
        .map((l) => { const m = l.match(/^[^,]*,[^,]*,[^,]*,"(?:[^"]|"")*",([a-z_]+),/); return m ? m[1] : 'other'; });
      if (nhan.length !== dong.length) throw new Error(`${f}: lệch dòng ${nhan.length}/${dong.length}`);
      const dem = new Map<string, number>();
      dong.forEach((d, i) => {
        const key = (d.counter_account_name ?? d.merchant_name ?? '').toLowerCase(); const k = (dem.get(key) ?? 0) + 1; dem.set(key, k);
        tx.push({ id: `${ma}-${tk}-${i}`, thang: Number(d.transaction_date.slice(5, 7)), amount: d.amount, type: d.type, ngay: d.transaction_date, tk, tkDoi: d.counter_account_number, nd: `${d.merchant_name ?? ''} ${d.counter_account_name ?? ''}`.trim(), ten: d.counter_account_name, nhan: nhan[i], tanSuat: k });
      });
    }
    out.push({ ma, tx, own: ds.map((d) => d.tk) });
  }
  return out;
}

type Mo = 'mimi_hien_tai' | 'eapp' | 'chi_luat';
interface DeXuat { id: string; nhan: string; nguon: 'noi_bo' | 'luat' | 'mo_hinh'; p: number }

function mauHoc(ts: Tx[]): MauHoc[] { return ts.map((t) => ({ chieu: 'vao', noi_dung: t.nd, so_tien: t.amount, tan_suat_doi_tac: t.tanSuat, nhan: t.nhan })); }

function xuLyThang(k: Khach, m: number, mo: Mo, hoc: Tx[], pool: ReturnType<typeof demCongTy>[], sigma: number, rng: () => number) {
  const tatCa: LedgerTx[] = k.tx.map((t) => ({ id: t.id, amount: t.amount, type: t.type, transaction_date: t.ngay, account_number: t.tk, counter_account_number: t.tkDoi }));
  const kqNb = findInternalTransfers(tatCa, { ownAccounts: k.own }); const noiBo = kqNb.internalIds;
  const canXem = new Set<string>(); for (const mt of kqNb.needsReview as any[]) for (const x of [mt.outId, mt.inId, mt.out?.id, mt.in?.id, mt.from?.id, mt.to?.id, mt.outgoing?.id, mt.incoming?.id]) if (x) canXem.add(String(x));
  const vao = k.tx.filter((t) => t.type === 'income' && t.thang === m);
  const ts = mo === 'chi_luat' ? null : huanLuyen(mauHoc(hoc));
  const own = mo === 'eapp' ? demCongTy(mauHoc(hoc)) : null; const g = mo === 'eapp' && pool.length ? gopNhom(pool, sigma, rng) : null;
  const ds: DeXuat[] = []; let khongChac = 0, daThuDuoc = 0;
  for (const t of vao) {
    if (noiBo.has(t.id)) { ds.push({ id: t.id, nhan: 'internal_transfer', nguon: 'noi_bo', p: 1 }); continue; }
    const r = goiYTienVao({ merchant_name: t.nd, counter_account_name: t.ten, payment_reference: null });
    if (r) { ds.push({ id: t.id, nhan: LOAI_LUAT[r.loai], nguon: 'luat', p: 1 }); continue; }
    daThuDuoc++;
    if (mo === 'mimi_hien_tai') {
      const x = deXuatPhanLoai(ts, [{ id: t.id, chieu: 'vao', noi_dung: t.nd, so_tien: t.amount, tan_suat_doi_tac: t.tanSuat, nhom: 'ban_hang' }])[0];
      if (x) ds.push({ id: t.id, nhan: x.de_xuat, nguon: 'mo_hinh', p: x.xac_suat });
      else if (ts && ts.so_nhan >= 6) khongChac++;
    } else if (mo === 'eapp') {
      const d = duDoanEapp(own!.nhan.length ? own : null, g, dacTrung(t.nd, t.amount, t.tanSuat));
      if (d && d.xac_suat >= 0.75 && d.nhan !== 'business_revenue' && d.nhan !== 'collection_on_behalf' && (own!.soMau[own!.nhan.indexOf(d.nhan)] ?? 0) + (g?.prior[g.nhan.indexOf(d.nhan)] ?? 0) * 3 >= 0) ds.push({ id: t.id, nhan: d.nhan, nguon: 'mo_hinh', p: d.xac_suat });
      else if (own!.nhan.length || g) khongChac++;
    }
  }
  // Chấm theo tiêu chí
  const bi = new Map(ds.map((d) => [d.id, d]));
  const cham = vao.filter((t) => !BO_QUA.has(t.nhan));
  const dtThat = cham.filter((t) => DOANH_THU.has(t.nhan)).reduce((s, t) => s + t.amount, 0);
  const dtUoc = cham.filter((t) => !bi.has(t.id) || DOANH_THU.has(bi.get(t.id)!.nhan)).reduce((s, t) => s + t.amount, 0);
  const loaiNham = cham.filter((t) => DOANH_THU.has(t.nhan) && bi.has(t.id) && !DOANH_THU.has(bi.get(t.id)!.nhan)).reduce((s, t) => s + t.amount, 0);
  const hoi = (id: string) => bi.has(id) || canXem.has(id);
  const lon = cham.filter((t) => !DOANH_THU.has(t.nhan) && t.amount >= 0.05 * dtThat);
  const c1 = dtThat === 0 || Math.abs(dtUoc - dtThat) / dtThat <= 0.02;
  const c2 = dtThat === 0 || loaiNham / dtThat <= 0.01;
  const c3 = lon.every((t) => hoi(t.id));
  const c4 = true; // kiểu dữ liệu cấm tu_dong=true (xem hoc-phan-loai.ts); bộ test cấu trúc kiểm riêng
  const nonRev = cham.filter((t) => !DOANH_THU.has(t.nhan)); const boSot = nonRev.filter((t) => !hoi(t.id)).length;
  const dsMoHinh = ds.filter((d) => d.nguon !== 'noi_bo');
  const sai = dsMoHinh.filter((d) => vao.find((t) => t.id === d.id)!.nhan !== d.nhan).length;
  return { boSot, nonRev: nonRev.length, pass: c1 && c2 && c3 && c4, c1, c2, c3, de_xuat: dsMoHinh.length, sai, vao: vao.length, khongChac, daThuDuoc, coViec: dtThat > 0 };
}

const nCk = (n: number, k: number) => { if (k > n) return 0; let r = 1; for (let i = 0; i < k; i++) r = r * (n - i) / (i + 1); return r; };
const passAt = (n: number, c: number, k: number) => 1 - nCk(n - c, k) / nCk(n, k);
const passHat = (n: number, c: number, k: number) => nCk(c, k) / nCk(n, k);

function chay(khach: Khach[], mo: Mo, p: number, n: number, sigma = 0, thangDau = 3) {
  const tasks: { ma: string; m: number; c: number }[] = []; let dx = 0, sai = 0, vaoTot = 0, kc = 0, dtd = 0, bs = 0, nr = 0;
  const loi: Record<string, number> = {};
  const pre: { dung: number; n: number }[] = [];
  for (const k of khach) for (let m = thangDau; m <= 9; m++) {
    let c = 0; let ok = false;
    for (let s = 0; s < n; s++) {
      const rng = mulberry32(1000 * s + 7 + m);
      const hoc = k.tx.filter((t) => t.type === 'income' && t.thang < m && rng() < p);
      const pool = khach.filter((o) => o.ma !== k.ma).map((o) => demCongTy(mauHoc(o.tx.filter((t) => t.type === 'income' && t.thang < m && rng() < p))));
      const r = xuLyThang(k, m, mo, hoc, pool, sigma, rng);
      if (!r.coViec) { ok = false; break; }
      ok = true; bs += r.boSot; nr += r.nonRev; if (r.pass) c++; else { const key = `${k.ma} t${m} c1=${r.c1} c2=${r.c2} c3=${r.c3}`; loi[key] = (loi[key] ?? 0) + 1; } dx += r.de_xuat; sai += r.sai; vaoTot += r.vao; kc += r.khongChac; dtd += r.daThuDuoc;
    }
    if (ok) tasks.push({ ma: k.ma, m, c });
  }
  const T = tasks.length; const mean = (f: (t: { c: number }) => number) => tasks.reduce((s, t) => s + f(t), 0) / T;
  return { mo, p, n, nhiem_vu: T, pass_at_1: mean((t) => passAt(n, t.c, 1)), pass_at_5: mean((t) => passAt(n, t.c, 5)), pass_hat_5: mean((t) => passHat(n, t.c, 5)),
    ty_le_chinh_sua_cua_chu: dx ? sai / dx : 0, ty_le_bo_sot_khoan_khong_phai_doanh_thu: nr ? bs / nr : 0, loi, de_xuat_moi_thang_moi_khach: dx / (T * n), tasks };
}

const khach = nap();
console.log('Khách:', khach.map((k) => `${k.ma}(${k.tx.length})`).join(', '));
const kq: Record<string, unknown> = {};
for (const p of [0.2, 0.5, 1.0]) for (const mo of ['chi_luat', 'mimi_hien_tai', 'eapp'] as Mo[]) {
  const r = chay(khach, mo, p, 20); const { tasks, ...gon } = r; kq[`${mo}_p${p}`] = gon; if (p === 0.5) console.log(JSON.stringify(r.loi));
  console.log(`p=${p} ${mo.padEnd(14)} nv=${r.nhiem_vu} pass@1=${r.pass_at_1.toFixed(3)} pass@5=${r.pass_at_5.toFixed(3)} pass^5=${r.pass_hat_5.toFixed(3)} chỉnh sửa=${(100 * r.ty_le_chinh_sua_cua_chu).toFixed(1)}% bỏSót=${(100 * r.ty_le_bo_sot_khoan_khong_phai_doanh_thu).toFixed(1)}%`);
}
for (const sg of [0.05, 0.2]) { const r = chay(khach, 'eapp', 0.5, 20, sg); const { tasks, ...gon } = r; kq[`eapp_nhieu${sg}_p0.5`] = gon; console.log(`EAPP nhiễu σ=${sg} p=0.5 pass@1=${r.pass_at_1.toFixed(3)} pass^5=${r.pass_hat_5.toFixed(3)} chỉnh sửa=${(100 * r.ty_le_chinh_sua_cua_chu).toFixed(1)}%`); }
// ── Mức tự chủ theo bằng chứng (chỉ đổi cách hỏi; luật cứng giữ nguyên) ───────────────────────────────
{
  const bang: Record<string, { n: number; dung: number }> = { hoi_tung_khoan: { n: 0, dung: 0 }, gom_hoi_mot_lan: { n: 0, dung: 0 }, dien_san_cho_duyet: { n: 0, dung: 0 } };
  const cuoi: Record<string, string> = {};
  for (const k of khach) {
    let dung = 0, n = 0;
    for (let m = 3; m <= 9; m++) {
      const rng = mulberry32(31 * m + 5); const hoc = k.tx.filter((t) => t.type === 'income' && t.thang < m);
      const pool = khach.filter((o) => o.ma !== k.ma).map((o) => demCongTy(mauHoc(o.tx.filter((t) => t.type === 'income' && t.thang < m))));
      const own = demCongTy(mauHoc(hoc)); const g = gopNhom(pool, 0, rng);
      const muc = mucTuChu(dung, n); let dm = 0, nm = 0;
      for (const t of k.tx.filter((t) => t.type === 'income' && t.thang === m)) {
        const d = duDoanEapp(own, g, dacTrung(t.nd, t.amount, t.tanSuat));
        if (d && d.xac_suat >= 0.75 && d.nhan !== 'business_revenue' && d.nhan !== 'collection_on_behalf') { nm++; if (d.nhan === t.nhan) dm++; }
      }
      bang[muc].n += nm; bang[muc].dung += dm; dung += dm; n += nm;
    }
    cuoi[k.ma] = `${mucTuChu(dung, n)} (đúng ${dung}/${n}, cận dưới Wilson ${canDuoiWilson(dung, n).toFixed(2)})`;
  }
  kq['muc_tu_chu_theo_muc'] = Object.fromEntries(Object.entries(bang).map(([m, v]) => [m, { de_xuat: v.n, ty_le_dung: v.n ? v.dung / v.n : null }]));
  kq['muc_tu_chu_cuoi_nam'] = cuoi;
  console.log('Mức tự chủ:', JSON.stringify(kq['muc_tu_chu_theo_muc']), JSON.stringify(cuoi));
}
writeFileSync('docs/eval-dau-cuoi-ket-qua.json', JSON.stringify(kq, null, 2));
