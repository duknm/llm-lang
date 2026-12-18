# Khung khóa học Kỹ thuật lập trình cơ bản với C

**Đối tượng** là người mới bắt đầu. Sau khóa học, người học có thể chuyển một yêu cầu thành thuật toán, viết chương trình C, chia chương trình thành hàm và kiểm tra kết quả bằng dữ liệu mẫu và trường hợp biên.

**Tài liệu gốc** là *Bài giảng Kỹ thuật lập trình*, Hà Đại Dương và Nguyễn Mậu Uyên, Khoa Công nghệ thông tin, Học viện Kỹ thuật Quân sự, tháng 1/2013. Khung giữ thứ tự 20 bài gốc và nhóm thành 7 chương để dùng trong mục lục khóa học. Cột trang dùng **số in ở chân trang**. Khi tra bằng trình đọc PDF, cộng thêm 1 (ví dụ bài 1 bắt đầu ở trang PDF 5). Các hoạt động và đáp án ngắn dưới đây được biên soạn cho khóa học.

## Chương 1. Từ bài toán đến chương trình đầu tiên

| Bài | Trang | Sau bài này, người học có thể | Hoạt động và cách tự kiểm tra |
| --- | --- | --- | --- |
| 01. Mô tả bài toán và thuật toán | 4–14 | Xác định đầu vào, đầu ra và điều kiện hợp lệ. Biểu diễn các bước giải bằng giả mã hoặc lưu đồ. | Viết giả mã đổi phút sang giờ và phút. Chạy tay với 59, 60 và 61 phút để kiểm tra thời điểm chuyển giờ. |
| 02. Viết chương trình C đầu tiên | 15–33 | Nhận biết vai trò của thư viện và hàm `main`. Chọn kiểu, khai báo biến, viết biểu thức và dùng `scanf`, `printf` đúng định dạng. | Dự đoán rồi chạy hai biểu thức `5 / 2` và `5 / 2.0`. Giải thích vì sao một kết quả bằng 2, kết quả kia bằng 2,5. |
| 03. Thực hành biên dịch và nhập xuất | 34–39 | Tạo tệp `.c`, biên dịch, đọc thông báo lỗi và chạy lại với dữ liệu khác. | Nhập đáy và chiều cao, in diện tích tam giác với một chữ số thập phân. Đầu vào `3 5` phải cho `7.5`. Bỏ thử một dấu chấm phẩy, tìm vị trí lỗi rồi sửa. |

## Chương 2. Chọn nhánh và lặp

| Bài | Trang | Sau bài này, người học có thể | Hoạt động và cách tự kiểm tra |
| --- | --- | --- | --- |
| 04. Chương trình chọn nhánh như thế nào? | 40–48 | Theo dõi khối lệnh trong `if/else`, diễn đạt điều kiện ghép và dùng `switch` cho các lựa chọn rời rạc. | Lập bảng quyết định cho menu có hai lựa chọn. Chạy cả hai nhánh và nhập một lựa chọn ngoài menu để kiểm tra `default`. |
| 05. Thực hành xét đủ trường hợp | 49–52 | Chuyển bảng quyết định thành chương trình và chọn dữ liệu để đi qua từng nhánh. | Phân loại số nghiệm thực của phương trình bậc hai với hệ số nguyên nhỏ. Kiểm tra biệt thức âm, bằng 0 và dương. Mở rộng với hệ số bậc hai bằng 0. |
| 06. Chọn vòng lặp và điều kiện dừng | 53–60 | Chọn giữa `for`, `while`, `do…while`. Giải thích tác dụng của `break` và `continue`. | Lập bảng giá trị biến sau mỗi lượt cộng các số từ 1 đến 3. Thay cận trên bằng 0 và dự đoán vòng lặp nào vẫn chạy lượt đầu. |
| 07. Thực hành tìm ước chung lớn nhất | 61–64 | Cài đặt vòng lặp Euclid và giải thích vì sao vòng lặp dừng. | Với hai số nguyên không âm, ít nhất một số khác 0, kiểm tra `48 18 → 6`, `7 7 → 7` và `0 9 → 9`. |

## Chương 3. Lưu trữ và xử lý dãy dữ liệu

