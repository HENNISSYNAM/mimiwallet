# Cổng AI miễn phí cho việc dựng / sửa workflow

Danh sách tham khảo (cộng đồng, đổi liên tục): `cheahjs/free-llm-api-resources`, `open-free-llm-api/awesome-freellm-apis`. Hạn mức và tên mô hình thay đổi — kiểm trên trang chính thức của từng nhà cung cấp trước khi dựa vào.

## Đã cài (chỉ chạy khi có khoá)
`agentic-space` thử lần lượt: **Groq → Cerebras → OpenRouter (Gemini Flash)**. Không có khoá nào → dựng bằng luật và nói rõ lý do.
```
supabase secrets set GROQ_API_KEY=...        # console.groq.com (miễn phí, có hạn mức theo phút / ngày)
supabase secrets set CEREBRAS_API_KEY=...    # cloud.cerebras.ai
# tuỳ chọn, nếu tên mô hình mặc định không còn:
supabase secrets set GROQ_MODEL=...  CEREBRAS_MODEL=...
```
Mặc định `llama-3.3-70b-versatile` (Groq) và `llama-3.3-70b` (Cerebras) — **chưa kiểm chứng còn sống**; lỗi 404 sẽ hiện trong tin của workflow kèm tên cổng.

## Giới hạn dữ liệu (quan trọng)
- Chỉ dùng cho dựng / sửa workflow: lời nhắn chỉ chứa mô tả việc và khung workflow, không có số liệu tài chính của khách.
- KHÔNG dùng cho chat với mèo, soạn báo cáo hay bất cứ lời nhắn nào có số liệu thật.
- Không dùng Google AI Studio bậc miễn phí: điều khoản cho phép dùng nội dung gửi lên để cải tiến sản phẩm và để người đọc duyệt (bật Cloud Billing đổi sang điều khoản trả phí).
- Bậc miễn phí có hạn mức rất nhỏ (hàng chục yêu cầu mỗi phút): đủ cho dựng workflow, không đủ để cả đám đông dùng cùng lúc.

## Không nạp tiền mà vẫn có AI chạy (cập nhật 01/12/2026)
Khi nào cổng miễn phí được dùng:
1. **Dựng / sửa workflow** — lời nhắn không có số liệu khách.
2. **Công ty minh hoạ (`la_demo`)** — dữ liệu giả lập, kể cả tài khoản giám khảo MoMo. Chat với mèo, soạn báo cáo trong tài khoản này được đi qua cổng miễn phí.
3. Công ty THẬT, có số liệu thật: KHÔNG qua cổng miễn phí; chỉ OpenRouter trả phí (hoặc Bedrock khi có khoá).

Cách bật (người vận hành tự đặt secret):
```
supabase secrets set GROQ_API_KEY=...            # console.groq.com
supabase secrets set CEREBRAS_API_KEY=...        # cloud.cerebras.ai
supabase secrets set OPENROUTER_FREE_MODEL=<id kết thúc bằng :free>   # chạy không cần nạp tín dụng OpenRouter (tên mô hình đổi liên tục, tự kiểm trên openrouter.ai/models)
```
Tự chạy mô hình mở (Ollama / vLLM) trên máy hoặc VPS của bạn rồi mở HTTPS: miễn phí tiền API và dữ liệu không ra ngoài, nhưng cần máy bật liên tục — chưa tích hợp.
