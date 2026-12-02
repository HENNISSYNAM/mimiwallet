/**
 * SheetJS cho Deno (edge function). TÁCH RIÊNG vì vitest / tsc không nạp được URL — chỉ `agentic-space/index.ts` import tệp này (nạp lười).
 * Dùng đúng bản CDN chính thức của SheetJS (cùng 0.20.3 với gói `xlsx` ở client): bản này không có trên npm registry.
 */
// @ts-ignore: module URL của Deno
import * as XLSX from "https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs";

export const xlsx = XLSX;
