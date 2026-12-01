# Nối Google Workspace vào workflow bằng máy chủ MCP mã nguồn mở

Dùng `taylorwilsdon/google_workspace_mcp` (MIT) — https://github.com/taylorwilsdon/google_workspace_mcp. MIMI không tự viết phần gọi API Google.

## Chạy máy chủ
- Docker, cổng 8000, `--transport streamable-http` (đường dẫn thường là `/mcp`, kiểm lại trong tài liệu của dự án).
- Đặt sau HTTPS công khai (MIMI chỉ nối HTTPS và chặn địa chỉ nội bộ).
- OAuth: tạo project Google Cloud, bật Gmail / Calendar / Drive / Sheets / Docs API, tạo OAuth client Web; đặt `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `MCP_ENABLE_OAUTH21=true` cho đa người dùng. Chưa kiểm chứng chế độ đa người dùng — thử trước khi dùng thật.
- **Bắt đầu bằng `--read-only`** (và `--tool-tier core`): máy chủ chỉ cho đọc, nên dù workflow sai cũng không gửi mail hay ghi file. Bỏ `--read-only` chỉ khi đã kiểm cổng duyệt.
- Chế độ Testing của Google: tối đa 100 tài khoản thử, token sống 7 ngày; mở cho người ngoài cần Google xét duyệt các quyền Gmail / Drive.

## Nối trong MIMI
Ở bước cần Google: dán URL máy chủ (`https://…/mcp`) + khoá bearer vào ô kết nối của bước, chọn kiểu MCP. Luật cứng giữ nguyên: bước không phải "chỉ đọc" luôn có người duyệt trước.

## CHƯA làm / chưa kiểm chứng
- README của dự án không liệt kê tên công cụ và tham số (chỉ ví dụ `search_gmail_messages`, `get_drive_file_content`, `get_events`; tham chiếu đầy đủ ở workspacemcp.com/docs). `goiKetNoi` hiện gọi MCP với tham số chung `{ buoc, yeu_cau }`, **chưa khớp tham số riêng** của từng công cụ Google → chưa gọi được công cụ Google thật. Việc kế tiếp: đọc tài liệu công cụ, thêm bảng ánh xạ bước → (tên công cụ, tham số) trong `ket-noi.ts`, phân loại đọc / ghi từng công cụ.
- Chưa có Client ID: không thể thử OAuth thật.
