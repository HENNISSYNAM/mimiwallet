/**
 * Nguồn dữ liệu của bộ thực thi tài liệu (tách khỏi `thuc-thi.ts` để test chạy workflow thật bằng nguồn giả lập, không cần CSDL).
 * Bản mặc định đọc đúng các nguồn sẵn có của MIMI: Văn phòng (`docDanhMucKhach`), sao kê / hoá đơn (`cong-cu-that.ts`), quét bất thường.
 */
import { docDanhMucKhach, type KhachVanPhong } from '../van-phong/danh-muc.ts';
import type { DeXuat } from '../van-phong/hang-duyet.ts';
import { quetCongTy } from '../bat-thuong/doc-db.ts';
import type { CanhBao } from '../bat-thuong/phat-hien.ts';
import { congTyLaDemo } from '../minh-hoa.ts';
import { docGiaoDich, docHoaDon, homNayVN, type HoaDonBan } from '../quy-trinh/cong-cu-that.ts';
import { TEN_PHAN_LOAI } from '../doanh-thu/phan-loai.ts';
import { docDuLieuToKhai } from './du-lieu-to-khai.ts';
import type { DuLieuToKhai } from './dung.ts';

// deno-lint-ignore no-explicit-any
type Db = any;
// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;

export interface NguonDuLieu {
  laDemo(): Promise<boolean>;
  tenCongTy(): Promise<string>;
  homNay(): string;
  giaoDich(tu: string): Promise<Row[]>;
  /** transaction_id → tên nhóm phân loại đã được người quyết (đọc `revenue_classifications`). */
  phanLoaiDaQuyet(ids: string[]): Promise<Map<string, string>>;
  hoaDon(): Promise<HoaDonBan[]>;
  danhMuc(): Promise<{ k: KhachVanPhong | null; hang: DeXuat[] }>;
  quetBatThuong(): Promise<{ canh_bao: CanhBao[]; lich_su_du: boolean; so_khoan_da_xet: number }>;
  toKhai(): Promise<DuLieuToKhai>;
}

export function nguonMacDinh(db: Db, userId: string, companyId: string): NguonDuLieu {
  const nho = <T>(f: () => Promise<T>) => { let p: Promise<T> | null = null; return () => (p ??= f()); };
  const laDemo = nho(() => congTyLaDemo(db, companyId));
  const danhMuc = nho(async () => {
    const dm = await docDanhMucKhach(db, userId, { kichThuoc: 50 });
    return { k: dm.khach.find((x) => x.id === companyId) ?? null, hang: dm.hang_duyet.filter((d) => d.company_id === companyId) };
  });
  return {
    laDemo,
    async tenCongTy() { const { data } = await db.from('companies').select('name').eq('id', companyId).maybeSingle(); return String(data?.name ?? (await danhMuc()).k?.ten ?? 'Công ty'); },
    homNay: homNayVN,
    giaoDich: (tu) => docGiaoDich(db, companyId, tu),
    async phanLoaiDaQuyet(ids) {
      const m = new Map<string, string>();
      for (let i = 0; i < ids.length; i += 200) {
        const { data, error } = await db.from('revenue_classifications').select('transaction_id, confirmed_type').eq('company_id', companyId).in('transaction_id', ids.slice(i, i + 200));
        if (error) return m;
        for (const r of (data ?? []) as Row[]) if (r.confirmed_type) m.set(String(r.transaction_id), (TEN_PHAN_LOAI as Record<string, string>)[String(r.confirmed_type)] ?? String(r.confirmed_type));
      }
      return m;
    },
    hoaDon: () => docHoaDon(db, companyId),
    danhMuc,
    async quetBatThuong() { return await quetCongTy(db, companyId, homNayVN(), 30, await laDemo()); },
    async toKhai() {
      const { k } = await danhMuc();
      const m = k?.thue?.moc_ke_tiep;
      return await docDuLieuToKhai(db, companyId, homNayVN(), await laDemo(), m && m.han && m.con_lai != null ? { ten: m.ten, han: m.han, con_lai: m.con_lai } : null);
    },
  };
}
