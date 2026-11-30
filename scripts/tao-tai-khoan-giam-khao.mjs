/**
 * TẠO TÀI KHOẢN DEMO RIÊNG CHO BAN GIÁM KHẢO (MoMo TechDay 2026) — và để đội tự thử.
 *
 * Khác bản demo dùng chung (VITE_DEMO_EMAIL): đây là MỘT tài khoản riêng, công ty riêng (cờ `la_demo`, dữ liệu minh hoạ
 * 12 tháng, mọi dòng gắn nhãn minh hoạ — không có dữ liệu thật của ai), gói Growth còn hạn, và số dư xu đủ để thử
 * thoải mái Agentic AI Space (dựng workflow, chat với 12 mèo, gọi thoại). Script chạy LẠI được (không tạo trùng).
 *
 * KHÔNG ghi mật khẩu hay khoá vào mã. Mọi bí mật lấy từ biến môi trường do NGƯỜI CHẠY tự đặt:
 *   SUPABASE_SERVICE_ROLE_KEY   khoá service role (Supabase → Project Settings → API) — tuyệt đối không commit
 *   GIAM_KHAO_EMAIL             (không bắt buộc) tên đăng nhập dạng email — KHÔNG cần là hộp thư thật (email được đánh dấu đã xác nhận,
 *                               hệ thống không gửi thư). Mặc định: giamkhao.momo@mimiwallet.online
 *   GIAM_KHAO_MAT_KHAU          (không bắt buộc) mật khẩu ≥ 12 ký tự. Bỏ trống thì script SINH NGẪU NHIÊN một mật khẩu mạnh và in ra
 *                               đúng một lần trên màn hình của người chạy — chép lại rồi gửi riêng cho ban giám khảo
 *   SUPABASE_URL                (không bắt buộc) mặc định dự án MIMI
 * Tuỳ chọn: XU_THEM (mặc định 20000), SO_NGAY_GOI (mặc định 120).
 *
 * Chạy (PowerShell):
 *   $env:SUPABASE_SERVICE_ROLE_KEY='...'; $env:GIAM_KHAO_EMAIL='...'; $env:GIAM_KHAO_MAT_KHAU='...'
 *   node scripts/tao-tai-khoan-giam-khao.mjs
 */
import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unlinkSync, writeFileSync } from 'node:fs';

const URL = process.env.SUPABASE_URL || 'https://xzymxgdavepvygdcmfup.supabase.co';
const KHOA = process.env.SUPABASE_SERVICE_ROLE_KEY;
const EMAIL = (process.env.GIAM_KHAO_EMAIL || 'giamkhao.momo@mimiwallet.online').trim().toLowerCase();
const TU_SINH = !process.env.GIAM_KHAO_MAT_KHAU;
const MAT_KHAU = process.env.GIAM_KHAO_MAT_KHAU || `MoMo-${randomBytes(9).toString('base64url')}-2026`;
const XU_THEM = Number(process.env.XU_THEM || 20000);
const SO_NGAY = Number(process.env.SO_NGAY_GOI || 120);
const TEN_CTY = 'Cửa hàng minh hoạ — Ban giám khảo MoMo TechDay';

const thieu = [['SUPABASE_SERVICE_ROLE_KEY', KHOA]].filter(([, v]) => !v).map(([k]) => k);
if (thieu.length) { console.error(`Thiếu biến môi trường: ${thieu.join(', ')}`); process.exit(1); }
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(EMAIL)) { console.error('GIAM_KHAO_EMAIL không phải email hợp lệ.'); process.exit(1); }
if (MAT_KHAU.length < 12) { console.error('GIAM_KHAO_MAT_KHAU phải từ 12 ký tự.'); process.exit(1); }

const db = createClient(URL, KHOA, { auth: { persistSession: false, autoRefreshToken: false } });
const loi = (buoc, e) => { console.error(`✗ ${buoc}: ${e?.message || JSON.stringify(e) || e}${e?.code ? ` [${e.code}]` : ""}${e?.status ? ` (HTTP ${e.status})` : ""}${e?.details ? ` — ${e.details}` : ""}`); process.exit(1); };

// 1. Người dùng (email đã xác nhận để vào ngay, không cần thư).
let user = null;
{
  const { data, error } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (error) loi('đọc danh sách người dùng', error);
  user = data.users.find((u) => (u.email || '').toLowerCase() === EMAIL) ?? null;
}
if (user) console.log(`• Người dùng đã có (${user.id}) — giữ nguyên mật khẩu hiện tại.`);
else {
  // Luật của dự án (migration 20261015100000): tài khoản mới chỉ qua Google, trừ khi bản ghi được chèn sẵn ở trạng thái đã xác nhận.
  // API quản trị của Auth chèn bản ghi CHƯA xác nhận rồi mới xác nhận nên bị luật chặn (HTTP 500). Cách hợp lệ còn lại: chèn thẳng
  // vào auth.users với email_confirmed_at có giá trị (đúng điều kiện của luật), mật khẩu băm bcrypt ngay trong cơ sở dữ liệu.
  // Dùng Supabase CLI đã đăng nhập (supabase db query --linked); tệp SQL tạm chứa mật khẩu và bị xoá ngay sau khi chạy.
  const sq = (v) => `'${String(v).replace(/'/g, "''")}'`;
  const sql = `with u as (
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
                          created_at, updated_at, confirmation_token, recovery_token, email_change, email_change_token_new)
  values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', ${sq(EMAIL)},
          extensions.crypt(${sq(MAT_KHAU)}, extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}'::jsonb,
          '{"giam_khao":true}'::jsonb, now(), now(), '', '', '', '')
  returning id, email
), i as (
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  select gen_random_uuid(), id, id::text, jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true), 'email', now(), now(), now() from u
  returning user_id
)
select id from u;`;
  const tep = join(tmpdir(), `giam-khao-${randomBytes(6).toString('hex')}.sql`);
  writeFileSync(tep, sql);
  let ra = '';
  try { ra = execFileSync('npx', ['--yes', 'supabase', 'db', 'query', '--linked', '-f', tep], { encoding: 'utf8', shell: true, stdio: ['ignore', 'pipe', 'pipe'] }); }
  catch (e) { loi('tạo người dùng (SQL)', { message: String(e.stderr || e.message).replace(MAT_KHAU, '***').slice(0, 400) }); }
  finally { try { unlinkSync(tep); } catch { /* đã xoá */ } }
  const m = ra.match(/"id":\s*"([0-9a-f-]{36})"/i);
  if (!m) loi('tạo người dùng (SQL)', { message: 'không đọc được id người dùng vừa tạo' });
  user = { id: m[1] };
  console.log(`✓ Tạo người dùng ${user.id}`);
  if (TU_SINH) console.log(`
  >>> Mật khẩu vừa sinh (chỉ hiện một lần, chép lại ngay): ${MAT_KHAU}
`);
}

