/**
 * Đọc dữ liệu thật để soạn TỜ KHAI BẢN NHÁP cho workflow — cùng đường với `to-khai/index.ts` (`phanTich`): hồ sơ thuế, doanh thu từng quý,
 * suy luận hệ luật, `soanToKhai` theo mẫu 01/CNKD / 01/TKN-CNKD (Thông tư 50/2026). KHÁC: không tra MST bên ngoài, không trừ lượt xuất,
 * không lưu `to_khai_nhap`, không nộp gì — chỉ đọc và soạn.
 */
import { docDoanhThuQuy, docHoSo, dungSuKien } from '../luat/doc-su-kien.ts';
import { suyLuan } from '../luat/he-luat.ts';
import { kyGoiY, soanToKhai } from '../luat/to-khai.ts';
import { chuanHoaTrangThai } from '../doanh-nghiep/trang-thai.ts';
import { huongDanCoQuan } from '../co-quan/danh-ba.ts';
import type { DuLieuToKhai, ToKhaiIn } from './dung.ts';

// deno-lint-ignore no-explicit-any
type Db = any;

export async function docDuLieuToKhai(db: Db, companyId: string, homNay: string, laDemo: boolean, moc: DuLieuToKhai['moc_ke_tiep']): Promise<DuLieuToKhai> {
  const nam = Number(homNay.slice(0, 4));
  const [{ cong_ty, ho_so }, doanhThu] = await Promise.all([docHoSo(db, companyId), docDoanhThuQuy(db, companyId, nam, laDemo)]);
  const dung = dungSuKien({ nam, homNay, congTy: cong_ty, hoSo: ho_so, doanhThu, tuNhap: null });
  const sl = suyLuan(dung.su_kien);
  const ky = kyGoiY(dung.su_kien, sl);
  const tt = chuanHoaTrangThai(cong_ty.theo_mst?.trang_thai);
  const soan = soanToKhai(dung.su_kien, sl, { ten: cong_ty.ten, mst: cong_ty.mst }, ky, { trangThai: tt.trang_thai });
  const loai = (dung.su_kien.loai ?? 'ho_kinh_doanh') as 'ho_kinh_doanh' | 'doanh_nghiep';
  return {
    nam, ky_chu: soan.ok ? soan.to_khai.ky_chu : null, loai_nguoi_nop: loai,
    cong_ty: { ten: cong_ty.ten ?? null, mst: cong_ty.mst ?? null },
    to_khai: soan.ok ? (soan.to_khai as unknown as ToKhaiIn) : null,
    ly_do_khong_soan: soan.ok ? null : soan.ly_do,
    doanh_thu: {
      nguon: dung.nguon ?? null, quy: dung.su_kien.doanhThuQuy ?? null, hoa_don: doanhThu.hoa_don, ngan_hang: doanhThu.ngan_hang,
      so_hoa_don: doanhThu.so_hoa_don, co_ket_noi_ngan_hang: doanhThu.co_ket_noi_ngan_hang, can_xem_lai: doanhThu.can_xem_lai,
      da_giai_trinh: doanhThu.da_giai_trinh ?? null,
    },
    canh_bao: dung.canh_bao,
    huong_dan: huongDanCoQuan('nop_to_khai', loai),
    moc_ke_tiep: moc,
  };
}
