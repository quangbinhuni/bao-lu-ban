# Cảnh Báo Thiên Tai Bão Lũ

Bản đồ tình hình lũ, sạt lở, bão của từng xã trên cả nước, đi cùng phần đọc bản tin chính thức để soạn tin nhắn ngắn cho đúng một xã. Tới ngày 25/12/2026 dự án mang tên Báo lũ bản.

[Mở ứng dụng](https://quangbinhuni.github.io/bao-lu-ban/) · [Phần đọc bản tin](https://quangbinhuni.github.io/bao-lu-ban/ban-tin/) · [Bản tiếng Anh](https://quangbinhuni.github.io/bao-lu-ban/en/) · [README in English](README.md)

> **Bản thử nghiệm, tháng 12 năm 2026.** Công cụ tham khảo, không thay thông báo chính thức. Khi có thiên tai thật, hãy theo bản tin chính thức và chính quyền địa phương, và gọi 112 khi cần cứu.

## Bản đồ cả nước

Bản đồ Việt Nam tô màu theo tình hình lúc này: lũ quét, sạt lở, lũ sông, mưa, gió, sóng biển, bão, động đất. Đủ 34 tỉnh, thành phố và 3.321 xã, phường, đặc khu, gồm Hoàng Sa và Trường Sa. Có lớp ảnh vệ tinh, mô phỏng nước dâng ở ba vùng và nút cầu cứu.

- `ban-do/risk.js`: mọi ngưỡng. `ban-do/hot.js`: gom tình hình theo tỉnh và đảo. `ban-do/country.js`, `ban-do/vnmap.js`: bản đồ đầu trang. `ban-do/khung.js`: khung bốn mục (Bản đồ, Cảnh báo, Đã lưu, Chuẩn bị), tờ lớp bản đồ, túi khẩn cấp. `ban-do/sky.js`: ảnh vệ tinh. `ban-do/sources.js`: nơi lấy số liệu. `ban-do/places.js`: danh sách xã và tìm xã. `ban-do/points.js`: các điểm đọc sông có ngưỡng tính sẵn. `ban-do/flood.js`: mô hình nước dâng. `ban-do/sos.js`: tin cầu cứu.
- `maps/xa.json`, `maps/xa/`, `maps/vn.json`: tên và ranh giới xã, tỉnh, đảo, đã rút gọn để tải nhanh. Đất liền láng giềng ở ngoài khung (mục `around`) lấy từ Natural Earth, chỉ để làm nền.
- `server/Code.gs`: nơi nhận thư diễn tập, chạy bằng Google Apps Script, chỉ gửi về hộp thư của người triển khai.

### Khi nào hiện nút cầu cứu
Chỉ khi máy đã đo được vị trí (sai số tối đa 3 km) và xã ở đó đang ở mức Nguy hiểm hoặc Rất nguy hiểm. Xem xã khác không làm nút đổi theo. Mất mạng hay thiếu số liệu giữa chừng thì nút được giữ, tối đa 24 giờ sau lần báo nguy hiểm cuối khi mở lại trang. Lúc thường dòng gọi 112 nằm ở đầu mục Chuẩn bị.

## Vùng dễ ngập

Lớp này cho biết nước lũ có thể tới đâu, không phải tình hình lúc này, và không làm thay đổi mức nguy hiểm. Nó ghép bản đồ nguy cơ lũ sông của Trung tâm Nghiên cứu chung châu Âu (JRC, giấy phép CC BY 4.0) với đất cao không quá 2 m so với sông suối gần nhất (số liệu HAND của ASF, từ địa hình Copernicus 30 m). So với ảnh ra-đa của bảy vùng ngập năm 2024 và 2025, 97 tới 100% nước lũ nằm trong vùng tô màu; vùng tô cũng khá rộng, và chưa tính đê, cống, nước biển dâng. Cách tính ở `tools/ngap.js`.

## Điểm nóng

Lớp này hiện những chỗ mà cảm biến VIIRS trên vệ tinh NOAA-20 và NOAA-21 thấy nóng từ hôm qua tới giờ, đọc thẳng từ NASA GIBS, không cần khóa. Các điểm cách nhau dưới 1 km được gộp làm một, điểm có độ tin cậy thấp thì bỏ. Chạm vào một chấm để xem giờ thấy, xã, nền đất (ESA WorldCover 2021) và trong bảy ngày trước có bao nhiêu ngày cũng nóng. Chỗ nóng có thể là cháy rừng, đốt nương, đốt rơm rạ hoặc nhà máy, nên đây là số liệu vệ tinh, không phải cảnh báo cháy rừng, và không làm thay đổi mức nguy hiểm. Mỗi ngày chỉ có khoảng hai lượt bay, số liệu về chậm tới ba giờ; lửa nhỏ, lửa dưới mây hoặc giữa hai lượt bay thì không thấy. Mã ở `ban-do/fire.js`.

## Hai tiếng, một giao diện

- `/` tự chọn: máy đặt múi giờ Việt Nam thì hiện tiếng Việt, nơi khác hiện tiếng Anh. Việc chọn làm ngay trên máy, không tra địa chỉ mạng.
- `/vi/`, `/en/` là địa chỉ riêng của từng tiếng; phần đọc bản tin ở `/ban-tin/` và `/bulletin/`.
- Bấm nút đổi tiếng thì lựa chọn đó luôn được giữ. Nhiều máy Windows ở Việt Nam báo múi giờ Bangkok, nên với múi giờ này trang xem thêm trình duyệt có dùng tiếng Việt không.
- Năm trang do `tools/pages.mjs` viết ra từ một mẫu. Sau khi sửa chữ, màu hay tệp nào, chạy `npm run pages` rồi `npm test`.
- Bốn mức nguy hiểm tiếng Anh luôn là *No danger seen*, *Caution*, *Dangerous*, *Very dangerous*. Tin nhắn cầu cứu ở cả hai bản đều bằng tiếng Việt.

## Phần đọc bản tin: vì sao làm

Trung tâm Dự báo khí tượng thủy văn quốc gia đăng bản tin lũ quét, sạt lở đất dưới dạng tệp PDF. Một bản tin có thể gồm nhiều tỉnh. Cấp độ rủi ro dễ bị đọc nhầm: "Cấp 1; TP. Đà Nẵng: Cấp 2; TP. Huế: Cấp 3" nghĩa là mọi nơi cấp 1, trừ hai thành phố. Người ở bản vùng cao chỉ cần một câu về đúng xã mình.

Mô hình ngôn ngữ viết được câu đó. Nó cũng có thể đổi cấp độ, địa danh hoặc giờ, và ở đây lỗi như vậy có thể gây hại cho người dân. Vì vậy dự án coi mọi bản nháp là chưa đáng tin, dù ai viết.

Cuối tháng 10 năm 2025, mưa lũ ở Quảng Trị làm ngập hơn 1.200 nhà, ghi nhận 21 điểm sạt lở (VnEconomy, ngày 31/10/2025).

### Đã chạy được

1. **Đọc:** `src/parse.js` nhận nội dung bản tin và tìm loại thiên tai, tỉnh, xã, cấp độ rủi ro của từng tỉnh, lượng mưa và giờ hết hiệu lực. Nếu thiếu hoặc mâu thuẫn, chương trình từ chối bản tin và nói lý do, không đoán.
2. **Soạn:** một mẫu câu cố định viết tin nhắn. `src/grok.js` có thể nhờ Grok soạn thay.
3. **Đối chiếu:** `src/check.js` so bản nháp với bản tin theo tám điểm: cấp độ, địa danh, giờ hết hiệu lực, lượng mưa, loại thiên tai, số bản tin, cảnh báo còn hiệu lực không, và câu chữ có làm nhẹ nguy hiểm không.
4. **Duyệt:** bản nháp sai một điểm thì không duyệt được, và phải có tên người duyệt.

[Trang đọc bản tin](https://quangbinhuni.github.io/bao-lu-ban/ban-tin/) cho xem cả bốn bước với bản tin mẫu tự đặt ra. Các nút trên trang đưa một lỗi thường gặp vào bản nháp để thấy điểm nào phát hiện ra lỗi.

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

Phần đọc bản tin:

- Phần gọi Grok viết theo tài liệu của xAI và mới thử với câu trả lời giả. Chưa chạy với Grok thật.
- Phần đọc được thử trên trích đoạn của bảy bản tin thật (tháng 8 và tháng 9 năm 2026, tháng 10 và tháng 11 năm 2025). Một công cụ AI chép các trích đoạn từ tệp PDF, chưa có người đối chiếu bằng tay. Bản tin trình bày khác có thể không đọc được.
- Phải dán nội dung vào. Chương trình chưa đọc tệp PDF.
- Trong một tỉnh, bản tin chia xã thành các nhóm bằng dấu chấm phẩy mà không nói nhóm nghĩa là gì. Chương trình giữ tên xã và không tự diễn giải các nhóm.
- Phần đối chiếu chỉ tìm những kiểu lỗi đã biết và có thể bỏ sót lỗi khác, nên người duyệt phải đọc từng tin.
- Lời khuyên an toàn trong mẫu câu cần cơ quan phòng chống thiên tai địa phương xem lại.

Phần bản đồ:

- Mức nguy hiểm do ứng dụng tự xếp, không phải cấp độ rủi ro thiên tai chính thức.
- Cảnh báo lũ quét, sạt lở có đủ mọi xã trong bản tin. Bản đồ cả nước chỉ đọc mưa, gió, nước sông ở khoảng tám mươi điểm; khi chọn một xã thì đọc riêng cho xã đó.
- Lũ sông lấy từ mô hình toàn cầu, tính mỗi ngày một lần, so với hai mươi mốt năm đã qua của chính nơi đó. Không phải trạm đo. Chưa có số liệu xả hồ chứa, thủy triều, sóng thần.
- Mô phỏng nước dâng chỉ có ở Lệ Thủy, Đông Hà, Đồng Hới. Mực nước được chỉnh theo chính ảnh vệ tinh ngày 18/10/2020 nên con số trùng khớp ngày đó chưa phải là kiểm chứng độc lập.
- Ảnh mây có mười phút một lần và luôn ghi giờ chụp; ảnh ra-đa mặt đất vài ngày mới có một lần.
- Khi danh sách lũ quét, sạt lở quốc gia trả lời nhưng không có xã nào, trang ghi đúng như vậy kèm giờ đọc. Trang không phân biệt được "chưa có cảnh báo" với "hệ thống đang ngừng" và nói rõ điều đó. Tỉnh chỉ xám khi có nguồn lỗi hoặc quá cũ.
- Danh sách cảnh báo lũ quét và ảnh Himawari đọc từ trang công khai, qua đường dẫn không có tài liệu. Cần xin phép trước khi dùng rộng.
- Thư cầu cứu chỉ là diễn tập. Không có đội cứu hộ nào nhận.

## Kế hoạch, và Grok dùng vào đâu

1. Thu thập bản tin công khai đã phát và đối chiếu bằng tay một bộ thử.
2. Cho Grok soạn tin từ bộ đó, rồi công bố tỉ lệ sai cấp độ, địa danh, giờ, so với mô hình khác và mẫu câu cố định.
3. Dùng Grok Build để thêm phần đọc PDF và các loại bản tin khác.
4. Thử xem người dân hiểu tin đến đâu, sau đó đề xuất thí điểm nhỏ với các xã ở Quảng Trị. Hiện chưa có xã nào đồng ý.

Tin nhắn tiếng Bru - Vân Kiều, cuộc gọi tự động và loa bản sẽ làm sau, và chỉ làm khi có người dịch trong cộng đồng.

## Người thực hiện

ThS. Hoàng Anh Vũ, ngành Khoa học môi trường, giảng viên Bộ môn Sinh học - Môi trường, Viện Nông nghiệp và Môi trường, Trường Đại học Quảng Bình. Giảng dạy có thủy văn và tai biến môi trường. Công trình đã công bố có nghiên cứu các yếu tố ảnh hưởng đến trượt lở đất ở huyện Phú Lộc, Thừa Thiên Huế bằng GIS và bản đồ nguy cơ ngập thành phố Đồng Hới bằng QGIS (2017). [Trang giảng viên](https://llkh.qbu.edu.vn/llkh/gv-ths-hoang-anh-vu-2/)

Đây là dự án cá nhân, không phải dịch vụ của trường hay của cơ quan nhà nước. Mã nguồn được viết với trợ lý lập trình AI.

## Nguồn và giấy phép
Mã nguồn MIT, xem [LICENSE](LICENSE). Bản tin thuộc về cơ quan phát hành.

 Số liệu: Trung tâm Dự báo khí tượng thủy văn quốc gia; Open-Meteo (CC BY 4.0, miễn phí cho việc phi thương mại, có hạn mức mỗi ngày); GloFAS và Sentinel-1 (Copernicus); Himawari-9 (Cơ quan Khí tượng Nhật Bản); NASA GIBS, gồm điểm nóng VIIRS; ESA WorldCover 2021 (CC BY 4.0); Copernicus DEM GLO-30; JRC Global Surface Water; Microsoft Planetary Computer; USGS; GDACS. Danh sách và ranh giới xã: thanglequoc/vietnamese-provinces-database 5.2.0 (MIT), ranh giới gốc từ sapnhap.bando.com.vn, cập nhật tới 20/9/2026.
