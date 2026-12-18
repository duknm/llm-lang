-- Run with psql after the local Development API has migrated and seeded its database.
-- Each problem has one public sample followed by private grading cases.
BEGIN;

CREATE TEMP TABLE course_practice (
    chapter_index integer NOT NULL,
    chapter_title text NOT NULL,
    lesson_index integer NOT NULL,
    lesson_title text PRIMARY KEY,
    objective text NOT NULL,
    activity text NOT NULL,
    pages text NOT NULL,
    code text UNIQUE NOT NULL,
    title text NOT NULL,
    topic text NOT NULL,
    difficulty text NOT NULL,
    task text NOT NULL,
    input_format text NOT NULL,
    output_format text NOT NULL,
    cases jsonb NOT NULL,
    hints text NOT NULL,
    sample_code text NOT NULL,
    code_explanation text NOT NULL,
    theory text NOT NULL
) ON COMMIT DROP;

INSERT INTO course_practice VALUES
(1, 'Chương 1. Từ bài toán đến chương trình đầu tiên', 1, 'Bài 01. Mô tả bài toán và thuật toán (Cơ bản)',
 'Xác định đầu vào, đầu ra và điều kiện hợp lệ. Biểu diễn các bước giải bằng giả mã hoặc lưu đồ.',
 'Viết giả mã đổi phút sang giờ và phút. Chạy tay với 59, 60 và 61 phút để kiểm tra thời điểm chuyển giờ.', '4–14',
 'CBASE01', 'Đổi phút thành giờ và phút', 'Thuật toán', 'Easy',
 'Vận dụng quy trình phân tích bài toán theo mô hình $A \Rightarrow B$ (Input/Output) trong Bài 01 để giải bài toán cơ bản: đổi một khoảng thời gian tính bằng phút sang số giờ trọn vẹn và số phút còn lại.',
 'Một dòng chứa một số nguyên $n$ ($0 \le n \le 1\,000\,000$).',
 'In hai số nguyên cách nhau bởi đúng một dấu cách: số giờ trọn vẹn và số phút còn lại.',
 '[["61","1 1"],["0","0 0"],["59","0 59"],["60","1 0"],["1000000","16666 40"]]'::jsonb,
 $hint$
### 1. Phân tích đầu vào / đầu ra & kiểu dữ liệu
- Đầu vào là tổng số phút $n$ với $0 \le n \le 1\,000\,000$ — dùng `int` là đủ (vì `int` tối đa khoảng $2{,}14 \times 10^9$).
- Đầu ra gồm 2 số nguyên: `hours` (số giờ trọn vẹn) và `minutes` (số phút lẻ còn lại, $0 \le \text{minutes} < 60$), cách nhau **đúng một dấu cách**.

### 2. Các bước giải chi tiết
1. Đọc số nguyên `n` bằng `scanf("%d", &n);`.
2. Vì mỗi giờ có `60` phút:
   - Số giờ trọn vẹn là thương của phép chia nguyên: `hours = n / 60`.
   - Số phút dư là phần dư của phép chia nguyên: `minutes = n % 60`.
3. Kiểm tra nhanh bằng tay:
   - `n = 59` → `59 / 60 = 0`, `59 % 60 = 59` → `0 59`.
   - `n = 60` → `60 / 60 = 1`, `60 % 60 = 0` → `1 0`.
   - `n = 61` → `61 / 60 = 1`, `61 % 60 = 1` → `1 1`.
4. In kết quả bằng `printf("%d %d\n", hours, minutes);`.

### 3. Lỗi thường gặp cần tránh
- In thêm chữ như `"1 gio 1 phut"` sẽ bị chấm `WA` (máy chấm chỉ so khớp đúng định dạng `1 1`).
- Quên xử lý `n = 0`: công thức `0 / 60` và `0 % 60` cho sẵn `0 0`, không cần viết `if` riêng.
$hint$,
 $code$
#include <stdio.h>

int main(void) {
    int total_minutes;                     // Biến lưu tổng số phút đọc vào
    scanf("%d", &total_minutes);            // Đọc 1 số nguyên từ stdin vào biến total_minutes

    int hours = total_minutes / 60;        // Chia lấy phần nguyên để ra số giờ trọn vẹn
    int minutes = total_minutes % 60;      // Chia lấy phần dư để ra số phút còn lại (< 60)

    printf("%d %d\n", hours, minutes);     // In số giờ và số phút cách nhau đúng 1 dấu cách
    return 0;                              // Kết thúc chương trình với mã thoát 0 (thành công)
}
$code$,
 $explain$
- `#include <stdio.h>`: Nạp thư viện chuẩn vào/ra (`Standard Input/Output`) để dùng hàm `scanf` và `printf`.
- `int main(void)`: Hàm điểm vào bắt buộc của mọi chương trình C (`void` nghĩa là `main` không nhận tham số dòng lệnh).
- `int total_minutes;`: Khai báo biến nguyên tên `total_minutes` để lưu số phút sẽ đọc từ `scanf`.
- `scanf("%d", &total_minutes);`:
  - `%d` báo cho `scanf` đọc một số nguyên hệ thập phân.
  - `&total_minutes` lấy **địa chỉ ô nhớ** của biến để `scanf` ghi giá trị vừa đọc trực tiếp vào biến.
- `int hours = total_minutes / 60;`: Vì cả `total_minutes` và `60` đều là kiểu `int`, toán tử `/` thực hiện **chia lấy phần nguyên** (ví dụ `61 / 60` cho `1`).
- `int minutes = total_minutes % 60;`: Toán tử `%` lấy **phần dư** sau khi chia cho `60` (ví dụ `61 % 60` cho `1`, kết quả luôn nằm trong `0..59`).
- `printf("%d %d\n", hours, minutes);`: In hai giá trị nguyên thay cho hai vị trí `%d`, ngăn cách bởi đúng một dấu cách rồi xuống dòng (`\n`).
- `return 0;`: Báo cho hệ điều hành / máy chấm biết chương trình chạy xong không lỗi.
$explain$,
$theory$
### 1. Quy trình 4 bước giải bài toán trên máy tính
Trước khi gõ bất kỳ dòng lệnh nào, người lập trình cần đi qua quy trình bốn bước:
1. **Xác định bài toán (mô hình $A \Rightarrow B$)**: Phân tích rành mạch **đầu vào ($A$ / Input)** gồm những đại lượng nào, kiểu và miền giá trị ra sao; **đầu ra ($B$ / Output)** cần thu được những thông tin gì, định dạng thế nào.
2. **Xây dựng thuật toán và cấu trúc dữ liệu**: Theo công thức kinh điển của Niklaus Wirth:
   $$\text{Chương trình} = \text{Giải thuật} + \text{Cấu trúc dữ liệu}$$
   - **Cấu trúc dữ liệu**: Cách tổ chức, lưu trữ thông tin trong bộ nhớ (biến đơn, mảng, con trỏ, xâu, tệp, ngăn xếp, hàng đợi...).
   - **Giải thuật (thuật toán)**: Dãy hữu hạn các thao tác rõ ràng biến đổi trạng thái từ $A$ sang $B$.
3. **Cài đặt chương trình**: Chuyển thuật toán thành mã nguồn bằng một ngôn ngữ lập trình (ở khóa này là ngôn ngữ C).
4. **Kiểm thử và chỉnh sửa**: Chạy thử trên các bộ dữ liệu mẫu lẫn trường hợp biên để phát hiện lỗi cú pháp, lỗi logic hoặc tràn số.

### 2. Năm tính chất của một thuật toán
Một thuật toán đúng đắn phải thỏa mãn đồng thời 5 tính chất:
- **Tính chính xác**: Cho kết quả đúng với mọi bộ dữ liệu hợp lệ.
- **Tính rõ ràng (đơn trị)**: Mỗi bước chỉ có một cách hiểu duy nhất, máy tính thực hiện được một cách xác định.
- **Tính khách quan**: Không phụ thuộc vào cảm tính hay sự suy diễn của người chạy; hai người hoặc hai máy thực hiện cùng đầu vào phải cho cùng kết quả.
- **Tính phổ dụng**: Giải quyết được cả một lớp bài toán cùng dạng với nhiều giá trị đầu vào khác nhau, không chỉ một ví dụ cụ thể.
- **Tính kết thúc (dừng)**: Sau một số hữu hạn bước, thuật toán phải dừng lại và đưa ra đầu ra.

### 3. Ba cấu trúc điều khiển cơ bản và cách biểu diễn thuật toán
Mọi thuật toán đều có thể dựng từ đúng **3 cấu trúc cơ bản**:
- **Tuần tự**: Các bước thực hiện lần lượt từ trên xuống dưới.
- **Lựa chọn (rẽ nhánh)**: Kiểm tra điều kiện đúng/sai để chọn một nhánh xử lý (`Đúng` làm việc A, `Sai` làm việc B).
- **Lặp**: Lặp đi lặp lại một khối thao tác — gồm **lặp xác định** (biết trước số lần hoặc duyệt theo chỉ số) và **lặp không xác định** (dừng khi thỏa điều kiện).

Ba cách biểu diễn thuật toán thường gặp:
- **Ngôn ngữ tự nhiên**: Liệt kê từng bước bằng tiếng Việt rõ ràng; dễ viết nhưng dễ dài dòng khi nhiều nhánh.
- **Lưu đồ khối (Flowchart)**: Trực quan hóa dòng điều khiển bằng các ký hiệu chuẩn:

| Ký hiệu lưu đồ | Ý nghĩa |
|---|---|
| Hình ô-van | Bắt đầu (`Start`) / Kết thúc (`Stop`) |
| Hình bình hành | Nhập / Xuất dữ liệu (`Input` / `Output`) |
| Hình chữ nhật | Thao tác xử lý, tính toán, gán giá trị |
| Hình thoi | Kiểm tra điều kiện, rẽ nhánh `Đúng` / `Sai` |
| Mũi tên | Hướng đi của luồng thực thi |

- **Giả mã (Pseudocode)**: Viết gần với cấu trúc câu lệnh lập trình nhưng không ràng buộc chặt cú pháp của riêng ngôn ngữ nào.

### 4. Từ mã nguồn đến chương trình chạy được
Máy tính chỉ trực tiếp hiểu **ngôn ngữ máy** (mã nhị phân `0`/`1`). Để viết dễ đọc hơn, con người dùng **hợp ngữ** rồi đến **ngôn ngữ bậc cao** như C. Có hai cơ chế dịch:
- **Thông dịch (Interpreter)**: Đọc và chạy từng lệnh một trong lúc thực thi.
- **Biên dịch (Compiler)**: Dịch toàn bộ tệp mã nguồn (`.c`) sang mã máy thành tệp thực thi trước khi chạy. Ngôn ngữ C sử dụng **trình biên dịch** (như `gcc` trên môi trường chấm bài hoặc Dev-C++ khi thực hành trên Windows), nhờ đó chương trình chạy rất nhanh và phát hiện lỗi cú pháp ngay từ bước biên dịch.
$theory$),

(1, 'Chương 1. Từ bài toán đến chương trình đầu tiên', 2, 'Bài 01 (Thực hành nâng nhẹ). Đổi giây sang giờ, phút, giây',
 'Luyện tập nối tiếp phép chia lấy nguyên (/) và chia lấy dư (%) qua ba đơn vị thời gian.',
 'Chạy tay với 0 giây, 59 giây, 3661 giây rồi tự kiểm tra với dữ liệu lớn 1 000 000 giây.', '4–14',
 'CBASE01B', 'Đổi giây sang giờ, phút, giây', 'Thuật toán', 'Easy',
 'Mở rộng từ Bài 01 (đổi phút sang giờ và phút): cho một khoảng thời gian tính bằng giây `s`, hãy quy đổi ra số giờ trọn vẹn, số phút còn lại (`0..59`) và số giây còn lại (`0..59`).',
 'Một dòng chứa số nguyên `s` ($0 \le s \le 1\,000\,000$).',
 'In ba số nguyên cách nhau bởi đúng một dấu cách: `giờ phút giây`.',
 '[["3661","1 1 1"],["0","0 0 0"],["59","0 0 59"],["3600","1 0 0"],["1000000","277 46 40"]]'::jsonb,
 $hint$
### 1. Phân tích đầu vào / đầu ra & kiểu dữ liệu
- Đầu vào: một số nguyên không âm `s` ($0 \le s \le 1\,000\,000$), vừa hoàn toàn trong kiểu `int`.
- Đầu ra: 3 số nguyên `giờ phút giây` trên một dòng, cách nhau bởi đúng một dấu cách.

### 2. Các bước giải chi tiết
1. Đọc tổng số giây: `scanf("%d", &s);`.
2. Tính số giờ trọn vẹn vì mỗi giờ có `3600` giây (`60 * 60`): `hours = s / 3600`.
3. Lấy phần giây lẻ chưa đủ 1 giờ: `rem = s % 3600` (luôn nằm trong `0..3599`).
4. Từ `rem`, tính tiếp số phút và số giây còn lại: `minutes = rem / 60`, `seconds = rem % 60`.
5. Chạy tay kiểm tra:
   - `s = 3661` → `hours = 1`, `rem = 61`, `minutes = 1`, `seconds = 1` → `1 1 1`.
   - `s = 59` → `0 0 59`; `s = 3600` → `1 0 0`; `s = 0` → `0 0 0`.
6. In kết quả bằng `printf("%d %d %d\n", hours, minutes, seconds);`.

### 3. Lỗi thường gặp cần tránh
- Chia nhầm `minutes = s / 60` mà quên lấy `s % 3600` trước (khiến `3661` bị in sai thành `1 61 1`).
- Quên dấu `&` trong `scanf("%d", &s)` hoặc in thừa chữ như `"1 gio 1 phut"`.
$hint$,
 $code$
#include <stdio.h>

int main(void) {
    int total_seconds;                           // Tổng số giây đọc từ đầu vào
    scanf("%d", &total_seconds);                 // Đọc 1 số nguyên vào biến total_seconds

    int hours = total_seconds / 3600;            // 1 giờ = 3600 giây -> chia nguyên ra số giờ
    int remaining = total_seconds % 3600;        // Số giây lẻ còn lại sau khi tách giờ
    int minutes = remaining / 60;                // 1 phút = 60 giây -> chia nguyên ra số phút (0..59)
    int seconds = remaining % 60;                // Số giây lẻ cuối cùng (0..59)

    printf("%d %d %d\n", hours, minutes, seconds); // In đủ 3 giá trị cách nhau đúng 1 dấu cách
    return 0;
}
$code$,
 $explain$
- `#include <stdio.h>`: Nạp thư viện vào/ra chuẩn để sử dụng `scanf` và `printf`.
- `int total_seconds;`: Khai báo biến nguyên lưu số giây ($0 \le s \le 10^6$).
- `scanf("%d", &total_seconds);`: Đọc một số nguyên từ `stdin`, truyền `&total_seconds` để ghi vào địa chỉ biến.
- `int hours = total_seconds / 3600;`: Phép chia nguyên cho `3600` lấy số giờ trọn vẹn.
- `int remaining = total_seconds % 3600;`: Toán tử `%` giữ lại phần giây chưa tròn 1 giờ (`< 3600`).
- `int minutes = remaining / 60;` và `int seconds = remaining % 60;`: Tách tiếp phần dư thành phút và giây tương tự Bài `CBASE01`.
- `printf("%d %d %d\n", hours, minutes, seconds);`: In đúng 3 số nguyên ngăn cách bởi một dấu cách và xuống dòng.
$explain$,
$theory$
### Nhắc lại nhanh từ Bài 01 (Mức thực hành nâng nhẹ)
Ở bài trước bạn đã tách tổng số phút thành **giờ** và **phút** chỉ với hai phép toán `/` và `%`. Khi có thêm đơn vị **giây**, ta chỉ cần lặp lại ý tưởng đó theo hai bước:
1. Tách số giờ trọn vẹn bằng cách chia cho `3600`, giữ lại phần dư `s % 3600`.
2. Tiếp tục tách phần dư đó thành phút và giây bằng cách chia và lấy dư cho `60`.

Hãy tự viết lại từ đầu để quen tay với chuỗi phép chia lấy nguyên liên tiếp.
$theory$),

