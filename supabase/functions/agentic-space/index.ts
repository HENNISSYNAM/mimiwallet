/**
 * Edge function `agentic-space` — AGENTIC AI SPACE (22/11/2026): người giao việc, agent nhận việc.
 *
 * Hành động (POST JSON `{ hanh_dong, ... }`, phiên đăng nhập):
 *   bang                         : bảng việc + trạng thái agent + danh sách khách người gọi làm sổ
 *   tin { id }                   : luồng tin của một việc
 *   tao { company_id, cau, han?, agent? } : giao việc bằng một câu; agent lập kế hoạch và chạy ngay
 *   tiep_tuc { id }              : chạy tiếp (sau khi người đã duyệt ở hàng duyệt)
 *   xong { id }                  : người xác nhận đã làm phần của mình (ví dụ đã nộp tờ khai)
 *   huy { id }                   : huỷ việc (và việc con đang mở)
 *
 * Luật ở `_shared/space/` (có test). Mô hình AI chỉ dùng ở Agent Phân loại để ĐỀ XUẤT loại cho khoản không có dấu hiệu
 * rõ; trừ xu theo chi phí thật; không đọc được xu / hết xu → không gọi, nói rõ trong luồng tin.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { duocGoi, qua429 } from "../_shared/an-ninh/gioi-han.ts";
import { cacCongMoHinh, chonCongMoHinh, coDo, nhaCungCapCua, type LanGoi } from "../_shared/ai/nha-cung-cap.ts";
import { chonBedrock, congBedrock, goiCoDuPhong, type CongThu } from "../_shared/ai/bedrock.ts";
import { docXuTruocLuot, truXuSauLuot } from "../_shared/xu/so-xu.ts";
import { homNayVN } from "../_shared/van-phong/danh-muc.ts";
import { congTyLaDemo } from "../_shared/minh-hoa.ts";
import { cauHoiAi, docTraLoiAi, LOI_DAN_AI } from "../_shared/space/ai-phan-loai.ts";
import type { CongCuAgent } from "../_shared/space/dong-co.ts";
import { danhDauXong, docBangViec, docTinViec, huyViec, LoiSpace, taoViecSpace, tiepTucViec } from "../_shared/space/kho.ts";
import {
  chayQuyTrinh, doiPhuongAn, dsQuyTrinh, ganEmail, ganKetNoi, LoiQuyTrinh, nhanTinNhom, suaQuyTrinh, suaTay, taiLieuUrl, taoQuyTrinh, THU_VIEN_GON, thuLaiBuocDoc, xemQuyTrinh, xuLyBuoc, type TaoThucThi,
} from "../_shared/quy-trinh/kho.ts";
import type { KetNoi } from "../_shared/quy-trinh/ket-noi.ts";
import { dsLienHe, guiMeo, tinMeo } from "../_shared/quy-trinh/chat-meo.ts";
import { taoThucThi, type HoiMoHinh } from "../_shared/quy-trinh/thuc-thi.ts";
import { luuTaiLieu } from "../_shared/tai-lieu-qt/luu.ts";
import { taoBaoCaoTongHop } from "../_shared/tai-lieu-qt/tong-hop.ts";

// SheetJS cho Deno: nạp lười (chỉ khi thật sự dựng / gộp tệp xlsx) để các hành động đọc không tốn thời gian khởi động.
const layXlsx = async () => (await import("../_shared/tai-lieu-qt/xlsx-deno.ts")).xlsx;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const loi = (ma: string, cau: string, status: number) => json({ error: cau, ma }, status);

// deno-lint-ignore no-explicit-any
type Db = any;

/**
 * Hỏi mô hình cho một công ty: Bedrock trước, cổng dự phòng sau; đọc xu trước, trừ xu theo chi phí thật sau.
 * Không có cổng nào → undefined (người gọi rơi về mẫu / làm tay). Hết xu → ném lỗi (người gọi xử lý như không có mô hình).
 */
