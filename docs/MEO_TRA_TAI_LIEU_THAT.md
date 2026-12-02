# Mèo trả TÀI LIỆU THẬT (02/12/2026)

Trước đây mỗi bước agent trong workflow chỉ trả MỘT CÂU tóm tắt. Từ 02/12/2026, mỗi bước agent dựng và lưu TỆP THẬT từ số liệu thật của công ty;
tệp tải được; cuối quy trình có "Báo cáo tổng hợp đầu cuối". Bước agent chỉ thành "Đã làm xong" khi tệp của nó đã lưu được — lưu lỗi thì bước báo lỗi rõ ràng.

**Luật cứng (không đổi):** mọi tệp là BẢN NHÁP / ĐỀ XUẤT. MIMI không nộp tờ khai, không gửi thư / email, không chuyển tiền, không xoá. Các việc đó vẫn là bước NGƯỜI
(hoặc có người duyệt); tệp chỉ là hồ sơ hỗ trợ người làm. Công ty `la_demo` → mọi tệp ghi "DỮ LIỆU MẪU". Số tài khoản đối tác chỉ còn 4 số cuối; không có số tài khoản nguồn, khoá, token.

## Bước → công cụ thật → tệp tạo ra

| Bước (công cụ) | Tệp tạo ra | Nguồn dữ liệu | Giới hạn thật |
|---|---|---|---|
| Đọc sao kê (`doc_sao_ke`) | **Bảng giao dịch ngân hàng** .xlsx: ngày, vào/ra, số tiền, đối tác, TK đối tác (4 số cuối), nội dung, trạng thái phân loại; dòng tổng vào / ra / chênh | `transactions` 30 ngày (cùng nguồn các công cụ khác) + `revenue_classifications` + hàng duyệt | Chỉ giao dịch đã liên kết / tải lên; không có giao dịch → bước báo "chưa có giao dịch", không tạo tệp rỗng |
| Phân loại tiền vào (`phan_loai_tien_vao`) | **Bảng phân loại tiền vào kèm bằng chứng** .xlsx: khoản, nhóm đề xuất, nguồn bằng chứng, mức chắc chắn, lý do, "cần người duyệt: Có"; sheet theo nhóm | Hàng duyệt của Văn phòng (`docDanhMucKhach`) | Chỉ ĐỀ XUẤT; sổ chỉ đổi khi người duyệt. Không còn khoản chờ → tệp ghi rõ "chưa có dữ liệu" |
| Hoá đơn chưa thu (`hoa_don`) | **Hoá đơn chưa thu và quá hạn** .xlsx: chi tiết + tuổi nợ + tổng; sheet theo nhóm tuổi nợ | `invoices` (pending / overdue) | Chỉ hoá đơn bán ra trong MIMI |
| Đối soát (`doi_soat_sao_ke`) | **Bảng đối soát tiền về và hoá đơn** .xlsx 4 sheet: Khớp chắc · Cần xem · Hoá đơn chưa thấy tiền · Tiền vào chưa khớp | Tiền vào 90 ngày + hoá đơn chưa thu, chấm điểm `doi-soat/cham-diem.ts` | Chỉ đề xuất khớp; không ghi sổ |
| Quét bất thường (`quet_bat_thuong`) | **Báo cáo khoản chi bất thường** .xlsx (tóm tắt + chi tiết: dấu hiệu, lý do có số, hành động khuyến nghị) + **tóm tắt một trang** .html | `bat-thuong/doc-db.ts` (30 ngày so lịch sử 180 ngày) | Mô tả "dấu hiệu", không kết luận gian lận; không chặn / không huỷ giao dịch |
| Tìm trả trùng (`tim_tra_trung`) | **Báo cáo khoản chi nghi trả trùng** .xlsx + tóm tắt .html | Khoản chi 60 ngày | Cùng người nhận + số tiền trong 7 ngày; người kiểm hoá đơn gốc mới kết luận |
| Lịch thuế / Soạn tờ khai (`lich_thue`, `kiem_to_khai`) | **Tờ khai bản nháp theo mẫu** .xlsx (chỉ tiêu, bảng kê, cách tính & căn cứ, phần còn thiếu) + **bản in** .html + **Bảng kê căn cứ doanh thu** .xlsx + **Bộ hồ sơ nộp bản nháp** .html (cổng nộp, chuẩn bị, các bước, sau khi nộp) | `_shared/luat/to-khai.ts` (`soanToKhai`, mẫu 01/CNKD, 01/TKN-CNKD theo TT 50/2026 / TT 89/2026) + doanh thu từng quý + hồ sơ thuế + danh bạ cổng cơ quan | Bản nháp để đối chiếu. **KHÔNG gọi `/tvan/tax-return/send`, không lưu `to_khai_nhap`, không trừ lượt xuất, không tra MST ngoài.** Không soạn được → tệp nói rõ lý do và phần còn thiếu. Bảng kê căn cứ là theo quý / nguồn, chưa liệt kê từng giao dịch cấu thành |
| Soạn văn bản (`soan_van_ban`) | Theo tên bước: **Báo cáo cho giám đốc** .html · **Biên bản** .html · **Thư nhắc nợ bản nháp** .txt (mỗi khách quá hạn một thư, ghi rõ CHƯA GỬI) | Con số lấy từ `so_lieu` của các tệp bước trước và hoá đơn quá hạn; mô hình chỉ viết LỜI DẪN | Lời dẫn của mô hình có số không có trong dữ liệu → bị bỏ, dùng mẫu không-AI. Không có mô hình / hết xu → vẫn soạn bằng mẫu. Thư không có email người nhận (MIMI không gửi) |
| Khi cả quy trình xong | **Báo cáo tổng hợp đầu cuối** .xlsx: Tổng quan · Các bước · Số liệu chính · Tài liệu đã tạo · Việc của người + chép nguyên sheet của mọi tệp xlsx đã tạo | Kết quả lượt chạy + tệp đã lưu (đọc lại từ Storage) | Tạo lỗi → Thư ký nói thật, vẫn kèm các tệp đã có |
| Bước NGƯỜI (nộp tờ khai, chuyển tiền, gửi, xoá) | Không có tệp "đã làm"; Mèo Thư ký báo "Đến lượt anh/chị" kèm **tài liệu hỗ trợ của các bước trước** và ghi rõ người tự làm | — | MIMI không làm thay |

