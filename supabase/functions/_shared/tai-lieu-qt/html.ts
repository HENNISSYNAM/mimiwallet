/** Trang HTML in được (mở bằng trình duyệt, Ctrl+P → PDF). Tiếng Việt có dấu: UTF-8, không phụ thuộc phông ngoài. Thuần. */
import { esc, NHAN_BAN_NHAP, NHAN_MAU, ngayDMY } from './bang.ts';
import type { BoiCanhTep, O } from './kieu.ts';

const CSS = `body{font-family:"Segoe UI",Arial,sans-serif;max-width:900px;margin:24px auto;padding:0 16px;color:#111;line-height:1.5}
h1{font-size:20px;margin:0 0 4px}h2{font-size:15px;margin:22px 0 6px;border-bottom:1px solid #ccc;padding-bottom:3px}
table{border-collapse:collapse;width:100%;font-size:12.5px;margin:6px 0}th,td{border:1px solid #bbb;padding:4px 6px;text-align:left;vertical-align:top}
th{background:#f1f1f1}td.so{text-align:right;white-space:nowrap}.nhan{background:#fff4d6;border:1px solid #e0b84a;padding:6px 10px;font-size:12.5px;margin:8px 0}
.mau{background:#e8f0ff;border-color:#7a9be0}.nho{color:#555;font-size:12px}@media print{.nhan{break-inside:avoid}}`;

export const bangHtml = (dau: string[], hang: O[][]): string =>
  `<table><thead><tr>${dau.map((d) => `<th>${esc(d)}</th>`).join('')}</tr></thead><tbody>${
    hang.map((h) => `<tr>${h.map((o) => `<td${typeof o === 'number' ? ' class="so"' : ''}>${typeof o === 'number' ? esc(o.toLocaleString('vi-VN')) : esc(o)}</td>`).join('')}</tr>`).join('')
  }</tbody></table>`;

export const doanHtml = (s: string) => `<p>${esc(s).replace(/\n/g, '<br>')}</p>`;

export function trangIn(tieu: string, b: BoiCanhTep, than: string, phu?: string): string {
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(tieu)}</title><style>${CSS}</style></head><body>
<h1>${esc(tieu)}</h1>
<div class="nhan">${esc(NHAN_BAN_NHAP)}</div>${b.la_demo ? `<div class="nhan mau">${esc(NHAN_MAU)}</div>` : ''}
<p class="nho">Công ty: ${esc(b.cong_ty)} · Lập ngày ${esc(ngayDMY(b.hom_nay))}${phu ? ` · ${esc(phu)}` : ''}</p>
${than}
</body></html>`;
}