(1, 'Chương 1. Từ bài toán đến chương trình đầu tiên', 3, 'Bài 02. Viết chương trình C đầu tiên (Cơ bản)',
 'Nhận biết vai trò của thư viện và hàm `main`. Chọn kiểu, khai báo biến, viết biểu thức và dùng `scanf`, `printf` đúng định dạng.',
 'Nhập hai số nguyên dương `a` và `b`, dự đoán rồi kiểm chứng thương nguyên `a / b`, phần dư `a % b` và thương thực `(double)a / b` (ví dụ với `5 2` cho `2 1 2.50`).', '15–33',
 'CBASE02', 'Thương nguyên, số dư và thương thực', 'Biểu thức', 'Easy',
 'Vận dụng kiểu dữ liệu (`int`, `double`), toán tử số học (`/`, `%`), ép kiểu tường minh và định dạng `printf` trong Bài 02. Cho hai số nguyên `a` và `b`, hãy tính và in ra thương nguyên `a / b`, phần dư `a % b` và thương thực `(double)a / b`.',
 'Một dòng gồm hai số nguyên `a` và `b` ($0 \le a \le 10\,000$, $1 \le b \le 1\,000$).',
 'In ba giá trị trên một dòng, cách nhau bởi đúng một dấu cách: thương nguyên (`%d`), phần dư (`%d`) và thương thực làm tròn đúng 2 chữ số sau dấu chấm (`%.2f`).',
 '[["5 2","2 1 2.50"],["0 4","0 0 0.00"],["7 4","1 3 1.75"],["10 3","3 1 3.33"],["10000 1","10000 0 10000.00"]]'::jsonb,
 $hint$
### 1. Phân tích đầu vào / đầu ra & kiểu dữ liệu
- Đầu vào: hai số nguyên `a`, `b` ($0 \le a \le 10\,000$, $1 \le b \le 1\,000$) → dùng kiểu `int`.
- Đầu ra gồm 3 giá trị cách nhau bởi một dấu cách:
  - Thương nguyên `a / b`: kiểu `int`, in bằng `%d`.
  - Phần dư `a % b`: kiểu `int`, in bằng `%d`.
  - Thương thực `(double)a / b`: kiểu `double`, in **đúng 2 chữ số thập phân** bằng `%.2f`.

### 2. Các bước giải chi tiết
1. Khai báo `int a;` và `int b;`, sau đó đọc bằng `scanf("%d %d", &a, &b);`.
2. Tính thương nguyên: `int int_quot = a / b;` (trong C, `int / int` luôn lấy phần nguyên).
3. Tính phần dư: `int rem = a % b;` (toán tử `%` chỉ áp dụng cho số nguyên).
4. Tính thương thực: ép kiểu một toán hạng sang `double` trước khi chia:
   `double real_quot = (double)a / b;`
   (khi đó `b` tự động được nâng lên `double`, phép chia cho kết quả số thực).
5. In kết quả trên một dòng: `printf("%d %d %.2f\n", int_quot, rem, real_quot);`.

### 3. Lỗi thường gặp cần tránh
- **Bẫy kinh điển:** Viết `double real_quot = a / b;` sẽ **chia nguyên trước rồi mới gán sang `double`**, làm `5 / 2` ra `2.00` thay vì `2.50`.
- Dùng `%f` thay vì `%.2f` sẽ in ra `2.500000` (6 chữ số thập phân) và bị `WA`.
- Quên toán tử `&` trong `scanf("%d %d", &a, &b)` sẽ gây lỗi truy cập bộ nhớ khi chạy.
$hint$,
 $code$
#include <stdio.h>

int main(void) {
    int a;                                   // Số bị chia (tử số)
    int b;                                   // Số chia (mẫu số)
    scanf("%d %d", &a, &b);                  // Đọc 2 số nguyên a và b từ stdin

    int int_quotient = a / b;                // Phép chia hai số int cho thương nguyên (cắt phần lẻ)
    int remainder = a % b;                   // Toán tử % lấy phần dư của phép chia nguyên a cho b
    double real_quotient = (double)a / b;    // Ép a thành double trước khi chia để được thương thực

    printf("%d %d %.2f\n", int_quotient, remainder, real_quotient); // %.2f in đúng 2 chữ số thập phân
    return 0;
}
$code$,
 $explain$
- `#include <stdio.h>` và `int main(void)`: Khai báo thư viện nhập/xuất và hàm chính bắt buộc.
- `int a; int b;`: Tạo hai biến nguyên để lưu dữ liệu đọc vào từ `scanf`.
- `scanf("%d %d", &a, &b);`: Đọc 2 số nguyên cách nhau bởi khoảng trắng hoặc xuống dòng vào địa chỉ `&a` và `&b`.
- `int int_quotient = a / b;`: Vì cả `a` và `b` mang kiểu `int`, máy tính thực hiện phép chia nguyên (`5 / 2 = 2`).
- `int remainder = a % b;`: Toán tử `%` trả về phần dư sau khi chia nguyên (`5 % 2 = 1`, `10 % 3 = 1`).
- `double real_quotient = (double)a / b;`:
  - `(double)a` là **ép kiểu tường minh**: tạm thời biến giá trị `a` thành số thực dấu phẩy động (`5.0`).
  - Khi một vế là `double` và vế kia là `int`, C tự động nâng `b` lên `double` rồi chia thực (`5.0 / 2.0 = 2.5`).
- `printf("%d %d %.2f\n", int_quotient, remainder, real_quotient);`:
  - Hai `%d` lần lượt in `int_quotient` và `remainder`.
  - `%.2f` in `double` đã làm tròn tới đúng 2 chữ số sau dấu chấm (`2.50`, `3.33`).
- `return 0;`: Kết thúc bình thường.
$explain$,
$theory$
### 1. Đặc điểm ngôn ngữ C và bộ ký tự, từ khóa
Ngôn ngữ C do Dennis Ritchie phát triển tại phòng thí nghiệm Bell, nổi bật với 5 đặc điểm: **cô đọng** (ít từ khóa, giàu toán tử), **lập trình có cấu trúc**, **tương thích** rộng, **linh động** (vừa làm phần mềm hệ thống vừa viết ứng dụng) và sử dụng **trình biên dịch**.

Quy tắc nền tảng khi viết mã C:
- **Phân biệt chữ hoa và chữ thường**: `Tong`, `tong` và `TONG` là ba tên khác nhau hoàn toàn.
- **Danh biểu (tên biến, tên hàm)**: Chỉ gồm chữ cái (`A-Z`, `a-z`), chữ số (`0-9`) và dấu gạch dưới `_`; **không bắt đầu bằng chữ số**, không chứa khoảng trắng và không trùng với các **từ khóa** của C (như `int`, `double`, `if`, `else`, `for`, `while`, `return`, `void`, `const`, `struct`...).

### 2. Kiểu dữ liệu cơ bản, biến và hằng
Trong C, mọi biến đều phải **khai báo kiểu trước khi sử dụng**:

| Kiểu dữ liệu | Ý nghĩa | Kích thước tham khảo (64-bit) | Đặc tả `printf` / `scanf` |
|---|---|---|---|
| `char` | Ký tự / số nguyên nhỏ | 1 byte | `%c` (ký tự) hoặc `%hhd` |
| `short` | Số nguyên ngắn | 2 byte | `%hd` |
| `int` | Số nguyên chuẩn | 4 byte | `%d` |
| `long long` | Số nguyên lớn (C99/C17) | 8 byte | `%lld` |
| `float` | Số thực độ chính xác đơn | 4 byte (~6–7 chữ số) | `%f` |
| `double` | Số thực độ chính xác kép | 8 byte (~15 chữ số) | `%lf` (`scanf`) / `%f` (`printf`) |
| `void` | Kiểu rỗng (hàm không trả trị) | — | — |

- **Biến cục bộ vs. biến toàn cục**: Biến khai báo bên trong `{ ... }` (như trong `main`) chỉ tồn tại trong khối lệnh đó (**biến cục bộ**) và mang **giá trị rác** nếu chưa gán/nhập; biến khai báo ngoài mọi hàm là **biến toàn cục**.
- **Hằng số**: Có thể viết trực tiếp bằng `const` (ví dụ `const double PI = 3.14159;`) hoặc chỉ thị tiền xử lý `#define PI 3.14159`.
  - Hằng nguyên có thể viết dạng thập phân (`25`), bát phân (`031`), thập lục phân (`0x19`) hoặc hậu tố `L`/`LL` (`1000000LL`).
  - Hằng thực có thể dùng dạng khoa học (`1.5e3` tức $1500$).
  - Hằng ký tự đặt trong nháy đơn (`'A'` tương ứng mã ASCII `65`); hằng xâu đặt trong nháy kép (`"Hello"`, tự kèm ký tự kết thúc `'\0'`).

### 3. Toán tử và độ ưu tiên biểu thức
- **Toán tử số học**: `+`, `-`, `*`, `/`, `%` (chia lấy dư chỉ dùng cho số nguyên), `++`, `--`.
  - **Cạm bẫy kinh điển của phép `/`**: Khi cả hai toán hạng đều là số nguyên (ví dụ `5 / 2`), C thực hiện **chia lấy phần nguyên** (cho `2`). Muốn chia ra số thực, ít nhất một toán hạng phải là số thực: `5 / 2.0` hoặc ép kiểu tường minh `(double)a / b`.
  - **Tiền tố vs. hậu tố**: `++x` tăng `x` trước rồi mới lấy giá trị vào biểu thức; `x++` dùng giá trị cũ trước rồi mới tăng `x`.
- **Toán tử quan hệ**: `>`, `>=`, `<`, `<=`, `==`, `!=` (cho kết quả `1` nếu đúng, `0` nếu sai). Lưu ý phân biệt `==` (so sánh bằng) với `=` (gán).
- **Toán tử logic**: `&&` (VÀ), `||` (HOẶC), `!` (PHỦ ĐỊNH). Trong C, `0` là sai, mọi giá trị **khác `0`** đều được xem là đúng.
- **Toán tử trên bit**: `&`, `|`, `^`, `~`, `<<`, `>>`; toán tử điều kiện `?:`; toán tử lấy địa chỉ `&` và giải tham chiếu `*`; toán tử viết tắt `+=`, `-=`, `*=`, `/=`, `%=`.
- **Độ ưu tiên**: Trong biểu thức phức hợp, toán tử một ngôi (`!`, `++`, `--`, ép kiểu `(double)`) có độ ưu tiên cao hơn `* / %`, rồi tới `+ -`, rồi so sánh `< <= > >=`, tiếp đến `== !=`, `&&`, `||`, và cuối cùng mới tới phép gán `=`. Khi nghi ngờ, luôn dùng ngoặc đơn `(...)`.

### 4. Cấu trúc chương trình C tối giản và nhập xuất `scanf` / `printf`
Một chương trình C cơ bản gồm 5 phần: tiền xử lý `#include <stdio.h>`, khai báo hằng/biến/hàm phụ (nếu có), hàm `int main(void)`, các lệnh bên trong thân `{ ... }`, và câu lệnh kết thúc `return 0;`.

- **`printf("chuỗi định dạng", biểu_thức...)`**: In dữ liệu ra màn hình/stdout. Có thể định dạng độ rộng và chữ số thập phân, ví dụ `%10.2f` (rộng 10 ký tự, 2 chữ số sau dấu chấm) hay `%.2f`.
- **Ký tự điều khiển thông dụng**: `\n` (xuống dòng), `\t` (tab), `\\` (in dấu `\`), `\"` (in dấu `"`).
- **`scanf("chuỗi định dạng", &biến...)`**: Đọc dữ liệu từ bàn phím/stdin. Bắt buộc truyền **địa chỉ của biến** bằng toán tử `&` (ví dụ `scanf("%d", &a);`), vì `scanf` cần biết biến nằm ở đâu trong bộ nhớ để ghi giá trị vào.
$theory$),

(1, 'Chương 1. Từ bài toán đến chương trình đầu tiên', 4, 'Bài 03. Thực hành biên dịch và nhập xuất (Nâng nhẹ)',
 'Tạo tệp `.c`, biên dịch, đọc thông báo lỗi và chạy lại với dữ liệu khác.',
 'Nhập đáy và chiều cao, in diện tích tam giác với một chữ số thập phân. Đầu vào `3 5` phải cho `7.5`. Bỏ thử một dấu chấm phẩy, tìm vị trí lỗi rồi sửa.', '34–39',
 'CBASE03', 'Diện tích tam giác', 'Nhập xuất', 'Easy',
 'Vận dụng quy trình viết, biên dịch tệp nguồn `.c` và tránh lỗi chia nguyên âm thầm (`(double)base * height / 2.0`) cùng định dạng `%.1f` ở Bài 03. Tính diện tích tam giác khi biết độ dài cạnh đáy và chiều cao tương ứng.',
 'Một dòng gồm hai số nguyên dương `base` và `height` ($1 \le \text{base}, \text{height} \le 10\,000$).',
 'In diện tích tam giác dưới dạng số thực với đúng 1 chữ số sau dấu chấm (`%.1f`).',
 '[["3 5","7.5"],["1 1","0.5"],["4 6","12.0"],["10000 10000","50000000.0"],["7 2","7.0"]]'::jsonb,
 $hint$
### 1. Phân tích đầu vào / đầu ra & kiểu dữ liệu
- Đáy và chiều cao tối đa `10 000`, nên tích $10\,000 \times 10\,000 = 10^8$ vẫn vừa kiểu `int`, nhưng để an toàn khi nhân và chia số thực hãy tính trên `double`.
- Công thức: $S = \dfrac{\text{base} \times \text{height}}{2}$.
- Đầu ra yêu cầu **đúng 1 chữ số sau dấu chấm** (`%.1f`).

### 2. Các bước giải chi tiết
1. Khai báo `int base, height;` và đọc bằng `scanf("%d %d", &base, &height);`.
2. Tính `double area = ((double)base * height) / 2.0;` (hoặc `0.5 * base * height`).
3. In kết quả: `printf("%.1f\n", area);`.
4. Kiểm tra thử `3 5` → `3 * 5 / 2.0 = 7.5`. Với `10000 10000` → `50000000.0`.

### 3. Lỗi thường gặp cần tránh
- Viết `(base * height) / 2`: đây là phép chia nguyên nên `3 * 5 / 2` chỉ còn `7`, in với `%.1f` sẽ sai thành `7.0`.
- Dùng `float` khi giá trị đạt `50000000.0`: `float` chỉ giữ khoảng 7 chữ số có nghĩa nên rất dễ sai số làm tròn; luôn dùng `double`.
$hint$,
 $code$
#include <stdio.h>

int main(void) {
    int base;                                   // Độ dài đáy tam giác
    int height;                                 // Chiều cao tương ứng
    scanf("%d %d", &base, &height);           // Đọc đáy và chiều cao từ đầu vào

    double area = ((double)base * height) / 2.0; // Ép sang double để tránh tràn và giữ phần .5
    printf("%.1f\n", area);                      // In diện tích với đúng 1 chữ số thập phân
    return 0;
}
$code$,
 $explain$
- `#include <stdio.h>` và `int main(void)`: Khung cơ bản của chương trình C.
- `int base; int height;`: Hai biến lưu độ dài đáy và chiều cao.
- `scanf("%d %d", &base, &height);`: Đọc 2 số nguyên vào địa chỉ `&base` và `&height`.
- `double area = ((double)base * height) / 2.0;`:
  - `(double)base` chuyển đáy sang số thực **trước khi nhân** với `height`, nhờ đó vừa tránh tràn `int` nếu kích thước lớn vừa bảo đảm kết quả phép nhân là `double`.
  - Chia cho `2.0` (hằng số thực) để tính đúng diện tích có phần `.5` (ví dụ `15.0 / 2.0 = 7.5`).
- `printf("%.1f\n", area);`: Định dạng `%.1f` in `double` với chính xác 1 chữ số sau dấu chấm (ví dụ `12.0`, `7.5`).
- `return 0;`: Thoát chương trình thành công.
$explain$,
$theory$
### 1. Vòng đời biên dịch một tệp nguồn C
Khi bấm biên dịch trong IDE (như Dev-C++) hoặc chạy `gcc -std=c17 -Wall -Wextra bai3.c -o bai3`, trình biên dịch thực hiện theo chuỗi:
1. **Tiền xử lý (Preprocessor)**: Mở rộng các chỉ thị `#include` (nhúng khai báo từ `<stdio.h>`, `<math.h>`...) và thay thế macro `#define`.
2. **Biên dịch & hợp dịch (Compiler / Assembler)**: Kiểm tra cú pháp, kiểu dữ liệu rồi dịch thành mã đối tượng.
3. **Liên kết (Linker)**: Ghép mã của chương trình với thư viện chuẩn (nơi chứa thân hàm `printf`, `scanf`...) để tạo tệp thực thi hoàn chỉnh.

### 2. Hai nhóm lỗi phổ biến nhất với người mới học
- **Lỗi biên dịch (Compile Error)**: Trình biên dịch không dịch được mã do sai cú pháp.
  - Quên dấu chấm phẩy `;` ở cuối câu lệnh (trình biên dịch thường báo lỗi ở dòng *ngay bên dưới* chỗ thiếu).
  - Thiếu `#include <stdio.h>` khi dùng `printf`/`scanf`.
  - Viết sai tên biến (nhầm chữ hoa/thường), đóng thiếu ngoặc nhọn `{}` hoặc ngoặc kép `"..."`.
- **Lỗi logic / sai kiểu khi chạy (Runtime / Wrong Answer)**: Chương trình dịch trót lọt nhưng ra kết quả sai!
  - **Chia nguyên âm thầm**: Biểu thức `int thuong = a / b;` hoặc `double thuong = a / b;` đều cho phần nguyên (ví dụ `5 / 2` ra `2.00`), bởi phép chia diễn ra giữa hai `int` *trước khi* gán vào `double`.
  - **Lệch đặc tả định dạng**: Dùng `%d` để in `double` hoặc dùng `%f` trong `scanf` cho biến `double` (đúng phải là `%lf` trong `scanf`).
  - **Quên `&` trong `scanf`**: Gây lỗi truy cập bộ nhớ (Segmentation Fault) khi chạy.

### 3. Quy tắc định dạng số thực khi in
Cụm `printf("%10.2f", x);` dùng hai con số điều khiển:
- Số trước dấu chấm (`10`) là **độ rộng tối thiểu** (tính cả dấu chấm thập phân và dấu âm), căn lề phải bằng khoảng trắng nếu ngắn hơn.
- Số sau dấu chấm (`2`) là **số chữ số sau dấu thập phân**, tự động làm tròn khi hiển thị (trong khi giá trị gốc trong biến `x` không đổi). Trên máy chấm tự động không yêu cầu căn lề, ta thường dùng `%.1f`, `%.2f` để không sinh khoảng trắng thừa.
$theory$),

(1, 'Chương 1. Từ bài toán đến chương trình đầu tiên', 5, 'Ôn tập Chương 1. Tổng hợp nhập xuất, biến và biểu thức',
 'Tổng hợp kiến thức Chương 1: đọc nhiều biến, tránh chia nguyên âm thầm, ép kiểu double, định dạng %.2f và phép toán / %. ',
 'Thử với điểm `7 8 9` (tổng `24`, trung bình `8.00`) và `7 8 8` (trung bình `7.67`) cùng thời gian `125` phút (`2 5`).', '4–39',
 'CREV01', 'Ôn tập Chương 1: Điểm trung bình và thời gian làm bài', 'Ôn tập', 'Easy',
 'Tổng hợp toàn bộ kiến thức Chương 1. Cho điểm ba bài kiểm tra `a`, `b`, `c` (số nguyên) và tổng thời gian làm bài `t` (tính bằng phút). Hãy tính tổng điểm, điểm trung bình cộng (số thực 2 chữ số thập phân) và quy đổi thời gian `t` sang giờ và phút.',
 'Một dòng chứa bốn số nguyên `a b c t` ($0 \le a, b, c \le 100$, $0 \le t \le 10\,000$).',
 'Dòng 1 in tổng điểm (`%d`) và điểm trung bình (`%.2f`), cách nhau một dấu cách. Dòng 2 in số giờ và số phút tương ứng với `t`, cách nhau một dấu cách.',
 '[["7 8 9 125","24 8.00\n2 5"],["7 8 8 59","23 7.67\n0 59"],["0 0 0 0","0 0.00\n0 0"],["10 10 9 60","29 9.67\n1 0"],["100 99 100 10000","299 99.67\n166 40"]]'::jsonb,
 $hint$
### 1. Phân tích đầu vào / đầu ra & kiểu dữ liệu
- Đầu vào: 4 số nguyên `a, b, c, t` ($0 \le a,b,c \le 100$, $0 \le t \le 10\,000$) → dùng kiểu `int`.
- Đầu ra gồm 2 dòng:
  - Dòng 1: `tổng_điểm` (`%d`) và `điểm_trung_bình` (`%.2f`).
  - Dòng 2: `giờ` (`%d`) và `phút` (`%d`) quy đổi từ `t`.

### 2. Các bước giải chi tiết
1. Đọc 4 số nguyên trên một dòng: `scanf("%d %d %d %d", &a, &b, &c, &t);`.
2. Tính tổng điểm `sum = a + b + c;`.
3. Ép kiểu tường minh sang `double` trước khi chia cho `3.0`: `double avg = (double)sum / 3.0;`.
4. Tính `hours = t / 60;` và `minutes = t % 60;`.
5. Chạy tay kiểm tra:
   - `7 8 9 125` → `sum = 24`, `avg = 8.00`, `hours = 2`, `minutes = 5` → dòng 1 `24 8.00`, dòng 2 `2 5`.
   - `7 8 8 59` → `23 7.67` và `0 59`.
6. In lần lượt hai dòng bằng hai lệnh `printf`.

### 3. Lỗi thường gặp cần tránh
- **Chia nguyên âm thầm:** viết `double avg = sum / 3;` làm `23 / 3` ra `7.00` thay vì `7.67`.
- Quên xuống dòng `\n` sau dòng 1 hoặc dùng `%f` thay vì `%.2f`.
$hint$,
 $code$
#include <stdio.h>

int main(void) {
    int a, b, c, t;                              // Ba đầu điểm (0..100) và thời gian t (phút)
    scanf("%d %d %d %d", &a, &b, &c, &t);        // Đọc đủ 4 số nguyên đầu vào

    int sum = a + b + c;                         // Tổng điểm nguyên
    double avg = (double)sum / 3.0;              // Ép sang double để giữ chính xác 2 chữ số thập phân
    int hours = t / 60;                          // Đổi t phút ra số giờ trọn vẹn
    int minutes = t % 60;                        // Số phút lẻ còn lại (0..59)

    printf("%d %.2f\n", sum, avg);               // Dòng 1: tổng và điểm trung bình
    printf("%d %d\n", hours, minutes);           // Dòng 2: giờ và phút
    return 0;
}
$code$,
 $explain$
- `int a, b, c, t;`: Khai báo 4 biến nguyên cho 3 điểm số và tổng số phút.
- `scanf("%d %d %d %d", &a, &b, &c, &t);`: Đọc lần lượt 4 số nguyên từ một dòng.
- `int sum = a + b + c;`: Tính tổng 3 điểm trước khi chia.
- `double avg = (double)sum / 3.0;`: `(double)sum` chuyển tổng sang số thực để phép chia không bị cắt phần thập phân.
- `printf("%d %.2f\n", sum, avg);`: In tổng nguyên và trung bình làm tròn đúng 2 chữ số sau dấu chấm.
- `printf("%d %d\n", hours, minutes);`: In giờ và phút trên dòng thứ hai.
$explain$,
$theory$
### Tóm tắt Chương 1: Từ bài toán đến chương trình C đầu tiên
Chỉ với vài kiến thức cốt lõi của Chương 1, bạn đã làm chủ được khung xử lý Input → Tính toán → Output:

| Kiến thức đã học | Ghi nhớ nhanh |
|---|---|
| Khung chương trình | `#include <stdio.h>`, `int main(void)`, kết thúc bằng `return 0;` |
| Nhập dữ liệu | `scanf("%d", &x);` — luôn có dấu `&` trước tên biến |
| Chia nguyên & chia thực | `int / int` lấy phần nguyên; muốn chia thực phải ép `(double)sum / 3.0` |
| Phần dư | `t / 60` ra giờ trọn vẹn, `t % 60` ra số phút lẻ |
| Định dạng xuất | `%d` cho `int`, `%.2f` cho `double` làm tròn 2 chữ số thập phân |

Bài tập dưới đây kết hợp tất cả các kỹ năng trên trong khoảng 12 dòng code ngắn gọn.
$theory$),

(2, 'Chương 2. Chọn nhánh và lặp', 1, 'Bài 04. Chương trình chọn nhánh if/else và switch (Cơ bản)',
 'Phân biệt cấu trúc rẽ nhánh if / else if / else và thực hành kiểm tra 3 nhánh rời nhau.',
 'Thử lần lượt số dương (`5`), số âm (`-3`) và số `0` để bảo đảm mỗi đầu vào chỉ đi đúng một nhánh.', '40–48',
 'CBASE04A', 'Phân loại số dương, âm hay bằng 0', 'Rẽ nhánh', 'Easy',
 'Vận dụng cấu trúc rẽ nhánh `if / else if / else` trong Bài 04. Cho một số nguyên `n`, hãy phân loại xem `n` là số dương, số âm hay bằng `0`.',
 'Một dòng chứa số nguyên `n` ($-10^9 \le n \le 10^9$).',
 'In `POSITIVE` nếu $n > 0$, `NEGATIVE` nếu $n < 0$, hoặc `ZERO` nếu $n = 0$.',
 '[["5","POSITIVE"],["-3","NEGATIVE"],["0","ZERO"],["1000000000","POSITIVE"],["-1000000000","NEGATIVE"]]'::jsonb,
 $hint$
### 1. Phân tích đầu vào / đầu ra & kiểu dữ liệu
- Đầu vào: 1 số nguyên `n` ($-10^9 \le n \le 10^9$) → vừa hoàn toàn kiểu `int`.
- Đầu ra: đúng 1 trong 3 chuỗi viết hoa `POSITIVE`, `NEGATIVE` hoặc `ZERO`.

### 2. Các bước giải chi tiết
1. Đọc `n` bằng `scanf("%d", &n);`.
2. Dùng cấu trúc rẽ nhánh 3 trường hợp loại trừ nhau `if / else if / else`:
   - Nếu `n > 0` → in `POSITIVE\n`.
   - Ngược lại nếu `n < 0` → in `NEGATIVE\n`.
   - Ngược lại (`n` chắc chắn bằng `0`) → in `ZERO\n`.
3. Chạy tay với `5` (`POSITIVE`), `-3` (`NEGATIVE`), `0` (`ZERO`).

### 3. Lỗi thường gặp cần tránh
- Viết `if (n = 0)` (phép gán) thay vì `if (n == 0)` (so sánh bằng).
- Viết sai chính tả hoặc chữ thường (`Positive`, `Zero`) so với yêu cầu viết hoa toàn bộ.
- Quên dùng `else` làm các câu `if` kiểm tra thừa hoặc dễ sai khi sửa điều kiện.
$hint$,
 $code$
#include <stdio.h>

int main(void) {
    int n;                                       // Số nguyên cần phân loại dấu
    scanf("%d", &n);                             // Đọc n từ đầu vào chuẩn

    if (n > 0) {                                 // Trường hợp 1: n lớn hơn 0 -> số dương
        printf("POSITIVE\n");
    } else if (n < 0) {                          // Trường hợp 2: n nhỏ hơn 0 -> số âm
        printf("NEGATIVE\n");
    } else {                                     // Trường hợp duy nhất còn lại: n == 0
        printf("ZERO\n");
    }
    return 0;
}
$code$,
 $explain$
- `int n;` và `scanf("%d", &n);`: Lưu và đọc số nguyên có dấu trong đoạn $[-10^9, 10^9]$.
- `if (n > 0)`: Kiểm tra số dương đầu tiên; nếu đúng, in `POSITIVE` và bỏ qua toàn bộ phần `else` bên dưới.
- `else if (n < 0)`: Chỉ kiểm tra khi `n <= 0`; nếu âm thì in `NEGATIVE`.
- `else`: Khi không dương và không âm thì chắc chắn `n == 0`, in `ZERO`.
$explain$,
$theory$
### 1. Khối lệnh `{ ... }` và phạm vi biến
Một **khối lệnh (compound statement)** là một nhóm các câu lệnh đặt trong cặp ngoặc nhọn `{ ... }`, được C xem như một câu lệnh đơn về mặt cú pháp:
- Biến khai báo bên trong khối con chỉ có hiệu lực từ vị trí khai báo cho tới dấu `}` đóng khối đó.
- Khối con nhìn thấy biến của khối cha, nhưng nếu khối con khai báo một biến trùng tên thì biến ở khối con tạm thời che khuất biến bên ngoài trong phạm vi khối con.

### 2. Cấu trúc rẽ nhánh `if` và `if ... else`
- **Dạng thiếu**: `if (điều_kiện) lệnh;` — chỉ thực hiện `lệnh` khi `điều_kiện` đúng (khác `0`).
- **Dạng đủ**: `if (điều_kiện) lệnh_1; else lệnh_2;` — nếu đúng làm `lệnh_1`, nếu sai làm `lệnh_2`.
- **Dạng bậc thang (`else if`)**: Khi có nhiều trường hợp loại trừ lẫn nhau, ghép `if (...) ... else if (...) ... else ...` giúp mỗi nhánh kiểm tra tuần tự và dừng ngay ở nhánh đúng đầu tiên.

**Hai cạm bẫy kinh điển cần tránh:**
1. **Quy tắc `else` lơ lửng**: Khi viết `if` lồng nhau mà không dùng `{ }`, từ khóa `else` luôn gắn với **`if` gần nhất phía trên chưa có `else`**. Vì vậy luôn dùng `{ }` bao thân `if` và `else` để luồng chạy đúng ý đồ.
2. **Dấu `;` thừa ngay sau `if (...)`**: Viết `if (a > 0); printf("Duong");` biến thân `if` thành **lệnh rỗng `;`**, khiến `printf` phía sau *lúc nào cũng chạy* bất kể `a > 0` đúng hay sai!

### 3. Cấu trúc chọn nhiều nhánh `switch ... case`
Khi rẽ nhánh dựa trên **giá trị rời rạc của một biểu thức nguyên** (như `int`, `char`, `enum`), `switch` giúp mã sạch hơn chuỗi dài `else if`:
```c
switch (chon) {
    case 1:
        /* xử lý trường hợp 1 */
        break;
    case 2:
    case 3:
        /* gộp trường hợp 2 và 3 dùng chung một đoạn xử lý */
        break;
    default:
        /* chạy khi không khớp case nào ở trên */
        break;
}
```
- **Vai trò của `break;`**: Nếu thiếu `break;`, chương trình sau khi chạy xong `case` khớp sẽ **trôi tiếp (fall-through)** xuống thực thi các `case` bên dưới.
- Nhãn `case` phải là **hằng nguyên** (không dùng biến, không dùng số thực hay điều kiện dạng `case x > 0:`). Nhánh `default:` là tùy chọn nhưng nên luôn có để xử lý giá trị ngoài dự kiến.
$theory$),

(2, 'Chương 2. Chọn nhánh và lặp', 2, 'Bài 04 (Thực hành nâng nhẹ). Menu bốn phép tính với switch',
 'Theo dõi khối lệnh trong `if/else`, diễn đạt điều kiện ghép và dùng `switch` cho các lựa chọn rời rạc.',
 'Lập bảng quyết định cho menu bốn phép tính (cộng, trừ, nhân, chia nguyên). Kiểm tra đủ bốn nhánh `case`, nhánh `if (b == 0)` báo lỗi chia cho 0 và nhánh `default` khi mã chọn ngoài `1..4`.', '40–48',
 'CBASE04', 'Menu bốn phép tính', 'Rẽ nhánh', 'Easy',
 'Vận dụng kết hợp `switch ... case ... break ... default` và rẽ nhánh `if / else` trong Bài 04. Cài đặt menu nhận mã lựa chọn `k` cùng hai số nguyên `a`, `b`: `k = 1` tính `a + b`, `k = 2` tính `a - b`, `k = 3` tính `a * b`, `k = 4` tính phép chia nguyên `a / b` (nếu `b == 0` thì không hợp lệ). Mọi lựa chọn ngoài `1..4` đều không hợp lệ.',
 'Một dòng gồm ba số nguyên `k`, `a`, `b` ($-1000 \le k, a, b \le 1000$).',
 'In kết quả nguyên tương ứng với `k` thuộc `{1, 2, 3, 4}`. Nếu `k = 4` và `b = 0`, hoặc `k` nằm ngoài `{1, 2, 3, 4}`, in `INVALID`.',
 '[["1 3 7","10"],["2 3 7","-4"],["3 -4 5","-20"],["4 7 2","3"],["4 7 0","INVALID"],["0 2 5","INVALID"]]'::jsonb,
 $hint$
### 1. Phân tích đầu vào / đầu ra & kiểu dữ liệu
- Đầu vào: 3 số nguyên `k`, `a`, `b` trong $[-1000, 1000]$ → dùng kiểu `int` (tích tối đa $|a \times b| \le 10^6$, vừa `int`).
- Đầu ra:
  - `k == 1`: in `a + b`.
  - `k == 2`: in `a - b`.
  - `k == 3`: in `a * b`.
  - `k == 4`: dùng `if (b == 0)` để in `INVALID`, ngược lại (`else`) in `a / b`.
  - Mọi giá trị `k` khác (`0`, `5`, `-1`...): vào nhánh `default:` in đúng chuỗi `INVALID` (viết hoa toàn bộ).

### 2. Các bước giải chi tiết
1. Đọc 3 số: `scanf("%d %d %d", &k, &a, &b);`.
2. Dùng `switch (k)`:
   - `case 1:` in `a + b` rồi `break;`.
   - `case 2:` in `a - b` rồi `break;`.
   - `case 3:` in `a * b` rồi `break;`.
   - `case 4:` kiểm tra `if (b == 0)` in `INVALID`, `else` in `a / b`, rồi `break;`.
   - `default:` in `"INVALID\n"` rồi `break;`.
3. Kiểm tra bằng tay `4 7 0` (vào `case 4`, `b == 0` → `INVALID`) và `0 2 5` (vào `default` → `INVALID`).

### 3. Lỗi thường gặp cần tránh
- **Quên `break;` trong `switch`**: nếu thiếu `break` ở một `case`, chương trình sẽ trôi tiếp (fall-through) xuống `case` kế tiếp và in thừa kết quả!
- **Quên kiểm tra `b == 0` ở `case 4`**: chia cho `0` gây lỗi thực thi (`RE` / crash ngay lập tức).
- Viết nhầm `INVALID` thành `"Invalid"` hoặc in thêm dòng chữ mời nhập `"Nhap k: "` sẽ bị `WA`.
$hint$,
 $code$
#include <stdio.h>

int main(void) {
    int k;                                      // Mã lựa chọn phép tính (1..4)
    int a;                                      // Toán hạng thứ nhất
    int b;                                      // Toán hạng thứ hai
    scanf("%d %d %d", &k, &a, &b);              // Đọc 3 số nguyên k, a, b

    switch (k) {                                // Rẽ nhánh theo giá trị rời rạc của k
        case 1:                                 // Cộng
            printf("%d\n", a + b);
            break;                              // Thoát switch để không trôi xuống case 2
        case 2:                                 // Trừ
            printf("%d\n", a - b);
            break;
        case 3:                                 // Nhân
            printf("%d\n", a * b);
            break;
        case 4:                                 // Chia nguyên: bắt buộc kiểm tra b == 0
            if (b == 0) {
                printf("INVALID\n");
            } else {
                printf("%d\n", a / b);
            }
            break;
        default:                                // Mọi mã lựa chọn ngoài 1..4
            printf("INVALID\n");
            break;
    }

    return 0;
}
$code$,
 $explain$
- `int k; int a; int b;`: Khai báo mã chọn `k` và hai số cần tính `a`, `b`.
- `scanf("%d %d %d", &k, &a, &b);`: Đọc trọn 3 số trên cùng dòng hoặc cách nhau bởi khoảng trắng.
- `switch (k)`: So sánh giá trị nguyên `k` với từng nhãn hằng `case 1`, `case 2`, `case 3`, `case 4`.
- `case 1:` / `case 2:` / `case 3:`: Lần lượt in tổng `a + b`, hiệu `a - b`, tích `a * b`. Mỗi nhánh đều kết thúc bằng `break;` để chặn hiệu ứng trôi xuống nhánh sau (fall-through).
- `case 4:`: Kết hợp rẽ nhánh `if (b == 0) { ... } else { ... }` bọc trong khối lệnh `{ }` để tránh chia cho `0` gây crash chương trình; khi `b != 0` mới thực hiện phép chia nguyên `a / b`.
- `default:`: Bắt mọi lựa chọn ngoài `1..4` (ví dụ `0`, `5`, `-1`) và in `INVALID\n`.
- `return 0;`: Kết thúc chương trình.
$explain$,
$theory$
### Nhắc lại nhanh về `switch ... case` (Mức thực hành nâng nhẹ)
Ở mức cơ bản bạn vừa dùng `if / else if / else` để phân loại điều kiện khoảng giá trị. Khi biến lựa chọn `k` nhận các giá trị **nguyên rời rạc** (`1, 2, 3, 4`), cấu trúc `switch (k)` giúp mã nguồn gọn và rõ ràng hơn:
- Kết thúc mỗi `case` bằng `break;` để không bị trôi lệnh sang `case` kế tiếp.
- Dùng `default:` để bắt mọi lựa chọn ngoài `1..4`.
- Ở phép chia `k == 4`, nhớ lồng thêm `if (b == 0)` để chặn lỗi chia cho `0`.
$theory$),

(2, 'Chương 2. Chọn nhánh và lặp', 3, 'Bài 05. Thực hành xét đủ trường hợp',
 'Chuyển bảng quyết định thành chương trình và chọn dữ liệu để đi qua từng nhánh.',
 'Phân loại số nghiệm thực của phương trình bậc hai với hệ số nguyên nhỏ. Kiểm tra biệt thức âm, bằng 0 và dương. Mở rộng với hệ số bậc hai bằng 0.', '49–52',
 'CBASE05', 'Đếm nghiệm thực', 'Rẽ nhánh', 'Easy',
 'Vận dụng cây quyết định xét đủ mọi miền giá trị và tránh tràn `int` khi tính biệt thức $\Delta = b^2 - 4ac$ trong Bài 05. Hãy phân loại số nghiệm thực phân biệt của phương trình $ax^2 + bx + c = 0$, xét đầy đủ cả trường hợp suy biến $a = 0$.',
 'Một dòng gồm ba hệ số nguyên `a`, `b`, `c` ($-100 \le a, b, c \le 100$).',
 'In `0`, `1` hoặc `2` tương ứng với số nghiệm thực phân biệt; nếu mọi số thực đều là nghiệm thì in `INF`.',
 '[["1 -3 2","2"],["1 2 1","1"],["1 0 1","0"],["0 2 -6","1"],["0 0 1","0"],["0 0 0","INF"]]'::jsonb,
 $hint$
### 1. Phân tích đầu vào / đầu ra & kiểu dữ liệu
- Bài toán yêu cầu **đếm số nghiệm thực phân biệt** của $ax^2 + bx + c = 0$, với $a, b, c \in [-100, 100]$.
- Vì đây là số nguyên nhỏ, ta có thể tính biệt thức $\Delta = b^2 - 4ac$ bằng số nguyên (`int` hoặc `long long`), tránh hoàn toàn sai số so sánh số thực với `0`.

### 2. Các bước giải chi tiết (Bảng quyết định đầy đủ)
1. **Trường hợp suy biến `a == 0`** (phương trình thành $bx + c = 0$):
   - Nếu `b == 0`:
     - Nếu `c == 0` → $0 = 0$ luôn đúng với mọi $x \in \mathbb{R}$ → in `INF`.
     - Ngược lại (`c != 0`) → vô nghiệm → in `0`.
   - Ngược lại (`b != 0`) → phương trình bậc nhất có nghiệm duy nhất $x = -c/b$ → in `1`.
2. **Trường hợp `a != 0`** (phương trình bậc hai thực sự):
   - Tính `int delta = b * b - 4 * a * c;`.
   - `delta > 0` → in `2` (hai nghiệm phân biệt).
   - `delta == 0` → in `1` (nghiệm kép tính là 1 nghiệm phân biệt).
   - `delta < 0` → in `0` (vô nghiệm thực).

### 3. Lỗi thường gặp cần tránh
- **Quên kiểm tra `a == 0` trước khi tính `delta`**: nếu `a = 0, b = 2, c = -6`, `delta = 4 > 0` sẽ báo nhầm thành `2` nghiệm, trong khi $2x - 6 = 0$ chỉ có `1` nghiệm!
- Nếu `a = 0, b = 0, c = 0`, `delta = 0` dễ bị báo nhầm là `1` nghiệm thay vì `INF`.
$hint$,
 $code$
#include <stdio.h>

int main(void) {
    int a;                                       // Hệ số bậc 2
    int b;                                       // Hệ số bậc 1
    int c;                                       // Hằng số tự do
    scanf("%d %d %d", &a, &b, &c);             // Đọc ba hệ số nguyên a, b, c

    if (a == 0) {                                // Phương trình suy biến thành bx + c = 0
        if (b == 0) {                            // Thành 0x + c = 0
            printf("%s\n", (c == 0) ? "INF" : "0"); // c=0 -> vô số nghiệm; c!=0 -> vô nghiệm
        } else {
            printf("1\n");                       // Phương trình bậc nhất luôn có 1 nghiệm x = -c/b
        }
        return 0;                                // Xong trường hợp a == 0 thì thoát sớm
    }

    long long delta = (long long)b * b - 4LL * a * c; // Tính biệt thức delta bằng số nguyên 64-bit
    if (delta > 0) {
        printf("2\n");                           // Hai nghiệm thực phân biệt
    } else if (delta == 0) {
        printf("1\n");                           // Một nghiệm kép (tính là 1 nghiệm phân biệt)
    } else {
        printf("0\n");                           // Vô nghiệm trên tập số thực
    }

    return 0;
}
$code$,
 $explain$
- `scanf("%d %d %d", &a, &b, &c);`: Đọc ba hệ số `a`, `b`, `c`.
- `if (a == 0)`: Phải tách riêng trước vì công thức $\Delta$ chỉ áp dụng cho phương trình bậc 2 ($a \ne 0$).
  - Bên trong `if (a == 0)`:
    - Nếu `b == 0` thì xét tiếp `c`: toán tử 3 ngôi `(c == 0) ? "INF" : "0"` trả về `"INF"` khi $0 = 0$ (đúng với mọi $x$) và `"0"` khi $c = 0$ vô lý ($c \ne 0$).
    - Nếu `b != 0` thì $bx + c = 0$ có đúng `1` nghiệm.
  - `return 0;` kết thúc nhánh này luôn để không chạy xuống phần tính `delta` bên dưới.
- `long long delta = (long long)b * b - 4LL * a * c;`: Ép sang `long long` (`4LL`) để tính biệt thức chính xác tuyệt đối bằng số nguyên, không dùng `sqrt` hay `double`.
- `if (delta > 0) ... else if (delta == 0) ... else ...`: Phân loại 3 trường hợp còn lại (`2`, `1`, `0` nghiệm thực).
$explain$,
$theory$
### 1. Phân tích bài toán rẽ nhánh đầy đủ mọi miền giá trị
Một lỗi rất phổ biến khi viết câu lệnh điều kiện là **bỏ sót trường hợp suy biến** (degenerate cases) trên biên miền đầu vào. Ví dụ kinh điển là bài toán giải phương trình $ax^2 + bx + c = 0$: nếu vội vàng tính ngay $\Delta = b^2 - 4ac$ mà quên kiểm tra $a = 0$, ta sẽ rơi vào chia cho $2a = 0$ hoặc đếm sai số nghiệm của phương trình bậc nhất $bx + c = 0$.

Cách tư duy đúng theo giáo trình:
1. Vẽ **cây quyết định** chia đôi không gian trường hợp theo thứ tự từ tổng quát đến cụ thể:
   - Nhánh $a = 0$: quy về phương trình bậc nhất $bx + c = 0$, tiếp tục tách $b = 0$ ($c = 0 \Rightarrow$ vô số nghiệm; $c \neq 0 \Rightarrow$ vô nghiệm) và $b \neq 0$ (1 nghiệm duy nhất).
   - Nhánh $a \neq 0$: lúc này mới thực sự là phương trình bậc hai, mới xét $\Delta = b^2 - 4ac$ để tách $\Delta > 0$, $\Delta = 0$, $\Delta < 0$.
2. Đảm bảo các nhánh **loại trừ lẫn nhau** và **phủ kín 100%** mọi bộ đầu vào hợp lệ.

### 2. Sai số số thực và tràn số nguyên khi đánh giá điều kiện
- Khi tính biểu thức nguyên như $b^2 - 4ac$ với $a, b, c$ cỡ $10^5$ hay $10^9$, phép nhân `b * b` bằng `int` (tối đa $\approx 2.14 \times 10^9$) có thể **tràn số (integer overflow)** và đổi dấu sai lệch hoàn toàn điều kiện `if (delta > 0)`. Cần ép kiểu ít nhất một toán hạng sang `long long` trước khi nhân: `(long long)b * b - 4LL * a * c`.
- Trong lập trình C, phép tính trên số thực dấu chấm động (`float`/`double`) có thể mang sai số làm tròn rất nhỏ ($\approx 10^{-15}$), nên tránh so sánh bằng tuyệt đối `x == 0.0` sau khi đã khai căn `sqrt` nếu có thể đánh giá điều kiện bằng số nguyên trực tiếp (như xét dấu của $\Delta$ trước khi lấy căn).

### 3. Tổ chức menu tương tác bằng `switch`
Trong các chương trình ứng dụng có bảng chọn (menu), giáo trình kết hợp vòng lặp `while` với `switch (chon)` để người dùng chọn chức năng lặp đi lặp lại cho tới khi chọn mã thoát. Ở mỗi `case`, tách rõ bước đọc tham số, kiểm tra điều kiện hợp lệ (như mẫu số khác `0`) và in kết quả.
$theory$),

(2, 'Chương 2. Chọn nhánh và lặp', 4, 'Bài 06. Chọn vòng lặp và điều kiện dừng (Cơ bản)',
 'Làm quen với vòng lặp xác định for và chọn kiểu tích lũy long long tránh tràn số.',
 'Thử chạy tay với `n = 0`, `n = 1`, `n = 5` và đối chiếu `n = 100 000` (tổng vượt ngưỡng 32-bit `int`).', '53–60',
 'CBASE06A', 'Tổng các số từ 1 đến n', 'Vòng lặp', 'Easy',
 'Vận dụng vòng lặp `for` trong Bài 06 ở mức cơ bản: cho số nguyên không âm `n`, hãy tính tổng các số nguyên từ `1` đến `n` ($1 + 2 + \dots + n$, quy ước bằng `0` khi `n = 0`).',
 'Một dòng chứa số nguyên `n` ($0 \le n \le 100\,000$).',
 'In một số nguyên duy nhất là tổng tìm được.',
 '[["5","15"],["0","0"],["1","1"],["100","5050"],["100000","5000050000"]]'::jsonb,
 $hint$
### 1. Phân tích đầu vào / đầu ra & kiểu dữ liệu
- Đầu vào: số nguyên không âm `n` ($0 \le n \le 100\,000$).
- Với $n = 100\,000$, tổng $1 + 2 + \dots + n = 5\,000\,050\,000 \approx 5 \times 10^9$, **vượt quá ngưỡng kiểu `int`** ($approx 2{,}14 \times 10^9$). Vì vậy biến `sum` **bắt buộc dùng `long long`** và in bằng `%lld`.

### 2. Các bước giải chi tiết
1. Đọc `n` bằng `scanf("%d", &n);`.
2. Khởi tạo biến tích lũy `long long sum = 0;`.
3. Dùng vòng lặp xác định `for (int i = 1; i <= n; i++)`: ở mỗi lượt cộng dồn `sum += i;`.
4. Kiểm tra nhanh bằng tay:
   - `n = 0` → điều kiện `1 <= 0` sai ngay từ đầu, vòng lặp chạy 0 lần, in `0`.
   - `n = 5` → `0 + 1 + 2 + 3 + 4 + 5 = 15`.
   - `n = 100000` → `5000050000`.
5. In `printf("%lld\n", sum);`.

### 3. Lỗi thường gặp cần tránh
- **Tràn số 32-bit:** khai báo `int sum = 0;` làm test `100000` bị tràn thành số âm hoặc sai kết quả.
- Dùng điều kiện `i < n` thay vì `i <= n` bị thiếu mất số hạng cuối `n`.
- Quên khởi tạo `sum = 0` làm biến cục bộ chứa giá trị rác.
$hint$,
 $code$
#include <stdio.h>

int main(void) {
    int n;                                       // Cận trên cần tính tổng (0 <= n <= 100000)
    scanf("%d", &n);                             // Đọc n từ stdin

    long long sum = 0;                           // Dùng long long vì tổng có thể lên tới 5 * 10^9 (> int)
    for (int i = 1; i <= n; i++) {               // Lặp xác định từ 1 đến n (nếu n == 0 thì lặp 0 lần)
        sum += i;                                // Cộng dồn i vào tổng
    }

    printf("%lld\n", sum);                      // In kết quả kiểu long long bằng %lld
    return 0;
}
$code$,
 $explain$
- `long long sum = 0;`: Khởi tạo bằng `0` và chọn kiểu 64-bit để tránh tràn số khi $n = 100\,000$.
- `for (int i = 1; i <= n; i++)`: Bắt đầu từ `1`, dừng khi `i > n`; với `n = 0`, vòng lặp không chạy lượt nào.
- `sum += i;`: Viết gọn của `sum = sum + i;`.
- `printf("%lld\n", sum);`: Sử dụng đặc tả `%lld` khớp chính xác với kiểu `long long`.
$explain$,
$theory$
### 1. Ba cấu trúc lặp trong ngôn ngữ C

**a) Vòng lặp `for (BT1; BT2; BT3) thân;`**
Thực hiện theo đúng chu trình:
1. Chạy `BT1` **đúng 1 lần** ở đầu để khởi tạo biến đếm.
2. Kiểm tra điều kiện `BT2`: nếu sai thì thoát `for`; nếu đúng thì chạy `thân`.
3. Chạy `BT3` để cập nhật biến đếm, rồi quay lại bước 2.
- *Lưu ý*: Có thể bỏ trống từng biểu thức nhưng vẫn phải giữ hai dấu `;`. Nếu bỏ trống `BT2` (như `for (;;)`), C xem điều kiện là **luôn đúng** (lặp vô hạn nếu không có `break`).

**b) Vòng lặp `while (điều_kiện) thân;`**
Kiểm tra điều kiện **trước** khi vào thân vòng lặp. Nếu ngay từ đầu điều kiện đã sai, thân `while` sẽ **không chạy lần nào** (0 lần). Phù hợp khi chưa biết trước số lần lặp (như chia cho tới khi phần dư bằng `0`, đọc tới hết tệp...).

