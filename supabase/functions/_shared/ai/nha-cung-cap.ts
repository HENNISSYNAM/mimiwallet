/**
 * Tầng nhà cung cấp mô hình — Prompt 4 mục 35–37.
 *
 * LOGIC NGHIỆP VỤ KHÔNG BIẾT HÃNG NÀO. Trợ lý nói bằng `TinNhan`, `CongCu`, `PhanHoi` của file này; mỗi
 * hãng là một bộ chuyển đổi dịch qua lại khuôn riêng của hãng. Đổi hãng = thêm bộ chuyển + đổi một dòng
 * trong `DINH_TUYEN`, không sửa trợ lý.
 *
 * CHẤT LƯỢNG TRƯỚC LÒNG TRUNG THÀNH (mục 37). `DINH_TUYEN` hôm nay trỏ MỌI mục đích về đúng một cổng và
 * một mô hình — cổng duy nhất máy chủ đang có khoá (`LOVABLE_API_KEY`). Chưa có bộ chấm so sánh mô hình
 * (`_shared/eval`) cho từng loại việc, nên chưa có căn cứ đổi. Đổi một dòng phải kèm kết quả eval.
 *
 * Bộ chuyển Anthropic/OpenAI trực tiếp: khi thêm, dùng SDK chính thức của hãng — không tự đoán khuôn.
 */

export type VaiTinNhan = 'he_thong' | 'nguoi_dung' | 'tro_ly' | 'cong_cu';
export interface GoiCongCu { id: string; ten: string }
export interface TinNhan { vai: VaiTinNhan; noi_dung: string | null; goi_cong_cu?: GoiCongCu[]; id_goi?: string }
export interface CongCu { ten: string; mo_ta: string }
export interface PhanHoi {
  noi_dung: string | null; goi_cong_cu: GoiCongCu[]; token_vao: number | null; token_ra: number | null;
  /**
   * Số tiền cổng mô hình THẬT SỰ trừ của MIMI cho lần gọi này, USD (OpenRouter trả trong `usage.cost` khi yêu
   * cầu có `usage: { include: true }`). null = cổng không báo → xu tính theo token × bảng giá.
   */
  chi_phi_usd?: number | null;
}

export class LoiNhaCungCap extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = 'LoiNhaCungCap';
  }
}

export interface NhaCungCap {
  ten: string;
  /** `han_ms`: chờ cổng mô hình tối đa ngần này mili giây (mặc định THOI_GIAN_CHO_MAC_DINH). */
  hoi(o: { mo_hinh: string; tin: TinNhan[]; cong_cu?: CongCu[]; han_ms?: number }): Promise<PhanHoi>;
}

type Goi = (url: string, init: RequestInit) => Promise<Response>;

/**
 * Không có giới hạn thì một lần cổng mô hình treo giữ cả hàm tới trần 150 giây, và người dùng thấy "Lỗi 504"
 * (05/10/2026: "tạo tờ khai quý 3" mất 125 giây). Hết giờ thì ném LoiNhaCungCap(504) để trợ lý quay về bộ luật.
 */
export const THOI_GIAN_CHO_MAC_DINH = 25_000;

