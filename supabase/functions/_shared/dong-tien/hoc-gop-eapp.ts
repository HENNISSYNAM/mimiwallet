/**
 * EAPP — Evidence-Adaptive Private Pooling (THỬ NGHIỆM, chưa nối vào chạy thật).
 *
 * Cùng chính sách với hoc-phan-loai.ts: CHỈ ĐỀ XUẤT, không ghi CSDL, không tự áp dụng.
 * Khác Naive Bayes α=1: xác suất từ theo nhãn = (đếm riêng + β·π_gộp) / (tổng riêng + β), π_gộp là phân phối từ
 * của CÁC CÔNG TY KHÁC (chỉ nhận dạng tần suất chuẩn hoá, mỗi công ty đóng góp tối đa 1 đơn vị mỗi nhãn, có thể
 * thêm nhiễu Gauss). β (sức mạnh tiên nghiệm) ước lượng từ dữ liệu bằng cực đại hoá hợp lý biên của
 * Dirichlet-đa thức trên các công ty trong nhóm (Bayes kinh nghiệm), nên công ty ít dữ liệu dựa nhiều vào nhóm,
 * công ty nhiều dữ liệu dựa vào chính mình.
 */
import { dacTrung, type MauHoc } from './hoc-phan-loai.ts';

export interface BoDemCongTy { nhan: string[]; tu: Map<string, number>[]; soMau: number[]; tong: number[] }

/** Đếm từ theo nhãn cho một công ty (một chiều: tiền vào). */
export function demCongTy(mau: readonly MauHoc[]): BoDemCongTy {
  const nhan = [...new Set(mau.map((m) => m.nhan))].sort();
  const tu = nhan.map(() => new Map<string, number>()); const soMau = nhan.map(() => 0); const tong = nhan.map(() => 0);
  for (const m of mau) {
    const c = nhan.indexOf(m.nhan); soMau[c]++;
    for (const w of dacTrung(m.noi_dung, m.so_tien, m.tan_suat_doi_tac)) { tu[c].set(w, (tu[c].get(w) ?? 0) + 1); tong[c]++; }
  }
  return { nhan, tu, soMau, tong };
}

export interface NhomGop { nhan: string[]; pi: Map<string, number>[]; prior: number[]; V: number; beta: number }
const BETAS = [1, 3, 10, 30, 100, 300, 1000];

function gauss(rng: () => number) { return Math.sqrt(-2 * Math.log(rng() || 1e-12)) * Math.cos(2 * Math.PI * rng()); }

/** Gộp từ các công ty khác. sigma>0: thêm nhiễu Gauss vào tổng tần suất chuẩn hoá (minh hoạ, chưa tính ε chính thức). */
export function gopNhom(khac: readonly BoDemCongTy[], sigma = 0, rng: () => number = Math.random): NhomGop {
  const nhan = [...new Set(khac.flatMap((k) => k.nhan))].sort();
  const vocab = new Set<string>(); for (const k of khac) for (const m of k.tu) for (const w of m.keys()) vocab.add(w);
  const V = vocab.size + 1;
  const pi = nhan.map((n) => {
    const sum = new Map<string, number>();
    for (const k of khac) {
      const c = k.nhan.indexOf(n); if (c < 0 || !k.tong[c]) continue;
      for (const [w, x] of k.tu[c]) sum.set(w, (sum.get(w) ?? 0) + x / k.tong[c]);
    }
    if (sigma > 0) for (const w of vocab) sum.set(w, Math.max(0, (sum.get(w) ?? 0) + sigma * gauss(rng)));
    const z = [...sum.values()].reduce((s, x) => s + x, 0) + 1e-9 * V;
    const out = new Map<string, number>(); for (const [w, x] of sum) out.set(w, (x + 1e-9) / z);
    return out;
  });
  const soNhan = nhan.map((n) => khac.reduce((s, k) => s + (k.soMau[k.nhan.indexOf(n)] ?? 0), 0) + 1);
  const zs = soNhan.reduce((s, x) => s + x, 0);
  const g: NhomGop = { nhan, pi, prior: soNhan.map((x) => x / zs), V, beta: 30 };
  g.beta = uocBeta(khac);
  return g;
}