**c) Vòng lặp `do { thân; } while (điều_kiện);`**
Thực hiện `thân` trước rồi mới kiểm tra `điều_kiện` ở cuối (chú ý dấu `;` bắt buộc sau `while (...)`). Nhờ đó thân vòng lặp luôn chạy **ít nhất 1 lần**. Rất tiện cho kiểm tra dữ liệu nhập vào hoặc menu chọn chức năng.

| Tiêu chí | `for` | `while` | `do ... while` |
|---|---|---|---|
| Thời điểm kiểm tra điều kiện | Trước mỗi lượt | Trước mỗi lượt | **Sau** mỗi lượt |
| Số lần chạy tối thiểu | `0` lần | `0` lần | **`1` lần** |
| Tình huống dùng điển hình | Biết phạm vi / bước nhảy | Dừng theo điều kiện trạng thái | Luôn cần thực hiện lượt đầu trước |

### 2. Điều khiển luồng trong vòng lặp: `break` và `continue`
- **`break;`**: Thoát **ngay lập tức** khỏi vòng lặp (hoặc `switch`) gần nhất bao quanh nó; mọi lệnh phía sau `break` trong lượt đó đều bị bỏ qua và vòng lặp chấm dứt.
- **`continue;`**: Chỉ bỏ qua phần lệnh còn lại của **lượt lặp hiện tại** để nhảy sang lượt kế tiếp:
  - Trong `while` và `do ... while`: nhảy thẳng về bước kiểm tra điều kiện.
  - Trong `for`: nhảy tới bước cập nhật **`BT3` trước**, rồi mới kiểm tra `BT2` — vì vậy không bị kẹt biến đếm.

### 3. Bẫy thường gặp với vòng lặp
- **Vòng lặp vô hạn**: Quên tăng/thay đổi biến điều khiển trong `while` hoặc viết điều kiện không bao giờ sai.
- **Lệch 1 đơn vị (off-by-one)**: Nhầm giữa `< n` và `<= n`, hoặc quên cộng dồn biến tổng khởi tạo từ `0` (cộng) / `1` (nhân).
- **Dấu `;` sau đầu vòng lặp**: `for (int i = 1; i <= n; i++); sum += i;` sẽ lặp thân rỗng `n` lần rồi mới chạy `sum += i;` đúng một lần!
$theory$),

(2, 'Chương 2. Chọn nhánh và lặp', 5, 'Bài 06 (Thực hành nâng nhẹ). Vòng lặp với break và continue',
 'Chọn giữa `for`, `while`, `do…while`. Giải thích tác dụng của `break` và `continue`.',
 'Viết vòng lặp đọc dãy số nguyên kết thúc bởi `0`, dùng `break` để dừng khi gặp `0` và `continue` để bỏ qua số âm hoặc số chẵn. Chạy tay với `3 4 -5 7 2 0` và kiểm tra dãy chỉ có `0`.', '53–60',
 'CBASE06', 'Tổng số lẻ dương đến khi gặp 0', 'Vòng lặp', 'Easy',
 'Vận dụng vòng lặp không biết trước số lượt (`while`), lệnh thoát vòng lặp `break` và lệnh bỏ qua lượt hiện tại `continue` của Bài 06. Đọc lần lượt từng số nguyên cho đến khi gặp `0` thì dừng; tính tổng tất cả các **số nguyên dương lẻ** xuất hiện trước số `0`.',
 'Một dãy gồm tối đa $10\,000$ số nguyên nằm trong $[-10^6, 10^6]$, số cuối cùng luôn là `0` báo hiệu kết thúc dãy.',
 'In một số nguyên duy nhất (`long long`) là tổng các số nguyên dương lẻ đọc được trước `0`. Nếu không có số nào thỏa mãn, in `0`.',
 '[["3 4 -5 7 2 0","10"],["0","0"],["-3 -1 2 4 0","0"],["1 3 5 7 0","16"],["1000001 -999999 999999 0","2000000"]]'::jsonb,
 $hint$
### 1. Phân tích đầu vào / đầu ra & kiểu dữ liệu
- Số lượng phần tử không cho trước mà kết thúc khi gặp giá trị cầm canh (sentinel) `0` → rất phù hợp cho vòng lặp `while (1)` kết hợp `break` và `continue`.
- Có thể có tới $10\,000$ số cỡ $10^6$, tổng tối đa tới $10^{10}$ vượt giới hạn `int` ($\approx 2{,}14 \times 10^9$) → bắt buộc dùng kiểu `long long` cho biến `sum` và in bằng `%lld`.

### 2. Các bước giải chi tiết
1. Khởi tạo `long long sum = 0;`.
2. Mở vòng lặp `while (1)`:
   - Đọc một số nguyên: `int x; scanf("%d", &x);`.
   - Nếu `x == 0`: gặp dấu hiệu kết thúc → gọi `break;` để thoát vòng lặp ngay lập tức.
   - Nếu `x < 0 || x % 2 == 0`: số âm hoặc số chẵn không cần cộng → gọi `continue;` để bỏ qua phần còn lại của lượt hiện tại và đọc số tiếp theo.
   - Nếu vượt qua cả hai điều kiện trên, `x` chắc chắn là số nguyên dương lẻ → cộng `sum += x;`.
3. In tổng cuối cùng: `printf("%lld\n", sum);`.
4. Chạy tay với `3 4 -5 7 2 0`: `3` (+3), `4` (chẵn, bỏ), `-5` (âm, bỏ), `7` (+7 → 10), `2` (chẵn, bỏ), `0` (`break`) → in `10`.

### 3. Lỗi thường gặp cần tránh
- **Dùng `int` cho `sum`**: khi cộng các số lớn như `1000001 + 999999` hoặc nhiều số cỡ $10^6$, `int` dễ tràn số.
- **Quên kiểm tra `x < 0`**: viết `if (x % 2 == 1)` hoặc `if (x % 2 != 0)` mà không chặn `x < 0` có thể cộng nhầm số âm lẻ (chú ý trong C, `-5 % 2 == -1`, khác `0`!).
- **Quên khởi tạo `sum = 0;`**: nếu dãy chỉ có `0`, `sum` sẽ giữ giá trị rác trên stack.
$hint$,
 $code$
#include <stdio.h>

int main(void) {
    long long sum = 0;                      // Biến tích lũy tổng 64-bit, khởi tạo bằng 0

    while (1) {                             // Vòng lặp không biết trước số lượt, dừng bằng break
        int x;                              // Số nguyên đọc ở lượt hiện tại
        scanf("%d", &x);                    // Đọc lần lượt từng số trong dãy

        if (x == 0) {                       // Gặp số 0: kết thúc ngay vòng lặp
            break;
        }
        if (x < 0 || x % 2 == 0) {          // Bỏ qua số âm và số chẵn, nhảy sang lượt đọc tiếp theo
            continue;
        }
        sum += x;                           // Chỉ các số nguyên dương lẻ mới tới được đây để cộng dồn
    }

    printf("%lld\n", sum);                  // %lld dùng để in kiểu long long
    return 0;
}
$code$,
 $explain$
- `long long sum = 0;`: Khởi tạo `sum = 0` bắt buộc (tránh giá trị rác nếu số đầu tiên đã là `0`) và dùng `long long` (64-bit) tránh tràn khi tổng lớn hơn $2 \times 10^9$.
- `while (1)`: Vòng lặp chạy liên tục cho đến khi gặp lệnh `break;` — cách viết điển hình khi điều kiện dừng phụ thuộc vào giá trị vừa đọc bên trong thân vòng lặp.
- `int x; scanf("%d", &x);`: Khai báo biến cục bộ `x` và đọc giá trị tiếp theo từ luồng nhập.
- `if (x == 0) { break; }`: Kiểm tra điều kiện dừng ngay sau khi đọc; khi `x == 0`, `break` thoát hẳn ra khỏi `while`.
- `if (x < 0 || x % 2 == 0) { continue; }`:
  - `x < 0` lọc bỏ mọi số âm (kể cả số âm lẻ như `-5`).
  - `x % 2 == 0` lọc bỏ mọi số chẵn dương.
  - `continue;` bỏ qua dòng `sum += x;` phía dưới và nhảy thẳng lên đầu lượt lặp kế tiếp.
- `sum += x;`: Cộng dồn số nguyên dương lẻ vào `sum`.
- `printf("%lld\n", sum);`: Bộ chỉ định `%lld` in chính xác số nguyên kiểu `long long`.
$explain$,
$theory$
### Nhắc lại nhanh về `while`, `break` và `continue` (Mức thực hành nâng nhẹ)
Ở bài trước bạn đã dùng `for` khi biết trước số lượt `n`. Khi dữ liệu kết thúc bằng một **giá trị lính canh (sentinel)** như số `0`, ta dùng vòng lặp `while` kết hợp:
- `break;` để thoát hẳn khỏi vòng lặp ngay khi gặp `x == 0`.
- `continue;` để bỏ qua phần còn lại của lượt lặp hiện tại (ví dụ bỏ qua số âm hoặc số chẵn) và quay lại đọc phần tử tiếp theo.
$theory$),

(2, 'Chương 2. Chọn nhánh và lặp', 6, 'Bài 07. Thực hành tìm ước chung lớn nhất',
 'Cài đặt vòng lặp Euclid và giải thích vì sao vòng lặp dừng.',
 'Với hai số nguyên không âm, ít nhất một số khác 0, kiểm tra `48 18 → 6`, `7 7 → 7` và `0 9 → 9`.', '61–64',
 'CBASE07', 'Ước chung lớn nhất', 'Vòng lặp', 'Easy',
 'Vận dụng thuật toán Euclid phiên bản chia lấy dư ($\gcd(a, b) = \gcd(b, a \bmod b)$, $\gcd(a, 0) = a$) thay cho phép trừ dần trong Bài 07 để tìm ước chung lớn nhất của hai số nguyên không âm.',
 'Một dòng gồm hai số nguyên `a` và `b` ($0 \le a, b \le 10^9$, ít nhất một số khác `0`).',
 'In một số nguyên duy nhất là $\gcd(a, b)$.',
 '[["48 18","6"],["0 9","9"],["7 7","7"],["81 0","81"],["999999937 2","1"]]'::jsonb,
 $hint$
### 1. Phân tích đầu vào / đầu ra & kiểu dữ liệu
- $0 \le a, b \le 10^9$ → dùng `long long` (với `%lld`) để tránh tràn nếu mở rộng.
- Lưu ý có test chứa `0` (ví dụ `0 9 → 9`, `81 0 → 81`). Theo định nghĩa, $\gcd(a, 0) = a$.

### 2. Các bước giải chi tiết (Thuật toán Euclid)
Tính chất cơ bản: $\gcd(a, b) = \gcd(b, a \bmod b)$ khi $b > 0$, và $\gcd(a, 0) = a$.
1. Chạy vòng lặp `while (b != 0)`:
   - Tính số dư `r = a % b;`
   - Gán `a = b;`
   - Gán `b = r;`
2. Vòng lặp chắc chắn dừng vì $0 \le r < b$ giảm nghiêm ngặt sau mỗi bước, nên $b$ chắc chắn về $0$.
3. Trace với `48 18`:
   - Lượt 1: `r = 48 % 18 = 12` → `(a, b) = (18, 12)`
   - Lượt 2: `r = 18 % 12 = 6` → `(a, b) = (12, 6)`
   - Lượt 3: `r = 12 % 6 = 0` → `(a, b) = (6, 0)` → dừng, in `a = 6`.
4. Trace với `0 9`: `r = 0 % 9 = 0` → `(a, b) = (9, 0)` → dừng, in `9`.

### 3. Lỗi thường gặp cần tránh
- **Dùng Euclid trừ dần (`a -= b`)**: với `999999937 2` sẽ phải trừ gần 500 triệu lần và dễ bị `TLE` (quá thời gian). Luôn dùng phép chia lấy dư `%`.
- Chia cho `b` trước khi kiểm tra `b != 0` sẽ gây lỗi chia cho `0` (`RE`) ở test `81 0`.
$hint$,
 $code$
#include <stdio.h>

int main(void) {
    long long a;                                // Số thứ nhất (dùng long long cho tầm tới 10^9)
    long long b;                                // Số thứ hai
    scanf("%lld %lld", &a, &b);               // Đọc hai số nguyên 64-bit

    while (b != 0) {                            // Khi b còn khác 0, gcd(a, b) == gcd(b, a % b)
        long long r = a % b;                    // Lưu phần dư r (0 <= r < b)
        a = b;                                  // Gán cặp mới: a nhận b cũ
        b = r;                                  // b nhận phần dư r (giảm dần tới 0)
    }

    printf("%lld\n", a);                        // Khi b == 0, gcd(a, 0) chính là a
    return 0;
}
$code$,
 $explain$
- `long long a; long long b;`: Lưu hai số không âm tới $10^9$.
- `scanf("%lld %lld", &a, &b);`: Đọc theo định dạng `%lld` khớp với kiểu `long long`.
- `while (b != 0)`: Chừng nào số chia `b` chưa bằng `0`, ta còn thu gọn được bài toán mà không làm đổi ước chung lớn nhất. Nếu ngay từ đầu `b == 0` (ví dụ `81 0`), vòng lặp không chạy và ta in thẳng `81`.
- Bên trong vòng lặp:
  - `long long r = a % b;`: Phải lưu phần dư vào biến tạm `r` trước khi ghi đè lên `a`.
  - `a = b; b = r;`: Thay `(a, b)` thành `(b, a % b)`. Nếu đầu vào là `0 9`, sau đúng 1 lượt cặp mới là `(9, 0)`.
- Vì $r < b$ ở mỗi bước, `b` giảm ngặt và chắc chắn đạt `0` trong tối đa khoảng $2 \log_2(\max(a, b))$ bước (~60 bước cho $10^9$).
- `printf("%lld\n", a);`: Khi `b == 0`, biến `a` giữ đúng $\gcd$ ban đầu.
$explain$,
$theory$
### 1. Hai cách tiếp cận thuật toán Euclid tìm ước chung lớn nhất ($\gcd$)
Ước chung lớn nhất của hai số nguyên dương $a, b$ thỏa tính chất bất biến cơ bản:
- **Cách 1 — Trừ dần**: Khi $a \neq b$, số lớn hơn trừ đi số nhỏ hơn giữ nguyên ước chung lớn nhất:
  $$\gcd(a, b) = \gcd(a - b, b) \quad \text{với } a > b$$
  Cách này dễ hiểu nhưng nếu $a = 10^9$ và $b = 1$, vòng lặp `while (a != b)` phải chạy gần **$10^9$ lần**, chắc chắn quá giới hạn thời gian.
- **Cách 2 — Chia lấy dư**: Thay phép trừ lặp nhiều lần bằng một phép chia lấy dư $r = a \bmod b$:
  $$\gcd(a, b) = \gcd(b, a \bmod b), \qquad \gcd(a, 0) = a$$
  Sau mỗi bước, phần dư nhỏ đi rất nhanh; số bước tối đa chỉ vào cỡ $2\log_2(\max(a, b))$ (dưới 65 phép lặp ngay cả với số $10^9$).

| Phiên bản Euclid | Chi phí cho $(10^9, 1)$ | Xử lý trường hợp có số `0` |
|---|---|---|
| Trừ dần `a = a - b` | $\approx 10^9$ bước (chậm) | Lặp vô hạn nếu không tách riêng `a == 0` hoặc `b == 0` |
| Chia dư `r = a % b` | **1 bước** (cực nhanh) | Xử lý tự nhiên vì $\gcd(a, 0) = a$ |

### 2. Truy vết biến và sửa lỗi logic kinh điển (qua bài toán lãi suất ghép)
Giáo trình nhấn mạnh kỹ năng **đọc vết chạy tay (dry-run)** qua 3 lỗi phổ biến trong vòng lặp tính toán theo chu kỳ (như cộng dồn lãi mỗi $n$ tháng):
1. **Dấu `;` thừa sau `if`**: `if (i % n == 0);` làm khối cập nhật phía sau chạy ở **mọi** tháng chứ không riêng mỗi kỳ hạn $n$ tháng.
2. **Quên đặt lại biến tích lũy sau mỗi chu kỳ**: Không reset biến `lai = 0` sau khi đã nhập gốc dẫn đến tiền lãi kỳ trước bị cộng trùng lặp qua các kỳ sau.
3. **Dùng sai kiểu cho biến đếm/chỉ số**: Dùng `float` thay vì `int` cho biến đếm vòng lặp `k` vừa gây thừa ép kiểu vừa có nguy cơ sai số dấu chấm động khi so sánh `==`.
$theory$),

(2, 'Chương 2. Chọn nhánh và lặp', 7, 'Ôn tập Chương 2. Tổng hợp rẽ nhánh và vòng lặp',
 'Kết hợp vòng lặp for, câu lệnh điều kiện if và phép chia lấy dư % để thống kê trên một luồng số.',
 'Kiểm tra với dãy có cả số âm chẵn (`-4`), số `0` (là số chẵn nhưng không phải số dương) và dãy toàn số âm.', '40–64',
 'CREV02', 'Ôn tập Chương 2: Đếm số chẵn và tính tổng số dương', 'Ôn tập', 'Easy',
 'Tổng hợp rẽ nhánh và vòng lặp của Chương 2. Cho `n` số nguyên, hãy đếm xem có bao nhiêu **số chẵn** (bao gồm cả số âm chẵn và số `0`) và tính tổng tất cả các **số dương** ($x > 0$).',
 'Dòng 1 chứa số nguyên `n` ($1 \le n \le 1000$). Dòng 2 gồm `n` số nguyên $x$ ($-10^6 \le x \le 10^6$).',
 'In hai số nguyên trên một dòng, cách nhau bởi đúng một dấu cách: số lượng số chẵn (`%d`) và tổng các số dương (`%lld`).',
 '[["5\n-4 3 0 6 -1","3 9"],["3\n-2 -5 -8","2 0"],["1\n0","1 0"],["4\n1000000 1000000 1000000 1000000","4 4000000"],["4\n1 3 5 7","0 16"]]'::jsonb,
 $hint$
### 1. Phân tích đầu vào / đầu ra & kiểu dữ liệu
- Đầu vào: số lượng `n` ($1 \le n \le 1000$) và `n` số nguyên `x` ($-10^6 \le x \le 10^6$). Không cần lưu vào mảng vì chỉ cần duyệt một lượt qua từng số!
- Đầu ra: `even_count` (`int`) và `pos_sum` (`long long`, đề phòng tổng lớn hơn `int` khi nới rộng giới hạn).

### 2. Các bước giải chi tiết
1. Đọc `n`, khởi tạo `int even_count = 0; long long pos_sum = 0;`.
2. Lặp `n` lần (`for (int i = 0; i < n; i++)`):
   - Đọc một số `x`.
   - Kiểm tra điều kiện 1 (số chẵn): `if (x % 2 == 0) even_count++;`.
   - Kiểm tra điều kiện 2 (số dương): `if (x > 0) pos_sum += x;`.
3. Chạy tay với `5` số `-4 3 0 6 -1`:
   - `-4`: chẵn (`even=1`), không dương.
   - `3`: lẻ, dương (`pos_sum=3`).
   - `0`: chẵn (`even=2`), không dương (`0 > 0` sai!).
   - `6`: chẵn (`even=3`), dương (`pos_sum=9`).
   - `-1`: lẻ, không dương → Kết quả `3 9`.
4. In `printf("%d %lld\n", even_count, pos_sum);`.

### 3. Lỗi thường gặp cần tránh
- **Gộp nhầm thành `if ... else if`:** nếu viết `if (x % 2 == 0) ... else if (x > 0) ...` thì số dương chẵn (như `6`) chỉ tăng `even_count` mà bị bỏ sót không cộng vào `pos_sum`!
- Kiểm tra chẵn bằng `x % 2 == 1` (dễ sai logic khi đổi sang đếm lẻ với số âm vì `(-5) % 2 == -1`); luôn ưu tiên `x % 2 == 0`.
$hint$,
 $code$
#include <stdio.h>

int main(void) {
    int n;                                       // Số lượng phần tử cần đọc
    scanf("%d", &n);

    int even_count = 0;                          // Đếm số lượng số chẵn (gồm cả 0 và số âm chẵn)
    long long pos_sum = 0;                       // Tổng các số dương (> 0)
    for (int i = 0; i < n; i++) {
        int x;
        scanf("%d", &x);                         // Đọc từng số trong dãy
        if (x % 2 == 0) {                        // Điều kiện 1: kiểm tra tính chẵn (độc lập)
            even_count++;
        }
        if (x > 0) {                             // Điều kiện 2: chỉ cộng khi x dương thực sự
            pos_sum += x;
        }
    }

    printf("%d %lld\n", even_count, pos_sum);
    return 0;
}
$code$,
 $explain$
- Không cần tạo mảng vì mỗi số `x` chỉ cần xử lý đúng một lần ngay khi đọc vào.
- Hai khối `if` đặt **độc lập nhau** (không dùng `else if`) vì một số dương chẵn phải thỏa mãn đồng thời cả hai thống kê.
- `x % 2 == 0` đúng cho cả số `0` lẫn số âm chẵn như `-4`, còn `x > 0` loại trừ đúng số `0` và các số âm.
$explain$,
$theory$
### Tóm tắt Chương 2: Chọn nhánh và lặp
Sau Chương 2, bạn cần nắm chắc 4 điểm mấu chốt để viết đúng các bài kết hợp điều kiện và vòng lặp:
1. Phân biệt rõ khi nào các nhánh **loại trừ nhau** (`if / else if / else`) và khi nào các điều kiện **độc lập nhau** (hai `if` riêng biệt).
2. Với `switch`, luôn kết thúc mỗi `case` bằng `break;` và có `default:`.
3. Chọn `for` khi biết trước `n` lượt; chọn `while` khi dừng theo điều kiện (như `x == 0` hay `b != 0` ở Euclid).
4. Kiểm tra chẵn/lẻ bằng `x % 2 == 0` để đúng với cả số âm.
$theory$),