| Bài | Trang | Sau bài này, người học có thể | Hoạt động và cách tự kiểm tra |
| --- | --- | --- | --- |
| 08. Mảng, địa chỉ và con trỏ | 65–83 | Duyệt mảng một và hai chiều, phân biệt địa chỉ với giá trị, xác định phạm vi chỉ số hợp lệ. | Với `int a[] = {4, 7, 9}`, vẽ ba ô nhớ, dự đoán `a[1]` và `*(a + 1)` rồi chạy để đối chiếu. |
| 09. Thực hành duyệt mảng | 84–88 | Duyệt đúng số phần tử và chọn giá trị khởi tạo phù hợp khi tìm cực đại. | Tìm cực đại bằng chỉ số rồi bằng con trỏ. Hai cách đều phải trả về −2 cho dãy −8, −2, −5 và trả về chính phần tử đó khi dãy chỉ có một số. |
| 10. Chuỗi ký tự trong C | 89–95 | Phân biệt sức chứa của mảng, độ dài chuỗi và ký tự kết thúc. Đọc cả dòng bằng `fgets` và dùng `strlen` sau khi xử lý dấu xuống dòng. | Vẽ cách lưu `"lap C"` trong sáu ô. Kiểm tra độ dài bằng 5, có tính khoảng trắng. |
| 11. Thực hành biến đổi chuỗi | 96–99 | Di chuyển ký tự trong mảng mà vẫn giữ đúng độ dài và dấu kết thúc chuỗi. | Xoay một chuỗi ASCII sang trái một vị trí. `CODE` thành `ODEC`. Kiểm tra thêm chuỗi rỗng và chuỗi một ký tự. |

## Chương 4. Tổ chức lời giải thành hàm

| Bài | Trang | Sau bài này, người học có thể | Hoạt động và cách tự kiểm tra |
| --- | --- | --- | --- |
| 12. Hàm, phạm vi và đệ quy | 100–130 | Viết nguyên mẫu hàm, chọn tham số và giá trị trả về. Theo dõi lời gọi đệ quy và nhận biết cách truyền một hàm qua con trỏ hàm. | Viết hàm tính tổng từ 1 đến n với n không âm và nhỏ. Vẽ các lời gọi khi n = 3, chỉ ra trường hợp cơ sở, đối chiếu kết quả 6 với phiên bản lặp. |
| 13. Thực hành chia nhỏ bài toán hình học | 131–134 | Tách phép tính dùng lại khỏi phần nhập xuất và kiểm tra từng hàm độc lập. | Viết hàm tính hai lần diện tích tam giác từ tọa độ nguyên nhỏ. Dùng kết quả phân loại một điểm nằm trong, trên cạnh hoặc ngoài một tam giác không suy biến. Chọn một điểm cho mỗi trường hợp. |

## Chương 5. Kiểu dữ liệu tự định nghĩa

| Bài | Trang | Sau bài này, người học có thể | Hoạt động và cách tự kiểm tra |
| --- | --- | --- | --- |
| 14. Bản ghi, ngăn xếp và hàng đợi | 135–154 | Gom các trường liên quan vào `struct`. Mô tả thứ tự lấy phần tử của ngăn xếp và hàng đợi, nhận biết trạng thái rỗng. | Thêm lần lượt A, B và C vào từng cấu trúc. Ghi thứ tự lấy ra, lần lượt là C–B–A và A–B–C. Xác định điều kiện cần kiểm tra trước lần lấy thứ tư. |
| 15. Thực hành xây dựng kiểu phân số | 155–161 | Tách phần biểu diễn phân số khỏi các hàm rút gọn và tính toán. Duy trì mẫu dương và khác 0. | Rút gọn kết quả của `1/6 + 1/3` thành `1/2`. Kiểm tra dấu với `2/−4`, rồi kiểm tra chương trình xử lý đầu vào có mẫu bằng 0. |

## Chương 6. Đọc và ghi tệp

| Bài | Trang | Sau bài này, người học có thể | Hoạt động và cách tự kiểm tra |
| --- | --- | --- | --- |
| 16. Tệp văn bản và tệp nhị phân | 162–172 | Chọn chế độ mở tệp, kiểm tra kết quả đọc, phân biệt dữ liệu văn bản và nhị phân, đóng tệp sau khi dùng. | Lưu ba số ở cả hai dạng rồi đọc lại bằng cách tương ứng. Kiểm tra cả tệp rỗng và trường hợp đường dẫn đầu vào không tồn tại. |
| 17. Thực hành xử lý dữ liệu từ tệp | 173–176 | Ghép các bước đọc hệ số, tính kết quả và ghi báo cáo. Tách phần xử lý dữ liệu để dễ kiểm tra. | Đọc hệ hai phương trình bậc nhất từ tệp văn bản và ghi kết quả ra tệp khác. Thử hệ x + y = 5, x − y = 1 và đối chiếu x = 3, y = 2. Thêm một tệp thiếu hệ số. |

