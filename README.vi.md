# Báo lũ bản

Đọc bản tin lũ quét, sạt lở đất rồi soạn tin nhắn ngắn cho từng xã, và đối chiếu từng tin với bản tin gốc trước khi có người duyệt.

[English](README.md)

> **Bản thử nghiệm, tháng 12 năm 2026.** Chưa có người dùng và không gửi tin cho ai. Khi có thiên tai thật, hãy theo bản tin chính thức và chính quyền địa phương.

## Vì sao làm

Trung tâm Dự báo khí tượng thủy văn quốc gia đăng bản tin lũ quét, sạt lở đất dưới dạng tệp PDF. Một bản tin có thể gồm nhiều tỉnh. Cấp độ rủi ro dễ bị đọc nhầm: "Cấp 1; TP. Đà Nẵng: Cấp 2; TP. Huế: Cấp 3" nghĩa là mọi nơi cấp 1, trừ hai thành phố. Người ở bản vùng cao chỉ cần một câu về đúng xã mình.

Mô hình ngôn ngữ viết được câu đó. Nó cũng có thể đổi cấp độ, địa danh hoặc giờ, và ở đây lỗi như vậy có thể gây hại cho người dân. Vì vậy dự án coi mọi bản nháp là chưa đáng tin, dù ai viết.

Cuối tháng 10 năm 2025, mưa lũ ở Quảng Trị làm ngập hơn 1.200 nhà, ghi nhận 21 điểm sạt lở (VnEconomy, ngày 31/10/2025).

## Đã chạy được

1. **Đọc:** `src/parse.js` nhận nội dung bản tin và tìm loại thiên tai, tỉnh, xã, cấp độ rủi ro của từng tỉnh, lượng mưa và giờ hết hiệu lực. Nếu thiếu hoặc mâu thuẫn, chương trình từ chối bản tin và nói lý do, không đoán.
2. **Soạn:** một mẫu câu cố định viết tin nhắn. `src/grok.js` có thể nhờ Grok soạn thay.
3. **Đối chiếu:** `src/check.js` so bản nháp với bản tin theo tám điểm: cấp độ, địa danh, giờ hết hiệu lực, lượng mưa, loại thiên tai, số bản tin, cảnh báo còn hiệu lực không, và câu chữ có làm nhẹ nguy hiểm không.
4. **Duyệt:** bản nháp sai một điểm thì không duyệt được, và phải có tên người duyệt.

Trang web cho xem cả bốn bước với bản tin mẫu tự đặt ra. Các nút trên trang đưa một lỗi thường gặp vào bản nháp để thấy điểm nào phát hiện ra lỗi.

## Chạy thử

Cần Node.js 20 trở lên, không phải cài thêm gì.

```sh
npm test
npm start    # rồi mở http://localhost:8080 (dùng Python 3)
node bin/cli.js samples/nhieu-tinh.txt "Quảng Trị" "Tà Rụt"
```

Để Grok soạn bản nháp:

```sh
XAI_API_KEY=... node bin/cli.js samples/nhieu-tinh.txt "Quảng Trị" "Tà Rụt" --grok
```

## Chưa chứng minh được

- Phần gọi Grok viết theo tài liệu của xAI và mới thử với câu trả lời giả. Chưa chạy với Grok thật.
- Phần đọc được thử trên trích đoạn của bảy bản tin thật (tháng 8 và tháng 9 năm 2026, tháng 10 và tháng 11 năm 2025). Một công cụ AI chép các trích đoạn từ tệp PDF, chưa có người đối chiếu bằng tay. Bản tin trình bày khác có thể không đọc được.
- Phải dán nội dung vào. Chương trình chưa đọc tệp PDF.
- Trong một tỉnh, bản tin chia xã thành các nhóm bằng dấu chấm phẩy mà không nói nhóm nghĩa là gì. Chương trình giữ tên xã và không tự diễn giải các nhóm.
- Phần đối chiếu chỉ tìm những kiểu lỗi đã biết và có thể bỏ sót lỗi khác, nên người duyệt phải đọc từng tin.
- Lời khuyên an toàn trong mẫu câu cần cơ quan phòng chống thiên tai địa phương xem lại.

## Kế hoạch, và Grok dùng vào đâu

1. Thu thập bản tin công khai đã phát và đối chiếu bằng tay một bộ thử.
2. Cho Grok soạn tin từ bộ đó, rồi công bố tỉ lệ sai cấp độ, địa danh, giờ, so với mô hình khác và mẫu câu cố định.
3. Dùng Grok Build để thêm phần đọc PDF và các loại bản tin khác.
4. Thử xem người dân hiểu tin đến đâu, sau đó đề xuất thí điểm nhỏ với các xã ở Quảng Trị. Hiện chưa có xã nào đồng ý.

Tin nhắn tiếng Bru - Vân Kiều, cuộc gọi tự động và loa bản sẽ làm sau, và chỉ làm khi có người dịch trong cộng đồng.

## Người thực hiện

ThS. Hoàng Anh Vũ, ngành Khoa học môi trường, giảng viên Bộ môn Sinh học - Môi trường, Viện Nông nghiệp và Môi trường, Trường Đại học Quảng Bình. Giảng dạy có thủy văn và tai biến môi trường. Công trình đã công bố có nghiên cứu các yếu tố ảnh hưởng đến trượt lở đất ở huyện Phú Lộc, Thừa Thiên Huế bằng GIS và bản đồ nguy cơ ngập thành phố Đồng Hới bằng QGIS (2017). [Trang giảng viên](https://llkh.qbu.edu.vn/llkh/gv-ths-hoang-anh-vu-2/)

Đây là dự án cá nhân, không phải dịch vụ của trường hay của cơ quan nhà nước. Phiên bản mã đầu tiên được viết với trợ lý lập trình AI.

## Giấy phép

MIT, xem [LICENSE](LICENSE). Bản tin thuộc về cơ quan phát hành.