(3, 'Chương 3. Lưu trữ và xử lý dãy dữ liệu', 1, 'Bài 08. Mảng, địa chỉ và con trỏ (Cơ bản)',
 'Khai báo mảng một chiều, đọc dữ liệu vào mảng bằng chỉ số &a[i] và duyệt mảng tính thống kê.',
 'Thử nhập dãy có số âm, số `0` và một phần tử để kiểm tra bộ đếm và tổng.', '65–83',
 'CBASE08A', 'Tổng và đếm phần tử âm trong mảng', 'Mảng', 'Easy',
 'Vận dụng cách khai báo và duyệt mảng một chiều trong Bài 08 ở mức cơ bản. Cho mảng gồm `n` số nguyên `a[0..n-1]`, hãy tính tổng tất cả phần tử trong mảng và đếm xem có bao nhiêu phần tử nhỏ hơn `0`.',
 'Dòng 1 chứa số nguyên `n` ($1 \le n \le 1000$). Dòng 2 gồm `n` số nguyên $a_i$ ($-10^6 \le a_i \le 10^6$).',
 'In hai số nguyên cách nhau bởi đúng một dấu cách: tổng mảng (`%lld`) và số lượng phần tử âm (`%d`).',
 '[["5\n-2 4 0 -5 3","0 2"],["3\n1 2 3","6 0"],["1\n-7","-7 1"],["4\n0 0 0 0","0 0"],["3\n-1000000 -1000000 500000","-1500000 2"]]'::jsonb,
 $hint$
### 1. Phân tích đầu vào / đầu ra & kiểu dữ liệu
- Đầu vào: `n` ($1 \le n \le 1000$) và `n` số nguyên $a_i$ ($-10^6 \le a_i \le 10^6$).
- Khai báo mảng tĩnh `int a[1005];` (dư 5 ô để tránh thiếu chỗ). Tổng tối đa $\pm 10^9$ vừa `int`, nhưng nên dùng `long long sum = 0;` cho an toàn tuyệt đối.

### 2. Các bước giải chi tiết
1. Đọc `n` bằng `scanf("%d", &n);`.
2. Dùng vòng lặp `for (int i = 0; i < n; i++)` đọc từng phần tử vào `&a[i]`.
3. Khởi tạo `long long sum = 0; int neg_count = 0;`.
4. Duyệt lại mảng `for (int i = 0; i < n; i++)`:
   - Cộng dồn `sum += a[i];`.
   - Nếu `a[i] < 0` thì tăng `neg_count++`.
5. Chạy tay với `-2 4 0 -5 3`: `sum = 0`, có 2 số âm (`-2` và `-5`) → in `0 2`.

### 3. Lỗi thường gặp cần tránh
- Duyệt `i = 1 .. n` hoặc `i <= n` trong mảng đánh chỉ số từ `0`, gây lỗi truy cập vượt biên `a[n]`.
- Coi số `0` là số âm (`a[i] <= 0`); số âm là `a[i] < 0`.
- Quên khởi tạo `sum = 0; neg_count = 0;`.
$hint$,
 $code$
#include <stdio.h>

int main(void) {
    int n;                                       // Số phần tử của mảng (1 <= n <= 1000)
    int a[1005];                                 // Mảng một chiều lưu tối đa 1000 phần tử
    scanf("%d", &n);

    for (int i = 0; i < n; i++) {                // Chỉ số hợp lệ chạy từ 0 đến n - 1
        scanf("%d", &a[i]);                      // &a[i] là địa chỉ của phần tử thứ i
    }

    long long sum = 0;                           // Tổng tất cả các phần tử
    int neg_count = 0;                           // Số lượng phần tử âm (< 0)
    for (int i = 0; i < n; i++) {
        sum += a[i];                             // Cộng giá trị a[i] vào tổng
        if (a[i] < 0) {                          // Chỉ đếm số âm thực sự
            neg_count++;
        }
    }

    printf("%lld %d\n", sum, neg_count);
    return 0;
}
$code$,
 $explain$
- `int a[1005];`: Cấp phát mảng tĩnh đủ chứa tới `1000` số nguyên.
- `scanf("%d", &a[i]);`: Truyền địa chỉ phần tử `&a[i]` (tương đương `a + i`) để ghi dữ liệu vào ô nhớ thứ `i`.
- Vòng lặp thứ hai duyệt qua đúng `n` ô nhớ từ `0` đến `n - 1`, cộng dồn `sum` và đếm phần tử `a[i] < 0`.
- `printf("%lld %d\n", sum, neg_count);`: In tổng `long long` và số lượng phần tử âm `int`.
$explain$,
$theory$
### 1. Mảng một chiều và mảng hai chiều trong bộ nhớ
- **Mảng 1 chiều**: Là tập hợp các phần tử **cùng kiểu dữ liệu**, nằm **liên tiếp** trong bộ nhớ, khai báo dạng `kiểu ten_mang[so_phan_tu];`.
  - Chỉ số mảng trong C luôn đánh từ **`0`** đến **`so_phan_tu - 1`**. Truy cập ngoài phạm vi (như `a[n]`) là lỗi hành vi không xác định (Undefined Behavior).
  - Có thể khởi tạo không ghi kích thước khi liệt kê sẵn: `int a[] = {2, 4, 6};`, số phần tử tính bằng `sizeof(a) / sizeof(a[0])`.
- **Mảng 2 chiều**: Khai báo `kiểu m[so_dong][so_cot];`, được trải phẳng trong bộ nhớ theo **thứ tự từng dòng (row-major)**. Trên ma trận vuông, đường chéo chính gồm các phần tử `a[i][i]`.
  - Khi truyền mảng 2 chiều tĩnh vào hàm, trình biên dịch cần biết số cột cố định (ví dụ `int a[][10]`) để tự tính độ dời `i * so_cot + j`.

### 2. Địa chỉ bộ nhớ, biến con trỏ và cấp phát động
- **Con trỏ (Pointer)** là biến dùng để **lưu địa chỉ ô nhớ** của một biến khác:
  - Khai báo: `kiểu *p;` (ví dụ `int *p;` là con trỏ trỏ tới dữ liệu kiểu `int`; `void *` là con trỏ tổng quát chưa gắn kiểu cụ thể).
  - Khởi tạo an toàn khi chưa trỏ vào đâu: `int *p = NULL;`.
- **Hai toán tử cốt lõi**:
  - `&x` (toán tử lấy địa chỉ): Trả về địa chỉ trong RAM nơi biến `x` đang nằm.
  - `*p` (toán tử giải tham chiếu / gián tiếp): Đọc hoặc ghi giá trị nằm *tại địa chỉ* mà `p` đang giữ.
- **Phép toán trên con trỏ**: Nếu `p` có kiểu `T *`, biểu thức `p + k` không cộng thêm $k$ byte mà dịch đi đúng **$k \times \text{sizeof}(T)$ byte**, tức trỏ tới phần tử cách `p` đúng `k` phần tử kiểu `T`. Hiệu `p2 - p1` giữa hai con trỏ cùng mảng cho số phần tử nằm giữa chúng.
- **Biến tĩnh vs. biến động (`<stdlib.h>`)**:
  - Biến tĩnh (`int a[100];`) cố định kích thước lúc biên dịch.
  - Biến động xin cấp phát lúc chạy bằng `malloc` (chưa xóa rác), `calloc` (khởi tạo bằng `0`), `realloc` (đổi kích thước) và bắt buộc giải phóng bằng `free(p)` khi dùng xong để tránh rò rỉ bộ nhớ.

### 3. Mối liên hệ mật thiết giữa mảng và con trỏ
Tên mảng một chiều `a` (trong hầu hết biểu thức) tự động chuyển thành **địa chỉ phần tử đầu tiên** `&a[0]`:
- `a == &a[0]` và `a + i == &a[i]`.
- **`*(a + i) == a[i]`**: Nếu `p = a;` thì `*(p + i)` và `p[i]` truy cập cùng một phần tử `a[i]`.

### 4. Truyền con trỏ làm tham số hàm
Trong C, tham số hàm mặc định truyền theo **tham trị** (chép giá trị bản sao), nên `void swap_sai(int x, int y)` không làm thay đổi biến gốc ở `main`. Muốn hàm thay đổi giá trị biến bên ngoài (như hàm hoán vị `HoanVi(int *a, int *b)`), ta truyền **địa chỉ** `&x, &y` vào hai tham số con trỏ rồi thao tác thông qua `*a`, `*b`.
$theory$),

(3, 'Chương 3. Lưu trữ và xử lý dãy dữ liệu', 2, 'Bài 08 (Thực hành nâng nhẹ). Hoán vị hai phần tử bằng con trỏ',
 'Duyệt mảng một và hai chiều, phân biệt địa chỉ với giá trị, xác định phạm vi chỉ số hợp lệ.',
 'Với mảng `int a[] = {10, 20, 30, 40}`, vẽ địa chỉ `a + 1` và `a + 3`, cài hàm `swap_int(int *x, int *y)` để hoán vị hai phần tử qua con trỏ rồi in lại mảng.', '65–83',
 'CBASE08', 'Hoán vị hai phần tử bằng con trỏ', 'Mảng và con trỏ', 'Easy',
 'Vận dụng quan hệ giữa mảng và con trỏ (`a + i == &a[i]`) cùng kỹ thuật truyền con trỏ vào hàm (`HoanVi`) trong Bài 08. Cho mảng $n$ số nguyên và hai chỉ số $i, j$ (tính từ `0`), hãy viết hàm `swap_int(int *x, int *y)` và truyền địa chỉ `a + i`, `a + j` để hoán đổi hai phần tử rồi in lại toàn bộ mảng.',
 'Dòng đầu gồm ba số nguyên `n`, `i`, `j` ($1 \le n \le 100$, $0 \le i, j < n$). Dòng thứ hai gồm `n` số nguyên nằm trong $[-1000, 1000]$.',
 'In lại `n` phần tử của mảng sau khi hoán vị trên một dòng, các số cách nhau bởi đúng một dấu cách.',
 '[["4 1 3\n10 20 30 40","10 40 30 20"],["1 0 0\n-6","-6"],["3 0 2\n4 7 9","9 7 4"],["4 2 2\n1 2 3 4","1 2 3 4"],["5 0 4\n-5 0 8 -2 11","11 0 8 -2 -5"]]'::jsonb,
 $hint$
### 1. Phân tích đầu vào / đầu ra & kiểu dữ liệu
- $1 \le n \le 100$, khai báo mảng tĩnh `int a[105];`.
- Hai chỉ số `i` và `j` nằm trong `[0, n - 1]` (có thể trùng nhau `i == j`, khi đó hoán vị không làm đổi mảng).

### 2. Các bước giải chi tiết
1. Viết hàm `void swap_int(int *x, int *y)`:
   - Tạo biến tạm `int tmp = *x;` (đọc giá trị tại địa chỉ `x`).
   - Gán `*x = *y;` và `*y = tmp;` để sửa trực tiếp ô nhớ gốc ở `main`.
2. Trong `main`:
   - Đọc `n`, `i`, `j`: `scanf("%d %d %d", &n, &i, &j);`.
   - Đọc `n` phần tử vào mảng `a`.
   - Truyền địa chỉ hai phần tử qua số học con trỏ: `swap_int(a + i, a + j);` (tương đương `swap_int(&a[i], &a[j]);`).
   - In lại `n` phần tử cách nhau bởi đúng 1 dấu cách (không dư khoảng trắng ở cuối dòng).

### 3. Lỗi thường gặp cần tránh
- **Viết `swap_int(int x, int y)` (truyền tham trị)**: hàm chỉ hoán đổi hai bản sao cục bộ, mảng `a` ở `main` giữ nguyên không đổi!
- Truyền `a[i]` thay vì `a + i` (hoặc `&a[i]`): `a[i]` là giá trị nguyên, còn hàm cần **địa chỉ** (`int *`).
- In dư dấu cách ở cuối dòng (ví dụ `"10 40 30 20 "`).
$hint$,
 $code$
#include <stdio.h>

static void swap_int(int *x, int *y) {
    int tmp = *x;                           // Lưu tạm giá trị tại địa chỉ x
    *x = *y;                                // Ghi giá trị tại y vào ô nhớ x
    *y = tmp;                               // Ghi giá trị tạm vào ô nhớ y
}

int main(void) {
    int n;                                  // Số phần tử của mảng (1 <= n <= 100)
    int idx1;                               // Chỉ số phần tử thứ nhất
    int idx2;                               // Chỉ số phần tử thứ hai
    scanf("%d %d %d", &n, &idx1, &idx2);    // Đọc n và hai chỉ số cần hoán vị

    int a[105];                             // Mảng tĩnh tối đa 105 phần tử
    for (int k = 0; k < n; k++) {           // Đọc lần lượt n phần tử của mảng
        scanf("%d", &a[k]);
    }

    swap_int(a + idx1, a + idx2);           // Truyền địa chỉ &a[idx1], &a[idx2] qua con trỏ

    for (int k = 0; k < n; k++) {           // In lại toàn bộ mảng sau hoán vị
        printf("%s%d", k == 0 ? "" : " ", *(a + k));
    }
    printf("\n");
    return 0;
}
$code$,
 $explain$
- `static void swap_int(int *x, int *y)`: Hàm nhận hai **con trỏ** trỏ tới hai ô nhớ `int` cần đổi chỗ.
  - `int tmp = *x; *x = *y; *y = tmp;`: Dùng toán tử giải tham chiếu `*` để đọc và ghi trực tiếp vào hai ô nhớ gốc bên ngoài hàm (khác với truyền tham trị chỉ sửa bản sao).
- `scanf("%d %d %d", &n, &idx1, &idx2);`: Đọc kích thước mảng và hai vị trí cần hoán đổi.
- `swap_int(a + idx1, a + idx2);`:
  - Tên mảng `a` tự phân rã thành địa chỉ phần tử đầu `&a[0]`.
  - Theo số học con trỏ, `a + idx1` chính là `&a[idx1]` và `a + idx2` chính là `&a[idx2]`.
  - Khi `idx1 == idx2` (`x` và `y` trỏ cùng một ô nhớ), `tmp = *x; *x = *y; *y = tmp;` vẫn an toàn tuyệt đối và giữ nguyên giá trị.
- `printf("%s%d", k == 0 ? "" : " ", *(a + k));`: Truy cập giá trị bằng `*(a + k)` (tương đương `a[k]`) và không in dấu cách thừa trước phần tử đầu tiên.
$explain$,
$theory$
### Nhắc lại nhanh về con trỏ làm tham số hàm (Mức thực hành nâng nhẹ)
Ở bài cơ bản bạn đã thao tác đọc và duyệt mảng `a[i]`. Bước nâng nhẹ của Bài 08 luyện kỹ năng **truyền địa chỉ vào hàm**:
- Vì C truyền tham số theo **giá trị**, muốn hàm `HoanVi` đổi được giá trị hai phần tử trong mảng gốc của `main`, ta phải truyền vào **địa chỉ** `&a[u]` và `&a[v]` (hoặc `a + u`, `a + v`).
- Bên trong hàm `void swap_int(int *x, int *y)`, dùng toán tử `*` để đọc và ghi lại giá trị tại ô nhớ mà con trỏ trỏ tới.
$theory$),

(3, 'Chương 3. Lưu trữ và xử lý dãy dữ liệu', 3, 'Bài 09. Thực hành duyệt mảng',
 'Duyệt đúng số phần tử và chọn giá trị khởi tạo phù hợp khi tìm cực đại và cực tiểu.',
 'Duyệt mảng bằng chỉ số rồi bằng con trỏ chạy để tìm đồng thời giá trị lớn nhất và nhỏ nhất. Kiểm tra dãy toàn số âm `-8 -2 -5` (cho `-2 -8`) và dãy chỉ có 1 phần tử `-17` (cho `-17 -17`).', '84–88',
 'CBASE09', 'Giá trị lớn nhất và nhỏ nhất của dãy', 'Mảng', 'Easy',
 'Vận dụng quy tắc duyệt mảng và khởi tạo ứng viên bằng phần tử đầu tiên `a[0]` trong Bài 09. Cho một dãy không rỗng gồm $n$ số nguyên (có thể gồm toàn số âm), hãy tìm đồng thời **giá trị lớn nhất** và **giá trị nhỏ nhất** của dãy bằng cách duyệt mảng (bằng chỉ số hoặc con trỏ chạy).',
 'Dòng đầu là số nguyên `n` ($1 \le n \le 1000$). Dòng thứ hai gồm `n` số nguyên trong $[-1\,000\,000, 1\,000\,000]$.',
 'In hai số nguyên `max_val` và `min_val` trên một dòng, cách nhau bởi đúng một dấu cách.',
 '[["3\n-8 -2 -5","-2 -8"],["1\n-17","-17 -17"],["4\n9 4 3 1","9 1"],["5\n1 0 -2 7 3","7 -2"],["3\n4 4 4","4 4"]]'::jsonb,
 $hint$
### 1. Phân tích đầu vào / đầu ra & kiểu dữ liệu
- $1 \le n \le 1000$, các phần tử nằm trong $[-10^6, 10^6]$ → khai báo `int a[1005];`.
- Dãy luôn không rỗng ($n \ge 1$), và **có thể chứa toàn số âm** hoặc toàn số dương!

### 2. Các bước giải chi tiết
1. Đọc `n`, sau đó đọc `n` phần tử vào mảng `a`.
2. **Cách khởi tạo chuẩn:** Gán cả hai ứng viên bằng phần tử đầu tiên:
   `int max_val = a[0];`
   `int min_val = a[0];`
3. Duyệt từ phần tử thứ hai (`const int *p = a + 1` đến `p < a + n`, hoặc chỉ số `i = 1 .. n - 1`):
   - Nếu `*p > max_val` thì `max_val = *p;`.
   - Nếu `*p < min_val` thì `min_val = *p;`.
4. In `printf("%d %d\n", max_val, min_val);`.

### 3. Lỗi thường gặp cần tránh
- **Khởi tạo `max_val = 0` hoặc `min_val = 0` (bẫy rất phổ biến):**
  - Với dãy toàn số âm `-8 -2 -5`, `max_val = 0` sẽ ra sai `0` thay vì `-2`.
  - Với dãy toàn số dương `9 4 3 1`, `min_val = 0` sẽ ra sai `0` thay vì `1`!
- Duyệt tới `i <= n` làm đọc lố ra ngoài mảng `a[n]`, có thể bốc phải giá trị rác.
$hint$,
 $code$
#include <stdio.h>

int main(void) {
    int n;                                    // Số lượng phần tử của dãy (1 <= n <= 1000)
    scanf("%d", &n);                          // Đọc số lượng phần tử n

    int a[1005];                              // Mảng lưu tối đa 1000 phần tử
    for (int i = 0; i < n; i++) {             // Nhập toàn bộ n số vào mảng a
        scanf("%d", &a[i]);
    }

    int max_val = a[0];                       // Khởi tạo bằng a[0] (đúng cả khi dãy toàn số âm)
    int min_val = a[0];                       // Khởi tạo bằng a[0] (đúng cả khi dãy toàn số dương)
    for (const int *p = a + 1; p < a + n; p++) { // Duyệt con trỏ từ &a[1] đến hết &a[n-1]
        if (*p > max_val) {                   // Cập nhật cực đại nếu gặp số lớn hơn
            max_val = *p;
        }
        if (*p < min_val) {                   // Cập nhật cực tiểu nếu gặp số nhỏ hơn
            min_val = *p;
        }
    }

    printf("%d %d\n", max_val, min_val);      // In giá trị lớn nhất và nhỏ nhất
    return 0;
}
$code$,
 $explain$
- `scanf("%d", &n);`: Đọc số lượng phần tử `n` (đề bài bảo đảm $n \ge 1$ nên `a[0]` luôn tồn tại).
- `int a[1005];` và vòng lặp `for (int i = 0; i < n; i++)`: Lưu toàn bộ dãy vào mảng.
- `int max_val = a[0]; int min_val = a[0];`: Vì `n >= 1`, lấy `a[0]` làm mốc ban đầu cho cả cực đại và cực tiểu giúp chương trình chạy đúng với mọi miền giá trị (toàn âm, toàn dương, hoặc chỉ có 1 phần tử).
- `for (const int *p = a + 1; p < a + n; p++)`:
  - `p` khởi đầu ở địa chỉ phần tử thứ hai (`a + 1`, tức `&a[1]`).
  - `a + n` là địa chỉ ngay sau phần tử cuối (`&a[n]`), dùng làm mốc dừng `p < a + n`.
  - `p++` tăng con trỏ sang phần tử tiếp theo trong mảng.
- Hai câu lệnh `if (*p > max_val)` và `if (*p < min_val)`: Độc lập cập nhật cực đại và cực tiểu khi duyệt qua từng phần tử `*p`.
- `printf("%d %d\n", max_val, min_val);`: In kết quả trên một dòng, cách nhau bởi một dấu cách.
$explain$,
$theory$
### 1. Kỹ thuật duyệt mảng tìm giá trị lớn nhất / nhỏ nhất
Khi tìm `max` (hoặc `min`) của một dãy $n$ phần tử ($n \ge 1$):
- **Không khởi tạo `best = 0`**: Nếu toàn bộ dãy đều âm (như `-9 -3 -5`), giá trị `0` giả định sẽ lớn hơn mọi phần tử trong mảng và cho kết quả sai.
- **Quy tắc chuẩn theo giáo trình**: Khởi tạo ứng viên tốt nhất bằng **chính phần tử đầu tiên** `best = a[0]` (hoặc `*a`), rồi duyệt các phần tử còn lại từ chỉ số `1` đến `n - 1`; mỗi bước nếu thấy `a[i] > best` thì cập nhật `best = a[i]`.

Có thể dùng chỉ số `a[i]` hoặc dùng trực tiếp con trỏ chạy `for (int *p = a + 1; p < a + n; p++)` rồi so sánh `*p > best`. Điều kiện `p < a + n` so sánh hai địa chỉ trong cùng một mảng một cách hợp lệ.

### 2. Thực hành mảng 2 chiều: Nhân hai ma trận
Cho ma trận $A$ cỡ $N \times M$ và ma trận $B$ cỡ $M \times P$, tích $C = A \times B$ có kích thước $N \times P$, trong đó mỗi phần tử được tính theo công thức:
$$C[i][j] = \sum_{k=0}^{M-1} A[i][k] \cdot B[k][j]$$

Ba điểm phải kiểm soát khi cài đặt 3 vòng lặp lồng `i`, `j`, `k`:
1. **Khởi tạo bộ cộng dồn bằng `0`**: Ngay trước vòng lặp `k`, bắt buộc gán `c[i][j] = 0;` (nếu thiếu, giá trị rác ban đầu trong mảng cục bộ sẽ làm hỏng tổng tích).
2. **Đúng thứ tự chỉ số**: Trong $A[i][k] \cdot B[k][j]$, chỉ số chạy `k` nằm ở **cột** của $A$ (từ $0$ tới $M-1$) và ở **dòng** của $B$.
3. **Định dạng khi in bảng hai chiều**: Dùng độ rộng phù hợp (như `%5d` khi trình bày bảng hoặc dấu cách giữa các phần tử) và nhớ in `\n` sau khi kết thúc mỗi hàng `i` để các hàng không dính liền thành một dòng.
$theory$),

(3, 'Chương 3. Lưu trữ và xử lý dãy dữ liệu', 4, 'Bài 10. Chuỗi ký tự trong C (Cơ bản)',
 'Hiểu chuỗi ký tự kết thúc bằng ''\0'', đọc một từ bằng scanf("%100s", s) và duyệt từng ký tự đến s[i] != ''\0''.',
 'Thử chuỗi chỉ toàn chữ cái (`CodeForge`), chuỗi pha chữ số (`C17abc0`) và chuỗi một ký tự (`9`).', '89–95',
 'CBASE10A', 'Độ dài và số chữ số trong một từ', 'Chuỗi', 'Easy',
 'Vận dụng kiến thức chuỗi ký tự ở mức cơ bản trong Bài 10. Cho một chuỗi ký tự `s` không chứa khoảng trắng (độ dài `1..100`), hãy in ra độ dài của chuỗi và số lượng ký tự là chữ số (`0`..`9`) có trong chuỗi.',
 'Một dòng chứa duy nhất một chuỗi `s` không có khoảng trắng (độ dài từ `1` đến `100` ký tự ASCII).',
 'In hai số nguyên cách nhau bởi đúng một dấu cách: độ dài của `s` và số ký tự chữ số trong `s`.',
 '[["C17abc0","7 3"],["CodeForge","9 0"],["9","1 1"],["2026","4 4"],["a0b1c2","6 3"]]'::jsonb,
 $hint$
### 1. Phân tích đầu vào / đầu ra & kiểu dữ liệu
- Chuỗi `s` có độ dài `1..100` và **không chứa khoảng trắng**. Trong C, chuỗi 100 ký tự cần mảng ít nhất `101` ô (chứa thêm ký tự kết thúc `'\0'`), nên khai báo `char s[105];`.
- Cần in 2 số: độ dài chuỗi và số lượng chữ số (`'0'..'9'`).

### 2. Các bước giải chi tiết
1. Khai báo `char s[105];` và đọc từ bằng `scanf("%100s", s);` (giới hạn tối đa 100 ký tự để không tràn mảng).
2. Lấy độ dài bằng `strlen(s)` (trong `<string.h>`).
3. Duyệt từng ký tự `s[i]` với `i = 0 .. len - 1` (hoặc `s[i] != '\0'`):
   - Kiểm tra `s[i] >= '0' && s[i] <= '9'` (hoặc `isdigit((unsigned char)s[i])` trong `<ctype.h>`).
   - Nếu đúng thì tăng `digits++`.
4. Chạy tay với `"C17abc0"`: `len = 7`, các chữ số là `'1'`, `'7'`, `'0'` → `digits = 3` → in `7 3`.

### 3. Lỗi thường gặp cần tránh
- Viết `scanf("%s", &s)`: tên mảng `s` bản thân đã là địa chỉ đầu mảng, không thêm `&`.
- So sánh với số `0` và `9` (`s[i] >= 0 && s[i] <= 9`) thay vì ký tự ASCII `'0'` (mã 48) và `'9'` (mã 57)!
$hint$,
 $code$
#include <stdio.h>
#include <string.h>

int main(void) {
    char s[105];                                 // Mảng char chứa tối đa 100 ký tự + '\0'
    scanf("%100s", s);                           // Đọc 1 từ không khoảng trắng (không dùng &s)

    int len = (int)strlen(s);                    // Độ dài chuỗi (không tính '\0')
    int digits = 0;                              // Bộ đếm ký tự chữ số '0'..'9'
    for (int i = 0; i < len; i++) {
        if (s[i] >= '0' && s[i] <= '9') {        // So sánh theo mã ASCII của ký tự '0' và '9'
            digits++;
        }
    }

    printf("%d %d\n", len, digits);
    return 0;
}
$code$,
 $explain$
- `char s[105];`: Dự phòng đủ `100` ký tự dữ liệu cộng `1` byte cho ký tự kết thúc `'\0'`.
- `scanf("%100s", s);`: `%100s` đọc một chuỗi liên tiếp tới khoảng trắng đầu tiên và chặn tràn bộ đệm.
- `strlen(s)`: Trả về kiểu `size_t`, ép sang `int` để dễ lặp và in bằng `%d`.
- `s[i] >= '0' && s[i] <= '9'`: Vì các ký tự số `'0'..'9'` nằm liên tiếp trong bảng ASCII, điều kiện này kiểm tra chính xác chữ số.
$explain$,
$theory$
### 1. Bản chất xâu ký tự trong C và ký tự kết thúc `'\0'`
Ngôn ngữ C không có kiểu `string` riêng như một số ngôn ngữ khác. Một **xâu (chuỗi) ký tự** trong C thực chất là một **mảng các `char`** được kết thúc bởi **ký tự rỗng `'\0'`** (có mã ASCII bằng `0`).
- Hệ quả quan trọng nhất: Muốn lưu một chuỗi có tối đa $N$ ký tự hiển thị, ta phải khai báo mảng kích thước ít nhất **$N + 1$ byte** (ví dụ `char s[201];` cho chuỗi 200 ký tự) để dành 1 ô cho `'\0'`.
- Khi khai báo `char s[] = "abc";`, trình biên dịch tự cấp `4` byte gồm `'a'`, `'b'`, `'c'`, `'\0'`. Cũng có thể dùng con trỏ `char *p` trỏ vào vùng nhớ đã cấp phát đủ chỗ.

### 2. Nhập và xuất xâu ký tự an toàn (cập nhật C17)
- `scanf("%s", s);`: Chỉ đọc một **từ** (tự dừng ngay khi gặp khoảng trắng `' '`, `'\t'` hoặc `'\n'`). Lưu ý tên mảng `s` đã là địa chỉ đầu mảng nên **không viết `&s`**.
- `gets(s)` trong sách giáo khoa cũ (1990s–2011): Không kiểm tra kích thước bộ đệm nên gây lỗ hổng tràn bộ đệm, **đã bị loại bỏ hoàn toàn khỏi chuẩn C11/C17**.
- **Cách chuẩn trong C17 để đọc cả dòng có khoảng trắng**: Dùng `fgets(s, sizeof(s), stdin);`.
  - Điểm cần nhớ: `fgets` đọc và **giữ lại cả ký tự `'\n'`** (hoặc `'\r\n'` trên tệp Windows) ở cuối chuỗi nếu dòng vừa bộ đệm. Ta cần chủ động cắt bỏ `\r`, `\n` ở cuối bằng cách thay bằng `'\0'` trước khi tính độ dài hay xử lý tiếp.
- Để xuất xâu: dùng `printf("%s\n", s)` hoặc `puts(s)` (lưu ý `puts` tự động xuống dòng sau khi in).

### 3. Các hàm xử lý xâu chuẩn trong `<string.h>`, `<ctype.h>`, `<stdlib.h>`

| Hàm | Thư viện | Chức năng chính | Lưu ý an toàn |
|---|---|---|---|
| `strlen(s)` | `<string.h>` | Đếm độ dài xâu (không tính `'\0'`), trả kiểu `size_t` | Dùng `%zu` khi in; duyệt `'\0'` |
| `strcpy(dst, src)` / `strncpy` | `<string.h>` | Sao chép xâu `src` sang `dst` | `dst` phải đủ chỗ; `strncpy` có thể không tự đặt `'\0'` |
| `strcat(dst, src)` | `<string.h>` | Nối `src` vào cuối `dst` | `dst` phải đủ rộng cho tổng độ dài + 1 |
| `strcmp(s1, s2)` | `<string.h>` | So sánh từ điển: `0` nếu bằng, `< 0` nếu `s1 < s2`, `> 0` nếu `s1 > s2` | **Không** dùng `s1 == s2` (so sánh địa chỉ!) |
| `strchr(s, c)` / `strstr(s, sub)` | `<string.h>` | Tìm ký tự `c` hoặc xâu con `sub` đầu tiên trong `s` | Trả `NULL` nếu không tìm thấy |
| `memset(buf, val, n)` | `<string.h>` | Điền giá trị byte `val` vào `n` byte đầu | Thường dùng xóa nhanh mảng về `0` |
| `isalpha(ch)` / `isdigit(ch)` | `<ctype.h>` | Kiểm tra ký tự có phải chữ cái / chữ số không | Ép `(unsigned char)ch` trước khi truyền |
| `toupper(ch)` / `tolower(ch)` | `<ctype.h>` | Chuyển chữ hoa / thường | Ép `(unsigned char)ch` trước khi truyền |
| `atoi` / `atol` / `atof` | `<stdlib.h>` | Chuyển xâu số sang `int` / `long` / `double` | Trả `0` nếu xâu không phải số |
$theory$),

