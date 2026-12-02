/**
 * CHAT TỰ DO VỚI MÈO (02/12/2026) — người nhắn bình thường như với đồng nghiệp, không bị hiểu cứng là lệnh sửa workflow.
 *
 * Mỗi tin được PHÂN LOẠI Ý ĐỊNH bằng luật (không cần mô hình, không tốn xu):
 *   hoi          hỏi / trò chuyện: đang tới đâu, ai đang chờ, tài liệu nào đã có, "xong được cái gì", giải thích bước, số lấy từ đâu…
 *   sua          yêu cầu SỬA workflow — chỉ khi chắc (động từ sửa ở đầu câu + nói về bước / duyệt…)
 *   ap_dung_sua  "áp dụng các sửa đã ghi"
 *   lenh_chay    chạy lại / thử lại
 *   lenh_duyet   "duyệt đi" — mèo KHÔNG duyệt thay, chỉ chỉ đúng nút
 *   nguy_hiem    chuyển tiền / nộp / gửi ra ngoài / xoá bằng lời — luôn qua bước NGƯỜI, mèo không làm qua chat
 *   bi_mat       hỏi số tài khoản / khoá / mật khẩu / mã OTP — không trả
 *   xa_giao      chào hỏi, cảm ơn
 * Mặc định (không chắc) là `hoi`: KHÔNG BAO GIỜ trả "chưa rõ nên giữ nguyên workflow" cho tin không phải lệnh sửa.
 *
 * Trả lời bằng DỮ LIỆU THẬT của lần chạy (trạng thái bước, kết quả, tài liệu đã lưu); thiếu thì nói chưa có. Hàm thuần, có test.
 */
import { boDau } from '../tai-lieu-qt/bang.ts';
import { laMeo, MEO, TEN_MEO, VIEC_MEO, type DoThiHien, type Meo, type NutHien } from './do-thi.ts';
import { tenCongCu, type BuocChay, type LanChay } from './chay.ts';

export type Y = 'hoi' | 'sua' | 'ap_dung_sua' | 'lenh_chay' | 'lenh_duyet' | 'nguy_hiem' | 'bi_mat' | 'xa_giao';
export type ChuDe = 'tien_do' | 'cho_ai' | 'tai_lieu' | 'xong_gi' | 'buoc_chan' | 'nguon_so' | 'giai_thich' | 'meo_lam_gi' | 'chung';

const tu = (s: string) => boDau(s).replace(/[^a-z0-9?]+/g, ' ').trim();
const soTu = (s: string) => (s ? s.split(' ').length : 0);

const RE_BI_MAT = /(so tai khoan|so tk|\bstk\b|mat khau|password|api ?key|khoa (api|bi mat|rieng)|\btoken\b|\bsecret\b|\botp\b|ma pin|ma xac thuc|the tin dung|so the)/;
const RE_SUA_DAU = /^(hay |vui long |lam on |giup (minh |em )?|nho |cho (minh |em )?|minh muon |em muon |toi muon |muon )?(them|bo|xoa|doi|sua|thay|chen|bot|gop|tach)( them)? .*\b(buoc|nguoi duyet|duyet|cfo|ke toan truong|giam doc|thong bao|nhac|gui)\b/;
const RE_SUA_BUOC = /\b(them|bo|xoa|bot|chen) (them )?(mot |1 )?buoc\b/;
const RE_SUA_NEU = /^neu .+ thi .*(duyet|buoc|them|bo)/;
const RE_NGUY_HIEM = /\b(chuyen (tien|khoan)|nop (to khai|thue|tien)|gui (email|mail|thu|tin nhan|cho khach|ra ngoai|di)|xoa (het|tat ca|du lieu|file|tai lieu|giao dich)|thanh toan (di|luon|ngay|cho))\b/;
const RE_DUYET = /^(hay |ok |vang |da |roi |thoi )?(duyet|dong y|chap thuan|approve|phe duyet|tu choi|khong duyet|can sua)\b/;
const RE_DUYET_NGAN = /\bduyet\b/;
const RE_CHAY = /^(hay |ok |giup |vui long )?(chay (lai|tiep|di|thu|quy trinh|luon)|thu lai|chot (va |& )?chay|bat dau (chay|di|lam)|lam lai|chay)\b/;
const RE_AP_DUNG = /(ap dung|thuc hien|dong y ap dung) (cac |nhung |het )?(sua|de xuat|thay doi|chinh sua)/;
const RE_XA_GIAO = /^(xin |chao |alo |hi |hey |hello |ok |oke |okay |da |vang |uh |tot |tuyet |duoc roi |cam on |thanks |thank |cac em |ban oi |em oi |meo oi |co ai |khoe khong |bye |tam biet)/;
const RE_CAU_HOI = /(\?|\b(la gi|the nao|bao gio|khi nao|may gio|bao nhieu|o dau|tai sao|vi sao|co gi|cai gi|nhung gi|duoc chua|xong chua|ai dang|ai se|ai lam|dau roi|toi dau)\b|\b(khong|chua|nhi)$)/;

