/**
 * Lưu tài liệu của workflow: tệp vào Storage (bucket RIÊNG TƯ `tai-lieu-quy-trinh`, đường dẫn <company_id>/<quy_trinh_id>/<nut_id>-<ten>.<loai>)
 * và một dòng vào bảng `tai_lieu_quy_trinh`. Chỉ máy chủ (service role) ghi; người dùng tải qua URL KÝ hết hạn sau ≤ 15 phút, sau khi máy
 * chủ kiểm họ là thành viên công ty. Lỗi lưu → ném lỗi (bước agent báo lỗi rõ ràng, không giả vờ "xong").
 */
import { dongGoi, type TepByte, type XlsxLib } from './dong-goi.ts';
import type { LoaiTep, SoLieu, TaiLieuDung, TaiLieuRef } from './kieu.ts';

// deno-lint-ignore no-explicit-any
type Db = any;
// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;

export const BUCKET = 'tai-lieu-quy-trinh';
/** URL ký sống bao lâu (giây). Luật: không quá 15 phút. */
export const URL_HET_HAN_GIAY = 600;
export const TOI_DA_BYTE = 10 * 1024 * 1024;

export interface NguCanhLuu { company_id: string; quy_trinh_id: string }

/** Giữ gọn số liệu đi vào lượt chạy (jsonb có trần): tối đa 12 chỉ số, chữ ≤ 120 ký tự. */
export function gonSoLieu(s: SoLieu): SoLieu {
  return Object.fromEntries(Object.entries(s).slice(0, 12).map(([k, v]) => [k.slice(0, 80), typeof v === 'number' ? v : String(v).slice(0, 120)]));
}

export async function luuByte(db: Db, bc: NguCanhLuu, nutId: string, meta: Pick<TaiLieuDung, 'ten' | 'loai' | 'tom_tat' | 'nguon' | 'so_lieu' | 'ban_nhap' | 'du_lieu_mau'>, tep: TepByte): Promise<TaiLieuRef> {
  if (tep.byte.length > TOI_DA_BYTE) throw new Error(`tài liệu "${meta.ten}" quá lớn (${Math.round(tep.byte.length / 1024)} KB)`);
  const duong_dan = `${bc.company_id}/${bc.quy_trinh_id}/${tep.ten_tep}`;
  const { error: e1 } = await db.storage.from(BUCKET).upload(duong_dan, tep.byte, { contentType: tep.mime, upsert: true });
  if (e1) throw new Error(`không lưu được tài liệu "${meta.ten}": ${String(e1.message ?? e1).slice(0, 120)}`);
  const so_lieu = gonSoLieu(meta.so_lieu);
  const { data, error: e2 } = await db.from('tai_lieu_quy_trinh').upsert({
    company_id: bc.company_id, quy_trinh_id: bc.quy_trinh_id, nut_id: nutId, ten: meta.ten, loai: meta.loai, duong_dan, kich_thuoc: tep.byte.length,
    tom_tat: meta.tom_tat.slice(0, 600), nguon: meta.nguon, so_lieu, ban_nhap: meta.ban_nhap, du_lieu_mau: meta.du_lieu_mau, created_at: new Date().toISOString(),
  }, { onConflict: 'quy_trinh_id,duong_dan' }).select('id').single();
  if (e2 || !data?.id) throw new Error(`không ghi được danh sách tài liệu "${meta.ten}": ${String(e2?.message ?? 'không có id').slice(0, 120)}`);
  return { id: String(data.id), nut_id: nutId, ten: meta.ten, loai: meta.loai as LoaiTep, kich_thuoc: tep.byte.length, nguon: meta.nguon, tom_tat: meta.tom_tat.slice(0, 600), ban_nhap: meta.ban_nhap, du_lieu_mau: meta.du_lieu_mau, so_lieu };
}

export const luuTaiLieu = (db: Db, bc: NguCanhLuu, nutId: string, d: TaiLieuDung, XLSX: XlsxLib) => luuByte(db, bc, nutId, d, dongGoi(d, nutId, XLSX));

/** Tài liệu của một workflow (đã kiểm quyền ở nơi gọi). */
export async function dsTaiLieu(db: Db, quyTrinhId: string): Promise<Row[]> {
  const { data, error } = await db.from('tai_lieu_quy_trinh').select('id, nut_id, ten, loai, kich_thuoc, tom_tat, nguon, ban_nhap, du_lieu_mau, created_at')
    .eq('quy_trinh_id', quyTrinhId).order('created_at', { ascending: true }).limit(200);
  if (error) throw new Error(`Không đọc được danh sách tài liệu: ${error.message}`);
  return (data ?? []) as Row[];
}

/** URL tải có hạn ngắn. `row` đã được kiểm là của công ty người gọi. */
export async function urlTai(db: Db, row: { duong_dan: string; ten: string; loai: string }): Promise<{ url: string; het_han_giay: number }> {
  const ten = `${row.ten.replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80)}.${row.loai}`;
  const { data, error } = await db.storage.from(BUCKET).createSignedUrl(row.duong_dan, URL_HET_HAN_GIAY, { download: ten });
  if (error || !data?.signedUrl) throw new Error(`Không tạo được liên kết tải: ${String(error?.message ?? 'không có URL').slice(0, 100)}`);
  return { url: String(data.signedUrl), het_han_giay: URL_HET_HAN_GIAY };
}

export async function docByte(db: Db, duong_dan: string): Promise<Uint8Array> {
  const { data, error } = await db.storage.from(BUCKET).download(duong_dan);
  if (error || !data) throw new Error(`không đọc lại được tệp: ${String(error?.message ?? 'rỗng').slice(0, 100)}`);
  return new Uint8Array(await data.arrayBuffer());
}