(3, 'Chương 3. Lưu trữ và xử lý dãy dữ liệu', 5, 'Bài 10 (Thực hành nâng nhẹ). Đọc cả dòng bằng fgets và đếm chữ cái',
 'Phân biệt sức chứa của mảng, độ dài chuỗi và ký tự kết thúc. Đọc cả dòng bằng `fgets` và dùng `strlen` (`<string.h>`), `isalpha` (`<ctype.h>`) sau khi xử lý dấu xuống dòng.',
 'Đọc cả dòng bằng `fgets`, cắt bỏ ký tự xuống dòng `\r`/`\n`, rồi dùng `strlen` (`<string.h>`) và `isalpha` (`<ctype.h>`) kiểm tra với `"lap C 17"` (cho `8 4`) và dòng rỗng (cho `0 0`).', '89–95',
 'CBASE10', 'Độ dài và số chữ cái của một dòng', 'Chuỗi', 'Easy',
 'Vận dụng cách lưu xâu kết thúc bằng `''\0''`, nhập cả dòng an toàn bằng `fgets` và các hàm chuẩn trong `<string.h>`, `<ctype.h>` ở Bài 10. Đọc trọn một dòng ký tự ASCII (có thể gồm chữ cái, chữ số, dấu câu và khoảng trắng), cắt bỏ ký tự xuống dòng cuối dòng, sau đó tính tổng độ dài của dòng và số lượng chữ cái tiếng Anh (`A-Z`, `a-z`).',
 'Một dòng dài từ $0$ đến $200$ ký tự ASCII (có thể là dòng rỗng chỉ chứa ký tự xuống dòng).',
 'In hai số nguyên cách nhau bởi đúng một dấu cách: độ dài của dòng (`strlen`) và số lượng ký tự là chữ cái tiếng Anh (`isalpha`).',
 '[["lap C 17","8 4"],["\n","0 0"],["  a b ","6 2"],["12345","5 0"],["Hello World!","12 10"]]'::jsonb,
 $hint$
### 1. Phân tích đầu vào / đầu ra & kiểu dữ liệu
- Dòng dài tối đa `200` ký tự; cần dành thêm chỗ cho `\r`, `\n` và ký tự kết thúc chuỗi `'\0'` → khai báo `char line[256];`.
- Cần đếm **cả dấu cách, chữ số và dấu câu** vào tổng độ dài `len` (ví dụ `"lap C 17"` dài `8`), chỉ loại bỏ `\r`, `\n`; còn biến `alpha_count` chỉ đếm các chữ cái tiếng Anh (`isalpha`).

### 2. Các bước giải chi tiết
1. Khai báo `line[0] = '\0';` rồi đọc dòng bằng `fgets(line, sizeof(line), stdin);`.
2. Tính `size_t len = strlen(line);`.
3. Dùng vòng `while` khi `len > 0` và ký tự cuối là `\n` hoặc `\r` để gán `line[--len] = '\0'`.
4. Duyệt `size_t i = 0 .. len - 1`: nếu `isalpha((unsigned char)line[i])` khác `0` thì tăng `alpha_count++`.
5. In kết quả: `printf("%zu %d\n", len, alpha_count);`.

### 3. Lỗi thường gặp cần tránh
- **Dùng `scanf("%s", line)`**: `scanf` dừng ngay tại khoảng trắng đầu tiên nên `"lap C 17"` chỉ đọc được `"lap"`.
- **Dùng `gets(line)`**: hàm này đã bị loại bỏ khỏi chuẩn C11/C17 vì lỗi tràn bộ đệm.
- **Quên bỏ `\n` (hoặc `\r`) do `fgets` giữ lại**: khiến `len` bị dư 1–2 ký tự.
- Truyền thẳng `char` có dấu sang `isalpha(line[i])`: theo chuẩn C cần ép `(unsigned char)line[i]`.
$hint$,
 $code$
#include <ctype.h>
#include <stdio.h>
#include <string.h>

int main(void) {
    char line[256];                          // Bộ đệm 256 byte đủ chứa dòng <= 200 ký tự + \r\n + \0
    if (fgets(line, sizeof(line), stdin) == NULL) {
        line[0] = '\0';                      // Nếu gặp EOF ngay từ đầu thì coi như chuỗi rỗng
    }

    size_t len = strlen(line);               // Lấy độ dài ban đầu (có thể gồm '\r' hoặc '\n')
    while (len > 0 && (line[len - 1] == '\n' || line[len - 1] == '\r')) {
        line[--len] = '\0';                  // Cắt bỏ ký tự xuống dòng ở cuối và giảm len
    }

    int alpha_count = 0;                     // Bộ đếm số chữ cái tiếng Anh (A-Z, a-z)
    for (size_t i = 0; i < len; i++) {       // Duyệt từng ký tự trước '\0'
        if (isalpha((unsigned char)line[i])) {
            alpha_count++;                   // Hàm isalpha trả giá trị khác 0 nếu là chữ cái
        }
    }

    printf("%zu %d\n", len, alpha_count);    // %zu in kiểu size_t, %d in int
    return 0;
}
$code$,
 $explain$
- `#include <ctype.h>` và `#include <string.h>`: Nạp thư viện kiểm tra phân loại ký tự (`isalpha`) và thư viện xử lý xâu (`strlen`).
- `char line[256];`: Trong C, một chuỗi 200 ký tự cần ít nhất `201` byte để chứa ký tự kết thúc `'\0'`, thêm phần dự phòng cho `\r\n` nên chọn `256` byte.
- `if (fgets(line, sizeof(line), stdin) == NULL) { line[0] = '\0'; }`:
  - `fgets` đọc cả khoảng trắng cho tới khi gặp `\n` hoặc hết `stdin`.
  - Nếu `stdin` trống hoàn toàn (trả `NULL`), gán `line[0] = '\0'` để `line` vẫn là chuỗi rỗng hợp lệ.
- `while (len > 0 && (line[len - 1] == '\n' || line[len - 1] == '\r')) { line[--len] = '\0'; }`: Cắt bỏ ký tự xuống dòng mà `fgets` giữ lại và cập nhật đúng độ dài thực `len`.
- `if (isalpha((unsigned char)line[i]))`: Kiểm tra ký tự thứ `i` có phải chữ cái `A-Z` hoặc `a-z` không; ép `(unsigned char)` giúp hàm chuẩn `<ctype.h>` hoạt động an toàn theo chuẩn C17.
- `printf("%zu %d\n", len, alpha_count);`: Dùng `%zu` để in đúng kiểu `size_t` của `len` và `%d` để in `alpha_count`.
$explain$,
$theory$
### Nhắc lại nhanh về đọc cả dòng với `fgets` (Mức thực hành nâng nhẹ)
Ở bài cơ bản bạn đã dùng `scanf("%100s", s)` cho một từ không có khoảng trắng. Khi dòng dữ liệu chứa **khoảng trắng hoặc có thể là dòng rỗng**, ta phải chuyển sang `fgets(line, sizeof(line), stdin)`:
- Nhớ cắt bỏ ký tự `'\n'` và `'\r'` ở cuối chuỗi mà `fgets` giữ lại trước khi tính độ dài.
- Dùng `isalpha((unsigned char)line[i])` trong `<ctype.h>` để đếm chính xác chữ cái tiếng Anh.
$theory$),

(3, 'Chương 3. Lưu trữ và xử lý dãy dữ liệu', 6, 'Bài 11. Thực hành biến đổi chuỗi',
 'Di chuyển ký tự trong mảng mà vẫn giữ đúng độ dài và dấu kết thúc chuỗi.',
 'Xoay một chuỗi ASCII sang trái một vị trí. `CODE` thành `ODEC`. Kiểm tra thêm chuỗi rỗng và chuỗi một ký tự.', '96–99',
 'CBASE11', 'Xoay trái chuỗi', 'Chuỗi', 'Easy',
 'Vận dụng kỹ thuật biến đổi trực tiếp trên mảng `char` trong Bài 11 sao cho giữ nguyên độ dài `len` và ký tự kết thúc `''\0''`. Hãy xoay trái chuỗi đi `1` vị trí bằng cách chuyển ký tự đầu tiên xuống cuối chuỗi (xử lý an toàn cả ca biên chuỗi rỗng và chuỗi 1 ký tự).',
 'Một dòng gồm từ $0$ đến $200$ chữ cái tiếng Anh (có thể là dòng rỗng).',
 'In chuỗi sau khi xoay trái. Nếu chuỗi rỗng, in một dòng trống.',
 '[["CODE","ODEC"],["\n",""],["Z","Z"],["AB","BA"],["AbcA","bcAA"]]'::jsonb,
 $hint$
### 1. Phân tích đầu vào / đầu ra & kiểu dữ liệu
- Đầu vào có thể là dòng trống (`len = 0`) hoặc 1 ký tự (`len = 1`), dài tối đa 200 ký tự → dùng `char s[256];` và `fgets`.

### 2. Các bước giải chi tiết
1. Đọc 1 dòng bằng `fgets` và cắt `\n`, `\r` ở cuối như Bài 10 để thu được độ dài thực `len`.
2. Nếu `len >= 2`:
   - Lưu ký tự đầu tiên vào biến tạm: `char first = s[0];`.
   - Dịch các ký tự còn lại sang trái 1 ô: `for (size_t i = 0; i + 1 < len; i++) s[i] = s[i + 1];`.
   - Gán ký tự đầu xuống cuối: `s[len - 1] = first;`.
   - Ký tự kết thúc `s[len] = '\0'` đã nằm đúng chỗ từ trước nên không cần dịch.
3. Nếu `len == 0` hoặc `len == 1`: giữ nguyên chuỗi.
4. In `printf("%s\n", s);` (khi `len == 0`, dòng này in ra 1 dòng trống đúng yêu cầu).

### 3. Lỗi thường gặp cần tránh
- **Không kiểm tra `len >= 2`** trước khi viết `s[len - 1]`: khi `len == 0`, `len - 1` (kiểu `size_t` không dấu) sẽ tràn thành số rất lớn và gây lỗi bộ nhớ (`RE`)!
- Dùng `scanf("%s", s)` sẽ bị treo/giữ rác nếu đầu vào chỉ có `"\n"` (chuỗi rỗng). Hãy luôn khởi tạo `s[0] = '\0'` và dùng `fgets`.
$hint$,
 $code$
#include <stdio.h>
#include <string.h>

int main(void) {
    char s[256] = "";                        // Khởi tạo chuỗi rỗng s[0] = '\0' phòng trường hợp EOF
    size_t len = 0;

    if (fgets(s, sizeof(s), stdin) != NULL) { // Đọc 1 dòng (kể cả dòng chỉ có '\n')
        len = strlen(s);
        while (len > 0 && (s[len - 1] == '\n' || s[len - 1] == '\r')) {
            s[--len] = '\0';                 // Loại bỏ ký tự xuống dòng ở cuối
        }
    }

    if (len >= 2) {                          // Chỉ xoay khi chuỗi có ít nhất 2 ký tự
        char first = s[0];                   // Cất tạm ký tự đầu tiên trước khi bị ghi đè
        for (size_t i = 0; i + 1 < len; i++) {
            s[i] = s[i + 1];                 // Dịch từng ký tự ở sau sang trái 1 vị trí
        }
        s[len - 1] = first;                  // Đưa ký tự đầu ban đầu xuống cuối chuỗi
    }

    printf("%s\n", s);                       // Chuỗi rỗng in ra dòng trống; chuỗi len=1 giữ nguyên
    return 0;
}
$code$,
 $explain$
- `char s[256] = "";`: Gán `""` bảo đảm phần tử đầu là `'\0'` ngay cả khi đầu vào không có dữ liệu.
- Khối `fgets(...)` và `while (...)`: Đọc trọn dòng và bóc ký tự xuống dòng giống Bài 10 để thu được độ dài thực `len`.
- `if (len >= 2)`:
  - Nếu `len == 0` (chuỗi rỗng) hoặc `len == 1` (như `"Z"`), xoay trái không làm thay đổi chuỗi; kiểm tra `len >= 2` cũng ngăn lỗi truy cập `s[len - 1]` khi `len == 0`.
- `char first = s[0];`: Phải lưu `s[0]` ra biến tạm vì bước tiếp theo sẽ ghi `s[1]` đè lên `s[0]`.
- `for (size_t i = 0; i + 1 < len; i++) { s[i] = s[i + 1]; }`:
  - Ví dụ với `"CODE"` (`len = 4`): `s[0]='O'`, `s[1]='D'`, `s[2]='E'`. Dùng `i + 1 < len` tránh tràn chỉ số và tránh phép trừ `len - 1` trên số không dấu `size_t`.
- `s[len - 1] = first;`: Đặt `'C'` vào `s[3]`, kết quả thành `"ODEC"` (dấu `'\0'` ở `s[4]` vẫn nguyên vẹn).
- `printf("%s\n", s);`: In chuỗi sau biến đổi và xuống dòng.
$explain$,
$theory$
### 1. Kỹ thuật dịch vòng ký tự trên xâu
Để tạo hiệu ứng dòng chữ chuyển động hoặc quay vòng chuỗi độ dài `len` sang trái $1$ vị trí (ký tự đầu nhảy xuống cuối):
1. Lưu tạm ký tự đầu `char first = s[0];`.
2. Dịch các phần tử từ vị trí `1` đến `len - 1` sang trái một ô: `s[i] = s[i + 1]` với `i` chạy từ `0` đến `len - 2`.
3. Gán `s[len - 1] = first;`.
- **Điểm then chốt**: Toàn bộ thao tác chỉ đổi chỗ các chỉ số `0 .. len - 1`, tuyệt đối **không đụng tới ký tự kết thúc `s[len] == '\0'`**, nên chuỗi sau dịch vòng vẫn là xâu hợp lệ. Khi dịch $k$ bước hoặc kiểm tra chuỗi ngắn (`len <= 1`), cần kiểm soát biên để tránh truy cập `s[len - 1]` khi chuỗi rỗng (`len == 0`).

### 2. Duyệt ngược tìm dấu phân tách trong chuỗi (ví dụ tách tên họ Việt)
Khi xử lý chuỗi có dấu phân tách (như tìm tên riêng ở cuối họ tên tiếng Việt):
- Cách tự nhiên nhất là đặt chỉ số `i = len - 1` rồi duyệt ngược `while (i >= 0 && s[i] != ' ') { i--; }` (mã ASCII của dấu cách `' '` là `32`).
- Vị trí tên bắt đầu ngay tại `i + 1` (chính là `s + i + 1`).

### 3. Bốn trường hợp biên thường làm hỏng hàm xử lý xâu
Trước khi nộp bài xử lý chuỗi, cần tự kiểm tra 4 ca biên sau theo tinh thần giáo trình:
1. **Xâu rỗng** (`len == 0`): `len - 1` (nhất là với kiểu không dấu `size_t`) sẽ quay vòng thành giá trị cực lớn và gây truy cập bộ nhớ sai!
2. **Xâu chỉ có 1 ký tự**: Dịch vòng trái 1 bước giữ nguyên chuỗi ban đầu.
3. **Khoảng trắng thừa ở đầu, ở cuối hoặc nhiều dấu cách liên tiếp**: Có thể làm thuật toán tách tên/từ đếm ra từ rỗng nếu không cắt hoặc bỏ qua khoảng trắng thừa.
4. **Không chứa dấu phân tách** (chuỗi chỉ gồm một từ duy nhất): Vòng duyệt ngược chạm `i = -1`, khi đó `i + 1 == 0`, tức toàn bộ chuỗi chính là tên.
$theory$),

(3, 'Chương 3. Lưu trữ và xử lý dãy dữ liệu', 7, 'Ôn tập Chương 3. Tổng hợp mảng và chuỗi ký tự',
 'Kết hợp duyệt mảng một chiều theo thứ tự ngược và biến đổi ký tự trực tiếp trên mảng char.',
 'Thử với dãy `1` phần tử, dãy có số âm và chuỗi gồm cả chữ hoa, chữ thường lẫn chữ số.', '65–99',
 'CREV03', 'Ôn tập Chương 3: Đảo ngược dãy số và viết hoa chuỗi', 'Ôn tập', 'Easy',
 'Tổng hợp kiến thức mảng và chuỗi ký tự của Chương 3. Cho mảng gồm `n` số nguyên và một chuỗi ký tự `s` không chứa khoảng trắng. Hãy in ra dãy số theo **thứ tự ngược lại**, sau đó in ra chuỗi `s` sau khi đã đổi toàn bộ chữ cái thường (`a`..`z`) thành chữ hoa (`A`..`Z`).',
 'Dòng 1 chứa số nguyên `n` ($1 \le n \le 100$). Dòng 2 chứa `n` số nguyên. Dòng 3 chứa một chuỗi `s` không có khoảng trắng (độ dài `1..100` ký tự ASCII).',
 'Dòng 1 in `n` số nguyên theo thứ tự ngược lại, cách nhau bởi đúng một dấu cách. Dòng 2 in chuỗi `s` đã đổi sang chữ hoa.',
 '[["4\n10 20 30 40\nhust2026","40 30 20 10\nHUST2026"],["1\n-5\nA","-5\nA"],["3\n5 5 5\ncode_C","5 5 5\nCODE_C"],["2\n0 -9\n123","-9 0\n123"],["5\n1 2 3 4 5\nHelloWorld","5 4 3 2 1\nHELLOWORLD"]]'::jsonb,
 $hint$
### 1. Phân tích đầu vào / đầu ra & kiểu dữ liệu
- Dòng 1: `n` ($1 \le n \le 100$) → dùng mảng `int a[105];`.
- Dòng 2: `n` số nguyên.
- Dòng 3: chuỗi `s` không khoảng trắng dài `1..100` → dùng `char s[105];` và `scanf("%100s", s);`.
- Đầu ra gồm 2 dòng: dãy số viết ngược và chuỗi `s` đã đổi chữ thường thành chữ hoa.

### 2. Các bước giải chi tiết
1. Đọc `n`, vòng lặp `0 .. n - 1` đọc `a[i]`, sau đó đọc `s` bằng `scanf("%100s", s);`.
2. Duyệt ngược mảng từ `i = n - 1` xuống `0`:
   - In `a[i]`; nếu `i == 0` thì in `\n`, ngược lại in thêm `" "` để không dư khoảng trắng cuối dòng.
3. Duyệt chuỗi `s` với `for (int i = 0; s[i] != '\0'; i++)`:
   - Đổi `s[i] = (char)toupper((unsigned char)s[i]);` (hoặc kiểm tra `if (s[i] >= 'a' && s[i] <= 'z') s[i] -= 32;`).
4. In `printf("%s\n", s);`.

### 3. Lỗi thường gặp cần tránh
- Viết `for (int i = n - 1; i > 0; i--)` làm bỏ sót phần tử `a[0]`! Phải là `i >= 0`.
- Bấm `fgets` ngay sau `scanf("%d", ...)` khi không cần thiết (vì đề bảo `s` không có khoảng trắng, dùng `scanf("%100s", s)` tự động bỏ qua dấu xuống dòng thừa và sạch hơn rất nhiều).
$hint$,
 $code$
#include <ctype.h>
#include <stdio.h>

int main(void) {
    int n, a[105];                               // Độ dài mảng và mảng tối đa 100 phần tử
    char s[105];                                 // Chuỗi không khoảng trắng tối đa 100 ký tự
    scanf("%d", &n);
    for (int i = 0; i < n; i++) {
        scanf("%d", &a[i]);                      // Đọc dãy số ban đầu
    }
    scanf("%100s", s);                           // Đọc chuỗi s (tự bỏ qua ký tự xuống dòng trước đó)

    for (int i = n - 1; i >= 0; i--) {           // Duyệt ngược từ phần tử cuối (n - 1) về đầu (0)
        printf("%d%s", a[i], i == 0 ? "\n" : " "); // Ngăn cách bằng dấu cách, phần tử cuối xuống dòng
    }
    for (int i = 0; s[i] != '\0'; i++) {        // Duyệt từng ký tự tới dấu kết thúc '\0'
        s[i] = (char)toupper((unsigned char)s[i]); // Đổi chữ thường 'a'..'z' sang hoa, giữ nguyên ký tự khác
    }
    printf("%s\n", s);
    return 0;
}
$code$,
 $explain$
- `for (int i = n - 1; i >= 0; i--)`: In mảng theo thứ tự đảo ngược từ chỉ số `n - 1` về `0`.
- Biểu thức `i == 0 ? "\n" : " "`: Tự động in dấu cách sau các số đầu và `\n` ngay sau số cuối cùng `a[0]`.
- `toupper((unsigned char)s[i])`: Hàm trong `<ctype.h>` đổi `'a'..'z'` thành `'A'..'Z'` và giữ nguyên chữ hoa, chữ số hoặc dấu `_`.
$explain$,
$theory$
### Tóm tắt Chương 3: Mảng và Chuỗi ký tự
Những quy tắc cần nhớ chắc trước khi sang Chương 4:
- Mảng `n` phần tử đánh chỉ số từ `0` đến `n - 1`; duyệt ngược bắt đầu từ `n - 1` về `i >= 0`.
- Tên mảng `s` khi truyền vào `scanf` hoặc hàm tự biểu diễn địa chỉ đầu mảng (`&s[0]`).
- Mọi chuỗi trong C kết thúc bởi `'\0'` nên kích thước mảng `char` luôn phải lớn hơn độ dài chuỗi tối đa ít nhất 1 ô.
- Khi xử lý một từ không có khoảng trắng dùng `scanf("%100s", s);`; khi cần đọc cả dòng có khoảng trắng mới dùng `fgets`.
$theory$),

(4, 'Chương 4. Tổ chức lời giải thành hàm', 1, 'Bài 12. Hàm, phạm vi và đệ quy (Cơ bản)',
 'Viết nguyên mẫu hàm, chọn tham số và giá trị trả về. Theo dõi lời gọi đệ quy và nhận biết cách truyền một hàm qua con trỏ hàm.',
 'Viết hàm tính tổng từ 1 đến n với n không âm và nhỏ. Vẽ các lời gọi khi n = 3, chỉ ra trường hợp cơ sở, đối chiếu kết quả 6 với phiên bản lặp.', '100–130',
 'CBASE12', 'Tổng bằng lời gọi hàm', 'Hàm và đệ quy', 'Easy',
 'Vận dụng cách viết nguyên mẫu hàm (prototype) và cơ chế đệ quy gồm đủ trường hợp cơ sở và bước quy nạp trong Bài 12. Viết hàm đệ quy `sum_to(int n)` (với điểm neo `n <= 0` trả về `0`) để tính tổng các số nguyên từ `1` đến `n`.',
 'Một dòng chứa một số nguyên `n` ($0 \le n \le 500$).',
 'In một số nguyên duy nhất là tổng các số từ `1` đến `n`.',
 '[["3","6"],["0","0"],["1","1"],["10","55"],["500","125250"]]'::jsonb,
 $hint$
### 1. Phân tích đầu vào / đầu ra & kiểu dữ liệu
- $0 \le n \le 500$: độ sâu ngăn xếp đệ quy tối đa 501 khung gọi hàm — hoàn toàn an toàn trong bộ nhớ C.
- Kết quả tối đa với $n = 500$ là $500 \times 501 / 2 = 125\,250$ (dùng `int` hoặc `long long`).

### 2. Các bước giải chi tiết
1. Xác định công thức truy hồi của hàm `sum_to(n)`:
   - **Trường hợp cơ sở (Base case):** nếu `n <= 0`, trả về `0`.
   - **Bước đệ quy (Recursive step):** `return n + sum_to(n - 1);`.
2. Theo dõi cây gọi hàm khi `n = 3`:
   - `sum_to(3)` = `3 + sum_to(2)`
   - `sum_to(2)` = `2 + sum_to(1)`
   - `sum_to(1)` = `1 + sum_to(0)`
   - `sum_to(0)` trả `0` → trả ngược lên thành `1` → `3` → `6`.
3. Khai báo nguyên mẫu hàm `int sum_to(int n);` trước `main` (hoặc định nghĩa hàm ở phía trên `main`).

### 3. Lỗi thường gặp cần tránh
- **Thiếu trường hợp cơ sở `n == 0`**: hàm gọi vô hạn xuống số âm (`-1, -2, ...`) gây tràn ngăn xếp (Stack Overflow / `RE`).
- Để `main` ở trước hàm mà không khai báo prototype khiến trình biên dịch C17 báo lỗi không tìm thấy hàm.
$hint$,
 $code$
#include <stdio.h>

int sum_to(int n);                      // Nguyên mẫu (prototype) giúp main gọi được sum_to

int main(void) {
    int n;
    scanf("%d", &n);                    // Đọc số nguyên n

    printf("%d\n", sum_to(n));          // Gọi hàm đệ quy sum_to(n) và in kết quả
    return 0;
}

int sum_to(int n) {
    if (n <= 0) {                       // Trường hợp cơ sở: dừng đệ quy khi n về 0 (hoặc âm)
        return 0;
    }
    return n + sum_to(n - 1);           // Bài toán nhỏ hơn: tổng 1..n bằng n + tổng 1..(n-1)
}
$code$,
 $explain$
- `int sum_to(int n);`: **Nguyên mẫu hàm** (function prototype) đặt trước `main` để trình biên dịch biết tên hàm, kiểu tham số (`int`) và kiểu trả về (`int`) khi `main` gọi tới hàm viết ở phía dưới.
- `printf("%d\n", sum_to(n));`: Gọi `sum_to` với đối số là bản sao giá trị `n`, rồi in thẳng giá trị hàm trả về.
- Trong thân hàm `sum_to(int n)`:
  - `if (n <= 0) { return 0; }`: **Điểm neo (base case)** bắt buộc phải có ở mọi hàm đệ quy để chuỗi lời gọi không lặp vô tận.
  - `return n + sum_to(n - 1);`: **Bước đệ quy**: hàm tự gọi lại chính nó với tham số giảm dần (`n - 1`) tiến về `0`, sau đó cộng kết quả con với `n` rồi trả về cho tầng gọi phía trên.
$explain$,
$theory$
### 1. Vai trò của hàm và cấu trúc chuẩn 6 phần của chương trình C
Chia bài toán lớn thành các **hàm (chương trình con)** nhỏ giúp: tái sử dụng mã không viết lặp lại, dễ đọc hiểu theo mô-đun, dễ cô lập lỗi để kiểm thử và cho phép nhiều người cùng phát triển song song.

Theo giáo trình, một chương trình C đầy đủ được tổ chức theo 6 phần theo thứ tự:
1. Chỉ thị `#include <thư_viện>` (tìm trong thư viện hệ thống) hoặc `#include "file.h"` (tìm từ thư mục hiện tại).
2. Chỉ thị `#define` khai báo hằng hoặc macro (chú ý luôn bọc ngoặc các tham số trong macro như `#define SQR(x) ((x) * (x))`, và tránh truyền biểu thức có hiệu ứng phụ như `++i` vào macro).
3. Định nghĩa kiểu dữ liệu mới (`typedef`, `struct`).
4. Khai báo nguyên mẫu hàm (**prototype**): ví dụ `int tong(int a, int b);` — giúp trình biên dịch kiểm tra đúng số lượng và kiểu đối số ngay cả khi phần thân hàm được viết sau `main`.
5. Hàm `main(void)`.
6. Định nghĩa (cài đặt) chi tiết các hàm phụ (hàm trả giá trị dùng `return biểu_thức;`, hàm chỉ thực hiện hành động khai báo kiểu `void`).

### 2. Các cơ chế truyền tham số và truyền mảng vào hàm
| Cơ chế | Cách truyền | Hàm có sửa được biến gốc ở nơi gọi? | Ngôn ngữ hỗ trợ |
|---|---|---|---|
| **Tham trị (Pass by value)** | Truyền giá trị `f(x)` | **Không** (hàm làm việc trên bản sao) | C và C++ |
| **Truyền con trỏ (Dẫn trỏ)** | Truyền địa chỉ `f(&x)` vào `int *p` | **Có** (qua `*p = ...`) | C và C++ |
| **Tham chiếu (`&` ở tham số)** | `void f(int &x)` | **Có** | *Chỉ có ở C++* (C17 không có) |

- **Truyền mảng vào hàm**: Mảng tự suy biến thành con trỏ phần tử đầu, nên `void xuly(int a[], int n)` và `void xuly(int *a, int n)` tương đương nhau; nếu hàm chỉ đọc mảng, nên thêm từ khóa `const` (`const int a[]`) để chống sửa nhầm. Với mảng 2 chiều tĩnh, cần giữ kích thước cột (`int m[][10]`).
- **Quy tắc an toàn bộ nhớ**: Tuyệt đối **không trả về địa chỉ của mảng hay biến cục bộ** khai báo bên trong hàm, vì vùng nhớ stack của biến cục bộ bị thu hồi ngay khi hàm kết thúc.
- *Mở rộng nâng cao trong chương*: C hỗ trợ **con trỏ hàm** (ví dụ `float (*f)(float)` — con trỏ trỏ tới hàm nhận `float` trả `float`, khác hoàn toàn `float *f(int)` là hàm trả con trỏ). Ngoài ra C++ còn bổ sung nạp chồng hàm và đối số mặc định, nhưng trong chuẩn C17 mỗi tên hàm phải là duy nhất.

### 3. Hàm đệ quy (Recursion)
Một hàm gọi lại chính nó trực tiếp hoặc gián tiếp gọi là **hàm đệ quy**. Để đệ quy chạy đúng và không gây tràn ngăn xếp (Stack Overflow), bắt buộc phải có đủ hai thành phần:
1. **Phần neo / trường hợp cơ sở (Base case)**: Điều kiện dừng đơn giản nhất mà hàm trả thẳng kết quả không gọi tiếp (ví dụ `if (n <= 0) return 0;`).
2. **Bước quy nạp / đệ quy (Recursive step)**: Đưa bài toán về một hoặc nhiều bài toán con cùng dạng có kích thước **nhỏ hơn, tiến gần về phần neo** (ví dụ `n + sum_to(n - 1)`, Euclid `gcd(b, a % b)`, Fibonacci hay Tháp Hà Nội).

Mỗi lần gọi đệ quy, hệ thống đẩy một khung nhớ mới lên **ngăn xếp lời gọi (call stack)** rồi tháo dần khi gặp `return`. Vì vậy với các tác vụ lặp đơn giản hoặc độ sâu quá lớn, vòng lặp thường tốn ít bộ nhớ và nhanh hơn đệ quy; ngược lại đệ quy rất sáng sủa trên cấu trúc phân nhánh hoặc cây.
$theory$),