export interface KetQuaY { y: Y; chu_de: ChuDe; meo: Meo | null }

/** Mèo được gọi đích danh ("Mèo Thuế …"); không có thì null. */
export function meoNhacToi(tin: string): Meo | null {
  const t = tu(tin);
  for (const m of MEO) if (t.includes(tu(TEN_MEO[m]))) return m;
  return null;
}

function chuDeCua(t: string): ChuDe {
  if (/(tai lieu|\bfile\b|\btep\b|bao cao|xuat ra|tai ve|to khai nhap|ban nhap|bang (ke|doi soat|giao dich|phan loai)|ho so nop|dinh kem|xem giup)/.test(t)) return 'tai_lieu';
  if (/(xong (duoc|nhung|cai|gi)|duoc (cai|nhung) gi|ket qua|thu duoc|co gi roi|lam duoc gi|tong ket)/.test(t)) return 'xong_gi';
  if (/(dang cho (ai|nguoi|toi|minh)|cho ai|ai dang cho|den luot|can (toi|minh|anh|chi) lam|toi phai lam|minh phai lam|phai lam gi|viec cua (toi|minh))/.test(t)) return 'cho_ai';
  if (/(ket|chan|loi|khong chay|bi gi|tai sao|vi sao|thieu (gi|du lieu)|can ket noi)/.test(t) && /(buoc|chay|ket|chan|loi|khong)/.test(t)) return 'buoc_chan';
  if (/(so (nay|do|lieu)|lay (tu|o) dau|nguon|can cu|tinh (the nao|ra)|dua (vao|tren))/.test(t)) return 'nguon_so';
  if (/(tien do|toi dau|dang chay|xong chua|tinh hinh|status|den dau roi|dang lam)/.test(t)) return 'tien_do';
  if (/(lam gi|phu trach|lo (viec|phan))/.test(t) && /meo/.test(t)) return 'meo_lam_gi';
  if (/(buoc|giai thich|la gi|de lam gi)/.test(t)) return 'giai_thich';
  return 'chung';
}

/** Phân loại ý định. Chắc chắn mới trả sua / lệnh; còn lại là hỏi hoặc xã giao. */
export function phanLoaiY(tin: string): KetQuaY {
  const t = tu(tin);
  const meo = meoNhacToi(tin);
  const mk = (y: Y, chu_de: ChuDe = 'chung'): KetQuaY => ({ y, chu_de, meo });
  if (!t) return mk('xa_giao');
  const nhieuTu = soTu(t) > 14;
  const hoiLich = /\?|\b(khong|chua|nhi)$/.test(t);
  const laSua = !/^bo qua\b/.test(t) && !hoiLich && (RE_SUA_DAU.test(t) || RE_SUA_NEU.test(t) || (RE_SUA_BUOC.test(t) && !RE_CAU_HOI.test(t)));
  if (RE_AP_DUNG.test(t)) return mk('ap_dung_sua');
  if (laSua) return mk('sua');
  if (RE_BI_MAT.test(t)) return mk('bi_mat');
  const cauHoi = RE_CAU_HOI.test(t);
  if (!cauHoi && RE_NGUY_HIEM.test(t)) return mk('nguy_hiem');
  if (!cauHoi && soTu(t) <= 8 && (RE_DUYET.test(t) || RE_DUYET_NGAN.test(t))) return mk('lenh_duyet');
  if (!cauHoi && soTu(t) <= 9 && RE_CHAY.test(t)) return mk('lenh_chay');
  if (!nhieuTu && !cauHoi && soTu(t) <= 8 && RE_XA_GIAO.test(`${t} `)) return mk('xa_giao');
  return mk('hoi', chuDeCua(t));
}

// ── Trả lời từ dữ liệu thật ─────────────────────────────────────────────────

