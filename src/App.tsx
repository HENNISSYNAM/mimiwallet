import { Toaster } from "@/components/ui/toaster";
import ManHinhCho from '@/components/brand/ManHinhCho';
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { lazy, Suspense, useEffect } from "react";
import { useAuthStore } from "@/store/useAuthStore";
import DashboardLayout from "@/components/layout/DashboardLayout";
import Seo from "@/components/Seo";
import { layAnhDungSan } from "@/lib/anhDungSan";
import { laTrongApp } from "@/lib/chayTrongApp";
import { DANH_MUC_CHINH_SACH, TRANG_THONG_TIN } from "@/pages/chinh-sach/danhMuc";

/** Gắn thẻ head riêng cho từng route mà không phải sửa từng trang. */
function Page({
  title,
  description,
  path,
  noIndex,
  children,
}: {
  title: string;
  description: string;
  path: string;
  noIndex?: boolean;
  children: React.ReactNode;
}) {
  return (
    <>
      <Seo title={title} description={description} path={path} noIndex={noIndex} />
      {children}
    </>
  );
}

const Landing = lazy(() => import("./pages/Landing"));
const About = lazy(() => import("./pages/About"));
const TaiNguyenDanhSach = lazy(() => import("./pages/TaiNguyenDanhSach"));
const TaiNguyenBai = lazy(() => import("./pages/TaiNguyenBai"));
const TuyenDung = lazy(() => import("./pages/TuyenDung"));
const TrangNoiDungPage = lazy(() => import("./pages/TrangNoiDungPage"));
const KhamPhaPage = lazy(() => import("./pages/KhamPhaPage"));
const KhachHang = lazy(() => import("./pages/KhachHang"));
const Login = lazy(() => import("./pages/Login"));
const BankCallback = lazy(() => import("./pages/BankCallback"));
const DangKy = lazy(() => import("./pages/LienHeDungThat"));
const DashboardOverview = lazy(() => import("./pages/DashboardOverview"));
const InvoicesPage = lazy(() => import("./pages/InvoicesPage"));
const Privacy = lazy(() => import("./pages/Privacy"));
const XoaTaiKhoan = lazy(() => import("./pages/XoaTaiKhoan"));
const Terms = lazy(() => import("./pages/Terms"));
const TrangChinhSach = lazy(() => import("./pages/chinh-sach/TrangChinhSach"));
const ThongTinDoanhNghiep = lazy(() => import("./pages/chinh-sach/TrangChinhSach").then((m) => ({ default: m.ThongTinDoanhNghiep })));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const ThuongHieu = lazy(() => import("./pages/ThuongHieu"));
const ReportsPage = lazy(() => import("./pages/ReportsPage"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));
const ChungTuPage = lazy(() => import("./pages/ChungTuPage"));
const FintechPage = lazy(() => import("./pages/FintechPage"));
const TroLyPage = lazy(() => import("./pages/TroLyPage"));
const ChuyenVeKhongGian = lazy(() => import("./components/khong-gian/ChuyenVeKhongGian"));
const ThuVienChungTuPage = lazy(() => import("./pages/ThuVienChungTuPage"));
const NhacThuePage = lazy(() => import("./pages/NhacThuePage"));
const ViecCanLamPage = lazy(() => import("./pages/ViecCanLamPage"));
const TaiLieuPage = lazy(() => import("./pages/TaiLieuPage"));
const TachChiCaNhanPage = lazy(() => import("./pages/TachChiCaNhanPage"));
const DocBaoCaoPage = lazy(() => import("./pages/DocBaoCaoPage"));
// Tính năng đóng băng 28/09/2026 (`lib/dongBang.ts`): route giữ lại, hiện trang giải thích.
const TamDungPage = lazy(() => import("./pages/TamDungPage"));
// Đợt 2 đóng băng (16/11/2026, `lib/dongBang.ts`): trang công khai tạm dừng có thanh điều hướng của trang chủ.
const TamDungCongKhai = lazy(() => import("./pages/TamDungPage").then((m) => ({ default: m.TamDungCongKhai })));
// 17/11/2026: trang ẩn riêng trong app Android (`TRANG_AN_TRONG_APP`, lib/dongBang.ts) — web vẫn mở bình thường.
const TrongApp = ({ children }: { children: React.ReactNode }) => (laTrongApp() ? <TamDungPage /> : <>{children}</>);
const ToKhaiPage = lazy(() => import("./pages/ToKhaiPage"));
const KetNoiPage = lazy(() => import("./pages/KetNoiPage"));
const AdminPage = lazy(() => import("./pages/AdminPage"));
const NotFound = lazy(() => import("./pages/NotFound"));
const DoanhThuXacMinhPage = lazy(() => import("./pages/DoanhThuXacMinhPage"));
const KiemChuyenTienPage = lazy(() => import("./pages/KiemChuyenTienPage"));
// Ví cho agent AI (mở lại 01/12/2026): kiểm soát chi của agent + chính sách chi.
const TacTuPage = lazy(() => import("./pages/TacTuPage"));
const ChinhSachChiPage = lazy(() => import("./pages/ChinhSachChiPage"));
const XacMinhCongKhaiPage = lazy(() => import("./pages/XacMinhCongKhaiPage"));
const VayVonPage = lazy(() => import("./pages/VayVonPage"));
// Văn phòng kế toán (11/11/2026): danh mục khách + văn phòng 3D; cảnh 3D tự tải lười riêng.
const VanPhongPage = lazy(() => import("./pages/VanPhongPage"));
const AgenticSpacePage = lazy(() => import("./pages/AgenticSpacePage"));
const TongQuanPage = lazy(() => import("./pages/TongQuanPage"));
const QuyTrinhPage = lazy(() => import("./pages/QuyTrinhPage"));
const CoHoiPage = lazy(() => import("./pages/CoHoiPage"));
// Bán tại quầy (10/11/2026): toàn màn hình, ngoài DashboardLayout — máy POS 5–8 inch không có chỗ cho thanh bên.