Chạy lại workflow ghi đè tệp cùng bước (cùng đường dẫn); lịch sử các lần chạy trước vẫn ở bảng `lan_chay_quy_trinh`, tệp thì chỉ giữ bản mới nhất.

## Lưu trữ và quyền

- Tệp: bucket Storage **riêng tư** `tai-lieu-quy-trinh`, đường dẫn `<company_id>/<quy_trinh_id>/<nut_id>-<ten>.<loai>`. Không có policy nào trên `storage.objects` cho bucket này: client không đọc / ghi trực tiếp.
- Danh sách: bảng `tai_lieu_quy_trinh` (RLS: chỉ thành viên / chủ công ty được SELECT; mọi ghi do service role).
- Tải: hành động `qt_tai_lieu_url` của `agentic-space` kiểm người gọi làm sổ cho công ty đó rồi cấp **URL ký 10 phút** (trần 15 phút). Công ty khác → 404.
- Tin của mèo mang chip tệp (`tin_quy_trinh.tai_lieu`); `lan_chay` mang tham chiếu tệp + `so_lieu` (tối đa 12 chỉ số) để bước sau dùng đúng số trong tệp.

## Chat tự do

Người nhắn bình thường với các mèo; tin KHÔNG còn bị hiểu cứng là lệnh sửa. Hành động `qt_chat` (nhóm workflow) — tin của người **luôn được lưu trước**, rồi phân loại ý định bằng luật (`quy-trinh/tro-chuyen.ts`, không tốn xu, không cần mô hình):

