/**
 * Đóng gói `TaiLieuDung` thành byte của tệp. SheetJS được TIÊM vào (`XlsxLib`): Deno dùng `npm:xlsx`, vitest dùng gói `xlsx` của dự án,
 * nên module này không import thư viện nào và chạy được ở cả hai. Thuần (không CSDL, không mạng).
 */
import { tenTep } from './bang.ts';
import type { O, Sheet, TaiLieuDung } from './kieu.ts';

// deno-lint-ignore no-explicit-any
export type XlsxLib = any;

const MIME: Record<string, string> = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', csv: 'text/csv; charset=utf-8',
  html: 'text/html; charset=utf-8', txt: 'text/plain; charset=utf-8',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', pdf: 'application/pdf',
};
export const mimeCua = (loai: string) => MIME[loai] ?? 'application/octet-stream';

/** Tên sheet Excel: ≤ 31 ký tự, không có \ / ? * [ ] :, không trùng. */
export function tenSheetAnToan(ten: string, da: Set<string>): string {
  const goc = ten.replace(/[\\/?*[\]:]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 31) || 'Sheet';
  let k = goc, i = 2;
  while (da.has(k.toLowerCase())) { const hau = ` ${i++}`; k = goc.slice(0, 31 - hau.length) + hau; }
  da.add(k.toLowerCase());
  return k;
}

const cat = (o: O): O => (typeof o === 'string' && o.length > 32000 ? `${o.slice(0, 31990)}…` : o);

export function themSheet(XLSX: XlsxLib, wb: unknown, s: Sheet, da: Set<string>, tienTo = '') {
  const ws = XLSX.utils.aoa_to_sheet(s.hang.map((h) => h.map(cat)));
  if (s.rong) ws['!cols'] = s.rong.map((wch) => ({ wch }));
  XLSX.utils.book_append_sheet(wb, ws, tenSheetAnToan(`${tienTo}${s.ten}`, da));
}

export function sheetsRaXlsx(sheets: readonly Sheet[], XLSX: XlsxLib): Uint8Array {
  const wb = XLSX.utils.book_new();
  const da = new Set<string>();
  for (const s of sheets) themSheet(XLSX, wb, s, da);
  return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));
}

export interface TepByte { ten_tep: string; mime: string; byte: Uint8Array }

export function dongGoi(d: TaiLieuDung, nutId: string, XLSX: XlsxLib): TepByte {
  const mime = mimeCua(d.loai);
  const ten_tep = `${nutId}-${tenTep(d.ten)}.${d.loai}`;
  if (d.loai === 'xlsx') {
    if (!d.sheets?.length) throw new Error(`tài liệu "${d.ten}" không có sheet nào`);
    return { ten_tep, mime, byte: sheetsRaXlsx(d.sheets, XLSX) };
  }
  if (d.loai === 'html' || d.loai === 'txt' || d.loai === 'csv') {
    if (!d.van_ban) throw new Error(`tài liệu "${d.ten}" không có nội dung`);
    return { ten_tep, mime, byte: new TextEncoder().encode(d.loai === 'csv' ? `﻿${d.van_ban}` : d.van_ban) };
  }
  throw new Error(`chưa hỗ trợ dựng tệp .${d.loai}`);
}

/** Gộp các sheet của nhiều tệp xlsx đã lưu vào MỘT sổ: sheet mới (tổng quan…) đứng đầu, sheet cũ đặt tên "<tiền tố> · <tên>". */
export function gopXlsx(sheetsMoi: readonly Sheet[], cu: readonly { tien_to: string; byte: Uint8Array }[], XLSX: XlsxLib): Uint8Array {
  const wb = XLSX.utils.book_new();
  const da = new Set<string>();
  for (const s of sheetsMoi) themSheet(XLSX, wb, s, da);
  for (const t of cu) {
    const doc = XLSX.read(t.byte, { type: 'array' });
    for (const ten of doc.SheetNames as string[]) {
      XLSX.utils.book_append_sheet(wb, doc.Sheets[ten], tenSheetAnToan(`${t.tien_to.slice(0, 12)}·${ten}`, da));
    }
  }
  return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));
}