/** Hợp lý biên Dirichlet-đa thức (chính xác, qua lgamma): với mỗi công ty, tiên nghiệm = nhóm của các công ty còn lại (loại chính nó). */
function uocBeta(khac: readonly BoDemCongTy[]): number {
  if (khac.length < 2) return 30;
  let best = BETAS[0], bestLL = -Infinity;
  for (const b of BETAS) {
    let ll = 0;
    khac.forEach((k, i) => {
      const g = gopNhomKhongBeta(khac.filter((_, j) => j !== i));
      k.nhan.forEach((n, c) => {
        const pic = g.pi[g.nhan.indexOf(n)]; if (!pic) return;
        let l = lgamma(b) - lgamma(b + k.tong[c]);
        for (const [w, x] of k.tu[c]) { const bp = b * Math.max(pic.get(w) ?? 0, 1e-9); l += lgamma(bp + x) - lgamma(bp); }
        ll += l;
      });
    });
    if (ll > bestLL) { bestLL = ll; best = b; }
  }
  return best;
}
function lgamma(x: number): number {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = x; const t = x + 5.5 - (x + 0.5) * Math.log(x + 5.5); let ser = 1.000000000190015;
  for (const cj of c) ser += cj / ++y;
  return -t + Math.log(2.5066282746310005 * ser / x);
}
function gopNhomKhongBeta(khac: readonly BoDemCongTy[]) {
  const nhan = [...new Set(khac.flatMap((k) => k.nhan))].sort();
  const pi = nhan.map((n) => {
    const sum = new Map<string, number>();
    for (const k of khac) { const c = k.nhan.indexOf(n); if (c < 0 || !k.tong[c]) continue; for (const [w, x] of k.tu[c]) sum.set(w, (sum.get(w) ?? 0) + x / k.tong[c]); }
    const z = [...sum.values()].reduce((s, x) => s + x, 0) || 1; const out = new Map<string, number>(); for (const [w, x] of sum) out.set(w, x / z); return out;
  });
  return { nhan, pi };
}

export interface DuDoanEapp { nhan: string; xac_suat: number }

export function duDoanEapp(own: BoDemCongTy | null, g: NhomGop | null, f: readonly string[]): DuDoanEapp | null {
  const nhan = [...new Set([...(own?.nhan ?? []), ...(g?.nhan ?? [])])].sort(); if (!nhan.length) return null;
  const nOwn = own ? own.soMau.reduce((s, x) => s + x, 0) : 0;
  const log = nhan.map((n) => {
    const c = own ? own.nhan.indexOf(n) : -1; const cg = g ? g.nhan.indexOf(n) : -1;
    const soMau = c >= 0 ? own!.soMau[c] : 0; const prior = cg >= 0 ? g!.prior[cg] : 1e-3;
    let s = Math.log((soMau + 3 * prior) / (nOwn + 3));
    const tongO = c >= 0 ? own!.tong[c] : 0; const beta = g?.beta ?? 1;
    for (const w of f) {
      const x = c >= 0 ? own!.tu[c].get(w) ?? 0 : 0;
      const p = cg >= 0 ? g!.pi[cg].get(w) ?? 1 / (g!.V * 50) : 1 / (g!.V * 50);
      s += Math.log((x + beta * p) / (tongO + beta));
    }
    return s;
  });
  const max = Math.max(...log); const e = log.map((x) => Math.exp(x - max)); const z = e.reduce((s, x) => s + x, 0);
  let t = 0; for (let i = 1; i < e.length; i++) if (e[i] > e[t]) t = i;
  return { nhan: nhan[t], xac_suat: e[t] / z };
}

/** Cận dưới Wilson 95% của tỉ lệ đề xuất đúng — dùng quyết định mức tự chủ theo bằng chứng. */
export function canDuoiWilson(dung: number, n: number, z = 1.645): number {
  if (n === 0) return 0; const p = dung / n;
  return (p + z * z / (2 * n) - z * Math.sqrt((p * (1 - p) + z * z / (4 * n)) / n)) / (1 + z * z / n);
}
export type MucTuChu = 'hoi_tung_khoan' | 'gom_hoi_mot_lan' | 'dien_san_cho_duyet';
/** Mức tự chủ chỉ đổi CÁCH hỏi chủ; mọi mức vẫn cần chủ bấm xác nhận (luật cứng không đổi). */
export function mucTuChu(dung: number, n: number): MucTuChu {
  const l = canDuoiWilson(dung, n);
  return n >= 30 && l >= 0.9 ? 'dien_san_cho_duyet' : n >= 10 && l >= 0.75 ? 'gom_hoi_mot_lan' : 'hoi_tung_khoan';
}
