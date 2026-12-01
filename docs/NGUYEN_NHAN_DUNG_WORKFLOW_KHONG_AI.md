# Vì sao dựng / sửa workflow từ prompt không dùng được AI (điều tra 30/11/2026)

## Kết luận
Không phải do thiếu khoá, hết xu hay JSON sai khuôn. **Cả hai cổng mô hình mà `agentic-space` thử đều thất bại ở MỌI lần gọi:**

| Cổng | Kết quả thật trong `lan_goi_mo_hinh` (22/11 → 30/11) |
|---|---|
| Amazon Bedrock `apac.amazon.nova-lite-v1:0` | HTTP **403** sau ~270 ms, mọi lần (khoá sandbox hết hạn / không đủ quyền) |
| Stali `gpt-5.6-sol` | HTTP **504** sau đúng **25 000 ms**, mọi lần (chạm trần thời gian `taoHoi`) |
| OpenRouter (`OPENROUTER_API_KEY` **có** trong secrets) | **không bao giờ được gọi** |

Vì `chonCongMoHinh` chỉ trả MỘT cổng theo thứ tự ưu tiên (Stali → Lovable → OpenRouter) nên có khoá Stali là OpenRouter bị bỏ qua. Dòng chữ trong mã ("Production chạy OpenRouter") đã lỗi thời từ khi thêm `STALI_API_KEY` (26/09).

## Đã kiểm lần lượt (theo yêu cầu)
- (a) Biến môi trường: secret của Supabase dùng chung cho mọi hàm, nên `agentic-space` và `tro-ly` thấy cùng bộ (`BEDROCK_*`, `STALI_*`, `OPENROUTER_*`; không có `LOVABLE_API_KEY`). Không phải nguyên nhân.
- (b) Xu: sổ `so_xu` của các công ty còn hàng trăm đến hàng nghìn xu. Không phải nguyên nhân.
- (c) Timeout 25 giây: **đây là nguyên nhân với Stali** (504 đúng 25 s).
- (d) JSON sai khuôn: chưa từng xảy ra vì chưa có phản hồi nào để đọc.

## Sửa
1. `cacCongMoHinh` (nha-cung-cap.ts): thử Lovable (nếu có khoá) rồi Stali; **bỏ OpenRouter theo quyết định của chủ sản phẩm**. Vì Stali 504 đúng ở trần 25 s, `taoHoi` cho mỗi cổng tới 50 s.
2. Lỗi nói rõ từng cổng: "không cổng mô hình nào trả lời (bedrock 403, openrouter …, stali 504)" hiện trong tin của workflow (cả dựng lẫn sửa) — hết thất bại im lặng.
3. Sửa bằng lời có đường dự phòng không cần AI (`sua-bang-luat.ts`): "bỏ bước …", "thêm bước …"; luật cứng vẫn do `apPhuongAn` (gửi ra ngoài luôn qua người duyệt).
4. Mẫu thư viện chỉ phủ một phần: tin đầu liệt kê việc **không** được phủ.

## Chưa kiểm chứng được
Stali có trả lời trong 50 s hay không: chưa thử gọi thật (cần deploy rồi tạo workflow bằng prompt và xem `lan_goi_mo_hinh`). Bedrock vẫn 403 (khoá hết hạn). Nếu Stali vẫn lỗi thì dựng/sửa chạy bằng luật và tin trong workflow ghi mã lỗi từng cổng.

## Cập nhật 01/12/2026
Stali vẫn 504 sau đúng 50 s khi dựng (thử trên production). Chủ sản phẩm chọn **OpenRouter + Gemini Flash** cho việc dựng/sửa workflow: `cacCongMoHinh` chỉ còn cổng này, mô hình cố định `google/gemini-2.5-flash`, trần 25 s. Stali và Bedrock không còn nằm trong đường dựng/sửa (Bedrock vẫn 403).

## Cập nhật 01/12/2026 (lần thử OpenRouter)
`lan_goi_mo_hinh`: OpenRouter `google/gemini-2.5-flash` trả **HTTP 402 (Payment Required)** sau 248 ms — **tài khoản OpenRouter hết tín dụng**, không phải lỗi mã. Hiện cả ba cổng trả phí đều chết: Bedrock 403 (khoá hết hạn), Stali 504 (quá thời gian), OpenRouter 402 (hết tín dụng). Cần nạp tín dụng OpenRouter, hoặc đặt khoá Groq / Cerebras miễn phí (chỉ cho dựng / sửa workflow), hoặc tạo lại khoá Bedrock.
Cổng miễn phí chỉ nằm ở đường dựng / sửa workflow (`taoHoi(db, true)`); chat với mèo và các bước có số liệu thật KHÔNG đi qua chúng.