(4, 'Chương 4. Tổ chức lời giải thành hàm', 2, 'Bài 13. Thực hành tách hàm kiểm tra và tính hình học',
 'Tách phép kiểm tra điều kiện hợp lệ và công thức tính toán khỏi hàm main thành hai hàm độc lập.',
 'Thử tam giác vuông `3 4 5` (`12 6.00`), tam giác suy biến `1 2 3` (`INVALID`) và tam giác bất kỳ `7 8 9`.', '131–134',
 'CBASE13', 'Kiểm tra tam giác và tính chu vi, diện tích', 'Hàm và hình học', 'Easy',
 'Vận dụng phương pháp tách hàm đơn nhiệm vụ trong Bài 13. Cho ba độ dài nguyên dương `a`, `b`, `c`. Hãy viết riêng hai hàm:
- `is_triangle(a, b, c)` kiểm tra xem ba cạnh có lập thành tam giác hợp lệ hay không (tổng hai cạnh bất kỳ phải lớn hơn hẳn cạnh còn lại).
- `triangle_area(a, b, c)` tính diện tích tam giác theo công thức Heron $S = \sqrt{p(p-a)(p-b)(p-c)}$ với nửa chu vi $p = \dfrac{a+b+c}{2.0}$.',
 'Một dòng chứa ba số nguyên dương `a b c` ($1 \le a, b, c \le 1000$).',
 'Nếu ba cạnh không lập thành tam giác hợp lệ, in `INVALID`. Ngược lại, in chu vi (`%d`) và diện tích làm tròn 2 chữ số thập phân (`%.2f`), cách nhau bởi đúng một dấu cách.',
 '[["3 4 5","12 6.00"],["1 2 3","INVALID"],["5 5 6","16 12.00"],["10 1 1","INVALID"],["7 8 9","24 26.83"]]'::jsonb,
 $hint$
### 1. Phân tích đầu vào / đầu ra & kiểu dữ liệu
- Đầu vào: 3 cạnh nguyên dương `a, b, c` ($1 \le a, b, c \le 1000$).
- Chu vi là số nguyên `a + b + c` (tối đa `3000`, vừa `int`).
- Diện tích tính bằng công thức Heron là số thực `double`, in 2 chữ số thập phân (`%.2f`).

### 2. Các bước giải chi tiết
1. Viết hàm `int is_triangle(int a, int b, int c)`:
   - Theo bất đẳng thức tam giác, trả về `1` khi đồng thời `a + b > c && a + c > b && b + c > a`, ngược lại trả về `0`.
2. Viết hàm `double triangle_area(int a, int b, int c)`:
   - Tính nửa chu vi thực: `double p = (a + b + c) / 2.0;`.
   - Trả về `sqrt(p * (p - a) * (p - b) * (p - c));` (nhớ `#include <math.h>`).
3. Trong `main`:
   - Đọc `a, b, c`.
   - Nếu `!is_triangle(a, b, c)` → in `INVALID\n` và thoát.
   - Ngược lại → in `printf("%d %.2f\n", a + b + c, triangle_area(a, b, c));`.

### 3. Lỗi thường gặp cần tránh
- **Chia nguyên trong nửa chu vi:** viết `double p = (a + b + c) / 2;` làm mất `.5` với tam giác có chu vi lẻ.
- Dùng `>=` thay cho `>` trong bất đẳng thức tam giác (khiến `1 2 3` bị coi nhầm là tam giác có diện tích `0.00`).
- Thiếu `#include <math.h>` khi gọi hàm `sqrt`.
$hint$,
 $code$
#include <math.h>
#include <stdio.h>

static int is_triangle(int a, int b, int c) {
    return a + b > c && a + c > b && b + c > a; // Tổng 2 cạnh bất kỳ phải lớn hơn hẳn cạnh còn lại
}

static double triangle_area(int a, int b, int c) {
    double p = (a + b + c) / 2.0;               // Chia cho 2.0 để giữ chính xác phần .5 nếu chu vi lẻ
    return sqrt(p * (p - a) * (p - b) * (p - c)); // Công thức Heron tính diện tích
}

int main(void) {
    int a, b, c;
    scanf("%d %d %d", &a, &b, &c);              // Đọc 3 cạnh nguyên dương

    if (!is_triangle(a, b, c)) {                // Kiểm tra hợp lệ trước khi gọi hàm tính diện tích
        printf("INVALID\n");
        return 0;
    }

    printf("%d %.2f\n", a + b + c, triangle_area(a, b, c)); // In chu vi và diện tích 2 chữ số thập phân
    return 0;
}
$code$,
 $explain$
- `#include <math.h>`: Cần thiết để dùng hàm căn bậc hai `sqrt`.
- `is_triangle(int a, int b, int c)`: Hàm kiểm tra trả về `1` (đúng) hoặc `0` (sai), tách biệt điều kiện hình học ra khỏi `main`.
- `triangle_area(int a, int b, int c)`: Dùng `/ 2.0` để `p` mang kiểu `double` trước khi đưa vào công thức Heron.
- Trong `main`: Gọi `is_triangle` trước; nếu không hợp lệ thì dừng ngay để không truyền số âm vào `sqrt`.
$explain$,
$theory$
### 1. Phân rã bài toán thành các hàm đơn nhiệm vụ (Decomposition)
Thay vì dồn toàn bộ phép kiểm tra và tính toán vào `main`, kỹ thuật lập trình cấu trúc yêu cầu tách mỗi công việc thành một hàm ngắn gọn, có tên rõ nghĩa:
- **Hàm kiểm tra (Predicate)**: Nhận dữ liệu và trả về `1` (đúng) hoặc `0` (sai), ví dụ `is_triangle(a, b, c)`.
- **Hàm tính toán (Pure function)**: Nhận tham số đầu vào và trả về giá trị kết quả (không lẫn lệnh `scanf`/`printf` bên trong), ví dụ `triangle_area(a, b, c)`.

### 2. Lưu ý khi tính toán số thực trong hàm hình học
Khi áp dụng công thức Heron $S = \sqrt{p(p-a)(p-b)(p-c)}$:
- Cần nạp `#include <math.h>` để sử dụng `sqrt`.
- Nửa chu vi $p = (a + b + c) / 2.0$ **phải chia cho `2.0`** (số thực) chứ không chia cho `2`, nếu không những tam giác có chu vi lẻ sẽ bị làm tròn cụt mất `0.5`.
- Luôn kiểm tra `is_triangle` trước khi gọi `triangle_area`, tránh truyền số âm vào `sqrt`.
$theory$),

(4, 'Chương 4. Tổ chức lời giải thành hàm', 3, 'Ôn tập Chương 4. Tổng hợp thiết kế hàm',
 'Luyện viết hàm kiểm tra tính chất số học (is_prime) tách biệt khỏi vòng lặp đọc dữ liệu trong main.',
 'Tự kiểm tra trường hợp biên `x <= 1` (gồm số âm, `0`, `1` đều không phải số nguyên tố) và số `2`.', '100–134',
 'CREV04', 'Ôn tập Chương 4: Đếm số nguyên tố trong dãy bằng hàm', 'Ôn tập', 'Easy',
 'Tổng hợp kỹ năng thiết kế hàm của Chương 4. Cho dãy gồm `n` số nguyên. Hãy viết một hàm `int is_prime(int x)` trả về `1` nếu `x` là số nguyên tố (và `0` nếu ngược lại), sau đó dùng hàm đó trong `main` để đếm số lượng số nguyên tố có trong dãy.',
 'Dòng 1 chứa số nguyên `n` ($1 \le n \le 100$). Dòng 2 gồm `n` số nguyên $x$ ($-10^6 \le x \le 10^6$).',
 'In một số nguyên duy nhất là số lượng số nguyên tố trong dãy.',
 '[["6\n-3 0 1 2 4 17","2"],["4\n4 6 8 9","0"],["3\n2 3 5","3"],["1\n1","0"],["4\n999983 1000000 13 1","2"]]'::jsonb,
 $hint$
### 1. Phân tích đầu vào / đầu ra & kiểu dữ liệu
- Đầu vào: `n` ($1 \le n \le 100$) và `n` số nguyên $x$ ($-10^6 \le x \le 10^6$).
- Đầu ra: 1 số nguyên duy nhất là số lượng số nguyên tố trong dãy.

### 2. Các bước giải chi tiết
1. Viết hàm `int is_prime(int x)`:
   - Nếu `x < 2` → `return 0;` (mọi số âm, `0` và `1` đều không phải số nguyên tố).
   - Lặp `for (int i = 2; i * i <= x; i++)`: nếu `x % i == 0` thì `x` có ước khác `1` và `x` → `return 0;`.
   - Sau vòng lặp không tìm thấy ước nào → `return 1;`.
2. Trong `main`: đọc `n`, khởi tạo `count = 0`, lặp `n` lần đọc `x` và tăng `count++` mỗi khi `is_prime(x)` trả về `1`.
3. Kiểm tra tay dãy `-3 0 1 2 4 17`: chỉ `2` và `17` là nguyên tố → kết quả `2`.

### 3. Lỗi thường gặp cần tránh
- Quên chặn `x < 2`: làm `1` hoặc số âm bị hàm trả về `1` (vì vòng `for` không chạy lượt nào).
- Lặp tới `i < x` thay vì `i * i <= x` làm chậm không cần thiết khi `x` tới $10^6$.
$hint$,
 $code$
#include <stdio.h>

static int is_prime(int x) {
    if (x < 2) {                                // Số âm, 0 và 1 không phải là số nguyên tố
        return 0;
    }
    for (int i = 2; i * i <= x; i++) {          // Chỉ cần kiểm tra ước từ 2 đến căn bậc hai của x
        if (x % i == 0) {                       // Tìm thấy ước thực sự -> không phải số nguyên tố
            return 0;
        }
    }
    return 1;                                   // Không có ước nào trong [2, sqrt(x)] -> nguyên tố
}

int main(void) {
    int n;
    int count = 0;                              // Đếm số lượng số nguyên tố trong dãy
    scanf("%d", &n);

    for (int i = 0; i < n; i++) {
        int x;
        scanf("%d", &x);
        if (is_prime(x)) {                      // Gọi hàm kiểm tra đã tách riêng
            count++;
        }
    }

    printf("%d\n", count);
    return 0;
}
$code$,
 $explain$
- `static int is_prime(int x)`: Hàm nhận 1 số nguyên `x` và trả về `1` nếu nguyên tố, `0` nếu không.
- `if (x < 2) return 0;`: Xử lý sớm các trường hợp biên (`x <= 1`).
- `for (int i = 2; i * i <= x; i++)`: Duyệt tới $\sqrt{x}$; vì $x \le 10^6$, `i * i` tối đa cỡ $10^6$, hoàn toàn an toàn trong `int`.
- `main` trở nên rất gọn nhờ giao toàn bộ logic kiểm tra nguyên tố cho hàm `is_prime`.
$explain$,
$theory$
### Tóm tắt Chương 4: Tổ chức lời giải thành hàm
- Khi một kiểm tra hoặc phép tính lặp lại nhiều lần (hoặc có logic riêng biệt như kiểm tra số nguyên tố, diện tích tam giác), hãy **tách ra thành hàm**.
- Hàm kiểm tra trả về `1` / `0` với các lệnh `return` sớm giúp tránh lồng nhiều tầng `if / else`.
- Biến khai báo bên trong hàm là **biến cục bộ**, độc lập với biến trong `main`.
$theory$),

(5, 'Chương 5. Kiểu dữ liệu tự định nghĩa', 1, 'Bài 14. Bản ghi struct, ngăn xếp và hàng đợi (Cơ bản)',
 'Khai báo struct với typedef, đọc dữ liệu vào hai biến struct và truy cập trường bằng toán tử chấm (.).',
 'Thử cặp sinh viên có điểm khác nhau và cặp đồng điểm để kiểm tra quy tắc ưu tiên người đứng trước.', '135–154',
 'CBASE14A', 'So sánh điểm hai sinh viên bằng struct', 'Kiểu cấu trúc', 'Easy',
 'Vận dụng kiểu dữ liệu cấu trúc (`struct`) trong Bài 14 ở mức cơ bản. Định nghĩa kiểu `Student` gồm `name` (tối đa 30 ký tự không chứa khoảng trắng) và `score` (số nguyên). Nhập thông tin hai sinh viên và in ra tên của người có điểm cao hơn (nếu bằng điểm thì in tên người thứ nhất).',
 'Hai dòng, mỗi dòng gồm `name` (1..30 ký tự ASCII không có khoảng trắng) và `score` ($0 \le \text{score} \le 100$).',
 'In tên của sinh viên có điểm cao hơn.',
 '[["An 85\nBinh 92","Binh"],["Hoa 90\nNam 90","Hoa"],["Minh 100\nLinh 75","Minh"],["Tuan 0\nDung 10","Dung"],["Chi 0\nMai 0","Chi"]]'::jsonb,
 $hint$
### 1. Phân tích cấu trúc dữ liệu & đầu ra
- Mỗi sinh viên gồm 2 thuộc tính khác kiểu: tên (`char name[32]`) và điểm (`int score`). Gom lại bằng `typedef struct { char name[32]; int score; } Student;`.
- Khi hai sinh viên bằng điểm nhau, đề yêu cầu in **tên người thứ nhất**.

### 2. Các bước giải chi tiết
1. Định nghĩa `typedef struct { char name[32]; int score; } Student;`.
2. Khai báo `Student a, b;`.
3. Đọc lần lượt từng người: `scanf("%31s %d", a.name, &a.score);` và tương tự cho `b`.
4. So sánh `if (a.score >= b.score)` thì in `a.name`, ngược lại in `b.name`.

### 3. Lỗi thường gặp cần tránh
- Dùng `a.score > b.score` thay vì `>=` làm sai test đồng điểm (`Hoa 90` và `Nam 90` phải ra `Hoa`).
- Viết `&a.name` trong `scanf`: vì `a.name` đã là mảng ký tự nên không thêm `&` (chỉ viết `&a.score`).
$hint$,
 $code$
#include <stdio.h>

typedef struct {
    char name[32];                              // Tên sinh viên tối đa 30 ký tự (+ '\0')
    int score;                                  // Điểm số nguyên (0..100)
} Student;

int main(void) {
    Student first, second;
    scanf("%31s %d", first.name, &first.score); // Đọc thông tin sinh viên thứ nhất
    scanf("%31s %d", second.name, &second.score); // Đọc thông tin sinh viên thứ hai

    if (first.score >= second.score) {          // >= giúp giữ người đứng trước khi bằng điểm
        printf("%s\n", first.name);
    } else {
        printf("%s\n", second.name);
    }
    return 0;
}
$code$,
 $explain$
- `typedef struct { ... } Student;`: Tạo kiểu bản ghi `Student` chứa cả tên và điểm trong cùng một biến.
- `scanf("%31s %d", first.name, &first.score);`: Truy cập trường của biến cấu trúc bằng toán tử chấm `.`; `first.name` là địa chỉ mảng nên không viết `&`, còn `first.score` là `int` nên cần `&`.
- `first.score >= second.score`: Điều kiện `>=` bảo đảm khi đồng điểm thì ưu tiên sinh viên nhập trước.
$explain$,
$theory$
### 1. Kiểu dữ liệu cấu trúc (`struct`) và `typedef`
Mảng chỉ gom được các phần tử **cùng kiểu**, trong khi thực tế một đối tượng (sinh viên, điểm tọa độ, phân số, nút dữ liệu) lại có nhiều thuộc tính khác kiểu nhau. Kiểu **`struct`** cho phép đóng gói nhiều trường dữ liệu lại thành một kiểu bản ghi thống nhất:
```c
typedef struct {
    char id[16];
    int score;
} Student;
```
- **Truy cập trường**: Qua biến cấu trúc dùng dấu chấm `sv.score`; qua con trỏ cấu trúc `Student *p` dùng toán tử mũi tên `p->score` (tương đương `(*p).score`).
- **Cấu trúc lồng nhau & sao chép**: Một `struct` có thể chứa trường là một `struct` khác (ví dụ ngày sinh bên trong hồ sơ sinh viên); có thể khởi tạo dạng `{...}` và gán trực tiếp `sv2 = sv1;` (chép toàn bộ các trường).
- **Kích thước & trường bit**: `sizeof(Student)` có thể lớn hơn tổng kích thước các trường một chút do canh lề bộ nhớ (padding). Khi cần tiết kiệm từng bit (như lưu ngày 1–31), C cho phép khai báo trường bit dạng `unsigned int ng : 5;`.

### 2. Ngăn xếp (Stack — LIFO)
**Ngăn xếp (Stack)** là cấu trúc dữ liệu tuyến tính hoạt động theo nguyên tắc **Vào sau – Ra trước (LIFO: Last In, First Out)**: mọi thao tác thêm và lấy đều thực hiện ở **một đầu duy nhất gọi là đỉnh (`top`)**.

Bốn thao tác cơ bản: khởi tạo rỗng (`init`), kiểm tra rỗng/đầy (`isEmpty`), đẩy phần tử vào đỉnh (`push`), và lấy/xóa phần tử ở đỉnh (`pop`).
- **Hai cách cài đặt**: Dùng mảng tĩnh (`data[MAX]`, biến chỉ số `top`) gọn và nhanh; dùng con trỏ liên kết (`stackNode *top`) linh hoạt không giới hạn trước kích thước.
- **Ứng dụng điển hình**: Đảo ngược xâu ký tự, kiểm tra ngoặc hợp lệ, khử đệ quy, chuyển đổi biểu thức trung tố–hậu tố, cơ chế call stack của hệ điều hành.

### 3. Hàng đợi (Queue — FIFO)
**Hàng đợi (Queue)** hoạt động theo nguyên tắc **Vào trước – Ra trước (FIFO: First In, First Out)**: phần tử mới thêm vào ở **cuối hàng (`back` / `rear`)**, còn phần tử được lấy ra ở **đầu hàng (`front` / `head`)**.
- Khi cài bằng mảng cố định, để tránh lãng phí vùng nhớ phía trước khi `front` tiến lên, có thể dùng **hàng đợi vòng** với phép chia dư `(idx + 1) % MAX`, hoặc cài bằng danh sách liên kết giữ hai con trỏ `head` và `tail`.
- Luôn kiểm tra điều kiện **hàng đợi rỗng** trước khi `dequeue`/`pop` và kiểm tra **đầy** trước khi thêm vào cấu trúc mảng cố định.
- **Ứng dụng**: Điều phối tác vụ, mô phỏng hàng chờ, thuật toán tìm kiếm theo chiều rộng (BFS).
$theory$),

(5, 'Chương 5. Kiểu dữ liệu tự định nghĩa', 2, 'Bài 14 (Thực hành nâng nhẹ). Hai thứ tự lấy dữ liệu (Stack & Queue)',
 'Gom các trường liên quan vào `struct`. Mô tả thứ tự lấy phần tử của ngăn xếp và hàng đợi, nhận biết trạng thái rỗng.',
 'Thêm lần lượt A, B và C vào từng cấu trúc. Ghi thứ tự lấy ra, lần lượt là C–B–A và A–B–C. Xác định điều kiện cần kiểm tra trước lần lấy thứ tư.', '135–154',
 'CBASE14', 'Hai thứ tự lấy dữ liệu', 'Cấu trúc dữ liệu', 'Easy',
 'Vận dụng kiểu bản ghi `struct` để đóng gói cấu trúc **Ngăn xếp (Stack — LIFO)** và **Hàng đợi (Queue — FIFO)** trong Bài 14. Đọc $n$ số nguyên, đẩy lần lượt vào cả ngăn xếp lẫn hàng đợi, sau đó lấy hết phần tử ra từ mỗi cấu trúc để đối chiếu hai thứ tự ra.',
 'Dòng đầu chứa số nguyên `n` ($1 \le n \le 100$). Dòng thứ hai gồm `n` số nguyên nằm trong $[-1000, 1000]$ theo đúng thứ tự thêm vào.',
 'Dòng đầu in `n` số lấy ra từ ngăn xếp (LIFO); dòng thứ hai in `n` số lấy ra từ hàng đợi (FIFO). Các số trên cùng dòng cách nhau bởi đúng một dấu cách.',
 '[["3\n1 2 3","3 2 1\n1 2 3"],["1\n7","7\n7"],["4\n2 -1 2 0","0 2 -1 2\n2 -1 2 0"],["2\n0 -1","-1 0\n0 -1"],["3\n8 8 8","8 8 8\n8 8 8"]]'::jsonb,
 $hint$
### 1. Phân tích cấu trúc dữ liệu
- **Ngăn xếp (Stack — LIFO: Vào sau, Ra trước):**
  - `typedef struct { int data[105]; int top; } Stack;` với `top = 0` là số phần tử đang có.
  - Thêm phần tử: `st.data[st.top++] = x;`.
  - Lấy hết theo thứ tự LIFO: duyệt ngược từ `st.top - 1` về `0` (hoặc `while (st.top > 0) ... st.data[--st.top]`).
- **Hàng đợi (Queue — FIFO: Vào trước, Ra trước):**
  - `typedef struct { int data[105]; int front, back; } Queue;` với `front = 0, back = 0`.
  - Thêm phần tử: `q.data[q.back++] = x;`.
  - Lấy hết theo thứ tự FIFO: duyệt từ `q.front` tới `q.back - 1` (hoặc `while (q.front < q.back) ... q.data[q.front++]`).

### 2. Các bước giải chi tiết
1. Khởi tạo `Stack st = {.top = 0}; Queue q = {.front = 0, .back = 0};`.
2. Đọc `n`, lặp `n` lần đọc `x` và đẩy `x` vào cả `st` lẫn `q`.
3. Dòng 1 in toàn bộ phần tử lấy ra từ `st` (LIFO), cách nhau một dấu cách.
4. Dòng 2 in toàn bộ phần tử lấy ra từ `q` (FIFO), cách nhau một dấu cách.

### 3. Lỗi thường gặp cần tránh
- Quên khởi tạo `top = 0`, `front = 0`, `back = 0`.
- In dư dấu cách ở cuối dòng (dùng biểu thức `i == 0 ? "\n" : " "` để xử lý gọn).
$hint$,
 $code$
#include <stdio.h>

typedef struct {
    int data[105];                              // Mảng lưu phần tử trong ngăn xếp
    int top;                                    // Số phần tử hiện có (đỉnh nằm tại data[top - 1])
} Stack;

typedef struct {
    int data[105];                              // Mảng lưu phần tử trong hàng đợi
    int front, back;                            // front: đầu lấy ra, back: vị trí thêm mới
} Queue;

int main(void) {
    int n;
    scanf("%d", &n);

    Stack st = {.top = 0};                      // Khởi tạo ngăn xếp rỗng
    Queue q = {.front = 0, .back = 0};          // Khởi tạo hàng đợi rỗng
    for (int i = 0; i < n; i++) {
        int x;
        scanf("%d", &x);
        st.data[st.top++] = x;                  // Push vào đỉnh ngăn xếp
        q.data[q.back++] = x;                   // Enqueue vào cuối hàng đợi
    }

    while (st.top > 0) {                        // Lấy hết từ đỉnh ngăn xếp (LIFO)
        int val = st.data[--st.top];
        printf("%d%s", val, st.top == 0 ? "\n" : " ");
    }
    while (q.front < q.back) {                  // Lấy hết từ đầu hàng đợi (FIFO)
        int val = q.data[q.front++];
        printf("%d%s", val, q.front == q.back ? "\n" : " ");
    }
    return 0;
}
$code$,
 $explain$
- `Stack` và `Queue` mỗi cấu trúc được gói gọn trong một `struct` cùng các chỉ số `top`, `front`, `back`.
- `Stack st = {.top = 0};` và `Queue q = {.front = 0, .back = 0};`: Cú pháp khởi tạo chỉ định đưa các chỉ số về `0` ngay từ đầu.
- `st.data[st.top++] = x;`: Nạp `x` vào đỉnh và tăng `top`. Khi lấy ra, `--st.top` giảm trước để đọc phần tử vào sau cùng (**LIFO**).
- `q.data[q.back++] = x;` và `q.data[q.front++]`: Thêm ở cuối `back` và lấy ở đầu `front` (**FIFO**).
- Toán tử điều kiện `?: ` bảo đảm phần tử cuối cùng của mỗi dòng in `\n` thay vì khoảng trắng dư.
$explain$,
$theory$
### Nhắc lại nhanh về Stack (LIFO) và Queue (FIFO) (Mức thực hành nâng nhẹ)
Ở mức cơ bản bạn đã tạo `struct` cho một bản ghi đơn. Trong bài nâng nhẹ này, bạn dùng `struct` để đóng gói **mảng dữ liệu kèm chỉ số quản lý**:
- **Ngăn xếp (`Stack`)**: Chỉ số `top` đếm số phần tử hiện có; thêm ở `data[top++]` và lấy ra theo thứ tự **vào sau ra trước (LIFO)**.
- **Hàng đợi (`Queue`)**: Hai chỉ số `front` và `back`; thêm ở `data[back++]` và lấy ra theo thứ tự **vào trước ra trước (FIFO)**.
$theory$),

(5, 'Chương 5. Kiểu dữ liệu tự định nghĩa', 3, 'Bài 15. Thực hành xây dựng kiểu phân số',
 'Tách phần biểu diễn phân số khỏi các hàm rút gọn và tính toán. Duy trì mẫu dương và khác 0.',
 'Rút gọn kết quả của `1/6 + 1/3` thành `1/2`. Kiểm tra dấu với `2/−4`, rồi kiểm tra chương trình xử lý đầu vào có mẫu bằng 0.', '155–161',
 'CBASE15', 'Cộng và rút gọn phân số', 'Kiểu cấu trúc', 'Medium',
 'Vận dụng thiết kế kiểu dữ liệu trừu tượng `struct Fraction` cùng bộ hàm chuẩn hóa và cộng phân số trong Bài 15. Hãy biểu diễn hai phân số $a/b$ và $c/d$ bằng `struct`, kiểm tra mẫu bằng `0`, tính tổng rồi rút gọn tối giản sao cho mẫu luôn dương (kể cả `0/1`).',
 'Một dòng gồm bốn số nguyên `a b c d` ($|a|, |b|, |c|, |d| \le 1000$) lần lượt biểu diễn hai phân số $a/b$ và $c/d$.',
 'Nếu `b == 0` hoặc `d == 0`, in `INVALID`. Ngược lại, in phân số tổng tối giản dạng `tử/mẫu` với mẫu dương (`0/1` nếu kết quả bằng 0).',
 '[["1 6 1 3","1/2"],["2 -4 0 1","-1/2"],["1 2 -1 2","0/1"],["1 0 0 1","INVALID"],["2 3 4 0","INVALID"],["1 -3 1 -6","-1/2"]]'::jsonb,
 $hint$
### 1. Phân tích đầu vào / đầu ra & kiểu dữ liệu
- Đầu vào: $a, b, c, d$ với $|a|,|b|,|c|,|d| \le 1000$. Tử số sau khi nhân chéo tối đa $2 \times 10^6$, dùng `long long` để hoàn toàn không tràn số.
- Định nghĩa kiểu `typedef struct { long long num; long long den; } Fraction;`.

### 2. Các bước giải chi tiết
1. Kiểm tra ngay tính hợp lệ: nếu `f1.den == 0 || f2.den == 0`, in `"INVALID\n"` và kết thúc!
2. Cộng hai phân số theo quy đồng:
   - `num = f1.num * f2.den + f2.num * f1.den;`
   - `den = f1.den * f2.den;`
3. Viết hàm `normalize(Fraction f)` theo đúng thứ tự:
   - Nếu `f.den < 0`: đổi dấu cả tử và mẫu (`f.num = -f.num; f.den = -f.den;`).
   - Nếu `f.num == 0`: chuẩn hóa thành `0/1` (`f.den = 1;`).
   - Ngược lại: tính `g = gcd_ll(llabs(f.num), f.den);` rồi chia cả `f.num` và `f.den` cho `g`.
4. In `printf("%lld/%lld\n", sum.num, sum.den);`.

### 3. Lỗi thường gặp cần tránh
- **Không xử lý mẫu âm trước khi tính `gcd`**: với `2/-4 + 0/1`, nếu không đưa dấu `-` lên tử sẽ in thành `1/-2` thay vì `-1/2`.
- **Quên trường hợp tổng bằng `0`** (vd `1/2 + (-1)/2`): nếu không chuẩn hóa hoặc `gcd(0, -4)` âm, có thể in ra `0/-4` hoặc chia cho `0`! Đặt riêng `if (f.num == 0) { f.den = 1; }` hoặc dùng `llabs` và đảo dấu mẫu âm trước.
- **Tối giản cả phân số `INVALID`**: cần kiểm tra mẫu khác `0` ngay khi đọc vào, không được làm phép chia với mẫu `0`.
$hint$,
 $code$
#include <stdio.h>
#include <stdlib.h>

typedef struct {
    long long num, den;
} Fraction;

static long long gcd_ll(long long a, long long b) {
    while (b != 0) { long long r = a % b; a = b; b = r; }
    return a == 0 ? 1 : a;
}

static Fraction normalize(Fraction f) {
    if (f.den < 0) { f.num = -f.num; f.den = -f.den; }
    if (f.num == 0) { f.den = 1; return f; }
    long long g = gcd_ll(llabs(f.num), f.den);
    f.num /= g;
    f.den /= g;
    return f;
}

int main(void) {
    Fraction a, b;
    scanf("%lld %lld %lld %lld", &a.num, &a.den, &b.num, &b.den);
    if (a.den == 0 || b.den == 0) {
        printf("INVALID\n");
        return 0;
    }
    Fraction sum = normalize((Fraction){a.num * b.den + b.num * a.den, a.den * b.den});
    printf("%lld/%lld\n", sum.num, sum.den);
    return 0;
}
$code$,
 $explain$
- `typedef struct { long long num, den; } Fraction;`: Biểu diễn phân số bằng hai số nguyên 64-bit, tránh tràn khi quy đồng.
- `gcd_ll(long long a, long long b)`: Thuật toán Euclid tìm ước chung lớn nhất để rút gọn phân số.
- `normalize(Fraction f)`: Chuẩn hóa phân số theo đúng 3 bước:
  1. Nếu `f.den < 0`, đổi dấu cả tử và mẫu để mẫu luôn dương (vd `2/-4` → `-2/4`).
  2. Nếu `f.num == 0`, đặt `f.den = 1` để biểu diễn duy nhất dạng `0/1`.
  3. Chia cả tử và mẫu cho `gcd_ll(llabs(f.num), f.den)` để tối giản.
- Trong `main`: Kiểm tra `a.den == 0 || b.den == 0` **ngay sau khi đọc** để báo `INVALID` và thoát sớm trước khi quy đồng; sau đó cộng theo công thức $\frac{ad + bc}{bd}$ rồi gọi `normalize`.
$explain$,
$theory$
### 1. Thiết kế kiểu dữ liệu trừu tượng `Fraction` cùng bộ phép toán đi kèm
Khi xây dựng một khái niệm mới bằng `struct` (như phân số `Fraction { long long num, den; }`), giáo trình khuyến khích đóng gói cả **dữ liệu lẫn các hàm thao tác chuẩn** (`normalize`, `add`, `sub`, `multiply`, `divide`, `printFraction`).

Từ các thử nghiệm phân số chưa rút gọn trong bài giảng (`3/4`, `2/4`, `0/2`), ta rút ra 4 bất biến cần giữ cho kiểu `Fraction`:
1. **Mẫu số luôn khác `0`**: Kiểm tra ngay khi nhập và khi chia cho phân số có tử số bằng `0` (báo `INVALID`).
2. **Chuẩn hóa dấu về tử số**: Nếu `den < 0`, đổi dấu cả `num` và `den` để mẫu luôn dương (`-3/4` thay vì `3/-4`).
3. **Biểu diễn `0` duy nhất**: Nếu `num == 0` thì đưa `den = 1` (`0/1`).
4. **Rút gọn bằng $\gcd$**: Chia cả `|num|` và `den` cho $\gcd(|\text{num}|, \text{den})$ sau mỗi phép tính để tránh mẫu số phình to gây tràn `long long`.

### 2. Chuyển biểu thức trung tố sang hậu tố (Ứng dụng Stack)
Giáo trình trình bày thuật toán kinh điển dùng **Stack lưu toán tử và dấu mở ngoặc** để biến biểu thức trung tố (ví dụ `(A + B) * C`) thành dạng hậu tố Ba Lan ngược (`A B + C *`):
- Gặp **toán hạng**: Đưa thẳng ra xâu kết quả.
- Gặp **`(`**: Đẩy vào Stack.
- Gặp **`)`**: Pop các toán tử từ Stack đưa ra kết quả cho tới khi gặp `(`, rồi bỏ `(`.
- Gặp **toán tử**: Chừng nào đỉnh Stack là toán tử có độ ưu tiên **lớn hơn hoặc bằng** toán tử hiện tại, pop nó ra kết quả; sau đó mới push toán tử hiện tại vào Stack.
- Cuối biểu thức: Pop hết các toán tử còn lại trong Stack ra kết quả. Nhờ dạng hậu tố, máy tính tính giá trị biểu thức chỉ trong một lượt duyệt trái-sang-phải không cần dấu ngoặc.
$theory$),

