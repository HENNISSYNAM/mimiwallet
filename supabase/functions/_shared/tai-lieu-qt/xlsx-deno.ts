/**
 * SheetJS cho Deno (edge function). TÁCH RIÊNG vì vitest / tsc không nạp được URL — chỉ `agentic-space/index.ts` import tệp này (nạp lười).
 * Dùng esm.sh `xlsx@0.18.5` (bản 0.20.3 ở cdn.sheetjs.com bị bộ đóng gói deploy của Supabase chặn). Chỉ GHI và đọc lại tệp do chính hàm tạo; API dùng (aoa_to_sheet, write, read) giống nhau giữa hai bản.
 */
// @ts-ignore: module URL của Deno
import * as XLSX from "https://esm.sh/xlsx@0.18.5";

export const xlsx = XLSX;