const queryClient = new QueryClient();

/** Màn hình chờ — khung cảnh đổi theo giờ, xem `brand/ManHinhCho.tsx`. */
function LoadingFallback() {
  // Trang đầu có HTML dựng sẵn: hiện đúng HTML đó trong lúc tải, không nháy sang màn chờ.
  const html = layAnhDungSan();
  if (html) return <div style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: html }} />;
  return <ManHinhCho />;
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, loading } = useAuthStore();
  if (loading) return <LoadingFallback />;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

/** Trình duyệt đang giữ phiên Supabase (chưa kiểm hạn) — để người đã đăng nhập không thấy trang giới thiệu nháy qua. */
function coPhienLuu(): boolean {
  try {
    return typeof window !== "undefined" && Object.keys(window.localStorage).some((k) => /^sb-.*-auth-token$/.test(k));
  } catch {
    return false;
  }
}

/**
 * 28/10/2026: người đã có tài khoản mở mimiwallet.online là vào thẳng MIMI, không qua trang giới thiệu.
 * Muốn xem lại trang giới thiệu khi đang đăng nhập: `/?gioi-thieu`.
 */
function TrangDau() {
  const { isAuthenticated, loading } = useAuthStore();
  const xemGioiThieu = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("gioi-thieu");
  if (!xemGioiThieu) {
    if (loading && coPhienLuu()) return <ManHinhCho />;
    if (!loading && isAuthenticated) return <Navigate to="/dashboard" replace />;
  }
  return <Landing />;
}

function AuthInitializer({ children }: { children: React.ReactNode }) {
  const initialize = useAuthStore((s) => s.initialize);
  useEffect(() => { initialize(); }, [initialize]);
  return <>{children}</>;
}

/**
 * `router`: bộ định tuyến. Mặc định là BrowserRouter; lúc dựng sẵn HTML (`scripts/dung-san-html.mjs`) truyền
 * StaticRouter với đúng đường dẫn đang dựng.
 */
