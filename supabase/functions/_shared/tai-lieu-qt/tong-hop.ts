/**
 * "Báo cáo tổng hợp đầu cuối" — khi cả workflow xong: một sổ xlsx gom kết quả mọi bước (tổng quan, các bước, số liệu chính, tài liệu đã tạo,
 * việc của người) VÀ chép nguyên các sheet của từng tệp xlsx đã tạo (đọc lại từ Storage) để mở một tệp là thấy đủ.
 * Chạm Storage nên tách khỏi `dung.ts` (thuần); phần dựng sheet vẫn là `dungTongHop`.
 */
import { thuTu, type DoThiHien } from '../quy-trinh/do-thi.ts';
import type { LanChay } from '../quy-trinh/chay.ts';
import { congTyLaDemo } from '../minh-hoa.ts';
import { tenTep } from './bang.ts';
import { dungTongHop, type BuocTongHop } from './dung.ts';
import { gopXlsx, mimeCua, type XlsxLib } from './dong-goi.ts';
import { docByte, luuByte } from './luu.ts';
import type { TaiLieuRef } from './kieu.ts';

// deno-lint-ignore no-explicit-any
type Db = any;
// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;

const TT: Record<string, string> = { xong: 'Xong', bo_qua: 'Bỏ qua', can_nguoi: 'Chờ người', chan: 'Bị chặn', cho: 'Chưa tới lượt', tu_choi: 'Cần sửa' };

export async function taoBaoCaoTongHop(db: Db, r: Row, l: LanChay, hien: DoThiHien, XLSX: XlsxLib): Promise<TaiLieuRef> {
  const thu = thuTu(hien);
  const ds: TaiLieuRef[] = thu.flatMap((id) => l.buoc[id]?.tai_lieu ?? []);
  const nutTheoId = new Map(hien.nut.map((n) => [n.id, n]));
  const buoc: BuocTongHop[] = thu.map((id) => nutTheoId.get(id)!).filter((n) => n && n.loai !== 'kich_hoat').map((n) => {
    const b = l.buoc[n.id];
    return { ten: n.ten, ai_lam: n.lam === 'agent' ? 'Mèo agent' : 'Người', trang_thai: TT[b?.tt ?? 'cho'] ?? String(b?.tt), ket_qua: b?.ket_qua ?? '', nguoi: b?.nguoi ? 'đã ghi nhận' : undefined };
  });
  const vienNguoi = hien.nut.filter((n) => n.lam === 'nguoi' && n.loai !== 'kich_hoat')
    .map((n) => `${n.ten}${n.vai_tro ? ` (${n.vai_tro})` : ''} — ${n.mo_ta}. Người tự làm; MIMI không làm thay.`);
  const [laDemo, ct] = await Promise.all([congTyLaDemo(db, String(r.company_id)), db.from('companies').select('name').eq('id', r.company_id).maybeSingle()]);
  const homNay = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
  const d = dungTongHop({ tieu_de: String(r.tieu_de), buoc, tai_lieu: ds, viec_nguoi: vienNguoi }, { la_demo: laDemo || ds.some((x) => x.du_lieu_mau), hom_nay: homNay, cong_ty: String(ct?.data?.name ?? 'Công ty') });
  // Chép sheet của từng tệp xlsx đã lưu (đọc lại thật từ Storage; không đọc được tệp nào thì báo lỗi, không bỏ im lặng).
  const cu: { tien_to: string; byte: Uint8Array }[] = [];
  for (const x of ds.filter((t) => t.loai === 'xlsx')) {
    const { data, error } = await db.from('tai_lieu_quy_trinh').select('duong_dan').eq('id', x.id).maybeSingle();
    if (error || !data?.duong_dan) throw new Error(`không tìm thấy tệp "${x.ten}" để gộp`);
    cu.push({ tien_to: tenTep(x.ten).slice(0, 12), byte: await docByte(db, String(data.duong_dan)) });
  }
  const byte = gopXlsx(d.sheets ?? [], cu, XLSX);
  return await luuByte(db, { company_id: String(r.company_id), quy_trinh_id: String(r.id) }, 'tong_hop', d,
    { ten_tep: `tong_hop-${tenTep(d.ten)}.xlsx`, mime: mimeCua('xlsx'), byte });
}