(5, 'Chương 5. Kiểu dữ liệu tự định nghĩa', 4, 'Ôn tập Chương 5. Tổng hợp struct và mảng bản ghi',
 'Kết hợp struct, mảng bản ghi và vòng lặp thống kê số lượng đạt chuẩn cùng giá trị trung bình.',
 'Kiểm tra danh sách có điểm vừa chạm mốc `50` (đạt), điểm `0` và điểm không đồng đều.', '135–161',
 'CREV05', 'Ôn tập Chương 5: Đếm sinh viên đạt chuẩn và tính trung bình', 'Ôn tập', 'Easy',
 'Tổng hợp `struct` và mảng bản ghi của Chương 5. Cho danh sách `n` sinh viên gồm `name` và `score` (nguyên trong `[0, 100]`). Hãy lưu vào mảng `Student`, đếm số sinh viên đạt điểm từ `50` trở lên và tính điểm trung bình của cả lớp.',
 'Dòng 1 chứa số nguyên `n` ($1 \le n \le 100$). `n` dòng tiếp theo, mỗi dòng gồm `name` (1..30 ký tự không có khoảng trắng) và `score` ($0 \le \text{score} \le 100$).',
 'In trên một dòng: số sinh viên đạt (`score >= 50`, `%d`) và điểm trung bình (`%.2f`), cách nhau bởi đúng một dấu cách.',
 '[["3\nAn 80\nBinh 45\nChi 50","2 58.33"],["2\nHoa 49\nNam 0","0 24.50"],["1\nMinh 100","1 100.00"],["4\nA 50\nB 50\nC 50\nD 50","4 50.00"],["3\nX 61\nY 72\nZ 80","3 71.00"]]'::jsonb,
 $hint$
### 1. Phân tích đầu vào / đầu ra & kiểu dữ liệu
- Đầu vào: `n` ($1 \le n \le 100$) và `n` dòng gồm `name` (chuỗi không khoảng trắng tối đa 30 ký tự) cùng `score` ($0 \le \text{score} \le 100$).
- Định nghĩa `typedef struct { char name[32]; int score; } Student;` và mảng `Student list[105];`.
- Đầu ra: số sinh viên đạt (`score >= 50`, `%d`) và điểm trung bình (`%.2f`).

### 2. Các bước giải chi tiết
1. Đọc `n`.
2. Lặp `i = 0 .. n - 1`:
   - Đọc `scanf("%31s %d", list[i].name, &list[i].score);`.
   - Nếu `list[i].score >= 50` thì tăng `passed++`.
   - Cộng dồn `total += list[i].score`.
3. Tính trung bình thực: `double avg = (double)total / n;`.
4. Chạy tay với `An 80`, `Binh 45`, `Chi 50`: `passed = 2` (`An`, `Chi`), `total = 175`, `avg = 58.33` → `2 58.33`.
5. In `printf("%d %.2f\n", passed, avg);`.

### 3. Lỗi thường gặp cần tránh
- Viết `list[i].score > 50` thay vì `>=` làm thiếu các bạn đạt vừa đúng `50` điểm.
- Chia nguyên `total / n` thay vì ép `(double)total / n`.
- Viết `&list[i].name` trong `scanf`.
$hint$,
 $code$
#include <stdio.h>

typedef struct {
    char name[32];                              // Tên sinh viên (chuỗi không khoảng trắng)
    int score;                                  // Điểm số nguyên (0..100)
} Student;

int main(void) {
    int n;
    Student list[105];                          // Mảng bản ghi lưu danh sách sinh viên
    scanf("%d", &n);

    int passed = 0;                             // Đếm số sinh viên đạt điểm >= 50
    int total = 0;                              // Tổng điểm của cả lớp
    for (int i = 0; i < n; i++) {
        scanf("%31s %d", list[i].name, &list[i].score);
        if (list[i].score >= 50) {              // Đạt chuẩn khi điểm từ 50 trở lên
            passed++;
        }
        total += list[i].score;                 // Cộng dồn để tính trung bình
    }

    double avg = (double)total / n;             // Ép sang double để giữ đúng 2 chữ số thập phân
    printf("%d %.2f\n", passed, avg);
    return 0;
}
$code$,
 $explain$
- `Student list[105];`: Mảng tĩnh các cấu trúc `Student`, giúp lưu toàn bộ danh sách có thứ tự.
- `scanf("%31s %d", list[i].name, &list[i].score);`: Đọc an toàn từng bản ghi vào phần tử thứ `i` của mảng `list`.
- `if (list[i].score >= 50) passed++;`: Kiểm tra ngưỡng đạt chuẩn (bao gồm mốc `50`).
- `double avg = (double)total / n;`: Ép kiểu `total` sang `double` để phép chia cho kết quả thực chính xác tới `%.2f`.
$explain$,
$theory$
### Tóm tắt Chương 5: Kiểu dữ liệu tự định nghĩa
- `typedef struct { ... } TenKieu;` giúp đóng gói nhiều thuộc tính khác kiểu (như chuỗi `name` và số `score`, hay tử và mẫu của `Fraction`) thành một đơn vị thống nhất.
- Kết hợp `struct` với mảng (`Student list[105]`) là nền tảng trực tiếp để quản lý danh sách hồ sơ trong thực tế và chuẩn bị cho bài ôn tập cuối khóa.
$theory$),

(6, 'Chương 6. Đọc và ghi tệp', 1, 'Bài 16. Tệp văn bản và đọc đến cuối luồng (Cơ bản)',
 'Chọn chế độ mở tệp, kiểm tra kết quả đọc, phân biệt dữ liệu văn bản và nhị phân, đóng tệp sau khi dùng.',
 'Lưu ba số ở cả hai dạng rồi đọc lại bằng cách tương ứng. Kiểm tra cả tệp rỗng và trường hợp đường dẫn đầu vào không tồn tại.', '162–172',
 'CBASE16', 'Đọc đến cuối luồng', 'Tệp văn bản', 'Easy',
 'Vận dụng kỹ thuật đọc luồng dữ liệu văn bản tới cuối tệp (`EOF`) và tránh bẫy `while (!feof(...))` ở Bài 16. Một luồng văn bản chứa các số nguyên đo đạc phân tách bởi khoảng trắng hoặc nhiều dòng trống; hãy đếm số lượng phần tử và tính tổng bằng cách kiểm tra trực tiếp giá trị trả về của `scanf`. Trên máy cá nhân, bạn có thể thử chuyển hướng từ tệp (`prog < data.txt`).',
 'Từ $0$ đến $1000$ số nguyên có giá trị tuyệt đối $\le 1000$, phân tách bởi khoảng trắng hoặc dòng trống bất kỳ, kết thúc khi chạm `EOF`.',
 'In hai số nguyên cách nhau bởi đúng một dấu cách: số lượng phần tử đếm được và tổng giá trị (`long long`).',
 '[["5\n-2 7","3 10"],["","0 0"],["\n\n","0 0"],["0","1 0"],["10\n\n-10\n3  4","4 7"]]'::jsonb,
 $hint$
### 1. Hiểu đúng về đọc đến cuối luồng (`EOF`)
- Trên hệ thống chấm bài, nội dung "tệp" được đưa vào `stdin` (giống khi bạn chạy `./program < data.txt` trên máy).
- Không có số `n` ở đầu dữ liệu! Ta phải đọc liên tục cho tới khi `scanf` báo không còn đọc được số nguyên nào nữa (`EOF`).

### 2. Các bước giải chi tiết
1. Khởi tạo `int count = 0; long long sum = 0; int x;`.
2. Dùng vòng lặp chuẩn trong C để đọc tới `EOF`:
   
   - Hàm `scanf("%d", &x)` tự động bỏ qua mọi khoảng trắng, dấu xuống dòng trống (`\n\n`), tab và trả về `1` mỗi khi đọc thành công 1 số nguyên; khi hết dữ liệu nó trả về `EOF` (`-1`).
3. Nếu đầu vào rỗng hoàn toàn (`""` hoặc chỉ toàn dòng trống), vòng lặp chạy 0 lần → tự động in `0 0`.
4. In `printf("%d %lld\n", count, sum);`.

### 3. Lỗi thường gặp cần tránh
- **Dùng `while (!feof(stdin))`**: đây là lỗi cổ điển trong C! Cờ `feof` chỉ bật **sau** lần đọc thất bại đầu tiên, làm vòng lặp chạy dư 1 lần cuối cùng (đếm sai giá trị `x` cũ thêm 1 lần nữa). Luôn kiểm tra trực tiếp giá trị trả về của `scanf(...) == 1`.
- **Cố mở tên tệp cứng như `fopen("input.txt", "r")`**: trên máy chấm không có file tên đó → chỉ dùng `stdin` (`scanf`).
$hint$,
 $code$
#include <stdio.h>

int main(void) {
    int count = 0;                      // Đếm số lượng giá trị đọc được
    long long sum = 0;                  // Cộng dồn tổng các giá trị
    int value;                          // Biến tạm lưu mỗi số vừa đọc

    while (scanf("%d", &value) == 1) {  // Đọc liên tục đến khi hết luồng (EOF trả về != 1)
        count++;                        // Chỉ tăng bộ đếm khi chắc chắn vừa đọc thành công 1 số
        sum += value;                   // Cộng giá trị đó vào tổng
    }

    printf("%d %lld\n", count, sum);    // Nếu tệp rỗng, vòng lặp chạy 0 lần và in ra "0 0"
    return 0;
}
$code$,
 $explain$
- `int count = 0; long long sum = 0;`: Hai biến tích lũy kết quả; khởi tạo `0` để tệp rỗng cũng cho đúng `0 0`.
- `while (scanf("%d", &value) == 1)`:
  - Đây là mẫu chuẩn để đọc tệp/luồng có số lượng phần tử không biết trước: `scanf("%d", ...)` tự bỏ qua mọi dấu cách, tab và dòng trống (`\n\n`).
  - Mỗi lần đọc được một số nguyên hợp lệ, `scanf` trả về `1` nên thân vòng `while` chạy.
  - Khi chạm cuối tệp (`EOF`), `scanf` trả về `EOF` (khác `1`) và vòng lặp dừng **ngay lập tức** mà không bị lặp thừa như cách dùng `!feof(stdin)`.
- `printf("%d %lld\n", count, sum);`: In tổng số lượng (`%d`) và tổng giá trị (`%lld`), cách nhau một dấu cách.
$explain$,
$theory$
### 1. Phân loại tệp và quy trình 4 bước làm việc với tệp trong C
Trong C (`<stdio.h>`), tệp (file) chia làm hai loại:
- **Tệp văn bản (Text file)**: Lưu dữ liệu dưới dạng các ký tự ASCII/UTF-8 dễ đọc, các dòng phân tách bằng ký tự xuống dòng `'\n'`.
- **Tệp nhị phân (Binary file)**: Lưu nguyên dãy byte đúng như biểu diễn trong bộ nhớ RAM; nhỏ gọn và không phải chuyển đổi qua lại sang chuỗi ký tự.

Mọi thao tác tệp đều đi qua đúng **4 bước**:
1. Khai báo con trỏ tệp `FILE *f;`.
2. Mở tệp bằng `f = fopen("duong_dan", "che_do");` và **luôn kiểm tra `if (f == NULL)`** để xử lý lỗi không mở được tệp.
3. Đọc hoặc ghi dữ liệu qua con trỏ `f`.
4. Đóng tệp bằng `fclose(f);` để xả bộ đệm và giải phóng tài nguyên hệ điều hành.

### 2. Bảng chế độ mở tệp phổ biến
| Chế độ | Văn bản / Nhị phân | Tác dụng nếu tệp đã có | Nếu tệp chưa tồn tại |
|---|---|---|---|
| `"r"` / `"rb"` | Văn bản / Nhị phân | Mở để **đọc** từ đầu | Trả `NULL` (lỗi) |
| `"w"` / `"wb"` | Văn bản / Nhị phân | **Xóa trắng** nội dung cũ rồi ghi | Tạo tệp mới |
| `"a"` / `"ab"` | Văn bản / Nhị phân | Mở để **ghi nối tiếp** vào cuối | Tạo tệp mới |
| `"r+"` / `"w+"` / `"a+"` | Văn bản (thêm `b` cho nhị phân) | Vừa đọc vừa ghi theo quy tắc như `r`/`w`/`a` | Như `r`/`w`/`a` |

### 3. Hàm đọc ghi tệp và bẫy kinh điển với `feof()`
- **Đọc/ghi tệp văn bản**: `fgetc`/`fputc` (từng ký tự), `fgets`/`fputs` (từng dòng), `fscanf(f, ...)` / `fprintf(f, ...)` (có định dạng).
- **Đọc/ghi tệp nhị phân**: `fread(ptr, size, count, f)` và `fwrite(ptr, size, count, f)` — truyền vào số lượng phần tử thực sự đọc/ghi được.
- **Điều khiển con trỏ tệp**: `rewind(f)` (đưa về đầu tệp), `ftell(f)` (trả vị trí byte hiện tại), `fseek(f, offset, origin)` với `origin` là `SEEK_SET` (đầu tệp), `SEEK_CUR` (vị trí hiện tại) hoặc `SEEK_END` (cuối tệp).
- **Bẫy `while (!feof(f))`**: Cờ `EOF` chỉ được bật **sau khi** một lệnh đọc vừa thất bại khi chạm cuối tệp. Do đó `while (!feof(f))` thường làm vòng lặp **chạy thừa 1 lần cuối** với giá trị rác của lần đọc trước! **Cách chuẩn C**: kiểm tra trực tiếp giá trị trả về của hàm đọc, ví dụ `while (fscanf(f, "%d", &x) == 1)` hoặc `while (scanf("%d", &x) == 1)`.
- **Chuyển hướng luồng chuẩn**: Khi chấm bài tự động, hệ thống gắn tệp test vào `stdin` và thu kết quả từ `stdout` (tương tự lệnh `prog < input.txt > output.txt`), nên viết `scanf`/`printf` chuẩn xác cũng chính là kỹ thuật đọc/ghi luồng tuần tự đến `EOF`.
$theory$),

(6, 'Chương 6. Đọc và ghi tệp', 2, 'Bài 17. Thực hành xử lý dữ liệu từ tệp',
 'Ghép các bước đọc hệ số, tính kết quả và ghi báo cáo. Tách phần xử lý dữ liệu để dễ kiểm tra.',
 'Đọc hệ hai phương trình bậc nhất từ tệp văn bản và ghi kết quả ra tệp khác. Thử hệ x + y = 5, x − y = 1 và đối chiếu x = 3, y = 2. Thêm một tệp thiếu hệ số.', '173–176',
 'CBASE17', 'Kiểm tra hệ phương trình từ tệp', 'Tệp và hàm', 'Medium',
 'Vận dụng kỹ thuật kiểm tra đủ số lượng trường đọc được từ `scanf` (`scanf(...) != 6`) kết hợp quy tắc định thức Cramer (có xét cả trường hợp suy biến `0x + 0y = c`) trong Bài 17 để giải hệ hai phương trình $ax + by = c$ và $dx + ey = f$ đọc từ luồng văn bản.',
 'Tối đa `6` số nguyên theo thứ tự `a b c d e f` ($|a|, |b|, |c|, |d|, |e|, |f| \le 100$). Đầu vào có thể bị thiếu hệ số.',
 'In `INVALID` nếu đọc không đủ 6 số. Nếu đủ dữ liệu, in `ONE`, `NONE` hoặc `MANY` tương ứng khi hệ có một nghiệm duy nhất, vô nghiệm hoặc vô số nghiệm.',
 '[["1 1 5\n1 -1 1","ONE"],["1 1 5\n2 2 10","MANY"],["1 1 5\n2 2 11","NONE"],["1 1 5\n1 -1","INVALID"],["0 0 1\n0 0 0","NONE"],["0 0 0\n0 0 0","MANY"]]'::jsonb,
 $hint$
### 1. Kiểm tra dữ liệu đọc từ luồng (tránh thiếu hệ số)
- Đọc cả 6 hệ số trong một câu lệnh:
  
- Giá trị trả về của `scanf` chính là **số lượng biến đọc thành công**. Nếu tệp thiếu hệ số (chỉ có 5 số như `1 1 5\n1 -1`), nó trả về `< 6` → ta bắt được ngay lỗi `INVALID`.

### 2. Phân loại nghiệm bằng định thức Cramer
Với hệ $\begin{cases} ax + by = c \\ dx + ey = f \end{cases}$:
- Tính các định thức nguyên:
  - $D = a e - b d$
  - $D_x = c e - b f$
  - $D_y = a f - c d$
- Phân nhánh:
  1. Nếu $D \ne 0$: hệ có **1 nghiệm duy nhất** → in `ONE`.
  2. Ngược lại ($D = 0$):
     - Nếu $D_x \ne 0$ hoặc $D_y \ne 0$ → hai phương trình mâu thuẫn → in `NONE`.
     - **Bẫy suy biến (`0 0 1 / 0 0 0`)**: cả $D, D_x, D_y$ đều bằng `0`, nhưng phương trình 1 là $0x + 0y = 1$ (vô lý!). Vì vậy cần kiểm tra thêm: nếu `(a == 0 && b == 0 && c != 0)` hoặc `(d == 0 && e == 0 && f != 0)` → vẫn là `NONE`!
     - Các trường hợp còn lại khi $D = D_x = D_y = 0$ → hai đường thẳng trùng nhau (hoặc $0x + 0y = 0$) → in `MANY`.

### 3. Lỗi thường gặp cần tránh
- **Không kiểm tra kết quả trả về của `scanf`**: khi thiếu số, biến còn lại giữ giá trị khởi tạo `0`, làm chương trình tưởng đủ 6 số và chấm sai thay vì in `INVALID`!
- **Quên bẫy `0x + 0y = 1` kết hợp với `0x + 0y = 0`**: khi đó $D = D_x = D_y = 0$ nhưng hệ vô nghiệm (`NONE`), không phải `MANY`.
$hint$,
 $code$
#include <stdio.h>

static const char *classify_system(
    long long a, long long b, long long c,
    long long d, long long e, long long f) {
    long long det = a * e - b * d;      // Định thức chính D
    long long det_x = c * e - b * f;    // Định thức Dx
    long long det_y = a * f - c * d;    // Định thức Dy

    if (det != 0) {                     // D khác 0: hai đường thẳng cắt nhau tại 1 điểm
        return "ONE";
    }
    if (det_x != 0 || det_y != 0 ||     // D == 0 và có mâu thuẫn hoặc phương trình dạng 0 = k != 0
        (a == 0 && b == 0 && c != 0) ||
        (d == 0 && e == 0 && f != 0)) {
        return "NONE";
    }
    return "MANY";                      // Hai phương trình tương đương nhau -> vô số nghiệm
}

int main(void) {
    long long a, b, c, d, e, f;
    if (scanf("%lld %lld %lld %lld %lld %lld", &a, &b, &c, &d, &e, &f) != 6) {
        printf("INVALID\n");            // Tệp/luồng thiếu hệ số (đọc được ít hơn 6 số)
        return 0;
    }

    printf("%s\n", classify_system(a, b, c, d, e, f));
    return 0;
}
$code$,
 $explain$
- `static const char *classify_system(...)`: Hàm tách riêng phần xử lý toán học ra khỏi `main` và trả về một chuỗi hằng (`"ONE"`, `"NONE"` hoặc `"MANY"`).
- `det`, `det_x`, `det_y`: Ba định thức Cramer kiểu `long long` tính hoàn toàn bằng phép nhân/trừ số nguyên.
- `if (det != 0) return "ONE";`: Hai đường thẳng có hệ số góc khác nhau nên giao nhau tại đúng 1 nghiệm.
- Điều kiện trả về `"NONE"`:
  - `det_x != 0 || det_y != 0`: Hai đường thẳng song song nhưng lệch nhau (`x + y = 5` và `2x + 2y = 11`).
  - `(a == 0 && b == 0 && c != 0)` hoặc `(d == 0 && e == 0 && f != 0)`: Bắt riêng trường hợp suy biến `0x + 0y = 1` kết hợp `0x + 0y = 0` vì khi đó cả ba định thức đều `0` nhưng hệ vô lý.
- Trong `main`: `if (scanf(...) != 6)` kiểm tra số lượng hệ số đọc được thực tế; nếu thiếu bất kỳ số nào (ví dụ chỉ có 5 số), in `INVALID` ngay lập tức.
$explain$,
$theory$
### 1. Kiểm soát lỗi khi đọc dữ liệu có cấu trúc từ luồng/tệp
Trong bài toán thực tế (như đọc ma trận hệ số hoặc các hệ phương trình từ tệp văn bản), tệp đầu vào có thể gặp 3 sự cố: không mở được (`fopen` trả `NULL`), thiếu dữ liệu giữa chừng, hoặc chứa ký tự sai định dạng.

Vì vậy, không bao giờ giả định `fscanf`/`scanf` lúc nào cũng đọc đủ số lượng trường mong muốn:
- Hàm `scanf("%d %d ... %d", ...)` (tương tự `fscanf`) trả về **đúng số biến đã đọc và chuyển đổi thành công** (hoặc `EOF` nếu hết luồng trước khi đọc được biến nào).
- Nếu bài toán cần đúng $6$ hệ số cho hệ hai ẩn, điều kiện `if (scanf(...) != 6)` sẽ phát hiện ngay lập tức đầu vào bị cắt cụt (ví dụ tệp chỉ có 5 số) hoặc sai ký tự chữ, giúp chương trình báo lỗi an toàn thay vì tính toán trên biến rác chưa khởi tạo.

### 2. Phương pháp định thức Cramer giải hệ 2 phương trình bậc nhất
Xét hệ phương trình:
$$\begin{cases} ax + by = c \\ dx + ey = f \end{cases}$$
Đặt các định thức:
$$D = ae - bd, \qquad D_x = ce - bf, \qquad D_y = af - cd$$
- Nếu $D \neq 0$: Hệ có nghiệm duy nhất $x = \frac{D_x}{D}$, $y = \frac{D_y}{D}$.
- Nếu $D = 0$: Chú ý **không được vội kết luận hệ vô số nghiệm** ngay khi $D_x = D_y = 0$! Ví dụ hệ $0x + 0y = 1$ và $0x + 0y = 0$ có $D = D_x = D_y = 0$ nhưng rõ ràng **vô nghiệm**. Ta phải xét riêng trường hợp đường thẳng suy biến ($a = b = 0, c \neq 0$ hoặc $d = e = 0, f \neq 0$) trước khi kết luận `INF` hay `NONE`.

### 3. Nhận diện tệp nhị phân qua chữ ký header
Giáo trình cũng giới thiệu cách dùng `fopen(..., "rb")` và `fread` để đọc vài byte đầu tiên (**magic header**) nhận diện định dạng tệp nhị phân: chẳng hạn 2 byte đầu là `'M', 'Z'` đánh dấu tệp thực thi `.exe`, hay `'B', 'M'` đánh dấu ảnh Bitmap `.bmp`.
$theory$),

(6, 'Chương 6. Đọc và ghi tệp', 3, 'Ôn tập Chương 6. Tổng hợp đọc luồng dữ liệu tới EOF',
 'Kết hợp đọc luồng văn bản tới EOF với kỹ thuật khởi tạo min/max bằng phần tử đầu tiên thực sự đọc được.',
 'Thử luồng rỗng (`""`), luồng có một số âm (`-5`) và luồng nhiều dòng trống lộn xộn.', '162–176',
 'CREV06', 'Ôn tập Chương 6: Thống kê số lượng, nhỏ nhất và lớn nhất từ luồng', 'Ôn tập', 'Easy',
 'Tổng hợp kỹ năng đọc luồng văn bản tới `EOF` của Chương 6 (không biết trước số lượng phần tử `n`). Cho một luồng các số nguyên phân tách bởi khoảng trắng hoặc dòng trống bất kỳ. Hãy in ra số lượng phần tử, giá trị nhỏ nhất và giá trị lớn nhất; nếu luồng không chứa số nào thì in `EMPTY`.',
 'Từ $0$ đến $1000$ số nguyên ($-10^6 \le x \le 10^6$), phân tách bởi khoảng trắng hoặc xuống dòng bất kỳ tới `EOF`.',
 'Nếu không đọc được số nào, in `EMPTY`. Ngược lại, in ba số nguyên cách nhau bởi đúng một dấu cách: `số_lượng nhỏ_nhất lớn_nhất`.',
 '[["5 -2\n\n7 0","4 -2 7"],["","EMPTY"],["\n  \n","EMPTY"],["-9","1 -9 -9"],["10 10 10","3 10 10"]]'::jsonb,
 $hint$
### 1. Phân tích đầu vào / đầu ra & kiểu dữ liệu
- Đầu vào: một luồng gồm `0` đến `1000` số nguyên ($-10^6 \le x \le 10^6$), không cho trước số `n`, có thể chứa dòng trống hoặc rỗng hoàn toàn.
- Đầu ra: `EMPTY` nếu không đọc được số nào; ngược lại in `số_lượng nhỏ_nhất lớn_nhất`.

### 2. Các bước giải chi tiết
1. Khởi tạo `int x, count = 0, min_val = 0, max_val = 0;`.
2. Dùng vòng lặp chuẩn C đọc tới `EOF`: `while (scanf("%d", &x) == 1)`.
3. Bên trong vòng lặp:
   - Nếu `count == 0` (số đầu tiên thực sự đọc được): gán `min_val = x; max_val = x;`.
   - Ngược lại: cập nhật `if (x < min_val) min_val = x;` và `if (x > max_val) max_val = x;`.
   - Tăng `count++;`.
4. Sau vòng lặp:
   - Nếu `count == 0` → in `EMPTY\n`.
   - Ngược lại → in `printf("%d %d %d\n", count, min_val, max_val);`.

### 3. Lỗi thường gặp cần tránh
- **Khởi tạo `min_val = 0; max_val = 0;` mà quên kiểm tra `count == 0`:** khi luồng chỉ có `-9`, kết quả sẽ sai thành `1 -9 0`!
- **Dùng `while (!feof(stdin))`:** làm vòng lặp chạy dư thêm 1 lần cuối cùng với giá trị cũ của `x`.
$hint$,
 $code$
#include <stdio.h>

int main(void) {
    int x;                                      // Biến tạm lưu mỗi số vừa đọc được
    int count = 0;                              // Đếm số lượng phần tử đọc thành công
    int min_val = 0;                            // Giá trị nhỏ nhất
    int max_val = 0;                            // Giá trị lớn nhất

    while (scanf("%d", &x) == 1) {              // Đọc liên tục đến EOF (khi hết số trả về != 1)
        if (count == 0) {                       // Phần tử đầu tiên làm mốc khởi tạo min và max
            min_val = x;
            max_val = x;
        } else {
            if (x < min_val) min_val = x;       // Cập nhật nhỏ nhất nếu gặp số nhỏ hơn
            if (x > max_val) max_val = x;       // Cập nhật lớn nhất nếu gặp số lớn hơn
        }
        count++;                                // Tăng số lượng sau khi đã cập nhật min/max
    }

    if (count == 0) {                           // Luồng rỗng hoặc chỉ toàn khoảng trắng
        printf("EMPTY\n");
    } else {
        printf("%d %d %d\n", count, min_val, max_val);
    }
    return 0;
}
$code$,
 $explain$
- `while (scanf("%d", &x) == 1)`: Tự động bỏ qua mọi khoảng trắng, dòng trống và dừng ngay khi gặp `EOF`.
- `if (count == 0)`: Bảo đảm cả `min_val` và `max_val` được gán bằng số đầu tiên thực sự có mặt (tránh sai khi toàn số âm như `-9`).
- `if (count == 0) printf("EMPTY\n");`: Xử lý riêng tệp rỗng trước khi in thống kê.
$explain$,
$theory$
### Tóm tắt Chương 6: Đọc và ghi tệp
- Luôn kiểm tra giá trị trả về của `scanf` / `fscanf` thay vì dùng `feof()`:
  - Biết trước số trường trên một bản ghi (như 6 hệ số): kiểm tra `scanf(...) != 6`.
  - Không biết trước số phần tử: lặp `while (scanf("%d", &x) == 1)` tới `EOF`.
- Khi làm việc với tệp có thể rỗng, phải xử lý riêng trạng thái `count == 0` trước khi dùng kết quả tính toán.
$theory$),