const App = ({ router: BoDinhTuyen }: { router?: (p: { children: React.ReactNode }) => React.ReactElement } = {}) => {
  const Router = BoDinhTuyen ?? BrowserRouter;
  return (
  /* `attribute="class"` để next-themes gắn `class="dark"` lên <html> — đúng cái
     tên mà `darkMode: ["class"]` trong tailwind.config.ts đang chờ. Trước đây
     CSS khai `.theme-dark`, nên không bên nào gặp bên nào.

     `defaultTheme="light"` VÀ `enableSystem={false}`. Đây là chủ ý, không phải
     bỏ sót. Sáng là giao diện chính của MIMI: toàn bộ bảng màu đã được soát
     tương phản cho nền sáng (xem các ghi chú tỉ lệ trong `index.css`), và màn
     hình chính của ứng dụng là bảng số dày đặc — sao kê, hoá đơn, đối soát —
     vốn dễ đọc hơn trên nền sáng.

     Nếu để "system", người dùng đang đặt máy ở chế độ tối sẽ rơi thẳng vào bản
     tối ngay lần mở đầu tiên, mà bản tối chỉ mới vừa sống lại hôm nay và chưa
     được soát hết từng trang. Tối là *tuỳ chọn*, không phải mặc định. */
  <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} disableTransitionOnChange>
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <Router>
        <AuthInitializer>
          <Suspense fallback={<LoadingFallback />}>
            <Routes>
              <Route path="/" element={<Page path="/" title="MIMI WALLET — Trợ lý sổ sách và thuế cho hộ kinh doanh" description="Cho hộ kinh doanh và văn phòng kế toán: MIMI soạn sẵn tờ khai thuế có nguồn từng con số, tách tiền bán hàng khỏi tiền vay, tiền người nhà; bán tại quầy bằng VietQR là tiền tự vào sổ; và dựng hồ sơ vay từ doanh thu thật. Bạn tự kiểm và tự nộp. MIMI không giữ tiền, không chuyển tiền."><TrangDau /></Page>} />
              <Route path="/khach-hang" element={<Page path="/khach-hang" title="Khách hàng — MIMI WALLET" description="MIMI làm gì cho hộ kinh doanh, doanh nghiệp nhỏ và vừa, startup và văn phòng kế toán."><KhachHang /></Page>} />
              <Route path="/about" element={<Page path="/about" title="Về chúng tôi — MIMI WALLET" description="Câu chuyện và đội ngũ đứng sau MIMI Wallet: bớt cho chủ hộ kinh doanh những buổi tối dò sao kê, tìm hoá đơn và lo hạn thuế."><About /></Page>} />
              {/* Công khai, không nằm sau đăng nhập — App Store yêu cầu
                  Privacy Policy URL truy cập được mà không cần tài khoản. */}
              {/* Bộ nhận diện — công khai, không nằm sau đăng nhập: người thiết kế
                  và người viết nội dung phải mở được mà không cần tài khoản. */}
              <Route path="/tai-nguyen/:loai" element={<Page path="/tai-nguyen" title="Tài nguyên — MIMI WALLET" description="Sự kiện, blog, góc nhìn, báo cáo và tin tức từ đội MIMI Wallet."><TaiNguyenDanhSach /></Page>} />
              <Route path="/tai-nguyen/:loai/:slug" element={<Page path="/tai-nguyen" title="Tài nguyên — MIMI WALLET" description="Bài viết từ đội MIMI Wallet."><TaiNguyenBai /></Page>} />
              <Route path="/tuyen-dung" element={<Page path="/tuyen-dung" title="Tuyển dụng — MIMI WALLET" description="Vị trí đang mở ở MIMI Wallet. Mục tiêu: trở thành kỳ lân tiếp theo của châu Á."><TuyenDung /></Page>} />
              <Route path="/tuyen-dung/:slug" element={<Page path="/tuyen-dung" title="Tuyển dụng — MIMI WALLET" description="Vị trí đang mở ở MIMI Wallet."><TaiNguyenBai loaiCoDinh="tuyen_dung" /></Page>} />
              <Route path="/thuong-hieu" element={<Page path="/thuong-hieu" title="Bộ nhận diện — MIMI WALLET" description="Màu, chữ, và quy tắc viết tiếng Việt của MIMI Wallet. Trang đọc thẳng token đang chạy nên không lệch khỏi sản phẩm."><ThuongHieu /></Page>} />
              {/* Trang Sản phẩm và Giải pháp — công khai; nội dung ở content/trangNoiDung.ts,
                  tiêu đề SEO đặt ngay trong trang vì mỗi đường dẫn một tiêu đề. */}
              <Route path="/san-pham/:slug" element={<TrangNoiDungPage />} />
              <Route path="/giai-phap/:slug" element={<TrangNoiDungPage />} />
              <Route path="/kham-pha/:trang" element={<KhamPhaPage />} />
              <Route path="/khao-sat-gia" element={<Page noIndex path="/khao-sat-gia" title="Tạm dừng — MIMI WALLET" description="Tính năng đang tạm dừng."><TamDungCongKhai /></Page>} />
              <Route path="/tri-tue-nhan-tao" element={<Page noIndex path="/tri-tue-nhan-tao" title="Tạm dừng — MIMI WALLET" description="Tính năng đang tạm dừng."><TamDungCongKhai /></Page>} />
              <Route path="/privacy" element={<Page path="/privacy" title="Chính sách bảo mật — MIMI WALLET" description="Cách MIMI Wallet thu thập, lưu trữ và bảo vệ dữ liệu tài chính của doanh nghiệp bạn, cùng quyền của bạn với dữ liệu đó."><Privacy /></Page>} />
              {/* Google Play yêu cầu một đường xoá tài khoản mở được mà KHÔNG cần cài app
                  và không cần đăng nhập, cho người đã gỡ ứng dụng. Đường trong app đã có ở
                  Cài đặt; đây là đường thứ hai. Cố ý không đặt nút xoá trên trang công khai. */}
              <Route path="/xoa-tai-khoan" element={<Page path="/xoa-tai-khoan" title="Xoá tài khoản — MIMI WALLET" description="Cách xoá tài khoản MIMI Wallet và toàn bộ dữ liệu: giao dịch, hoá đơn, chứng từ, liên kết ngân hàng và hồ sơ doanh nghiệp."><XoaTaiKhoan /></Page>} />
              <Route path="/terms" element={<Page path="/terms" title="Điều khoản sử dụng — MIMI WALLET" description="Điều khoản và điều kiện khi sử dụng dịch vụ MIMI Wallet: quyền, nghĩa vụ và giới hạn trách nhiệm của các bên."><Terms /></Page>} />
              {/* Trang công bố theo hồ sơ thông báo website/ứng dụng TMĐT bán hàng (online.gov.vn):
                  mục 1 = Chính sách bảo mật (cùng nội dung /privacy), mục 2–7 = các chính sách,
                  mục 8 = trang tổng hợp. Danh mục ở pages/chinh-sach/danhMuc.ts. Công khai, không cần đăng nhập. */}
              <Route path={TRANG_THONG_TIN.duong} element={<Page path={TRANG_THONG_TIN.duong} title={`${TRANG_THONG_TIN.tieuDe} — MIMI WALLET`} description={TRANG_THONG_TIN.moTa}><ThongTinDoanhNghiep /></Page>} />
              {DANH_MUC_CHINH_SACH.map((m) => (
                <Route key={m.duong} path={m.duong} element={<Page path={m.duong} title={`${m.tieuDe} — MIMI WALLET`} description={m.moTa}>{m.slug === "bao-mat" ? <Privacy /> : <TrangChinhSach slug={m.slug} />}</Page>} />
              ))}
              <Route path="/login" element={<Page path="/login" title="Đăng nhập — MIMI WALLET" description="Đăng nhập vào MIMI Wallet để xem dòng tiền, hoá đơn, thuế và bộ chứng từ chi phí của doanh nghiệp bạn."><Login /></Page>} />
              {/* Khôi phục mật khẩu. Trước đây KHÔNG có đường nào: chỉ có "Đổi
                  mật khẩu" trong Cài đặt, mà muốn vào Cài đặt thì phải đăng
                  nhập được đã — tức ai quên mật khẩu là mất tài khoản. */}
              <Route path="/quen-mat-khau" element={<Page noIndex path="/quen-mat-khau" title="Quên mật khẩu — MIMI WALLET" description="Gửi liên kết đặt lại mật khẩu tới email của bạn để khôi phục quyền truy cập tài khoản MIMI Wallet."><ForgotPassword /></Page>} />
              <Route path="/dat-lai-mat-khau" element={<Page noIndex path="/dat-lai-mat-khau" title="Đặt lại mật khẩu — MIMI WALLET" description="Tạo mật khẩu mới cho tài khoản MIMI Wallet của bạn và đăng nhập lại an toàn."><ResetPassword /></Page>} />
              {/* Where Cas Link redirects with the publicToken. Not under
                  ProtectedRoute's dashboard subtree because Cas navigates the
                  browser here directly, and it must resolve on its own. */}
              <Route path="/bank/callback" element={<Page noIndex path="/bank/callback" title="Đang liên kết ngân hàng — MIMI WALLET" description="Hoàn tất kết nối tài khoản ngân hàng của bạn với MIMI Wallet để đồng bộ sao kê tự động."><BankCallback /></Page>} />
              <Route path="/register" element={<Page path="/register" title="Dùng thử MIMI — MIMI WALLET" description="Xem ngay bản demo MIMI Wallet với cửa hàng mẫu, hoặc liên hệ để dùng MIMI cho sổ sách thật của doanh nghiệp."><DangKy /></Page>} />
              <Route path="/xac-minh/:token" element={<Page noIndex path="/xac-minh" title="Doanh thu đã xác minh — MIMI WALLET" description="Báo cáo doanh thu do chủ hộ chia sẻ qua MIMI, kèm mã kiểm tra và dấu thời gian công khai. Không phải điểm tín dụng."><XacMinhCongKhaiPage /></Page>} />
              <Route path="/admin" element={<Page noIndex path="/admin" title="Quản trị — MIMI WALLET" description="Bảng điều khiển quản trị nội bộ của MIMI Wallet dành riêng cho tài khoản có quyền admin."><AdminPage /></Page>} />
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <DashboardLayout />
                  </ProtectedRoute>
                }
              >
                {/* 29/09/2026: sau đăng nhập vào thẳng Không gian MIMI Trợ lý. Tổng quan cũ = module Dòng tiền (/dashboard/cashflow). */}
                <Route index element={<Page noIndex path="/dashboard" title="MIMI Trợ lý — MIMI WALLET" description="Hỏi MIMI về tiền, hoá đơn, thuế và chứng từ của công ty; MIMI đọc dữ liệu thật, đề xuất việc và chỉ làm khi bạn xác nhận."><TroLyPage /></Page>} />
                <Route path="tro-ly" element={<ChuyenVeKhongGian />} />
                <Route path="thu-vien" element={<Page noIndex path="/dashboard/thu-vien" title="Thư viện chứng từ — MIMI WALLET" description="Chứng từ chụp của công ty ở một chỗ, gắn với khoản chi, xuất cho kế toán."><ThuVienChungTuPage /></Page>} />
                <Route path="kiem-truoc-khi-chuyen" element={<Page noIndex path="/dashboard/kiem-truoc-khi-chuyen" title="Soát trước khi chi — MIMI WALLET" description="Kiểm một khoản sắp chuyển: đổi số tài khoản, người nhận lạ, số tiền bất thường. MIMI không chuyển tiền thay bạn."><KiemChuyenTienPage /></Page>} />
                <Route path="chi-ca-nhan" element={<Page noIndex path="/dashboard/chi-ca-nhan" title="Tách chi cá nhân — MIMI WALLET" description="Tách chi tiêu cá nhân khỏi chi phí kinh doanh khi hộ kinh doanh dùng chung một tài khoản ngân hàng."><TachChiCaNhanPage /></Page>} />
                <Route path="doc-bao-cao" element={<Page noIndex path="/dashboard/doc-bao-cao" title="Đọc báo cáo tài chính & tờ khai — MIMI WALLET" description="Tải báo cáo tài chính hoặc tờ khai thuế (Excel/CSV): MIMI nhận dạng, xếp từng chỉ tiêu và kiểm đẳng thức kế toán, ngay trên máy bạn."><DocBaoCaoPage /></Page>} />
                <Route path="viec-can-lam" element={<Page noIndex path="/dashboard/viec-can-lam" title="Việc cần làm — MIMI WALLET" description="Việc nhiều bước: tạm ngừng, hoá đơn sai, trả lời giải trình — MIMI hỏi từng câu, chuẩn bị giấy tờ, bạn tự nộp."><ViecCanLamPage /></Page>} />
                <Route path="tai-lieu" element={<Page noIndex path="/dashboard/tai-lieu" title="Tài liệu & Chứng từ — MIMI WALLET" description="Báo cáo, gói bằng chứng và công văn MIMI soạn, có phiên bản, nguồn và mã băm."><TaiLieuPage /></Page>} />
                <Route path="giay-to" element={<Page noIndex path="/dashboard/giay-to" title="Tạm dừng — MIMI WALLET" description="Tính năng đang tạm dừng."><TamDungPage /></Page>} />
                <Route path="dang-ky-kinh-doanh" element={<Page noIndex path="/dashboard/dang-ky-kinh-doanh" title="Tạm dừng — MIMI WALLET" description="Tính năng đang tạm dừng."><TamDungPage /></Page>} />
                <Route path="nhac-thue" element={<Page noIndex path="/dashboard/nhac-thue" title="Nhắc thuế — MIMI WALLET" description="Hạn nộp tờ khai theo quý và ngưỡng doanh thu năm, tính từ lịch kê khai và doanh thu thật."><NhacThuePage /></Page>} />
                <Route path="to-khai" element={<Page noIndex path="/dashboard/to-khai" title="Tờ khai thuế — MIMI WALLET" description="MIMI đọc sao kê và hồ sơ thuế của bạn, áp quy định trong kho văn bản Công báo rồi điền đúng mẫu tờ khai để bạn tự nộp."><ToKhaiPage /></Page>} />
                <Route path="ket-noi" element={<Page noIndex path="/dashboard/ket-noi" title="Kết nối — MIMI WALLET" description="Liên kết ngân hàng qua Cas hoặc tải tệp sao kê để MIMI đọc số liệu thật."><KetNoiPage /></Page>} />
                <Route path="tac-tu" element={<Page noIndex path="/dashboard/tac-tu" title="Ví cho agent — MIMI WALLET" description="Cho agent AI một khoá riêng để xin chi: bạn đặt hạn mức, duyệt từng khoản, MIMI không chuyển tiền và không đưa số tài khoản của bạn cho agent."><TacTuPage /></Page>} />
                <Route path="chinh-sach" element={<Page noIndex path="/dashboard/chinh-sach" title="Chính sách chi — MIMI WALLET" description="Hạn mức, ngưỡng cần duyệt và nhóm chi cho từng agent AI."><ChinhSachChiPage /></Page>} />
                <Route path="chi-phi-ai" element={<Page noIndex path="/dashboard/chi-phi-ai" title="Tạm dừng — MIMI WALLET" description="Tính năng đang tạm dừng."><TamDungPage /></Page>} />
                <Route path="invoices" element={<Page noIndex path="/dashboard/invoices" title="Hoá đơn — MIMI WALLET" description="Quản lý hoá đơn đầu ra, đối soát công nợ và theo dõi khoản phải thu của doanh nghiệp bạn theo thời gian thực."><InvoicesPage /></Page>} />
                <Route path="clients" element={<Page noIndex path="/dashboard/clients" title="Tạm dừng — MIMI WALLET" description="Tính năng đang tạm dừng."><TamDungPage /></Page>} />
                <Route path="reports" element={<Page noIndex path="/dashboard/reports" title="Tổng hợp dòng tiền — MIMI WALLET" description="Tiền vào, tiền ra theo tháng từ sao kê ngân hàng của doanh nghiệp bạn — chưa phải báo cáo tài chính."><ReportsPage /></Page>} />
                <Route path="chung-tu" element={<Page noIndex path="/dashboard/chung-tu" title="Chứng từ chi phí — MIMI WALLET" description="Khoản chi nào đã có hoá đơn, khoản nào chưa, và còn thiếu bao nhiêu để tính thuế theo lợi nhuận."><ChungTuPage /></Page>} />
                <Route path="settings" element={<Page noIndex path="/dashboard/settings" title="Cài đặt tài khoản — MIMI WALLET" description="Quản lý thông tin doanh nghiệp, bảo mật, gói dịch vụ và tuỳ chọn thông báo trong MIMI Wallet."><SettingsPage /></Page>} />
                <Route path="cashflow" element={<Page noIndex path="/dashboard/cashflow" title="Dòng tiền — MIMI WALLET" description="Phân tích dòng tiền vào ra theo ngày, tuần, tháng và dự báo thanh khoản 90 ngày cho doanh nghiệp bạn."><DashboardOverview /></Page>} />
                <Route path="doanh-thu-xac-minh" element={<Page noIndex path="/dashboard/doanh-thu-xac-minh" title="Doanh thu đã xác minh — MIMI WALLET" description="Lập báo cáo doanh thu từ sổ MIMI, ghi dấu thời gian công khai và gửi cho người bạn chọn, có hạn, thu hồi được."><DoanhThuXacMinhPage /></Page>} />
                <Route path="fintech" element={<Page noIndex path="/dashboard/fintech" title="Ngân hàng & thanh toán — MIMI WALLET" description="Liên kết ngân hàng để MIMI đọc tiền vào, tiền ra; nhận tiền bằng mã VietQR."><FintechPage /></Page>} />
                <Route path="vay-von" element={<Page noIndex path="/dashboard/vay-von" title="Vay vốn — MIMI WALLET" description="Đánh giá sẵn sàng vay từ dòng tiền thật và hồ sơ vay để bạn tự in, tự mang đi. MIMI không cho vay và không gửi hồ sơ cho ai."><TrongApp><VayVonPage /></TrongApp></Page>} />
                <Route path="tong-quan" element={<Page noIndex path="/dashboard/tong-quan" title="Tổng quan tài chính — MIMI WALLET" description="Dòng tiền 6 tháng, doanh thu so với ngưỡng, hạn thuế, khoản lớn và việc đang chờ bạn quyết — của công ty đang dùng."><TongQuanPage /></Page>} />
                <Route path="space/:id" element={<Page noIndex path="/dashboard/space" title="Workflow — MIMI WALLET" description="Workflow người + agent: sửa bằng chat, chốt rồi chạy, đo hiệu suất thật."><QuyTrinhPage /></Page>} />
                <Route path="space" element={<Page noIndex path="/dashboard/space" title="Agentic AI Space — MIMI WALLET" description="Giao việc cho agent bằng một câu: agent lập kế hoạch, dùng công cụ, giao việc cho nhau và dừng lại hỏi bạn ở chỗ cần người quyết."><AgenticSpacePage /></Page>} />
                <Route path="van-phong" element={<Page noIndex path="/dashboard/van-phong" title="Văn phòng kế toán — MIMI WALLET" description="Mọi khách bạn làm sổ ở một chỗ: đèn trạng thái, hạn thuế, tiền vào chờ xác nhận và việc các agent MIMI đang làm."><VanPhongPage /></Page>} />
                <Route path="co-hoi" element={<Page noIndex path="/dashboard/co-hoi" title="Cơ hội phát triển — MIMI WALLET" description="Dấu hiệu tăng trưởng của doanh nghiệp bạn từ dòng tiền thật và gói ngân hàng phù hợp. Chỉ chia sẻ khi bạn đồng ý và bấm Gửi."><TrongApp><CoHoiPage /></TrongApp></Page>} />
              </Route>
              <Route path="*" element={<Page noIndex path="/404" title="Không tìm thấy trang — MIMI WALLET" description="Đường dẫn bạn truy cập không tồn tại hoặc đã được chuyển đi. Quay lại trang chủ MIMI Wallet để tiếp tục."><NotFound /></Page>} />

            </Routes>
          </Suspense>
        </AuthInitializer>
      </Router>
    </TooltipProvider>
  </QueryClientProvider>
  </ThemeProvider>
  );
};

export default App;