function taoHoi(db: Db, mienPhi = false): (companyId: string) => HoiMoHinh | undefined {
  // `mienPhi = true` CHỈ cho dựng / sửa workflow (lời nhắn không có số liệu khách): thử Groq → Cerebras (nếu có khoá) trước OpenRouter.
  // Mọi lượt có số liệu thật (chat với mèo, soạn văn bản, chạy bước) dùng `mienPhi = false`: KHÔNG qua cổng miễn phí (docs/AI_MIEN_PHI.md).
  // Không cổng nào trả lời thì dựng/sửa rơi về luật và nói rõ lý do từng cổng.
  const dsAnToan = cacCongMoHinh({ openrouter: Deno.env.get("OPENROUTER_API_KEY") });
  const dsCoMienPhi = cacCongMoHinh({
    openrouter: Deno.env.get("OPENROUTER_API_KEY"), moHinhOpenRouterMienPhi: Deno.env.get("OPENROUTER_FREE_MODEL"),
    groq: Deno.env.get("GROQ_API_KEY"), moHinhGroq: Deno.env.get("GROQ_MODEL"),
    cerebras: Deno.env.get("CEREBRAS_API_KEY"), moHinhCerebras: Deno.env.get("CEREBRAS_MODEL"),
  });
  // Cổng miễn phí được dùng khi: dựng / sửa workflow (không có số liệu khách) HOẶC công ty là cửa hàng minh hoạ (dữ liệu giả lập, không phải của ai).
  const dsCongMoHinh = mienPhi ? dsCoMienPhi : dsAnToan;
  const bedrock = chonBedrock({ khoa: Deno.env.get("BEDROCK_API_KEY"), vung: Deno.env.get("BEDROCK_REGION"), mo_hinh: Deno.env.get("BEDROCK_MODEL") });
  // Stali: cổng trả phí đã dùng cho trợ lý (tro-ly, agent-dieu-phoi) — thử ngay sau Bedrock, trước các cổng còn lại.
  const stali = chonCongMoHinh({ stali: Deno.env.get("STALI_API_KEY"), moHinhStali: Deno.env.get("STALI_MODEL") });
  if (!bedrock && !stali && dsCoMienPhi.length === 0) return () => undefined;
  return (companyId) => async (heThong, nguoiDung) => {
    const xu = await docXuTruocLuot(db, companyId, homNayVN(Date.now())).catch(() => null);
    if (!xu || xu.so_du < 1) throw new Error(xu ? "hết xu tháng này" : "chưa đọc được số xu");
    const lanGoi: LanGoi[] = [];
    const ghi = (l: LanGoi) => {
      lanGoi.push(l);
      void db.from("lan_goi_mo_hinh").insert({ company_id: companyId, ...l }).then(({ error }: { error: { message: string } | null }) => {
        if (error) console.error("ghi lần gọi mô hình:", error.message);
      });
    };
    const laDemo = mienPhi ? false : await congTyLaDemo(db, companyId).catch(() => false);
    const dsDung = laDemo ? dsCoMienPhi : dsCongMoHinh;
    const dsCong: CongThu[] = [
      ...(bedrock ? [{ ten_hien_thi: `Amazon Bedrock (${bedrock.mo_hinh})`, ncc: coDo(congBedrock(bedrock), "phan_tich", ghi), mo_hinh: bedrock.mo_hinh }] : []),
      ...(stali ? [{ ten_hien_thi: `cổng ${stali.ten}`, ncc: coDo(nhaCungCapCua(stali), "phan_tich", ghi), mo_hinh: stali.mo_hinh }] : []),
      ...dsDung.map((c) => ({ ten_hien_thi: `cổng ${c.ten}`, ncc: coDo(nhaCungCapCua(c), "phan_tich", ghi), mo_hinh: c.mo_hinh })),
    ];
    try {
      const r = await goiCoDuPhong(dsCong, [{ vai: "he_thong", noi_dung: heThong }, { vai: "nguoi_dung", noi_dung: nguoiDung }], 25_000);
      return { text: r.phan_hoi.noi_dung, cong: r.cong };
    } catch (e) {
      // Nói rõ TỪNG cổng đã thử và mã lỗi (ví dụ "openrouter 429, stali 504") thay vì chỉ lỗi của cổng cuối.
      const YNGHIA: Record<string, string> = { "402": "hết tín dụng", "401": "khoá sai", "403": "khoá hết hạn / không đủ quyền", "404": "mô hình không còn", "429": "quá hạn mức", "504": "quá thời gian" };
      const chiTiet = lanGoi.filter((l) => !l.thanh_cong).map((l) => `${l.nha_cung_cap} ${l.ma_loi ?? "lỗi"}${l.ma_loi && YNGHIA[String(l.ma_loi)] ? ` (${YNGHIA[String(l.ma_loi)]})` : ""}`).join(", ");
      throw new Error(chiTiet ? `không cổng mô hình nào trả lời (${chiTiet})` : (e instanceof Error ? e.message : "mô hình không trả lời"));
    } finally {
      if (lanGoi.length) await truXuSauLuot(db, companyId, xu, lanGoi, "agentic_space_qt").catch((e) => console.error("space xu:", e instanceof Error ? e.message : e));
    }
  };
}

