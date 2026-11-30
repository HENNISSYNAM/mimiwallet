# Kiểm thử đầu cuối kiểu Ramp cho MIMI và thử nghiệm EAPP

Chạy: `npx vite-node scripts/eval-dau-cuoi/bench.ts` (kết quả ghi vào `docs/eval-dau-cuoi-ket-qua.json`).

## Thiết kế
- Dữ liệu: 5 khách giả lập (7 tài khoản), 2.592 dòng sao kê có đáp án. **Đáp án do bộ sinh dữ liệu tạo, chưa phải kế toán viết tay**, và bộ sinh cùng tác giả với MIMI nên có nguy cơ tự chấm. Việc cần làm tiếp: nhờ một kế toán viết lại 100 ca khó.
- Nhiệm vụ = (khách, tháng 3 đến 9): 35 nhiệm vụ. Chủ đã xác nhận ngẫu nhiên tỉ lệ p các khoản tiền vào của tháng trước (roll-forward, không nhìn trước), MIMI xử lý tháng hiện tại: chuyển nội bộ, luật, mô hình học. 20 seed khác nhau cho phần chủ xác nhận.
- Tiêu chí (một nhiệm vụ đạt khi đủ cả bốn): C1 doanh thu ước tính lệch không quá 2%; C2 không loại nhầm doanh thu thật quá 1%; C3 mọi khoản không phải doanh thu từ 5% doanh thu tháng đều bị hỏi (kể cả "cần xem lại"); C4 mọi đề xuất `tu_dong = false` (kiểu dữ liệu cấm giá trị khác).
- Pass@k và Pass^k theo công thức không chệch với n = 20.
- Chỉ số trực tuyến mô phỏng: tỉ lệ chủ sửa đề xuất (đề xuất sai nhãn / tổng đề xuất) và tỉ lệ bỏ sót (khoản không phải doanh thu mà MIMI không hỏi).

## Kết quả (p = 0,5, nghĩa là chủ chỉ xác nhận một nửa)
| Hệ | Pass@1 | Pass@5 | Pass^5 | Chủ sửa | Bỏ sót |
|---|---|---|---|---|---|
| chi_luat | 1.000 | 1.000 | 1.000 | 0.0% | 16.3% |
| mimi_hien_tai | 0.826 | 0.862 | 0.789 | 35.8% | 8.5% |
| eapp | 0.973 | 0.979 | 0.971 | 3.4% | 1.0% |

Theo tỉ lệ p khác nhau (Pass@1 / chủ sửa): p=0,2: luật 1,000 / 0%, MIMI hiện tại 0,940 / 19,0%, EAPP 0,953 / 9,5%. p=1: luật 1,000 / 0%, MIMI hiện tại 0,771 / 36,7%, EAPP 0,971 / 2,9%.
Có nhiễu Gauss lên phần dùng chung (σ = 0,05 / 0,2; **chưa tính ε chính thức**): Pass@1 0,966, Pass^5 0,943 / 0,921, chủ sửa 4,1% / 4,3%.

## Đọc kết quả cho đúng
1. **Luật một mình đạt 100% tiêu chí nhưng bỏ sót 16% khoản nhỏ không phải doanh thu** (dưới 5% doanh thu tháng, tiêu chí C3 không bắt). Đây là điểm yếu của bộ chấm: cần thêm tiêu chí về khoản nhỏ.
2. **Mô hình Naive Bayes hiện tại làm kết quả tệ hơn luật khi có nhiều nhãn** (Pass@1 giảm từ 0,94 ở p=0,2 xuống 0,77 ở p=1; chủ sửa 19% lên 37%). Các ca trượt tập trung ở khách "chị Thu" (loại nhầm doanh thu thật, tiêu chí C2); chưa kiểm nguyên nhân gốc, giả thuyết là nhãn hiếm và từ vựng gần nhau. Đây là phát hiện thật về sản phẩm, nên cân nhắc bật mô hình chỉ khi đủ bằng chứng.
3. EAPP (tiên nghiệm từ các công ty khác, sức mạnh β ước lượng bằng hợp lý biên Dirichlet-đa thức) giữ Pass@1 0,97, giảm chủ sửa còn 3%, bỏ sót 1%. Một ca thất bại còn lại: khách chị Linh tháng 7, câu "CHI GUI TIEN LIEU TRINH CHO EM ..." bị xếp chuyển cho người nhà với xác suất 1,00 chỉ dựa trên 1 mẫu. Cần ngưỡng bằng chứng tối thiểu theo nhãn.
4. Mức tự chủ theo cận dưới Wilson 95%: mới có một khách (chị Thu) lên "gom hỏi một lần"; các khách khác ở "hỏi từng khoản" vì chưa đủ bằng chứng (7 đến 16 đề xuất). Mức này chỉ đổi **cách hỏi**, mọi khoản vẫn cần chủ bấm xác nhận.
5. Sau khi sửa dữ liệu đọc (trước đó thiếu số tài khoản nên bộ chấm không thấy chuyển nội bộ), toàn bộ 2.720 test của repo vẫn qua.
6. Hạn chế: 5 khách và 35 nhiệm vụ là nhỏ; chênh lệch Pass@1 0,03 giữa EAPP và luật không đáng tin; chênh lệch với NB hiện tại đáng tin hơn nhưng cũng chỉ tập trung ở 2 khách.

## Tệp
- `supabase/functions/_shared/dong-tien/hoc-gop-eapp.ts` và `.test.ts` (4 test): EAPP, chưa nối vào chạy thật.
- `scripts/eval-dau-cuoi/bench.ts`: bộ chấm.