/** Bộ chuyển cho cổng dạng OpenAI Chat Completions (Lovable AI gateway, OpenRouter…). */
export function congKieuOpenAI(o: { ten: string; url: string; khoa: string; goi?: Goi; dauThem?: Record<string, string> }): NhaCungCap {
  const goi = o.goi ?? ((u, i) => fetch(u, i));
  return {
    ten: o.ten,
    async hoi({ mo_hinh, tin, cong_cu, han_ms }) {
      const messages = tin.map((m) =>
        m.vai === 'cong_cu' ? { role: 'tool', tool_call_id: m.id_goi, content: m.noi_dung ?? '' }
          : m.vai === 'tro_ly' && m.goi_cong_cu?.length
            ? { role: 'assistant', content: m.noi_dung, tool_calls: m.goi_cong_cu.map((g) => ({ id: g.id, type: 'function', function: { name: g.ten, arguments: '{}' } })) }
            : { role: m.vai === 'he_thong' ? 'system' : m.vai === 'tro_ly' ? 'assistant' : 'user', content: m.noi_dung ?? '' });
      const han = Math.max(1000, han_ms ?? THOI_GIAN_CHO_MAC_DINH);
      // AbortController + setTimeout thay vì AbortSignal.timeout: chạy được cả Deno lẫn môi trường test.
      const ctrl = new AbortController();
      let hetGio = false;
      const hen = setTimeout(() => { hetGio = true; ctrl.abort(); }, han);
      let res: Response;
      try {
        res = await goi(o.url, {
        signal: ctrl.signal,
        method: 'POST',
        headers: { ...(o.dauThem ?? {}), Authorization: `Bearer ${o.khoa}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: mo_hinh, messages,
          // Xin OpenRouter báo đúng số tiền đã trừ cho lần gọi (xu bám chi phí thật). Cổng khác không gửi trường lạ.
          ...(o.url === DIEM_GOI_OPENROUTER ? { usage: { include: true } } : {}),
          ...(cong_cu?.length ? {
            tools: cong_cu.map((c) => ({ type: 'function', function: { name: c.ten, description: c.mo_ta, parameters: { type: 'object', properties: {}, additionalProperties: false } } })),
            tool_choice: 'auto',
          } : {}),
        }),
        });
      } catch (e) {
        const ten = (e as { name?: string })?.name;
        if (hetGio || ten === 'TimeoutError' || ten === 'AbortError') throw new LoiNhaCungCap(504, 'Cổng mô hình phản hồi quá chậm.');
        throw e;
      } finally {
        clearTimeout(hen);
      }
      if (!res.ok) {
        const cau = res.status === 429 ? 'Cổng mô hình đang giới hạn tần suất.'
          : res.status === 402 ? 'Cổng mô hình hết hạn mức sử dụng.'
            : `Cổng mô hình trả lỗi ${res.status}.`;
        throw new LoiNhaCungCap(res.status, cau);
      }
      const j = await res.json().catch(() => null) as { choices?: Array<{ message?: Record<string, unknown> }>; usage?: { prompt_tokens?: number; completion_tokens?: number; cost?: number } } | null;
      const msg = j?.choices?.[0]?.message;
      if (!msg) throw new LoiNhaCungCap(502, 'Phản hồi của cổng mô hình không đúng khuôn.');
      const goiCC = Array.isArray(msg.tool_calls) ? msg.tool_calls as Array<{ id?: string; function?: { name?: string } }> : [];
      return {
        noi_dung: typeof msg.content === 'string' ? msg.content : null,
        goi_cong_cu: goiCC.map((g) => ({ id: String(g.id ?? g.function?.name ?? ''), ten: String(g.function?.name ?? '') })),
        token_vao: j?.usage?.prompt_tokens ?? null,
        token_ra: j?.usage?.completion_tokens ?? null,
        chi_phi_usd: typeof j?.usage?.cost === 'number' && Number.isFinite(j.usage.cost) && j.usage.cost >= 0 ? j.usage.cost : null,
      };
    },
  };
}

// ── Định tuyến theo loại việc (mục 35) ───────────────────────────────────────────────────────────
export const MUC_DICH = ['y_dinh', 'trich_xuat', 'phan_loai', 'dien_dat', 'phan_tich', 'tong_hop_phap_ly', 'doc_anh'] as const;
export type MucDich = (typeof MUC_DICH)[number];

export interface Tuyen { nha_cung_cap: 'lovable'; mo_hinh: string; hang: 'nhanh' | 'manh'; ly_do: string }

// ── Cổng mô hình máy chủ đang có khoá (26/09/2026) ───────────────────────────────────────────────
export const DIEM_GOI_STALI = 'https://api.stali.vn/v1/chat/completions';
/** Stali khuyến nghị model này cho giao thức OpenAI-compatible. */
export const MO_HINH_STALI_MAC_DINH = 'gpt-5.6-sol';
export const DIEM_GOI_OPENROUTER = 'https://openrouter.ai/api/v1/chat/completions';
/** Mô hình mặc định trên OpenRouter: cùng họ Gemini Flash với cổng Lovable, gọi công cụ và đọc ảnh được. */
export const MO_HINH_OPENROUTER_MAC_DINH = 'google/gemini-2.5-flash';
const TEN_MO_HINH = /^[a-z0-9][a-z0-9._-]{0,60}\/[a-z0-9][a-z0-9._:-]{0,80}$/i;
const TEN_MO_HINH_STALI = /^[a-z0-9][a-z0-9._:/-]{0,120}$/i;

export interface CongMoHinh {
  ten: 'stali' | 'lovable' | 'openrouter' | 'groq' | 'cerebras';
  url: string;
  khoa: string;
  mo_hinh: string;
  /** Đầu thêm của cổng (OpenRouter: tên ứng dụng gọi). Không chứa khoá. */
  dau_them: Record<string, string>;
}

/**
 * Chọn cổng theo cấu hình máy chủ, theo thứ tự:
 *   1. `STALI_API_KEY` — gọi Stali qua OpenAI-compatible API; model đổi bằng `STALI_MODEL`;
 *   2. `LOVABLE_API_KEY` — gọi thẳng Lovable AI (chỉ có trong dự án Lovable Cloud);
 *   3. `OPENROUTER_API_KEY` (mô hình đổi bằng OPENROUTER_MODEL; tên sai khuôn thì bỏ qua).
 * Không có gì → `null`, trợ lý chạy bộ hiểu câu cố định.
 *
 * 12/10/2026: gỡ nhánh trung gian Lovable (`ai-trung-gian`). Production chạy OpenRouter — bộ chọn chỉ rơi tới
 * OpenRouter khi các nhánh trước không có khoá, nên nhánh trung gian chưa từng được chọn ở production.
 */
export function chonCongMoHinh(env: {
  stali?: string | null; moHinhStali?: string | null;
  lovable?: string | null;
  openrouter?: string | null; moHinhOpenRouter?: string | null;
}): CongMoHinh | null {
  const st = env.stali?.trim();
  if (st) {
    const m = env.moHinhStali?.trim();
    return {
      ten: 'stali', url: DIEM_GOI_STALI, khoa: st,
      mo_hinh: m && TEN_MO_HINH_STALI.test(m) ? m : MO_HINH_STALI_MAC_DINH,
      dau_them: {},
    };
  }
  const lv = env.lovable?.trim();
  if (lv) return { ten: 'lovable', url: DIEM_GOI_LOVABLE, khoa: lv, mo_hinh: MO_HINH_MAC_DINH, dau_them: {} };
  const or = env.openrouter?.trim();
  if (or) {
    const m = env.moHinhOpenRouter?.trim();
    return {
      ten: 'openrouter', url: DIEM_GOI_OPENROUTER, khoa: or,
      mo_hinh: m && TEN_MO_HINH.test(m) ? m : MO_HINH_OPENROUTER_MAC_DINH,
      dau_them: { 'HTTP-Referer': 'https://www.mimiwallet.online', 'X-Title': 'MIMI Wallet' },
    };
  }
  return null;
}

/** Mô hình dựng/sửa workflow trên OpenRouter: Gemini Flash — nhanh, không phải mô hình suy luận (chủ sản phẩm chốt 01/12/2026). */
export const MO_HINH_WORKFLOW = 'google/gemini-2.5-flash';

// ── Cổng MIỄN PHÍ (OpenAI-compatible, có hạn mức) — chỉ cho việc dựng / sửa workflow (01/12/2026) ───────────────────────────
// Lời nhắn dựng / sửa workflow chỉ chứa MÔ TẢ VIỆC của người dùng và khung workflow, KHÔNG có số liệu tài chính của khách; còn chat với mèo
// và soạn văn bản có số thật thì KHÔNG đi qua các cổng này. Không dùng Google AI Studio bậc miễn phí: điều khoản của Google cho phép dùng nội
// dung gửi lên để cải tiến sản phẩm và cho người đọc duyệt.
export const DIEM_GOI_GROQ = 'https://api.groq.com/openai/v1/chat/completions';
export const DIEM_GOI_CEREBRAS = 'https://api.cerebras.ai/v1/chat/completions';
/** Mô hình mặc định — đổi bằng GROQ_MODEL / CEREBRAS_MODEL (danh sách mô hình miễn phí đổi liên tục; chưa kiểm chứng tên còn sống). */
export const MO_HINH_GROQ_MAC_DINH = 'llama-3.3-70b-versatile';
export const MO_HINH_CEREBRAS_MAC_DINH = 'llama-3.3-70b';

/**
 * Cổng cho việc dựng/sửa workflow, theo thứ tự thử: miễn phí trước (Groq → Cerebras, chỉ khi có khoá), rồi OpenRouter + Gemini Flash.
 * Tên mô hình OpenRouter cố định (không đọc OPENROUTER_MODEL). Không có khoá nào → danh sách rỗng, người gọi rơi về luật và nói rõ lý do.
 * Stali / Bedrock không nằm trong đường này (nhật ký lan_goi_mo_hinh: Stali 504 ở 25 s và 50 s, Bedrock 403).
 */
export function cacCongMoHinh(env: { openrouter?: string | null; groq?: string | null; moHinhGroq?: string | null; cerebras?: string | null; moHinhCerebras?: string | null; moHinhOpenRouterMienPhi?: string | null }): CongMoHinh[] {
  const ds: CongMoHinh[] = [];
  const ten = (m: string | null | undefined, mac: string) => (m && TEN_MO_HINH_STALI.test(m.trim()) ? m.trim() : mac);
  if (env.groq?.trim()) ds.push({ ten: 'groq', url: DIEM_GOI_GROQ, khoa: env.groq.trim(), mo_hinh: ten(env.moHinhGroq, MO_HINH_GROQ_MAC_DINH), dau_them: {} });
  if (env.cerebras?.trim()) ds.push({ ten: 'cerebras', url: DIEM_GOI_CEREBRAS, khoa: env.cerebras.trim(), mo_hinh: ten(env.moHinhCerebras, MO_HINH_CEREBRAS_MAC_DINH), dau_them: {} });
  // Mô hình `:free` của OpenRouter chạy được KHÔNG cần nạp tín dụng (hạn mức nhỏ). Chỉ thêm khi người vận hành đặt tên mô hình; thử trước mô hình trả phí.
  const mf = env.moHinhOpenRouterMienPhi?.trim();
  if (env.openrouter?.trim() && mf && TEN_MO_HINH.test(mf) && mf.endsWith(':free')) {
    const x = chonCongMoHinh({ openrouter: env.openrouter, moHinhOpenRouter: mf });
    if (x) ds.push(x);
  }
  const or = chonCongMoHinh({ openrouter: env.openrouter, moHinhOpenRouter: MO_HINH_WORKFLOW });
  if (or) ds.push(or);
  return ds;
}

/** Nhà cung cấp của một cổng. */
export const nhaCungCapCua = (c: CongMoHinh, goi?: Goi): NhaCungCap =>
  congKieuOpenAI({ ten: c.ten, url: c.url, khoa: c.khoa, dauThem: c.dau_them, goi });

export const MO_HINH_MAC_DINH = 'google/gemini-3-flash-preview';
const NHANH = (ly_do: string): Tuyen => ({ nha_cung_cap: 'lovable', mo_hinh: MO_HINH_MAC_DINH, hang: 'nhanh', ly_do });

/**
 * Mục đích → mô hình. Việc "mạnh" (phân tích nhiều tài liệu, tổng hợp pháp lý) CHƯA có mô hình mạnh hơn
 * được đo trên eval tài chính của MIMI — nên vẫn dùng mô hình nhanh, và số liệu/kết luận vẫn do bộ máy
 * tất định tính; mô hình chỉ chọn công cụ và diễn đạt.
 */
export const DINH_TUYEN: Record<MucDich, Tuyen> = {
  y_dinh: NHANH('Chọn công cụ: việc ngắn, cần nhanh.'),
  trich_xuat: NHANH('Trích trường từ văn bản ngắn.'),
  phan_loai: NHANH('Phân loại đơn giản; kết quả luôn cần người xác nhận.'),
  dien_dat: NHANH('Viết lại kết quả tất định thành lời.'),
  phan_tich: { ...NHANH('Chưa có mô hình mạnh hơn qua eval tài chính của MIMI.'), hang: 'manh' },
  tong_hop_phap_ly: { ...NHANH('Chưa có mô hình mạnh hơn qua eval; căn cứ pháp lý chỉ lấy từ kho đã đối chiếu.'), hang: 'manh' },
  doc_anh: NHANH('Đọc ảnh chứng từ; người dùng xác nhận từng trường.'),
};

export const DIEM_GOI_LOVABLE = 'https://ai.gateway.lovable.dev/v1/chat/completions';

// ── Đo từng lần gọi (mục 36) ─────────────────────────────────────────────────────────────────────
export interface LanGoi {
  nha_cung_cap: string; mo_hinh: string; muc_dich: MucDich; do_tre_ms: number;
  token_vao: number | null; token_ra: number | null; thanh_cong: boolean; ma_loi: number | null;
  /** Tiền cổng mô hình báo đã trừ, USD; null khi cổng không báo. */
  chi_phi_usd?: number | null;
}

/** Bọc một nhà cung cấp để đo độ trễ và token mỗi lần gọi, không đổi hành vi. */
export function coDo(ncc: NhaCungCap, mucDich: MucDich, ghi: (l: LanGoi) => void, bayGio: () => number = () => Date.now()): NhaCungCap {
  return {
    ten: ncc.ten,
    async hoi(o) {
      const bd = bayGio();
      try {
        const r = await ncc.hoi(o);
        ghi({ nha_cung_cap: ncc.ten, mo_hinh: o.mo_hinh, muc_dich: mucDich, do_tre_ms: bayGio() - bd, token_vao: r.token_vao, token_ra: r.token_ra, chi_phi_usd: r.chi_phi_usd ?? null, thanh_cong: true, ma_loi: null });
        return r;
      } catch (e) {
        ghi({ nha_cung_cap: ncc.ten, mo_hinh: o.mo_hinh, muc_dich: mucDich, do_tre_ms: bayGio() - bd, token_vao: null, token_ra: null, thanh_cong: false, ma_loi: e instanceof LoiNhaCungCap ? e.status : null });
        throw e;
      }
    },
  };
}