| Ý định | Ví dụ | Việc mèo làm |
|---|---|---|
| Hỏi / trò chuyện (mặc định) | "mình xong được cái gì nhể", "đang chờ ai?", "cho mình xem tài liệu", "số này lấy từ đâu", "Mèo Thuế làm gì" | Trả lời bằng dữ liệu thật: trạng thái từng bước, kết quả, tài liệu (kèm chip Tải xuống), lý do bước kẹt, ai đang chờ. Thiếu dữ liệu → nói thẳng. Mèo được gọi đích danh trả lời; còn lại Mèo Thư ký |
| Sửa workflow (chỉ khi chắc: động từ sửa ở đầu câu + nói về bước / duyệt) | "thêm bước CFO duyệt nếu trên 200 triệu", "bỏ bước nhắc khách" | Không chạy: áp ngay. Đang chạy: **không 409** — ghi vào hàng chờ (`quy_trinh.sua_cho`, tối đa 5) và báo; nhắn "áp dụng sửa" khi chạy xong để áp |
| Chạy lại / thử lại | "chạy lại", "thử lại đi" | Làm thật như bấm nút (đang chạy thì thử lại các bước kẹt) |
| Duyệt / từ chối | "duyệt đi" | KHÔNG duyệt; chỉ đúng thẻ "Đến lượt bạn" và nút Duyệt |
| Chuyển tiền, nộp, gửi ra ngoài, xoá | "chuyển tiền đi", "gửi mail nhắc khách đi" | KHÔNG làm; chỉ bước NGƯỜI tương ứng trong quy trình |
| Hỏi bí mật | "số tài khoản nguồn / mật khẩu / OTP / api key là gì" | Từ chối, chỉ nơi người đã có quyền xem |
| Xã giao | "xin chào", "cảm ơn" | Đáp ngắn |

Chat gửi được ở MỌI trạng thái (nháp, đang chạy, chờ người, xong, lỗi); lỗi nội bộ cũng thành một câu mèo nói thật, không thẻ lỗi đỏ. Chat riêng từng mèo (`meo_gui`) cũng chặn cứng 3 loại: bí mật, bảo duyệt, bảo chuyển tiền / nộp / gửi / xoá — trả lời cố định, không gọi mô hình. Giới hạn tốc độ: `qt_chat` thuộc nhóm ghi của `gioi-han.ts` (12 lần / phút, 200 / giờ).
Giao diện: ô nhập luôn bật, gợi ý nhanh dưới ô nhập ("Xong được những gì?", "Đang chờ ai?", "Cho mình xem tài liệu"), mục "Tài liệu của quy trình" liệt kê theo bước.

## Dùng để chỉnh lời TVC / hồ sơ thi

Nói được: "mỗi bước mèo làm xong đều giao một tệp thật (Excel / bản in) làm từ số liệu thật của công ty, mở ra cộng lại khớp; cuối quy trình có báo cáo tổng hợp".
Không nói: "mèo nộp tờ khai", "mèo gửi thư nhắc nợ", "mèo duyệt / chuyển tiền" — mọi thứ là bản nháp, người làm bước nộp / gửi. Không nói "tờ khai đã đúng": tệp ghi rõ phần còn thiếu / cần xem. Chưa có: file .docx / .pdf (hiện là .html in được → Ctrl+P → PDF); bảng kê căn cứ chưa liệt kê từng giao dịch.

## Cần "đẩy" (theo thứ tự)

1. Migration `supabase/migrations/20261202090000_tai_lieu_quy_trinh.sql` (bucket + bảng + cột `tin_quy_trinh.tai_lieu`, `quy_trinh.sua_cho`) — **TRƯỚC** khi deploy function.
2. Deploy `agentic-space`.