## Chương 7. Chủ đề mở rộng và ôn tập

| Bài | Trang | Sau bài này, người học có thể | Hoạt động và cách tự kiểm tra |
| --- | --- | --- | --- |
| 18. Cây, hàm băm và nguyên lý đồ họa | 177–197 | Mô tả đường tìm kiếm trên cây nhị phân tìm kiếm, nhận biết va chạm băm và giải thích cách nhiều khung hình tạo chuyển động. | Chèn 5, 2, 8 vào cây và vẽ đường tìm đến 8. Với hàm băm lấy dư cho 5, giải thích vì sao 2 và 7 cùng ô. Phác ba khung hình của một điểm đang di chuyển. |
| 19. Thực hành tìm kiếm và mô phỏng | 198 | Cài đặt thao tác thêm, tìm trên cây. Biểu diễn chuyển động bằng trạng thái thay đổi theo từng bước. | Tìm một khóa có mặt và một khóa vắng mặt. Ở phần đồ họa tự chọn, vẽ từng vị trí của kim phút ở phút 0, 15 và 30, đối chiếu các hướng trên mặt đồng hồ. |
| 20. Ôn tập bằng một chương trình hoàn chỉnh | 199–200 | Kết hợp kiểu dữ liệu, hàm, vòng lặp và tệp để giải một yêu cầu mới. Giải thích cách chọn dữ liệu kiểm tra. | Đọc danh sách mã và điểm từ tệp, in tất cả mã có điểm cao nhất. Nộp chương trình cùng ba ca tự kiểm tra gồm danh sách rỗng, một bản ghi và nhiều bản ghi đồng điểm cao nhất. |

## Mẫu biên soạn một bài học trên hệ thống

1. **Mục tiêu.** Chọn thao tác ở cột thứ ba mà người học sẽ tự làm được khi kết thúc bài.
2. **Ví dụ dẫn nhập.** Cho một đầu vào nhỏ và yêu cầu dự đoán đầu ra hoặc vẽ trạng thái trước khi xem lời giải.
3. **Giải thích và chạy thử.** Minh họa bằng một đoạn C tối thiểu. Theo dõi biến hoặc dữ liệu qua từng bước rồi đối chiếu với dự đoán.
4. **Tự luyện.** Dùng hoạt động ở cột cuối. Với bài thực hành, đưa một ca mẫu có đáp án và yêu cầu người học tự thiết kế thêm một ca biên.
5. **Tự đánh giá.** Người học giải thích kết quả bằng lời và chỉ ra ca kiểm tra có thể phát hiện một lỗi cụ thể trong lời giải.

## Thực hành trên hệ thống

Khóa học gồm 7 chương với 32 bài học và 32 bài thực hành C17 (`CBASE01`–`CBASE20` cùng các bài mở rộng mức cơ bản/nâng nhẹ và bộ bài ôn tập cuối mỗi chương `CREV01`–`CREV06`): mỗi chủ đề chính có bài thực hành mức rất dễ gắn ngay dưới phần lý thuyết và bài nâng nhẹ ngay sau đó, kết thúc mỗi chương có một bài ôn tập tổng hợp kiến thức chương đó.

Trong trang bài học, chọn **Mở trình soạn code** để xem đề bài, gợi ý tư duy và làm bài bằng trình soạn thảo C17. **Chạy thử** dùng đầu vào đang hiển thị và cho phép thay bằng dữ liệu tự chọn. **Nộp bài** chấm cả ví dụ mẫu lẫn các ca ẩn. Code mẫu C17 và giải thích từng dòng chỉ mở trong tab **Lời giải (Editorial)** sau khi nộp đạt `AC`. Khi đạt `AC`, hệ thống ghi nhận hoàn thành bài học.

Bài 16, 17 và `CREV06` đưa nội dung tệp qua đầu vào chuẩn. Người học cũng có thể chuyển hướng từ tệp khi chạy trên máy. Bài 18 chấm số lần va chạm băm, bài 19 chấm đường tìm kiếm trên cây. Phần đồ họa là hoạt động tự luyện.

Trên cơ sở dữ liệu local đã khởi tạo bằng API Development, tệp SQL tạo khóa ở trạng thái xuất bản cùng 7 chương, 32 bài học, 32 bài thực hành và 164 ca chấm. Có thể chạy lại trên máy đã nhập khóa. [Tệp dữ liệu PostgreSQL](../backend/data/c-course-practice.sql) · [Lệnh nhập trên máy demo](../README.md#thử-một-luồng-học)