function taoCongCu(db: Db): (companyId: string) => CongCuAgent {
  const cong = chonCongMoHinh({
    stali: Deno.env.get("STALI_API_KEY"), moHinhStali: Deno.env.get("STALI_MODEL"),
    lovable: Deno.env.get("LOVABLE_API_KEY"),
    openrouter: Deno.env.get("OPENROUTER_API_KEY"), moHinhOpenRouter: Deno.env.get("OPENROUTER_MODEL"),
  });
  // Amazon Bedrock ưu tiên (nhà tài trợ AWS); khoá sandbox chỉ sống ≤ 12 giờ nên luôn có cổng dự phòng phía sau.
  const bedrock = chonBedrock({ khoa: Deno.env.get("BEDROCK_API_KEY"), vung: Deno.env.get("BEDROCK_REGION"), mo_hinh: Deno.env.get("BEDROCK_MODEL") });
  const coCong = !!bedrock || !!cong;
  return (companyId) => ({
    aiPhanLoai: coCong ? async (ds) => {
      const xu = await docXuTruocLuot(db, companyId, homNayVN(Date.now())).catch(() => null);
      if (!xu) return { y: [], ly_do_khong: "chưa đọc được số xu" };
      if (xu.so_du < 1) return { y: [], ly_do_khong: "hết xu tháng này" };
      const lanGoi: LanGoi[] = [];
      const ghi = (l: LanGoi) => {
        lanGoi.push(l);
        void db.from("lan_goi_mo_hinh").insert({ company_id: companyId, ...l }).then(({ error }: { error: { message: string } | null }) => {
          if (error) console.error("ghi lần gọi mô hình:", error.message);
        });
      };
      const dsCong: CongThu[] = [
        ...(bedrock ? [{ ten_hien_thi: `Amazon Bedrock (${bedrock.mo_hinh})`, ncc: coDo(congBedrock(bedrock), "phan_loai", ghi), mo_hinh: bedrock.mo_hinh }] : []),
        ...(cong ? [{ ten_hien_thi: `cổng dự phòng ${cong.ten}`, ncc: coDo(nhaCungCapCua(cong), "phan_loai", ghi), mo_hinh: cong.mo_hinh }] : []),
      ];
      try {
        const r = await goiCoDuPhong(dsCong, [{ vai: "he_thong", noi_dung: LOI_DAN_AI }, { vai: "nguoi_dung", noi_dung: cauHoiAi(ds) }], 20_000);
        return { y: docTraLoiAi(r.phan_hoi.noi_dung, new Set(ds.map((d) => d.phan_loai!.transaction_id))), cong: r.cong, loi_cong: r.loi_truoc };
      } catch (e) {
        console.error("agentic-space ai:", e instanceof Error ? e.message : e);
        return { y: [], ly_do_khong: "mô hình không phản hồi" };
      } finally {
        if (lanGoi.length) await truXuSauLuot(db, companyId, xu, lanGoi, "agentic_space").catch((e) => console.error("space xu:", e instanceof Error ? e.message : e));
      }
    } : undefined,
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return loi("PHUONG_THUC", "Chỉ nhận POST.", 405);

  try {
    const db = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
    // deno-lint-ignore no-explicit-any
    let body: Record<string, any>;
    try { body = await req.json(); } catch { return loi("THAM_SO", "Thân yêu cầu không phải JSON.", 400); }

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return loi("CHUA_DANG_NHAP", "Cần đăng nhập.", 401);
    const { data: { user }, error: authError } = await db.auth.getUser(authHeader.replace("Bearer ", ""));
    if (authError || !user) return loi("CHUA_DANG_NHAP", "Phiên đăng nhập không hợp lệ.", 401);

    const hanhDong = String(body.hanh_dong ?? "");
    const ghi = ["tao", "tiep_tuc", "xong", "huy", "qt_tao", "qt_sua", "qt_pa", "qt_gan", "qt_chay", "qt_thu_lai", "qt_buoc", "qt_sua_tay", "qt_ket_noi", "meo_gui", "qt_chat"].includes(hanhDong);
    if (!(await duocGoi(db, user.id, ghi
      ? [{ hanh_dong: "space_ghi_phut", cua_so_giay: 60, toi_da: 12 }, { hanh_dong: "space_ghi_gio", cua_so_giay: 3600, toi_da: 200 }]
      : [{ hanh_dong: "space_doc_phut", cua_so_giay: 60, toi_da: 30 }]))) return qua429(corsHeaders);

    const id = String(body.id ?? "");
    const cc = taoCongCu(db);
    const hoiCho = taoHoi(db);
    const hoiDung = taoHoi(db, true); // chỉ dựng / sửa workflow
    // deno-lint-ignore no-explicit-any
    const thucThiCho: TaoThucThi = Object.assign((r: Record<string, any>, kn: Map<string, KetNoi>) =>
      taoThucThi(db, user.id, String(r.company_id), String(r.cau_goc ?? ""), hoiCho(String(r.company_id)), kn, Deno.env.get("PQC_KYC_PRIVATE_KEY"), {
        quy_trinh_id: String(r.id), tieu_de: String(r.tieu_de ?? ""),
        luu: async (nutId, d) => await luuTaiLieu(db, { company_id: String(r.company_id), quy_trinh_id: String(r.id) }, nutId, d, await layXlsx()),
      }),
    // deno-lint-ignore no-explicit-any
    { tongHop: async (r: Record<string, any>, l: any, hien: any) => await taoBaoCaoTongHop(db, r, l, hien, await layXlsx()) });
    switch (hanhDong) {
      case "bang": return json(await docBangViec(db, user.id));
      case "tin": return json(await docTinViec(db, user.id, id));
      case "tao": {
        const moi = await taoViecSpace(db, user.id, { company_id: body.company_id, cau: body.cau, han: body.han }, cc, body.agent);
        return json({ id: moi });
      }
      case "tiep_tuc": await tiepTucViec(db, user.id, id, cc); return json({ ok: true });
      case "xong": await danhDauXong(db, user.id, id, cc); return json({ ok: true });
      case "huy": await huyViec(db, user.id, id); return json({ ok: true });
      // ── Workflow (22/11/2026) ──
      case "qt_ds": return json({ ds: await dsQuyTrinh(db, user.id) });
      case "qt_xem": return json(await xemQuyTrinh(db, user.id, id));
      case "qt_tao": {
        const cid = String(body.company_id ?? "").toLowerCase();
        return json({ id: await taoQuyTrinh(db, user.id, { company_id: cid, cau: body.cau, mau: body.mau }, hoiDung(cid)) });
      }
      case "qt_sua": {
        const x = await xemQuyTrinh(db, user.id, id);
        await suaQuyTrinh(db, user.id, id, body.loi, hoiDung(String(x.company_id)));
        return json({ ok: true });
      }
      case "qt_pa": await doiPhuongAn(db, user.id, id, body.phuong_an); return json({ ok: true });
      case "qt_thu_vien": return json({ ds: THU_VIEN_GON });
      // ── Trò chuyện với mèo (kiểu Zalo) ──
      case "meo_ds": return json({ ds: await dsLienHe(db, user.id, body.company_id) });
      case "meo_tin": return json({ tin: await tinMeo(db, user.id, body.company_id, body.meo) });
      case "meo_gui": return json(await guiMeo(db, user.id, body.company_id, body.meo, body.noi_dung, hoiCho(String(body.company_id ?? "").toLowerCase())));
      // ── Chat tự do trong nhóm + tải tài liệu (02/12/2026) ──
      case "qt_chat": return json(await nhanTinNhom(db, user.id, id, body.noi_dung, { thucThi: thucThiCho, emailNguoiTao: user.email ?? null }));
      case "qt_tai_lieu_url": return json(await taiLieuUrl(db, user.id, body.tai_lieu_id));
      case "qt_sua_tay": await suaTay(db, user.id, id, body); return json({ ok: true });
      case "qt_ket_noi": await ganKetNoi(db, user.id, id, body, Deno.env.get("PQC_KYC_PUBLIC_KEY")); return json({ ok: true });
      case "qt_gan": await ganEmail(db, user.id, id, body.nut_id, body.email); return json({ ok: true });
      case "qt_chay": await chayQuyTrinh(db, user.id, id, user.email ?? null, thucThiCho); return json({ ok: true });
      case "qt_thu_lai": await thuLaiBuocDoc(db, user.id, id, thucThiCho); return json({ ok: true });
      case "qt_buoc": await xuLyBuoc(db, user.id, id, body.nut_id, body.quyet, body.ghi_chu, thucThiCho); return json({ ok: true });
      default: return loi("THAM_SO", "Hành động không hợp lệ.", 400);
    }
  } catch (e) {
    if (e instanceof LoiSpace || e instanceof LoiQuyTrinh) return loi(e.ma, e.message, e.status);
    console.error("agentic-space:", e instanceof Error ? e.message : String(e));
    return loi("LOI_MAY_CHU", "Agentic AI Space chưa xử lý được. Thử lại sau ít phút.", 500);
  }
});