// 2. Công ty minh hoạ riêng (cờ la_demo chỉ máy chủ đặt được).
let cty = null;
{
  // Đăng ký tạo sẵn MỘT công ty mặc định (trigger create_default_company); ứng dụng coi công ty cũ nhất là công ty đang dùng,
  // nên biến chính nó thành công ty minh hoạ thay vì tạo thêm công ty thứ hai.
  const { data, error } = await db.from('companies').select('id, la_demo').eq('user_id', user.id).order('created_at', { ascending: true }).limit(1).maybeSingle();
  if (error) loi('đọc công ty', error);
  cty = data;
}
const thongTin = { name: TEN_CTY, tax_id: null, account_type: 'household', industry: 'retail', province: 'TP. Hồ Chí Minh', la_demo: true };
if (cty) {
  const { error } = await db.from('companies').update(thongTin).eq('id', cty.id);
  if (error) loi('đặt công ty thành công ty minh hoạ', error);
  console.log(`✓ Công ty minh hoạ ${cty.id}`);
} else {
  const { data, error } = await db.from('companies').insert({ user_id: user.id, ...thongTin }).select('id').single();
  if (error) loi('tạo công ty', error);
  cty = data; console.log(`✓ Tạo công ty minh hoạ ${cty.id}`);
}
{ const { error } = await db.from('thanh_vien_cong_ty').upsert({ company_id: cty.id, user_id: user.id, vai_tro: 'chu_so_huu' }, { onConflict: 'company_id,user_id', ignoreDuplicates: true }); if (error) loi('gán chủ sở hữu', error); }
{ const { error } = await db.from('ho_so_thue').upsert({ company_id: cty.id, loai_nguoi_nop: 'ho_kinh_doanh', nhom_nganh: ['phan_phoi_hang_hoa'], kenh: 'dia_diem_co_dinh' }, { onConflict: 'company_id' }); if (error) loi('hồ sơ thuế', error); }

// 3. Dữ liệu minh hoạ 12 tháng (hàm máy chủ; mọi dòng gắn is_synthetic).
{ const { data, error } = await db.rpc('nap_du_lieu_minh_hoa', { p_company: cty.id }); if (error) loi('nạp dữ liệu minh hoạ', error); console.log(`✓ Nạp dữ liệu minh hoạ (${data} dòng)`); }

// 4. Gói Growth còn hạn → hạn mức xu tháng của gói goi_thang + 2 trỏ song song.
{
  const hetHan = new Date(Date.now() + SO_NGAY * 86_400_000).toISOString().slice(0, 10);
  const { error } = await db.from('subscriptions').upsert({ company_id: cty.id, plan: 'growth', current_period_end: hetHan, updated_at: new Date().toISOString() }, { onConflict: 'company_id' });
  if (error) loi('gói thuê bao', error); console.log(`✓ Gói Growth đến ${hetHan}`);
}

// 5. Cộng thêm xu để thử thoải mái (dòng điều chỉnh có ghi lý do trong sổ).
{
  const { data: ganNhat, error: e1 } = await db.from('so_xu').select('so_du_sau').eq('company_id', cty.id).order('thu_tu', { ascending: false }).limit(1).maybeSingle();
  if (e1) loi('đọc sổ xu', e1);
  const soDu = ganNhat?.so_du_sau ?? 0;
  if (soDu >= XU_THEM) console.log(`• Số dư xu đã ${soDu} — không cộng thêm.`);
  else {
    const { error } = await db.from('so_xu').insert({ company_id: cty.id, thay_doi: XU_THEM - soDu, so_du_sau: XU_THEM, ly_do: 'dieu_chinh', chi_tiet: { ghi_chu: 'Tài khoản demo cho ban giám khảo MoMo TechDay' } });
    if (error) loi('cộng xu', error); console.log(`✓ Số dư xu ${XU_THEM}`);
  }
}

console.log(`\nXong. Đăng nhập tại https://www.mimiwallet.online bằng ${EMAIL}. Gửi mật khẩu cho ban giám khảo qua kênh riêng (không dán vào hồ sơ công khai).`);
console.log('Lưu ý: cron đêm làm mới dữ liệu minh hoạ cho mọi công ty la_demo, nên tài khoản này luôn "12 tháng gần nhất".');
