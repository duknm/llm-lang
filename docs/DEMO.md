# Demo CodeForge

Tài liệu cho buổi demo thứ Sáu 11/12/2026: chuẩn bị máy, làm sạch dữ liệu, kịch bản khoảng 10 phút, code mẫu, câu hỏi thường gặp và phương án dự phòng. Mọi lệnh chạy trong PowerShell ở **thư mục gốc của repo**, trừ khi ghi khác.

**Toàn bộ phần chấm bài phải demo ở chế độ Live.** Không demo chấm bằng Mock rồi nói là chấm thật.

## 1. Chuẩn bị máy demo

Làm từ tối hôm trước, rồi kiểm tra lại sáng hôm demo.

**Docker Desktop**
- Mở Docker Desktop ở chế độ Linux containers và chờ tới khi báo đang chạy. Kiểm tra:

```powershell
docker info --format '{{.OSType}} {{.ServerVersion}}'
```

- Pull sẵn 3 image chấm bài. Container chấm chạy với `--pull=never`, nên thiếu image là lần chấm đó báo lỗi, không tự tải:

```powershell
docker pull gcc:14
docker pull python:3.12-slim
docker pull eclipse-temurin:21-jdk
```

- Image `postgres:17` được tải khi chạy Docker Compose lần đầu. Kiểm tra đủ 4 image:

```powershell
docker images --format '{{.Repository}}:{{.Tag}}' | Select-String 'gcc:14|python:3.12-slim|eclipse-temurin:21-jdk|postgres:17'
```

**Không để máy ngủ.** Cắm sạc, tắt chế độ ngủ và tắt màn hình khi cắm điện (đặt lại sau buổi demo nếu cần):

```powershell
powercfg /change standby-timeout-ac 0
powercfg /change monitor-timeout-ac 0
```

Tắt luôn thông báo của Windows (Focus / Do not disturb) và đóng các ứng dụng nặng.

**Cấu hình** (chỉ kiểm tra có giá trị, không chiếu lên màn hình):
- `.env` ở thư mục gốc có `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`.
- `dotnet user-secrets` của `backend/src/Api` có `ConnectionStrings:Default` và `Jwt:Secret` (xem README).
- `frontend/.env` có `VITE_USE_MOCK=false`, `VITE_ENABLE_P2=false`, `VITE_PROXY_TARGET=http://localhost:5000`.

**Trình duyệt.** Token lưu trong `localStorage`, nên mỗi vai trò dùng một cửa sổ riêng để khỏi đăng xuất qua lại: Chrome thường cho Learner, Chrome ẩn danh cho Author, Edge cho Admin. Mở sẵn `http://localhost:5173` và `http://localhost:5000/swagger`.

**Tài khoản mẫu** (có trong seed, chỉ dùng cho demo local):

| Vai trò | Email | Mật khẩu |
| --- | --- | --- |
| Admin | `admin@bkcode.vn` | `Admin@123` |
| Author (chủ khóa C++, Python và khóa C) | `author@bkcode.vn` | `Author@123` |
| Author khác (chủ khóa Draft và bài TWOSUM) | `thaygiaotre@bkcode.vn` | `Author@123` |
| Learner | `learner@bkcode.vn` | `Learner@123` |
| Learner khác | `minh.k68@hust.edu.vn` | `123456` |

**File ZIP test cho phần Author** (tạo sẵn ra Desktop, ngoài repo):

```powershell
$dir = Join-Path $env:TEMP 'mul2-tests'
New-Item -ItemType Directory -Force $dir | Out-Null
Set-Content (Join-Path $dir '1.in') '3 4'
Set-Content (Join-Path $dir '1.out') '12'
Set-Content (Join-Path $dir '2.in') '-5 6'
Set-Content (Join-Path $dir '2.out') '-30'
Set-Content (Join-Path $dir '3.in') '1000000000 1000000000'
Set-Content (Join-Path $dir '3.out') '1000000000000000000'
Compress-Archive -Path (Join-Path $dir '*') -DestinationPath (Join-Path ([Environment]::GetFolderPath('Desktop')) 'mul2-tests.zip') -Force
```