(7, 'Chương 7. Chủ đề mở rộng và ôn tập', 1, 'Bài 18. Cây, hàm băm và tìm kiếm cơ bản (Cơ bản)',
 'Mô tả đường tìm kiếm trên cây nhị phân tìm kiếm, nhận biết va chạm băm và giải thích cách nhiều khung hình tạo chuyển động.',
 'Chèn 5, 2, 8 vào cây và vẽ đường tìm đến 8. Với hàm băm lấy dư cho 5, giải thích vì sao 2 và 7 cùng ô. Phác ba khung hình của một điểm đang di chuyển.', '177–197',
 'CBASE18', 'Đếm va chạm trong bảng băm', 'Hàm băm', 'Easy',
 'Vận dụng nguyên lý **Bảng băm (Hash Table)** và khái niệm **đụng độ (collision)** trong Bài 18. Với bảng băm kích thước `m` ô và hàm băm $h(x) = x \bmod m$, hãy lần lượt chèn `n` khóa vào bảng và đếm số lần xảy ra va chạm (mỗi lần chèn vào ô đã có ít nhất một khóa được tính là `1` va chạm).',
 'Dòng đầu gồm hai số nguyên `n` và `m` ($0 \le n \le 100$, $1 \le m \le 100$). Các dòng tiếp theo gồm `n` khóa nguyên không âm ($0 \le x \le 10\,000$, các khóa có thể lặp lại).',
 'In một số nguyên duy nhất là tổng số lần va chạm.',
 '[["4 5\n2 7 12 3","2"],["0 5","0"],["3 1\n1 2 3","2"],["4 4\n0 1 2 3","0"],["4 3\n2 2 4 7","2"]]'::jsonb,
 $hint$
### 1. Phân tích định nghĩa va chạm (Collision)
- Bảng băm có `m` ô được đánh số từ `0` đến `m - 1` ($1 \le m \le 100$).
- Hàm băm: `bucket = x % m` (với mọi $x \ge 0$).
- Khi chèn từng khóa:
  - Nếu ô `bucket` **chưa có khóa nào** → đánh dấu ô này đã có khóa (`occupied[bucket] = 1`), **không** tính va chạm.
  - Nếu ô `bucket` **đã có ít nhất 1 khóa trước đó** → tăng `collisions++` (kể cả trường hợp khóa mới trùng giá trị với khóa cũ, như test `2 2 4 7` mod 3 → 2, 2(va chạm), 1, 1(va chạm) → `2`).

### 2. Các bước giải chi tiết
1. Khai báo mảng đánh dấu `int occupied[105] = {0};` và `int collisions = 0;`.
2. Đọc `n` và `m`.
3. Lặp `n` lần:
   - Đọc khóa `x`, tính `int bucket = x % m;`.
   - Nếu `occupied[bucket] != 0` thì `collisions++`, ngược lại đặt `occupied[bucket] = 1`.
4. In `printf("%d\n", collisions);`.

### 3. Lỗi thường gặp cần tránh
- **Loại bỏ khóa trùng trước khi băm** hoặc **chỉ đếm 1 lần mỗi ô** (ví dụ `2 7 12` vào ô `2`: `7` gây 1 va chạm, `12` gây 1 va chạm nữa → tổng cộng `2`, không phải `1`!).
- Quên khởi tạo `occupied` về `0` (khai báo cục bộ `int occupied[105];` không có `= {0}` sẽ chứa giá trị rác).
$hint$,
 $code$
#include <stdio.h>

int main(void) {
    int n;                              // Số khóa sẽ chèn vào bảng băm
    int m;                              // Số ô (bucket) của bảng băm (1 <= m <= 100)
    scanf("%d %d", &n, &m);             // Đọc n và m

    int occupied[105] = {0};            // Đánh dấu từng ô 0..m-1 đã có khóa nào hay chưa (0 = trống)
    int collisions = 0;                 // Đếm tổng số lần va chạm xảy ra

    for (int i = 0; i < n; i++) {
        int key;
        scanf("%d", &key);
        int bucket = key % m;           // Tính chỉ số ô bằng hàm băm h(x) = x mod m
        if (occupied[bucket]) {         // Ô đã có ít nhất 1 khóa trước đó -> tính 1 lần va chạm
            collisions++;
        } else {
            occupied[bucket] = 1;       // Khóa đầu tiên rơi vào ô -> đánh dấu ô đã có dữ liệu
        }
    }

    printf("%d\n", collisions);
    return 0;
}
$code$,
 $explain$
- `int occupied[105] = {0};`: Khai báo mảng 105 phần tử và khởi tạo toàn bộ về `0` (`0` = ô còn trống, `1` = ô đã có khóa). Viết `= {0}` rất quan trọng để tránh giá trị rác ngẫu nhiên làm sai phép kiểm tra `if (occupied[bucket])`.
- `for (int i = 0; i < n; i++)`: Nếu `n == 0` (ví dụ test `0 5`), vòng lặp không chạy lượt nào và in `0`.
- `int bucket = key % m;`: Ánh xạ khóa `key` (tới `10 000`) về chỉ số hợp lệ `0 .. m - 1`.
- `if (occupied[bucket]) { collisions++; } else { occupied[bucket] = 1; }`:
  - Khóa đầu tiên vào ô đó chỉ đánh dấu ô đã dùng (`else`).
  - Mọi khóa tiếp theo rơi vào cùng ô đó đều kích hoạt nhánh `if` và cộng thêm `1` vào `collisions`.
- `printf("%d\n", collisions);`: In tổng số lần va chạm.
$explain$,
$theory$
### 1. Cây và Cây nhị phân tìm kiếm (Binary Search Tree — BST)
Khác với mảng, ngăn xếp hay hàng đợi vốn là các cấu trúc **tuyến tính**, **cây (Tree)** là cấu trúc phi tuyến biểu diễn quan hệ phân cấp gồm một **nút gốc (root)** và các cây con rời nhau.
- **Cây nhị phân**: Mỗi nút có tối đa **2 con** — con trái (`left`) và con phải (`right`).
- **Tính chất bất biến của Cây nhị phân tìm kiếm (BST)**: Với mọi nút `u` trên cây:
  - Mọi khóa ở cây con **trái** đều **nhỏ hơn** khóa của `u` (`left->key < u->key`).
  - Mọi khóa ở cây con **phải** đều **lớn hơn** khóa của `u` (`right->key > u->key`).
  - Bốn thao tác chuẩn trên BST (thường viết bằng đệ quy): khởi tạo rỗng (`init`), chèn nút giữ nguyên thứ tự (`append`/`insert`), tìm kiếm theo nhánh trái/phải (`search`), và giải phóng toàn bộ cây theo thứ tự sau (`dispose`).

### 2. Bảng băm (Hash Table) và hiện tượng đụng độ
**Bảng băm** cho phép ánh xạ một khóa $x$ bất kỳ về một chỉ số ô nhớ $i = h(x) \in [0, M-1]$ trong mảng kích thước $M$ thông qua **hàm băm (Hash function)** $h(x)$ (phổ biến nhất là phép chia lấy dư $h(x) = x \bmod M$, cần chú ý xử lý khóa âm trong C vì `-3 % 5 == -3`: dùng `((x % M) + M) % M`).
- **Đụng độ (Collision)**: Xảy ra khi hai khóa khác nhau $x_1 \neq x_2$ có cùng chỉ số băm $h(x_1) = h(x_2)$. Đây là điều tất yếu khi miền khóa lớn hơn kích thước bảng $M$.
- **4 tiêu chí của một hàm băm tốt**: (1) Tính toán nhanh; (2) Phân bố các khóa đều trên toàn bảng $[0, M-1]$ để giảm tối đa đụng độ; (3) Không phụ thuộc đặc biệt vào quy luật lặp của dữ liệu đầu vào; (4) Tận dụng toàn bộ các bit thông tin của khóa (thường chọn $M$ là số nguyên tố không gần lũy thừa của 2).

### 3. Giới thiệu tư duy đồ họa và nguyên lý hoạt hình rời rạc
Trong phần mở rộng về đồ họa (`graphics.h` ở giáo trình 2013), hệ tọa độ màn hình đặt **gốc `(0, 0)` ở góc trên bên trái**, trục $x$ hướng sang phải và trục $y$ **hướng xuống dưới**. Để tạo chuyển động (như kim đồng hồ hay con lắc), chương trình lặp theo từng bước thời gian rời rạc: *vẽ đối tượng ở vị trí cũ $\rightarrow$ giữ/xóa vùng nền cũ $\rightarrow$ cập nhật tọa độ mới $\rightarrow$ vẽ lại ở vị trí mới*.
$theory$),

(7, 'Chương 7. Chủ đề mở rộng và ôn tập', 2, 'Bài 19. Thực hành tìm kiếm trên cây nhị phân',
 'Cài đặt thao tác thêm, tìm trên cây. Biểu diễn chuyển động bằng trạng thái thay đổi theo từng bước.',
 'Tìm một khóa có mặt và một khóa vắng mặt. Ở phần đồ họa tự chọn, vẽ từng vị trí của kim phút ở phút 0, 15 và 30, đối chiếu các hướng trên mặt đồng hồ.', '198',
 'CBASE19', 'Đường tìm trên cây nhị phân', 'Cây tìm kiếm', 'Medium',
 'Vận dụng cấu trúc nút `Node` (dùng mảng nút tĩnh `Node pool[105]` hoặc `malloc`) để dựng **Cây nhị phân tìm kiếm (BST)** theo đúng quy tắc trái nhỏ hơn, phải lớn hơn trong Bài 19, sau đó truy vết dãy các khóa được ghé qua trên đường tìm giá trị `x`.',
 'Dòng đầu gồm `n` và khóa cần tìm `x` ($1 \le n \le 100$). Dòng thứ hai gồm `n` khóa nguyên phân biệt theo đúng thứ tự chèn vào cây. Các khóa và `x` có giá trị tuyệt đối $\le 1000$.',
 'Dòng đầu in lần lượt các khóa trên đường tìm từ gốc (cách nhau bởi đúng một dấu cách); dòng thứ hai in `FOUND` nếu tìm thấy `x` hoặc `MISSING` nếu không thấy.',
 '[["3 8\n5 2 8","5 8\nFOUND"],["1 5\n5","5\nFOUND"],["3 7\n5 2 8","5 8\nMISSING"],["5 3\n5 2 8 4 3","5 2 4 3\nFOUND"],["3 -5\n0 -2 -4","0 -2 -4\nMISSING"]]'::jsonb,
 $hint$
### 1. Biểu diễn nút BST gọn nhẹ
- Vì `n <= 100`, ta khai báo mảng nút tĩnh `typedef struct { int key, left, right; } Node; static Node pool[105];` và dùng `-1` làm rỗng (thay cho `NULL`), hoặc dùng `malloc`/`free` đều hợp lệ.
- Mỗi nút mới đọc vào đặt tại `pool[i]` với `left = -1; right = -1;`.

### 2. Các bước giải chi tiết
1. Đọc `n` và `target`, khởi tạo `root = -1`.
2. Lặp `i = 0 .. n - 1`: đọc `pool[i].key`, đặt `left = right = -1`, rồi gọi `root = bst_insert(root, i)`:
   - Nếu `root == -1`, trả về `i`.
   - Nếu `pool[i].key < pool[root].key`, chèn vào nhánh trái `pool[root].left`; ngược lại chèn vào nhánh phải `pool[root].right`.
3. Tìm kiếm từ `cur = root`, `found = 0`, `first = 1`:
   - Trong khi `cur != -1`: in `pool[cur].key`; nếu bằng `target` thì đặt `found = 1;` và `break;`; ngược lại rẽ trái nếu `target < pool[cur].key` hoặc rẽ phải.
4. Xuống dòng và in `FOUND` (nếu `found == 1`) hoặc `MISSING`.

### 3. Lỗi thường gặp cần tránh
- Quên gán `left = right = -1` khi tạo nút mới khiến vòng tìm kiếm đi vào chỉ số rác.
- Không dừng `break` ngay khi `pool[cur].key == target` làm in thừa khóa phía dưới.
$hint$,
 $code$
#include <stdio.h>

typedef struct {
    int key, left, right;
} Node;

static Node pool[105];

static int bst_insert(int root, int idx) {
    if (root == -1) return idx;
    if (pool[idx].key < pool[root].key) pool[root].left = bst_insert(pool[root].left, idx);
    else if (pool[idx].key > pool[root].key) pool[root].right = bst_insert(pool[root].right, idx);
    return root;
}

int main(void) {
    int n, target, root = -1;
    scanf("%d %d", &n, &target);
    for (int i = 0; i < n; i++) {
        scanf("%d", &pool[i].key);
        pool[i].left = pool[i].right = -1;
        root = bst_insert(root, i);
    }

    int cur = root, found = 0, first = 1;
    while (cur != -1) {
        printf("%s%d", first ? "" : " ", pool[cur].key);
        first = 0;
        if (pool[cur].key == target) { found = 1; break; }
        cur = (target < pool[cur].key) ? pool[cur].left : pool[cur].right;
    }
    printf("\n%s\n", found ? "FOUND" : "MISSING");
    return 0;
}
$code$,
 $explain$
- `typedef struct { int key, left, right; } Node;` và `static Node pool[105];`: Dùng mảng nút tĩnh và chỉ số `-1` (rỗng) giúp cài BST gọn dưới 30 dòng mà không lo rò rỉ bộ nhớ.
- `bst_insert(int root, int idx)`: Đệ quy chèn chỉ số nút `idx` vào đúng nhánh trái (`<`) hoặc nhánh phải (`>`) theo bất biến BST.
- Vòng `while (cur != -1)`: Đi từ gốc `root`, in từng khóa ghé qua (dùng biến `first` để tránh dấu cách dư) và dừng ngay khi gặp `target`.
- Cuối cùng in `FOUND` hoặc `MISSING` dựa theo cờ `found`.
$explain$,
$theory$
### 1. Biểu diễn nút BST bằng chỉ số tĩnh hoặc con trỏ động
Mỗi nút trong cây nhị phân tìm kiếm lưu khóa `key` cùng hai liên kết `left` (nhánh nhỏ hơn) và `right` (nhánh lớn hơn). Khi biết trước số nút tối đa `n <= 100`, ta có thể dùng mảng tĩnh `Node pool[105]` với chỉ số `-1` đại diện cho rỗng — vừa gọn nhẹ, vừa tránh được lỗi quên `free`.

### 2. So sánh tìm kiếm tuần tự với tìm kiếm trên BST
- Với tìm kiếm tuần tự trên mảng chưa sắp xếp gồm $N$ phần tử, trường hợp xấu nhất phải so sánh tới $N$ lần.
- Trên BST, mỗi phép so sánh tại nút hiện tại loại bỏ ngay một nửa nhánh không phù hợp: gặp `target == key` thì dừng ngay; `target < key` đi trái; `target > key` đi phải.
- Độ dài đường đi tìm kiếm chỉ bằng chiều cao cây (trung bình $\approx \log_2 N$ bước nếu dữ liệu phân bố tốt).
$theory$),

(7, 'Chương 7. Chủ đề mở rộng và ôn tập', 3, 'Bài 20. Ôn tập Chương 7 & Cuối khóa',
 'Kết hợp kiểu dữ liệu, hàm, vòng lặp và tệp để giải một yêu cầu mới. Giải thích cách chọn dữ liệu kiểm tra.',
 'Đọc danh sách mã và điểm từ tệp, in tất cả mã có điểm cao nhất. Nộp chương trình cùng ba ca tự kiểm tra gồm danh sách rỗng, một bản ghi và nhiều bản ghi đồng điểm cao nhất.', '199–200',
 'CBASE20', 'Báo cáo điểm cao nhất', 'Ôn tập', 'Easy',
 'Vận dụng tổng hợp `struct`, mảng, hàm, nhập xâu an toàn (`%15s`) và duyệt nhiều lượt bảo toàn thứ tự từ Bài 20 để xử lý một danh sách điểm hoàn chỉnh đọc từ luồng văn bản và lọc ra tất cả sinh viên đồng hạng cao nhất.',
 'Dòng đầu là số bản ghi `n` ($0 \le n \le 100$). Tiếp theo là `n` dòng, mỗi dòng gồm một mã duy nhất (`1–12` chữ cái hoặc chữ số ASCII) và một điểm nguyên trong `[0, 100]`.',
 'Nếu `n = 0`, in `EMPTY`. Ngược lại, in lần lượt từng mã đạt điểm cao nhất (mỗi mã trên một dòng) theo đúng thứ tự xuất hiện ban đầu.',
 '[["3\nA01 9\nB02 7\nC03 9","A01\nC03"],["0","EMPTY"],["1\nX7 0","X7"],["3\nZ 5\nA 100\nB 60","A"],["3\nB 0\nZ 0\nA 0","B\nZ\nA"]]'::jsonb,
 $hint$
### 1. Phân tích đầu vào / đầu ra & kiểu dữ liệu
- Đầu vào: `n` ($0 \le n \le 100$) và `n` dòng gồm mã sinh viên (`1..12` ký tự không khoảng trắng) cùng điểm nguyên (`0..100`).
- Cần xử lý riêng `n == 0` (in `EMPTY`), trường hợp tất cả đạt `0` điểm, và trường hợp nhiều người đồng điểm cao nhất (phải giữ nguyên thứ tự ban đầu).

### 2. Các bước giải chi tiết
1. Đọc `n`: nếu `n <= 0`, in `EMPTY\n` và thoát ngay.
2. Khai báo `typedef struct { char id[16]; int score; } StudentRecord;` và mảng `StudentRecord list[105];`.
3. Đọc `n` bản ghi bằng `scanf("%15s %d", list[i].id, &list[i].score);`.
4. **Lượt 1 (tìm điểm cao nhất):** gọi hàm `find_max_score(list, n)` khởi tạo `best = list[0].score` rồi duyệt `1 .. n - 1`.
5. **Lượt 2 (in kết quả):** duyệt `0 .. n - 1`, hễ `list[i].score == max_score` thì in `list[i].id`.

### 3. Lỗi thường gặp cần tránh
- **Sắp xếp lại danh sách trước khi in:** làm thay đổi thứ tự xuất hiện gốc (`B, Z, A` bị đảo sai thành `A, B, Z`). Luôn giữ nguyên mảng gốc và duyệt 2 lượt!
- **Quên kiểm tra `n == 0`** trước khi đọc `list[0].score`.
- Dùng `scanf("%s", &list[i].id)` thừa dấu `&` hoặc thiếu giới hạn `%15s`.
$hint$,
 $code$
#include <stdio.h>

typedef struct {
    char id[16];
    int score;
} StudentRecord;

static int find_max_score(const StudentRecord list[], int n) {
    int best = list[0].score;
    for (int i = 1; i < n; i++) {
        if (list[i].score > best) best = list[i].score;
    }
    return best;
}

int main(void) {
    int n;
    scanf("%d", &n);
    if (n <= 0) {
        printf("EMPTY\n");
        return 0;
    }

    StudentRecord list[105];
    for (int i = 0; i < n; i++) {
        scanf("%15s %d", list[i].id, &list[i].score);
    }

    int max_score = find_max_score(list, n);
    for (int i = 0; i < n; i++) {
        if (list[i].score == max_score) printf("%s\n", list[i].id);
    }
    return 0;
}
$code$,
 $explain$
- `typedef struct { char id[16]; int score; } StudentRecord;`: Gói mã sinh viên (tối đa 12 ký tự + `'\0'`) và điểm nguyên vào một bản ghi.
- `find_max_score(const StudentRecord list[], int n)`: Tách riêng hàm tìm điểm lớn nhất; khởi tạo bằng `list[0].score` để đúng ngay cả khi tất cả đều `0` điểm.
- `if (n <= 0)`: Bắt trường hợp danh sách rỗng (`EMPTY`) trước khi truy cập `list[0]`.
- `scanf("%15s %d", list[i].id, &list[i].score);`: `%15s` bảo vệ mảng `id[16]` khỏi tràn bộ đệm.
- Hai lượt duyệt độc lập (tìm `max_score` rồi mới in tất cả người bằng `max_score`) giúp in đủ người đồng hạng mà vẫn giữ nguyên thứ tự nhập ban đầu.
$explain$,
$theory$
### 1. Bản đồ tổng hợp kiến thức Kỹ thuật lập trình C (7 Chương)
Sau 19 bài học, toàn bộ kiến thức nền tảng của khóa học gắn kết thành một bức tranh thống nhất:

| Chương | Trụ cột kiến thức | Đóng góp vào một chương trình hoàn chỉnh |
|---|---|---|
| **Chương 1 (Bài 1–3)** | Thuật toán, lưu đồ, kiểu cơ bản, `scanf`/`printf` | Biết phân tích $A \Rightarrow B$ trước khi gõ mã; chọn đúng kiểu (`int`/`long long`/`double`) |
| **Chương 2 (Bài 4–7)** | `if`/`else`, `switch`, `for`, `while`, `do..while`, `break`/`continue` | Điều khiển chính xác mọi nhánh logic và điều kiện dừng vòng lặp |
| **Chương 3 (Bài 8–11)** | Mảng 1D/2D, con trỏ, cấp phát động, xâu ký tự `'\0'` | Quản lý dãy dữ liệu và văn bản an toàn, không tràn biên mảng |
| **Chương 4 (Bài 12–13)** | Thiết kế hàm, tham trị vs. con trỏ, đệ quy | Chia nhỏ bài toán lớn thành các hàm gọn, sạch, dễ kiểm thử |
| **Chương 5 (Bài 14–15)** | `struct`, `typedef`, Ngăn xếp (LIFO), Hàng đợi (FIFO) | Đóng gói dữ liệu nhiều thuộc tính và chọn cấu trúc lưu trữ phù hợp |
| **Chương 6 (Bài 16–17)** | Tệp văn bản/nhị phân, `fopen`/`fscanf`/`EOF` | Đọc luồng dữ liệu lớn tới `EOF` và kiểm tra lỗi đầu vào chặt chẽ |
| **Chương 7 (Bài 18–19)** | BST, bảng băm, mô phỏng rời rạc | Tổ chức dữ liệu phi tuyến giúp tìm kiếm và tra cứu hiệu quả |

### 2. Năm nguyên tắc thực hành khi giải một bài toán lập trình hoàn chỉnh
1. **Đọc kỹ ràng buộc dữ liệu vào/ra trước khi viết mã**: Xác định kích thước tối đa $N$ để chọn kích thước mảng hoặc kiểu `long long` chống tràn số; kiểm tra định dạng dòng ra (dấu cách, xuống dòng, số chữ số thập phân).
2. **Phác thảo thuật toán & ca biên trên giấy**: Xét trước các trường hợp $n = 1$, tất cả giá trị bằng nhau, số âm, chia cho `0`, dữ liệu vừa chạm giới hạn trên.
3. **Chọn cấu trúc dữ liệu vừa đủ**: Đừng lạm dụng cấu trúc phức tạp khi một mảng `struct` và vòng lặp hai lượt đã giải quyết sạch sẽ, rõ ràng hơn.
4. **Biên dịch với cờ cảnh báo nghiêm ngặt (`-Wall -Wextra`)**: Đọc mọi cảnh báo của trình biên dịch như một lỗi tiềm tàng (biến chưa khởi tạo, lệch kiểu `printf`, thiếu `return`).
5. **Chủ động giải phóng tài nguyên và giữ ổn định thứ tự dữ liệu**: Nếu cấp phát bằng `malloc`, luôn nhớ gọi `free`; nếu đề bài yêu cầu giữ nguyên thứ tự đầu vào khi lọc hoặc tìm đồng hạng, ưu tiên duyệt trực tiếp hoặc giữ ổn định chỉ số.
$theory$);

DO $import$
DECLARE
    course courses%ROWTYPE;
    course_slug CONSTANT text := 'ky-thuat-lap-trinh-co-ban-voi-c';
    author_email CONSTANT text := 'author@bkcode.vn';
    author_id uuid;
    chapter_id_for_lesson uuid;
    exercise course_practice%ROWTYPE;
    lesson lessons%ROWTYPE;
    problem_id_to_link uuid;
    lesson_markdown text;
    problem_statement text;
    problem_editorial text;
    course_description CONSTANT text := 'Khóa học dành cho người mới bắt đầu, dựa trên Bài giảng Kỹ thuật lập trình (2013). Gồm 7 chương, 32 bài học từ lý thuyết kèm bài tập rất dễ, thực hành nâng nhẹ đến bài ôn tập tổng hợp cuối mỗi chương.';
BEGIN
    PERFORM pg_advisory_xact_lock(hashtextextended(course_slug, 0));
    SELECT id INTO author_id FROM users
    WHERE email = author_email AND role IN ('Author', 'Admin') FOR SHARE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Cần tài khoản % có quyền Author hoặc Admin để nhập khóa học.', author_email;
    END IF;
    SELECT * INTO course FROM courses WHERE slug = course_slug FOR UPDATE;
    IF NOT FOUND THEN
        INSERT INTO courses (id, owner_id, slug, title, description, level, status,
                             order_index, sequential_lock, created_at)
        VALUES (gen_random_uuid(), author_id, course_slug, 'Kỹ thuật lập trình cơ bản với C',
                course_description,
                'Beginner', 'Published', (SELECT coalesce(max(order_index), 0) + 1 FROM courses), false, now())
        RETURNING * INTO course;
    ELSE
        UPDATE courses
        SET owner_id = author_id,
            description = course_description,
            updated_at = now()
        WHERE id = course.id;
    END IF;

    FOR exercise IN SELECT * FROM course_practice ORDER BY chapter_index, lesson_index LOOP
        lesson_markdown := concat_ws(
            E'\n\n',
            '## Mục tiêu',
            exercise.objective,
            '## Nội dung lý thuyết',
            trim(both E'\r\n' from exercise.theory),
            '## Thực hành và tự kiểm tra',
            exercise.activity,
            '> Bấm **Mở trình soạn code** bên dưới để làm bài tập thực hành gắn với bài học này. Trang bài tập có sẵn **hướng dẫn chi tiết từng bước** và khung **code mẫu C17 kèm giải thích từng dòng** có thể đóng/mở để đối chiếu.',
            '## Đọc thêm',
            format('*Bài giảng Kỹ thuật lập trình*, Hà Đại Dương và Nguyễn Mậu Uyên (2013), trang %s.', exercise.pages)
        );

        problem_statement := concat_ws(
            E'\n\n',
            '## Đề bài',
            trim(both E'\r\n' from exercise.task),
            '## Dữ liệu vào',
            trim(both E'\r\n' from exercise.input_format),
            '## Dữ liệu ra',
            trim(both E'\r\n' from exercise.output_format),
            '---',
            '## Hướng dẫn chi tiết từng bước',
            trim(both E'\r\n' from exercise.hints),
            '## Code mẫu C17 tham khảo',
            format(E'```c\n%s\n```', trim(both E'\r\n' from exercise.sample_code)),
            '### Giải thích chi tiết từng dòng code',
            trim(both E'\r\n' from exercise.code_explanation)
        );

        problem_editorial := concat_ws(
            E'\n\n',
            '## Hướng dẫn chi tiết từng bước',
            trim(both E'\r\n' from exercise.hints),
            '## Code mẫu C17 tham khảo',
            format(E'```c\n%s\n```', trim(both E'\r\n' from exercise.sample_code)),
            '### Giải thích chi tiết từng dòng code',
            trim(both E'\r\n' from exercise.code_explanation)
        );

        SELECT ch.id INTO chapter_id_for_lesson
        FROM chapters ch
        WHERE ch.course_id = course.id AND ch.title = exercise.chapter_title;
        IF chapter_id_for_lesson IS NULL THEN
            INSERT INTO chapters (id, course_id, title, order_index, created_at)
            VALUES (gen_random_uuid(), course.id, exercise.chapter_title, exercise.chapter_index, now())
            RETURNING id INTO chapter_id_for_lesson;
        END IF;

        SELECT p.id INTO problem_id_to_link FROM problems p WHERE p.code = exercise.code;
        IF problem_id_to_link IS NOT NULL THEN
            -- A previously imported lesson may have been renamed or moved by its author.
            IF NOT EXISTS (SELECT 1 FROM lessons l JOIN chapters ch ON ch.id = l.chapter_id
                           WHERE ch.course_id = course.id AND l.problem_id = problem_id_to_link) THEN
                RAISE EXCEPTION 'Problem code % already exists on a different link', exercise.code;
            END IF;
            UPDATE problems
            SET owner_id = author_id,
                title = exercise.title,
                difficulty = exercise.difficulty,
                statement_markdown = problem_statement,
                editorial_markdown = problem_editorial,
                tags = ARRAY['C17', exercise.topic],
                updated_at = now()
            WHERE id = problem_id_to_link;

            UPDATE test_cases tc
            SET input = tests.item->>0,
                expected_output = tests.item->>1,
                is_sample = (tests.position = 1)
            FROM (
                SELECT item, position::integer AS position
                FROM jsonb_array_elements(exercise.cases) WITH ORDINALITY AS t(item, position)
            ) AS tests
            WHERE tc.problem_id = problem_id_to_link
              AND tc.order_index = tests.position;

            INSERT INTO test_cases (id, problem_id, input, expected_output, is_sample, order_index, created_at)
            SELECT gen_random_uuid(), problem_id_to_link, item->>0, item->>1, position = 1, position::integer, now()
            FROM jsonb_array_elements(exercise.cases) WITH ORDINALITY AS tests(item, position)
            WHERE NOT EXISTS (
                SELECT 1 FROM test_cases tc
                WHERE tc.problem_id = problem_id_to_link
                  AND tc.order_index = tests.position::integer
            );

            DELETE FROM test_cases
            WHERE problem_id = problem_id_to_link
              AND order_index > jsonb_array_length(exercise.cases);

            UPDATE lessons l
            SET chapter_id = chapter_id_for_lesson,
                title = exercise.lesson_title,
                order_index = exercise.lesson_index,
                content_markdown = lesson_markdown,
                updated_at = now()
            FROM chapters ch
            WHERE l.chapter_id = ch.id
              AND ch.course_id = course.id
              AND l.problem_id = problem_id_to_link;
            CONTINUE;
        END IF;

        SELECT * INTO lesson FROM lessons WHERE id = (
            SELECT l.id FROM lessons l WHERE l.chapter_id = chapter_id_for_lesson
            AND l.title = exercise.lesson_title
        ) FOR UPDATE;
        IF NOT FOUND THEN
            INSERT INTO lessons (id, chapter_id, title, order_index, content_markdown, created_at)
            VALUES (gen_random_uuid(), chapter_id_for_lesson, exercise.lesson_title, exercise.lesson_index,
                    lesson_markdown, now())
            RETURNING * INTO lesson;
        END IF;
        IF lesson.problem_id IS NOT NULL THEN
            RAISE EXCEPTION 'Lesson % already has a linked problem', lesson.title;
        END IF;

        INSERT INTO problems (id, owner_id, code, title, statement_markdown, editorial_markdown, difficulty,
                              time_limit_ms, memory_limit_kb, tags, is_public, created_at)
        VALUES (gen_random_uuid(), author_id, exercise.code, exercise.title,
                problem_statement, problem_editorial,
                exercise.difficulty, 1000, 262144, ARRAY['C17', exercise.topic], true, now())
        RETURNING id INTO problem_id_to_link;

        INSERT INTO test_cases (id, problem_id, input, expected_output, is_sample, order_index, created_at)
        SELECT gen_random_uuid(), problem_id_to_link, item->>0, item->>1, position = 1, position, now()
        FROM jsonb_array_elements(exercise.cases) WITH ORDINALITY AS tests(item, position);

        UPDATE lessons SET problem_id = problem_id_to_link, updated_at = now() WHERE id = lesson.id;
    END LOOP;
END
$import$;

COMMIT;