export interface TaiLieuTom { id: string; nut_id: string; ten: string; loai: string; kich_thuoc: number; nguon: string; tom_tat: string; ban_nhap: boolean; du_lieu_mau: boolean }
export interface BoiCanhChat {
  tieu_de: string;
  trang_thai: 'nhap' | 'dang_chay' | 'xong' | 'dung';
  hien: DoThiHien;
  lan: LanChay | null;
  tai_lieu: readonly TaiLieuTom[];
  sua_cho: readonly string[];
  la_demo: boolean;
}
export interface TraLoi { meo: Meo; noi: string; tai_lieu?: TaiLieuTom[] }

const TEN_TT: Record<string, string> = { cho: 'chưa tới lượt', can_nguoi: 'đang chờ người', chan: 'đang kẹt', xong: 'xong', tu_choi: 'cần sửa', bo_qua: 'bỏ qua' };
const NGUON_SO: Record<string, string> = {
  doc_sao_ke: 'sao kê ngân hàng đã liên kết (giao dịch 30 ngày gần nhất)', hoa_don: 'hoá đơn bán ra chưa thu trong MIMI', doi_soat_sao_ke: 'tiền vào trong sao kê 90 ngày và hoá đơn chưa thu',
  quet_bat_thuong: 'giao dịch 30 ngày, so với lịch sử chi 180 ngày', tim_tra_trung: 'khoản chi 60 ngày gần nhất', phan_loai_tien_vao: 'khoản tiền vào chưa ai quyết ở hàng duyệt của Văn phòng',
  kiem_to_khai: 'doanh thu từng quý (hoá đơn / sao kê), hồ sơ thuế của công ty và hệ luật theo Thông tư 50/2026', soan_van_ban: 'bảng số liệu của các bước trước', tong_hop: 'kết quả mọi bước và danh sách tài liệu của quy trình',
};
const kb = (n: number) => (n >= 1024 * 1024 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const lietKe = (ds: string[], toiDa = 6) => (ds.length <= toiDa ? ds.join('; ') : `${ds.slice(0, toiDa).join('; ')}; và ${ds.length - toiDa} việc nữa`);
const buocCua = (bc: BoiCanhChat, id: string): BuocChay | undefined => (bc.trang_thai === 'nhap' ? undefined : bc.lan?.buoc[id]);
const viec = (bc: BoiCanhChat): NutHien[] => bc.hien.nut.filter((n) => n.loai !== 'kich_hoat');
const tenTL = (d: TaiLieuTom) => `${d.ten} (.${d.loai}, ${kb(d.kich_thuoc)}${d.du_lieu_mau ? ', dữ liệu mẫu' : ', bản nháp'})`;
const meoCuaNut = (n: NutHien): Meo => (n.meo && laMeo(n.meo) ? n.meo : 'thu_ky');

/** Bước được nhắc tới trong câu (khớp từ trong tên bước); không chắc thì null. */
export function buocNhacToi(tin: string, bc: BoiCanhChat): NutHien | null {
  const BO = new Set(['buoc', 'lam', 'gi', 'la', 'the', 'nao', 'cho', 'minh', 'anh', 'chi', 'meo', 'sao', 'nay', 'kia', 'de', 'cua', 'va', 'co', 'khong', 'giai', 'thich', 'xem', 'duoc', 'roi', 'chua', 'em', 'toi', 'ai']);
  const tok = tu(tin).split(' ').filter((x) => x.length >= 3 && !BO.has(x));
  let tot: NutHien | null = null, diem = 0;
  for (const n of viec(bc)) {
    const ten = new Set(tu(`${n.ten} ${n.cong_cu ?? ''}`).split(' '));
    const d = tok.filter((x) => ten.has(x)).length;
    if (d > diem) { diem = d; tot = n; }
  }
  return diem >= 1 ? tot : null;
}

function tienDo(bc: BoiCanhChat): string {
  const v = viec(bc);
  if (bc.trang_thai === 'nhap') return `Quy trình "${bc.tieu_de}" chưa chạy ạ — có ${v.length} bước, anh/chị bấm "Chốt & chạy" là cả nhóm bắt đầu.`;
  const dem = (tt: string) => v.filter((n) => buocCua(bc, n.id)?.tt === tt);
  const xong = dem('xong').length + dem('bo_qua').length;
  const doi = dem('can_nguoi'), ket = dem('chan'), cho = dem('cho');
  const tl = bc.tai_lieu.length;
  if (bc.trang_thai === 'xong') return `Xong cả quy trình rồi ạ: ${xong}/${v.length} bước${tl ? `, đã tạo ${tl} tài liệu` : ''}.`;
  if (bc.trang_thai === 'dung') return `Quy trình đã dừng vì có bước bị từ chối (${xong}/${v.length} bước đã xong). Anh/chị bấm "Chạy lại" khi muốn làm lại.`;
  const phan = [`Mình đang ở ${xong}/${v.length} bước`];
  if (doi.length) phan.push(`đang chờ anh/chị ở: ${lietKe(doi.map((n) => `"${n.ten}"`))}`);
  if (ket.length) phan.push(`kẹt: ${lietKe(ket.map((n) => `"${n.ten}"`))}`);
  if (cho.length && !doi.length && !ket.length) phan.push(`còn ${cho.length} bước chưa tới lượt`);
  return `${phan.join('; ')}.${tl ? ` Đã có ${tl} tài liệu.` : ''}`;
}

function choAi(bc: BoiCanhChat): string {
  const v = viec(bc);
  const doi = v.filter((n) => buocCua(bc, n.id)?.tt === 'can_nguoi');
  const ket = v.filter((n) => buocCua(bc, n.id)?.tt === 'chan');
  if (bc.trang_thai === 'nhap') return 'Quy trình chưa chạy nên chưa ai phải làm gì ạ. Anh/chị bấm "Chốt & chạy" trước nhé.';
  const dong: string[] = [];
  for (const n of doi) dong.push(`Anh/chị${n.vai_tro ? ` (${n.vai_tro})` : ''} ở bước "${n.ten}": ${n.loai === 'duyet' ? 'bấm "Duyệt" hoặc "Cần sửa" ở thẻ trên ô nhắn' : 'làm xong rồi bấm "Đánh dấu xong"'}.`);
  for (const n of ket) dong.push(`Bước "${n.ten}" đang kẹt — ${buocCua(bc, n.id)?.ket_qua ?? 'chưa rõ lý do'}`);
  if (!dong.length) return bc.trang_thai === 'xong' ? 'Không còn ai phải làm gì ạ, quy trình xong rồi.' : 'Hiện chưa ai phải làm gì ạ — bọn em đang chạy các bước tiếp.';
  return dong.join('\n');
}

function taiLieu(bc: BoiCanhChat): { noi: string; tai_lieu?: TaiLieuTom[] } {
  if (!bc.tai_lieu.length) {
    const sap = viec(bc).filter((n) => n.lam === 'agent' && buocCua(bc, n.id)?.tt !== 'xong').map((n) => `"${n.ten}"`);
    return { noi: bc.trang_thai === 'nhap' ? 'Chưa có tài liệu nào ạ vì quy trình chưa chạy. Chạy xong mỗi bước agent sẽ có tệp để tải.' : `Chưa có tài liệu nào ạ${sap.length ? ` — các bước ${lietKe(sap, 4)} chưa làm xong` : ''}.` };
  }
  return { noi: `Đã có ${bc.tai_lieu.length} tài liệu (đều là bản nháp${bc.la_demo ? ', dữ liệu mẫu' : ''}), anh/chị bấm "Tải xuống" ở dưới:\n${bc.tai_lieu.slice(0, 12).map((d) => `• ${tenTL(d)}`).join('\n')}`, tai_lieu: [...bc.tai_lieu].slice(0, 12) };
}

function xongGi(bc: BoiCanhChat): { noi: string; tai_lieu?: TaiLieuTom[] } {
  const v = viec(bc);
  const xong = v.filter((n) => buocCua(bc, n.id)?.tt === 'xong');
  const dong: string[] = [];
  if (!xong.length) dong.push(bc.trang_thai === 'nhap' ? 'Chưa chạy nên chưa có gì xong ạ.' : 'Chưa có bước nào xong ạ.');
  else dong.push(`Đã xong ${xong.length}/${v.length} bước:\n${xong.slice(0, 8).map((n) => `• ${n.ten}${buocCua(bc, n.id)?.ket_qua ? ` — ${buocCua(bc, n.id)!.ket_qua!.slice(0, 140)}` : ''}`).join('\n')}`);
  if (bc.tai_lieu.length) dong.push(`Tài liệu đã tạo (${bc.tai_lieu.length}):\n${bc.tai_lieu.slice(0, 12).map((d) => `• ${tenTL(d)}`).join('\n')}`);
  const doi = v.filter((n) => ['can_nguoi', 'chan'].includes(buocCua(bc, n.id)?.tt ?? ''));
  if (doi.length) dong.push(`Còn lại: ${lietKe(doi.map((n) => `"${n.ten}" (${TEN_TT[buocCua(bc, n.id)!.tt]})`))}.`);
  dong.push('Mọi thứ là bản nháp / đề xuất — nộp, gửi, chuyển tiền vẫn là việc của anh/chị.');
  return { noi: dong.join('\n'), tai_lieu: bc.tai_lieu.length ? [...bc.tai_lieu].slice(0, 12) : undefined };
}

function buocChan(bc: BoiCanhChat): string {
  const ket = viec(bc).filter((n) => buocCua(bc, n.id)?.tt === 'chan');
  if (!ket.length) return 'Hiện không có bước nào bị kẹt ạ.';
  return ket.map((n) => `• "${n.ten}": ${buocCua(bc, n.id)?.ket_qua ?? 'chưa rõ lý do'}${n.cong_cu ? ` (công cụ: ${tenCongCu(n.cong_cu)})` : ''}`).join('\n');
}

function nguonSo(bc: BoiCanhChat): string {
  if (!bc.tai_lieu.length) return 'Chưa có tài liệu nào nên chưa có số để nói nguồn ạ. Chạy xong, em ghi rõ từng tệp lấy số từ đâu.';
  const nguon = [...new Set(bc.tai_lieu.map((d) => d.nguon))];
  return `Số trong tài liệu lấy thẳng từ dữ liệu của công ty trong MIMI, không ước đoán:\n${nguon.map((g) => `• ${bc.tai_lieu.filter((d) => d.nguon === g).map((d) => d.ten).slice(0, 2).join(', ')}: ${NGUON_SO[g] ?? g}`).join('\n')}${bc.la_demo ? '\nCông ty này là công ty minh hoạ nên đây là dữ liệu mẫu.' : ''}`;
}

function giaiThich(tin: string, bc: BoiCanhChat): { meo: Meo | null; noi: string } {
  const n = buocNhacToi(tin, bc);
  if (!n) {
    const v = viec(bc);
    return { meo: null, noi: `Quy trình "${bc.tieu_de}" có ${v.length} bước:\n${v.map((x, i) => `${i + 1}. ${x.ten} — ${x.lam === 'agent' ? TEN_MEO[meoCuaNut(x)] : x.vai_tro ?? 'người'}`).join('\n')}\nAnh/chị hỏi tên bước nào em giải thích kỹ bước đó.` };
  }
  const b = buocCua(bc, n.id);
  return {
    meo: n.lam === 'agent' ? meoCuaNut(n) : null,
    noi: `Bước "${n.ten}": ${n.mo_ta}. ${n.lam === 'agent' ? `Do ${TEN_MEO[meoCuaNut(n)]} làm${n.cong_cu ? `, dùng ${tenCongCu(n.cong_cu)}` : ''}.` : `Do người làm${n.vai_tro ? ` (${n.vai_tro})` : ''} — MIMI không làm thay.`} Hiện ${TEN_TT[b?.tt ?? 'cho']}${b?.ket_qua ? `: ${b.ket_qua.slice(0, 200)}` : ''}.`,
  };
}

function meoLamGi(m: Meo, bc: BoiCanhChat): string {
  const cua = viec(bc).filter((n) => n.lam === 'agent' && meoCuaNut(n) === m);
  if (!cua.length) return `${TEN_MEO[m]} lo phần "${VIEC_MEO[m].toLowerCase()}", nhưng quy trình này chưa có bước nào giao cho em ạ.`;
  return `${TEN_MEO[m]} (${VIEC_MEO[m].toLowerCase()}) đang lo ${cua.length} bước:\n${cua.map((n) => `• ${n.ten} — ${TEN_TT[buocCua(bc, n.id)?.tt ?? 'cho']}`).join('\n')}`;
}

/** Trả lời cho các ý định không đổi trạng thái (hỏi / xã giao / từ chối an toàn). `sua`, `ap_dung_sua`, `lenh_chay` do nơi gọi xử lý vì phải làm việc thật. */
export function traLoi(k: KetQuaY, tin: string, bc: BoiCanhChat): TraLoi {
  const m = k.meo;
  const noiThuKy = (noi: string, tl?: TaiLieuTom[]): TraLoi => ({ meo: m ?? 'thu_ky', noi, ...(tl ? { tai_lieu: tl } : {}) });
  switch (k.y) {
    case 'bi_mat':
      return { meo: m ?? 'bao_ve', noi: 'Số tài khoản nguồn, khoá, mật khẩu hay mã OTP thì em không đưa qua chat ạ. Anh/chị xem ở màn Ngân hàng / Cài đặt, nơi anh/chị đã có quyền. Trong các tài liệu em tạo, số tài khoản đối tác cũng chỉ còn 4 số cuối.' };
    case 'lenh_duyet': {
      const doi = viec(bc).filter((n) => n.loai === 'duyet' && buocCua(bc, n.id)?.tt === 'can_nguoi');
      return { meo: m ?? 'thu_ky', noi: doi.length ? `Duyệt là quyền của người nên em không duyệt thay được ạ. Anh/chị bấm nút "Duyệt" (hoặc "Cần sửa") ở thẻ "Đến lượt bạn: ${doi[0].ten}" ngay trên ô nhắn.` : 'Hiện chưa có bước nào chờ duyệt ạ. Khi tới lượt, thẻ "Đến lượt bạn" sẽ hiện ngay trên ô nhắn; em không duyệt thay được.' };
    }
    case 'nguy_hiem': {
      const nguoi = viec(bc).filter((n) => n.lam === 'nguoi' && ['chuyen_tien', 'nop', 'gui_ra_ngoai', 'xoa'].includes(n.tac_dong));
      return { meo: m ?? 'thu_ky', noi: `Chuyển tiền, nộp tờ khai, gửi ra ngoài hay xoá dữ liệu là việc của người, em không làm qua chat ạ.${nguoi.length ? ` Trong quy trình này đó là bước "${nguoi[0].ten}" — em đã chuẩn bị tài liệu hỗ trợ ở các bước trước, anh/chị tự làm bước đó.` : ' Nếu cần, anh/chị dựng thêm một bước người làm cho việc đó.'}` };
    }
    case 'xa_giao': {
      const t = tu(tin);
      if (/^cam on|thanks|thank/.test(t)) return noiThuKy('Dạ không có gì ạ 🙌');
      if (/^(bye|tam biet)/.test(t)) return noiThuKy('Dạ, anh/chị cần gì cứ nhắn em nhé 👋');
      if (/^(xin |chao |alo |hi |hey |hello |ban oi|em oi|meo oi|co ai|cac em|khoe)/.test(t)) return noiThuKy(`Em chào anh/chị ạ 👋 ${tienDo(bc)}`);
      return noiThuKy('Dạ 👌');
    }
    case 'hoi':
      break;
    default:
      return noiThuKy(tienDo(bc));
  }
  switch (k.chu_de) {
    case 'tien_do': return noiThuKy(tienDo(bc));
    case 'cho_ai': return noiThuKy(choAi(bc));
    case 'tai_lieu': { const r = taiLieu(bc); return noiThuKy(r.noi, r.tai_lieu); }
    case 'xong_gi': { const r = xongGi(bc); return noiThuKy(r.noi, r.tai_lieu); }
    case 'buoc_chan': return noiThuKy(buocChan(bc));
    case 'nguon_so': return noiThuKy(nguonSo(bc));
    case 'meo_lam_gi': return m ? { meo: m, noi: meoLamGi(m, bc) } : noiThuKy(`Quy trình có các mèo: ${[...new Set(viec(bc).filter((n) => n.lam === 'agent').map((n) => TEN_MEO[meoCuaNut(n)]))].join(', ') || 'chưa có mèo nào'}. Anh/chị hỏi tên một mèo em nói kỹ phần việc của mèo đó.`);
    case 'giai_thich': { const r = giaiThich(tin, bc); return { meo: m ?? r.meo ?? 'thu_ky', noi: r.noi }; }
    default: {
      if (m) return { meo: m, noi: meoLamGi(m, bc) };
      const n = buocNhacToi(tin, bc);
      if (n) { const r = giaiThich(tin, bc); return { meo: r.meo ?? 'thu_ky', noi: r.noi }; }
      return noiThuKy(`${tienDo(bc)} Anh/chị hỏi em như: "Xong được những gì?", "Đang chờ ai?", "Cho mình xem tài liệu" — hoặc muốn sửa quy trình thì nhắn thẳng, ví dụ "thêm bước CFO duyệt".`);
    }
  }
}

/** Gợi ý nhanh dưới ô nhập. */
export const GOI_Y_NHANH = ['Xong được những gì?', 'Đang chờ ai?', 'Cho mình xem tài liệu'] as const;