File ZIP cần các cặp trùng tên `1.in` + `1.out` (hoặc `.ans`); tối đa 10 MB, 100 test.

**Tập trước.** Chạy hết kịch bản ở mục 3 ít nhất một lần trên chính máy demo, nhất là phần Java (JVM khởi động mất thời gian và thời gian đó được tính vào giới hạn của bài).

## 2. Làm sạch DB trước demo

**Lệnh `down -v` xóa toàn bộ dữ liệu của Postgres dev** (volume `pgdata` của project `codeforge-dev`), kể cả bài nộp và nội dung đã tạo khi tập. Chỉ chạy trên máy demo, khi chắc chắn không cần giữ dữ liệu đó.

Dừng API và Vite nếu đang chạy, rồi ở **cửa sổ 1**:

```powershell
docker compose --env-file .env -f deploy/docker-compose.dev.yml down -v
```

```powershell
docker compose --env-file .env -f deploy/docker-compose.dev.yml up -d --wait
```

`--wait` chờ tới khi Postgres qua healthcheck, để API không kết nối hụt.

```powershell
dotnet run --project backend/src/Api
```

API chạy ở môi trường Development (theo `launchSettings.json`). Khi khởi động, nó tự áp migration và nạp seed vào DB trống: 6 tài khoản, 3 khóa, 7 bài tập, 27 test. Chờ tới khi [http://localhost:5000/health](http://localhost:5000/health) trả `Healthy`.

Ở **cửa sổ 2**, nạp khóa **Kỹ thuật lập trình cơ bản với C** (cùng lệnh trong README):

```powershell
$OutputEncoding = [System.Text.UTF8Encoding]::new($false)
Get-Content -Raw -Encoding utf8 backend/data/c-course-practice.sql | docker compose --env-file .env -f deploy/docker-compose.dev.yml exec -T postgres sh -c 'exec psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

Rồi chạy frontend:

```powershell
cd frontend
npm run dev
```

Kiểm tra lần cuối: không còn container hay volume chấm sót lại từ lần tập.

```powershell
docker ps -a --filter name=codeforge-judge
```

```powershell
docker volume ls --filter name=codeforge-work
```

Cả hai lệnh chỉ nên in ra dòng tiêu đề.

## 3. Kịch bản demo (khoảng 10 phút)

Mốc thời gian là gợi ý. Code dán vào editor nằm ở mục 4.

**Giới hạn tần suất:** mỗi tài khoản được **nộp 5 lần/phút** và **chạy thử 10 lần/phút**; vượt thì nhận lỗi 429. Phần 3.3 và 3.4 có tổng cộng 9 lần nộp, nên giãn ra theo kịch bản. Nếu bị 429 thì chuyển sang tài khoản `minh.k68@hust.edu.vn`.

### 3.1 Kiến trúc (0:00 – 1:00)

```
Trình duyệt (React + Vite, Monaco)
        │  /api (Vite proxy)
        ▼
ASP.NET Core 10 API ── EF Core ──► PostgreSQL 17 (Docker Compose)
        │
        │  JudgeWorker lấy bài Pending từ DB, gọi lệnh docker
        ▼
Container chấm dùng một lần: gcc:14 / python:3.12-slim / eclipse-temurin:21-jdk
```

Ý chính:
- Backend chia 4 project Api / Application / Domain / Infrastructure. Controller gọi Service, Service gọi thẳng DbContext.
- Nộp bài trả về ngay với trạng thái `Pending`. Worker chạy nền chấm bài rồi chuyển sang `Done`; frontend hỏi lại mỗi giây.
- API không bao giờ tự chạy code của người học; mọi lần chạy đều đi qua container chấm.
- Bốn ngôn ngữ: C17, C++17, Python 3.12, Java 21.

### 3.2 Learner học và mở khóa tuần tự (1:00 – 2:00)

1. Cửa sổ Learner: đăng nhập `learner@bkcode.vn`, vào **Khóa học** → **C++ Cơ bản & Lập trình thi đấu nhập môn**.
2. Chỉ ra khóa này bật mở khóa tuần tự: bài 2 đang khóa. Bấm vào bài 2 để thấy thông báo phải hoàn thành bài trước.
3. Mở bài 1, sang bài tập **HELLO**, nộp code ở mục 4.1 và chờ `AC`.
4. Quay lại khóa học: bài 1 đã xong, bài 2 đã mở.

Giải thích: bài học có gắn bài tập chỉ tính là xong khi có bài nộp `AC`; bấm "hoàn thành" bằng tay không đủ.

### 3.3 Chấm SUM2: từ WA tới AC, rồi TLE / CE / MLE (2:00 – 4:30)

Bài **SUM2** (Tổng hai số nguyên lớn): giới hạn 1 giây, 256 MB. Test ẩn có số cỡ 10¹², vượt phạm vi `int`.

1. Mở bài 2 → **SUM2**. Bấm **Chạy thử** với input `3 5`, ra `8`. Chạy thử không lưu vào DB.
2. Nộp code `int` (mục 4.2). Kết quả `WA`: hai test mẫu đạt, test ẩn có số lớn sai. Mở chi tiết để thấy kết quả từng test, cùng thời gian và bộ nhớ. Nội dung test ẩn không hiện cho Learner.
3. Sửa thành `long long` (mục 4.3), nộp lại: `AC`.
4. Lần lượt nộp TLE (mục 4.4), CE (mục 4.5), MLE (mục 4.6). Với CE, chỉ ra thông báo lỗi biên dịch và việc không test nào được chạy.

Nếu đã nộp 5 lần trong một phút, chờ vài giây hoặc vừa chờ vừa giải thích cách phân biệt TLE/MLE (mục 5).

### 3.4 Cùng một bài, nộp bằng C / Python / Java (4:30 – 5:30)

1. Đổi ngôn ngữ trong editor, nộp lời giải SUM2 bằng C (mục 4.7), Python (mục 4.8), Java (mục 4.9). Cả ba đều phải `AC`.
2. Mở **Lịch sử nộp bài** để thấy các bài nộp với ngôn ngữ, verdict, thời gian và bộ nhớ. Bấm vào một bài để xem lại mã nguồn.
3. Mở **Bảng xếp hạng**. Xếp hạng đếm số bài khác nhau đã AC; nộp AC nhiều lần một bài vẫn chỉ tính 1.

### 3.5 Author tạo bài, upload ZIP, kiểm tra lời giải, gắn vào bài học (5:30 – 7:30)

1. Cửa sổ Author: đăng nhập `author@bkcode.vn`, vào **Quản lý** → bài tập → tạo bài mới, ví dụ mã `MUL2`, "Tích hai số nguyên lớn", giới hạn 1000 ms, 262144 KB.
2. Upload `mul2-tests.zip` trên Desktop (mục 1): 3 test được nhập.
3. Bấm **Kiểm tra đề** ở bài vừa tạo, dán lời giải mẫu ở mục 4.10: cả 3 test đạt. Lần kiểm tra này không lưu thành bài nộp.
4. Bật **công khai** cho bài. Khóa đã xuất bản chỉ được gắn bài tập công khai; gắn bài chưa công khai sẽ bị từ chối.
5. Vào quản lý khóa **C++ Cơ bản & Lập trình thi đấu nhập môn**, thêm một bài học mới ở chương cuối và chọn bài tập `MUL2`. Lưu lại.
6. Cửa sổ Learner: tải lại khóa C++, bài học mới đã xuất hiện ở cuối khóa (đang khóa, vì khóa này mở tuần tự).

### 3.6 Learner ghi danh khóa C (7:30 – 8:15)

1. Cửa sổ Learner: **Khóa học** → **Kỹ thuật lập trình cơ bản với C** → **Đăng ký khóa học**. Backend gọi lại nhiều lần cũng không tạo bản ghi trùng.
2. Mở **Hồ sơ**: số bài đã giải, số bài nộp theo từng ngôn ngữ (C, C++, Python, Java), ngôn ngữ dùng nhiều nhất, và các khóa đã đăng ký kèm tiến độ.

### 3.7 Thống kê và danh sách học viên (8:15 – 9:00)

1. Cửa sổ Author: trong **Quản lý**, mở tab **Thống kê**. Số liệu gồm khóa, bài học, bài tập, test, bài nộp theo verdict và theo ngôn ngữ, tỉ lệ AC từng bài. Author chỉ thấy số liệu nội dung của mình.
2. Mở khóa C trong trang Quản lý, kéo xuống mục **Người học đã đăng ký khóa này**: Learner vừa đăng ký hiện ra với tiến độ và bài nộp gần nhất trong khóa.

### 3.8 Admin cấp quyền, Author khác bị chặn (9:00 – 10:00)

1. Cửa sổ Admin: đăng nhập `admin@bkcode.vn`, mở **Cấp quyền** trên thanh điều hướng, đổi `minh.k68@hust.edu.vn` từ Learner sang Author. Backend đọc role từ DB ở mỗi request, nên quyền có hiệu lực ngay. Nếu giao diện chưa hiện menu Quản lý thì đăng xuất rồi đăng nhập lại.
2. Mở tab **Thống kê** trong Quản lý của Admin: số liệu toàn hệ thống, nhiều hơn số Author vừa thấy.
3. Author khác bị chặn: đăng nhập `thaygiaotre@bkcode.vn`. Trang Quản lý chỉ có khóa Draft và bài TWOSUM của người này, không có khóa C++ của `author@bkcode.vn`.
4. Chứng minh backend tự kiểm tra quyền, không chỉ giao diện ẩn đi. Trên Swagger:
   - Gọi `POST /api/auth/login` với `thaygiaotre@bkcode.vn`, chép `accessToken`, bấm **Authorize**.
   - Gọi `GET /api/manage/courses/20000000-0000-0000-0000-000000000001/learners` (Guid khóa C++ trong seed).
   - Kết quả: **403**. Cũng request đó bằng token của Admin trả 200.

## 4. Code mẫu cho từng verdict

Dán vào editor; nhớ chọn đúng ngôn ngữ trước khi nộp.

### 4.1 HELLO: AC (C++)

```cpp
#include <iostream>
int main() {
    std::cout << "Hello, CodeForge!\n";
}
```

### 4.2 SUM2: WA vì tràn `int` (C++)

```cpp
#include <iostream>
int main() {
    int a, b;
    std::cin >> a >> b;
    std::cout << a + b << "\n";
}
```

### 4.3 SUM2: AC với `long long` (C++)

```cpp
#include <iostream>
int main() {
    long long a, b;
    std::cin >> a >> b;
    std::cout << a + b << "\n";
}
```

### 4.4 SUM2: TLE (C++)

`volatile` để trình biên dịch không xóa vòng lặp khi tối ưu `-O2`.

```cpp
int main() {
    volatile unsigned long long x = 0;
    while (true) x++;
}
```

### 4.5 SUM2: CE (C++)

```cpp
#include <iostream>
int main() {
    long long a, b
    std::cin >> a >> b;
}
```

### 4.6 SUM2: MLE (C++)

Cấp phát rồi ghi khoảng 800 MB, vượt giới hạn 256 MB của container.

```cpp
#include <iostream>
#include <vector>
int main() {
    std::vector<long long> v(100000000, 1);
    std::cout << v.back() << "\n";
}
```

### 4.6b SUM2: RE (C++), nếu cần

Truy cập ngoài mảng bằng `at()` ném ngoại lệ, chương trình kết thúc với mã thoát khác 0.

```cpp
#include <iostream>
#include <vector>
int main() {
    std::vector<int> v;
    std::cout << v.at(1) << "\n";
}
```

### 4.7 SUM2: AC (C17)

```c
#include <stdio.h>
int main(void) {
    long long a, b;
    if (scanf("%lld %lld", &a, &b) != 2) return 0;
    printf("%lld\n", a + b);
    return 0;
}
```

### 4.8 SUM2: AC (Python)

```python
a, b = map(int, input().split())
print(a + b)
```

### 4.9 SUM2: AC (Java)

Class phải tên `Main`.

```java
import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner in = new Scanner(System.in);
        long a = in.nextLong();
        long b = in.nextLong();
        System.out.println(a + b);
    }
}
```

### 4.10 MUL2: lời giải mẫu (C++)

```cpp
#include <iostream>
int main() {
    long long a, b;
    std::cin >> a >> b;
    std::cout << a * b << "\n";
}
```

## 5. Câu thầy có thể hỏi

**Vì sao không dùng Judge0?**
Judge0 cần Linux có cgroup v1, mà Docker Desktop trên Windows/WSL2 dùng cgroup v2, nên không chạy được trên laptop demo. Nhóm tự chấm bằng container Docker dùng một lần, miễn phí. Phần chấm nằm sau interface `IJudgeClient`; lên VPS Linux thì có thể thay bằng Judge0 mà không sửa code khác.

**Code người học được cô lập thế nào?** (`DockerJudgeClient.cs`)
- Mỗi lần chấm tạo một volume tạm. Một container biên dịch code vào volume (tối đa 8 giây), rồi mỗi test chạy trong một container mới.
- Code đưa vào container qua stdin, không mount thư mục nào từ máy.
- Mỗi container: `--network=none` (không mạng), `--cap-drop=ALL`, `--security-opt=no-new-privileges`, hệ thống file gốc chỉ đọc (`--read-only`), `/tmp` là tmpfs 32 MB `noexec`, `--pids-limit=64` (chặn fork bomb), `--cpus=1`, `--memory` bằng `--memory-swap` (không dùng swap, tối đa 256 MB).
- Container chạy test dùng user `65534` (nobody) và mount volume ở chế độ chỉ đọc.
- Output đọc tối đa 1 MB. Java chạy với `-Xmx` không quá 192 MB.
- Container và volume luôn bị xóa trong `finally`, kể cả khi lỗi hay timeout.

**Phân biệt TLE và MLE thế nào?**
Mỗi test chạy qua `timeout <giới hạn>` trong container. Đọc kết quả theo thứ tự:
- Docker báo `OOMKilled` → `MLE`.
- Mã thoát 124 (bị `timeout` ngắt) → `TLE`.
- Mã thoát 137 (bị SIGKILL): đã chạy tới giới hạn thời gian thì `TLE`, chưa thì `MLE`.
- Java hết heap (`-XX:+ExitOnOutOfMemoryError`) → `MLE`.
- Mã thoát khác 0 → `RE`.
- Mã thoát 0 → so output: khớp là `AC`, không khớp là `WA`.

Thời gian đo bên trong container (ngay trước và sau lệnh chạy), nên không tính thời gian khởi động container. Bộ nhớ đọc từ cgroup (`memory.peak`).

**Verdict tổng của bài nộp tính thế nào?**
Là verdict của test sai đầu tiên theo thứ tự, hoặc `AC` nếu qua hết. Biên dịch lỗi thì `CE` và không chạy test nào. Khi so output: đổi `\r\n` thành `\n`, bỏ khoảng trắng cuối mỗi dòng và các dòng trống ở cuối, rồi so chính xác, phân biệt hoa thường.

**Chấm song song thế nào, có chấm trùng không?**
- `DockerJudgeClient` chỉ cho tối đa **2 lần chấm cùng lúc** (`SemaphoreSlim(2, 2)`), dùng chung cho chạy thử, nộp bài và kiểm tra lời giải mẫu, để laptop không bị treo.
- Hàng đợi là chính bảng `submissions`. `JudgeWorker` lấy bài `Pending` cũ nhất và "nhận" nó bằng một câu update có điều kiện `WHERE status = 'Pending'`; câu này đổi 0 dòng thì bỏ qua. Nhờ vậy một bài chỉ được chấm một lần, và khởi động lại API thì bài `Pending` vẫn được chấm tiếp.
- Bài kẹt ở `Judging` quá 5 phút được đánh `IE` (lỗi hệ thống chấm), không chấm lại tự động.

**Có chống spam nộp bài không?**
Có, bằng rate limiter có sẵn của ASP.NET Core: cửa sổ cố định 1 phút, tính theo từng tài khoản. Chạy thử 10 lần/phút; nộp bài và kiểm tra lời giải mẫu 5 lần/phút. Vượt quá thì trả `429`.

**Đã thử code độc chưa?**
Có. Thử ngày 10/12 trên máy demo, qua API chạy thử và nộp bài ở chế độ Live:

| Thử | Kết quả |
| --- | --- |
| Fork bomb (`while (true) fork();`) | Dừng ở 61 tiến trình con (giới hạn 64), bài ra `TLE`; API vẫn chạy bình thường |
| Gọi mạng ra ngoài (1.1.1.1, phân giải tên miền, gọi ngược API trên máy) | `Network is unreachable`, không phân giải được tên miền |
| Ghi file vào `/` và thư mục chứa code | Bị từ chối vì hệ thống file chỉ đọc; chỉ ghi được `/tmp`, tối đa 32 MB |
| In 200 MB ra màn hình | Chỉ giữ 1 MB đầu, báo "Đầu ra vượt giới hạn 1 MB." |
| `sleep(8)` (không dùng CPU) | `TLE` sau 1 giây |
| `#include "/dev/urandom"` lúc biên dịch | Trình biên dịch bị ngắt, ra `CE` |
| Mã nguồn 70 KB | `400` "Mã nguồn tối đa 64 KB." |
| Xem biến môi trường, tìm Docker socket | Chỉ có biến mặc định của image, không có `/var/run/docker.sock`, chạy dưới user 65534 |
| Learner khác mở bài nộp của mình | `403`, không lộ mã nguồn |

**Test ẩn có lộ ra không?**
Không. Learner chỉ nhận test có `IsSample = true`. Toàn bộ test chỉ trả cho chủ bài và Admin ở trang quản lý.

**Author có sửa được nội dung của người khác không?**
Không. Mọi API quản lý đều kiểm tra trong service: Admin được sửa tất cả, Author chỉ sửa nội dung có `OwnerId` là mình, sai thì trả `403`. Khóa `Draft` trả `404` với người không có quyền, kể cả khi gọi thẳng bằng slug.

## 6. Phương án dự phòng

| Sự cố | Cách xử lý |
| --- | --- |
| Chấm báo "Hệ thống chấm chưa sẵn sàng" (503) hoặc bài nộp ra `IE` | Kiểm tra `docker info`; khởi động lại Docker Desktop nếu cần. Kiểm tra đủ 3 image chấm (mục 1). Thiếu image mà không có mạng thì không chấm được ngôn ngữ đó: chuyển sang ngôn ngữ còn image |
| Bài nộp đứng mãi ở `Pending` | Xem log ở cửa sổ API. Dừng API (Ctrl+C) rồi `dotnet run` lại: worker lấy lại các bài `Pending` từ DB |
| Chạy thử báo hệ thống chấm bận | Đang có 2 lần chấm chạy. Chờ bài nộp trước xong rồi thử lại |
| Lỗi 429 | Chờ hết cửa sổ 1 phút, hoặc dùng tài khoản `minh.k68@hust.edu.vn` |
| Java bị TLE ở SUM2 | Thời gian khởi động JVM nằm trong giới hạn 1 giây. Giải thích điểm này, rồi demo bằng C và Python |
| Còn container hoặc volume chấm sót lại | `docker ps -a --filter name=codeforge-judge` rồi `docker rm -f <tên>`; `docker volume ls --filter name=codeforge-work` rồi `docker volume rm <tên>` |
| Cổng 5000 hoặc 5173 đang bị chiếm | Tìm tiến trình bằng `Get-NetTCPConnection -LocalPort 5000 \| Select-Object OwningProcess`, đóng chương trình đó |
| DB lộn xộn sau khi tập | Làm sạch lại theo mục 2 |
| Mất mạng hoặc máy demo hỏng hẳn | Dùng video quay toàn bộ kịch bản từ tối hôm trước. Phần giao diện có thể mở ở chế độ Mock, nhưng **phải nói rõ đó là dữ liệu và bộ chấm giả trong trình duyệt** |
