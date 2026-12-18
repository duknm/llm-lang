using CodeForge.Domain.Entities;
using CodeForge.Domain.Enums;

namespace CodeForge.Infrastructure.Persistence.Seed;

/// <summary>
/// Demo data converted from frontend/src/api/seedData.ts (generated once; edit here from now on).
/// Ids are fixed Guids so every fresh database gets the same ids. Passwords are hashed by DbSeeder.
/// Id prefixes: 1 users, 2 courses, 3 chapters, 4 lessons, 5 problems, 6 test cases.
/// </summary>
public static class SeedData
{
    private static readonly DateTime BaseTime = new(2026, 12, 4, 8, 0, 0, DateTimeKind.Utc);

    public static IReadOnlyList<(User User, string Password)> Users() =>
    [
        (new User { Id = G("10000000-0000-0000-0000-000000000001"), Email = "admin@bkcode.vn", DisplayName = "Đức (Admin)", Role = UserRole.Admin, CreatedAt = Utc("2026-12-04T08:00:00Z") }, "Admin@123"),
        (new User { Id = G("10000000-0000-0000-0000-000000000002"), Email = "author@bkcode.vn", DisplayName = "Miz (Author)", Role = UserRole.Author, CreatedAt = Utc("2026-12-04T08:15:00Z") }, "Author@123"),
        (new User { Id = G("10000000-0000-0000-0000-000000000003"), Email = "learner@bkcode.vn", DisplayName = "Moi (Learner)", Role = UserRole.Learner, CreatedAt = Utc("2026-12-04T09:00:00Z") }, "Learner@123"),
        (new User { Id = G("10000000-0000-0000-0000-000000000004"), Email = "minh.k68@hust.edu.vn", DisplayName = "Trần Quang Minh", Role = UserRole.Learner, CreatedAt = Utc("2026-12-04T10:00:00Z") }, "123456"),
        (new User { Id = G("10000000-0000-0000-0000-000000000005"), Email = "linh.seee@hust.edu.vn", DisplayName = "Nguyễn Phương Linh", Role = UserRole.Learner, CreatedAt = Utc("2026-12-04T10:30:00Z") }, "123456"),
        (new User { Id = G("10000000-0000-0000-0000-000000000006"), Email = "thaygiaotre@bkcode.vn", DisplayName = "Hoàng Nam (Author)", Role = UserRole.Author, CreatedAt = Utc("2026-12-04T11:00:00Z") }, "Author@123"),
    ];

    public static IReadOnlyList<Course> Courses() =>
    [
        new Course
        {
            Id = G("20000000-0000-0000-0000-000000000001"),
            OwnerId = G("10000000-0000-0000-0000-000000000002"),
            Slug = "cpp-co-ban",
            Title = "C++ Cơ bản & Lập trình thi đấu nhập môn",
            Description = "Làm chủ cú pháp C++ hiện đại, nhập xuất tốc độ cao, cấu trúc rẽ nhánh, vòng lặp, mảng và kỹ thuật tối ưu độ phức tạp qua hệ thống bài tập chấm tự động.",
            Level = CourseLevel.Beginner,
            ThumbnailUrl = null,
            Status = CourseStatus.Published,
            OrderIndex = 1,
            SequentialLock = true,
            CreatedAt = BaseTime.AddMinutes(0),
        },
        new Course
        {
            Id = G("20000000-0000-0000-0000-000000000002"),
            OwnerId = G("10000000-0000-0000-0000-000000000002"),
            Slug = "python-co-ban",
            Title = "Python Cơ bản & Xử lý chuỗi, dữ liệu",
            Description = "Khóa học Python 3.12 thực chiến từ con số 0: cú pháp ngắn gọn, kiểu dữ liệu danh sách, chuỗi ký tự và giải quyết bài toán thuật toán nền tảng.",
            Level = CourseLevel.Beginner,
            ThumbnailUrl = null,
            Status = CourseStatus.Published,
            OrderIndex = 2,
            SequentialLock = false,
            CreatedAt = BaseTime.AddMinutes(1),
        },
        new Course
        {
            Id = G("20000000-0000-0000-0000-000000000003"),
            OwnerId = G("10000000-0000-0000-0000-000000000006"),
            Slug = "cau-truc-du-lieu-nang-cao",
            Title = "Cấu trúc dữ liệu & Giải thuật nâng cao (Bản nháp)",
            Description = "Khóa học đang ở trạng thái Nháp (Draft) của Hoàng Nam — dùng để kiểm thử phân quyền không hiển thị cho Learner.",
            Level = CourseLevel.Intermediate,
            ThumbnailUrl = null,
            Status = CourseStatus.Draft,
            OrderIndex = 3,
            SequentialLock = false,
            CreatedAt = BaseTime.AddMinutes(2),
        },
    ];

    public static IReadOnlyList<Chapter> Chapters() =>
    [
        new Chapter { Id = G("30000000-0000-0000-0000-000000000001"), CourseId = G("20000000-0000-0000-0000-000000000001"), Title = "Chương 1: Làm quen C++ & Nhập xuất chuẩn", OrderIndex = 1, CreatedAt = BaseTime.AddMinutes(0) },
        new Chapter { Id = G("30000000-0000-0000-0000-000000000002"), CourseId = G("20000000-0000-0000-0000-000000000001"), Title = "Chương 2: Rẽ nhánh, Vòng lặp & Mảng một chiều", OrderIndex = 2, CreatedAt = BaseTime.AddMinutes(1) },
        new Chapter { Id = G("30000000-0000-0000-0000-000000000003"), CourseId = G("20000000-0000-0000-0000-000000000001"), Title = "Chương 3: Số học & Tư duy tối ưu thời gian", OrderIndex = 3, CreatedAt = BaseTime.AddMinutes(2) },
        new Chapter { Id = G("30000000-0000-0000-0000-000000000004"), CourseId = G("20000000-0000-0000-0000-000000000002"), Title = "Chương 1: Khởi đầu với Python 3.12", OrderIndex = 1, CreatedAt = BaseTime.AddMinutes(3) },
        new Chapter { Id = G("30000000-0000-0000-0000-000000000005"), CourseId = G("20000000-0000-0000-0000-000000000002"), Title = "Chương 2: Xâu ký tự & Hai con trỏ", OrderIndex = 2, CreatedAt = BaseTime.AddMinutes(4) },
        new Chapter { Id = G("30000000-0000-0000-0000-000000000006"), CourseId = G("20000000-0000-0000-0000-000000000003"), Title = "Chương 1: Bảng băm & Tìm kiếm", OrderIndex = 1, CreatedAt = BaseTime.AddMinutes(5) },
    ];

    public static IReadOnlyList<Lesson> Lessons() =>
    [
        new Lesson
        {
            Id = G("40000000-0000-0000-0000-000000000001"),
            ChapterId = G("30000000-0000-0000-0000-000000000001"),
            Title = "Bài 1: Cấu trúc chương trình C++ đầu tiên",
            VideoUrl = "https://www.youtube.com/watch?v=vLnPwxZdW4Y",
            ProblemId = G("50000000-0000-0000-0000-000000000001"),
            OrderIndex = 1,
            CreatedAt = BaseTime.AddMinutes(0),
            ContentMarkdown = """
            # Cấu trúc chương trình C++ đầu tiên

            Chào mừng bạn đến với khóa học **C++ Cơ bản**! Trong hệ thống chấm tự động (Online Judge), chương trình của bạn đọc dữ liệu từ luồng vào chuẩn (`stdin`) và in kết quả ra luồng ra chuẩn (`stdout`).

            ## Ví dụ mẫu

            ```cpp
            #include <iostream>
            using namespace std;

            int main() {
                cout << "Hello, CodeForge!\n";
                return 0;
            }
            ```

            ## Các lưu ý quan trọng khi nộp bài

            1. **Không in câu nhắc thừa** như `"Nhap n: "` vì máy chấm so khớp từng dòng output với đáp án chuẩn.
            2. Luôn trả về `return 0;` ở cuối hàm `main()` để tránh lỗi **RE (Runtime Error)**.

            Hãy bấm vào bài tập đính kèm bên dưới để nộp chương trình đầu tiên của bạn!
            """,
        },
        new Lesson
        {
            Id = G("40000000-0000-0000-0000-000000000002"),
            ChapterId = G("30000000-0000-0000-0000-000000000001"),
            Title = "Bài 2: Kiểu dữ liệu số nguyên & Tràn số 64-bit",
            VideoUrl = null,
            ProblemId = G("50000000-0000-0000-0000-000000000002"),
            OrderIndex = 2,
            CreatedAt = BaseTime.AddMinutes(1),
            ContentMarkdown = """
            # Kiểu dữ liệu số nguyên & Hiện tượng tràn số

            Trong C++, kiểu `int` chỉ lưu trữ được giá trị trong khoảng xấp xỉ $[-2 \times 10^9, 2 \times 10^9]$. Khi tổng hai số vượt ngưỡng này, kết quả sẽ bị **tràn số (overflow)** dẫn đến kết quả sai (**WA**).

            | Kiểu dữ liệu | Kích thước | Khoảng giá trị xấp xỉ |
            |---|---|---|
            | `int` | 4 bytes | $\pm 2.14 \times 10^9$ |
            | `long long` | 8 bytes | $\pm 9.22 \times 10^{18}$ |

            ## Tăng tốc nhập xuất trong C++

            ```cpp
            ios::sync_with_stdio(false);
            cin.tie(nullptr);
            ```

            Hai dòng lệnh trên giúp `cin` / `cout` đạt tốc độ tương đương `scanf` / `printf` khi đọc hàng trăm nghìn số!
            """,
        },
        new Lesson
        {
            Id = G("40000000-0000-0000-0000-000000000003"),
            ChapterId = G("30000000-0000-0000-0000-000000000002"),
            Title = "Bài 3: Câu lệnh điều kiện if - else",
            VideoUrl = null,
            ProblemId = G("50000000-0000-0000-0000-000000000003"),
            OrderIndex = 1,
            CreatedAt = BaseTime.AddMinutes(2),
            ContentMarkdown = """
            # Câu lệnh điều kiện rẽ nhánh

            Để kiểm tra tính chẵn lẻ của một số nguyên $n$ (kể cả số âm!), ta kiểm tra phần dư cho $2$:

            ```cpp
            if (n % 2 == 0) {
                cout << "EVEN\n";
            } else {
                cout << "ODD\n";
            }
            ```

            > **Mẹo nhỏ:** Với số âm trong C++, `(-13) % 2` bằng `-1` (khác `1`), nên luôn ưu tiên viết `n % 2 == 0` thay vì `n % 2 == 1`!
            """,
        },
        new Lesson
        {
            Id = G("40000000-0000-0000-0000-000000000004"),
            ChapterId = G("30000000-0000-0000-0000-000000000002"),
            Title = "Bài 4: Duyệt mảng một chiều & Tìm cực trị",
            VideoUrl = null,
            ProblemId = G("50000000-0000-0000-0000-000000000004"),
            OrderIndex = 2,
            CreatedAt = BaseTime.AddMinutes(3),
            ContentMarkdown = """
            # Duyệt mảng & Tìm phần tử lớn nhất

            Sai lầm phổ biến nhất của người mới là khởi tạo `int ans = 0;` khi mảng toàn số âm! Hãy luôn khởi tạo bằng phần tử đầu tiên `a[0]` hoặc `LLONG_MIN`:

            ```cpp
            long long maxVal = LLONG_MIN;
            for (int i = 0; i < n; i++) {
                long long x;
                cin >> x;
                maxVal = max(maxVal, x);
            }
            cout << maxVal << "\n";
            ```
            """,
        },
        new Lesson
        {
            Id = G("40000000-0000-0000-0000-000000000005"),
            ChapterId = G("30000000-0000-0000-0000-000000000003"),
            Title = "Bài 5: Độ phức tạp thuật toán & Kiểm tra số nguyên tố",
            VideoUrl = null,
            ProblemId = G("50000000-0000-0000-0000-000000000005"),
            OrderIndex = 1,
            CreatedAt = BaseTime.AddMinutes(4),
            ContentMarkdown = """
            # Tối ưu từ $O(N)$ xuống $O(\sqrt{N})$

            Máy chấm thường xử lý khoảng $10^8$ phép tính mỗi giây. Với $n \le 10^{12}$:
            - Duyệt từ $2 \to n-1$ mất $10^{12}$ bước $\Rightarrow$ chắc chắn bị **TLE (Time Limit Exceeded)**.
            - Nhận xét: nếu $n = a \times b$ thì một trong hai ước phải $\le \sqrt{n}$. Duyệt tới $i \times i \le n$ chỉ mất tối đa $10^6$ bước (~0.01 giây)!

            ```cpp
            bool isPrime(long long n) {
                if (n < 2) return false;
                for (long long i = 2; i * i <= n; i++) {
                    if (n % i == 0) return false;
                }
                return true;
            }
            ```
            """,
        },
        new Lesson
        {
            Id = G("40000000-0000-0000-0000-000000000006"),
            ChapterId = G("30000000-0000-0000-0000-000000000004"),
            Title = "Bài 1: Nhập xuất dữ liệu nhanh trong Python",
            VideoUrl = null,
            ProblemId = G("50000000-0000-0000-0000-000000000002"),
            OrderIndex = 1,
            CreatedAt = BaseTime.AddMinutes(5),
            ContentMarkdown = """
            # Nhập xuất trong Python cho Online Judge

            Ưu điểm lớn của Python là kiểu `int` có độ chính xác tùy ý — bạn không bao giờ lo tràn số 64-bit!
            Khi đọc dữ liệu nhiều dòng hoặc nhiều số cách nhau bởi khoảng trắng, dùng `sys.stdin.read().split()`:

            ```python
            import sys

            tokens = sys.stdin.read().split()
            a, b = int(tokens[0]), int(tokens[1])
            print(a + b)
            ```
            """,
        },
        new Lesson
        {
            Id = G("40000000-0000-0000-0000-000000000007"),
            ChapterId = G("30000000-0000-0000-0000-000000000005"),
            Title = "Bài 2: Kỹ thuật cắt chuỗi (Slicing) & Xâu đối xứng",
            VideoUrl = null,
            ProblemId = G("50000000-0000-0000-0000-000000000006"),
            OrderIndex = 1,
            CreatedAt = BaseTime.AddMinutes(6),
            ContentMarkdown = """
            # Kiểm tra xâu đối xứng trong Python

            Trong Python, cú pháp `s[::-1]` tạo ra bản sao đảo ngược của xâu `s` cực kỳ ngắn gọn:

            ```python
            s = input().strip()
            print("YES" if s == s[::-1] else "NO")
            ```
            """,
        },
        new Lesson
        {
            Id = G("40000000-0000-0000-0000-000000000008"),
            ChapterId = G("30000000-0000-0000-0000-000000000006"),
            Title = "Bài 1: Ứng dụng Hash Map giải bài toán Two Sum",
            VideoUrl = null,
            ProblemId = G("50000000-0000-0000-0000-000000000007"),
            OrderIndex = 1,
            CreatedAt = BaseTime.AddMinutes(7),
            ContentMarkdown = """
            # Bài học nháp: Đếm cặp tổng bằng K với Hash Map

            Sử dụng `unordered_map` giúp giảm độ phức tạp từ $O(N^2)$ xuống $O(N)$.
            """,
        },
    ];

    public static IReadOnlyList<Problem> Problems() =>
    [
        new Problem
        {
            Id = G("50000000-0000-0000-0000-000000000001"),
            OwnerId = G("10000000-0000-0000-0000-000000000002"),
            Code = "HELLO",
            Title = "Xin chào thế giới lập trình",
            Difficulty = Difficulty.Easy,
            TimeLimitMs = 1000,
            MemoryLimitKb = 262144,
            Tags = ["Nhập xuất", "Cơ bản"],
            IsPublic = true,
            CreatedAt = BaseTime.AddMinutes(0),
            StatementMarkdown = """
            ## Đề bài

            Viết chương trình in ra dòng chữ chính xác sau trên một dòng duy nhất:

            ```
            Hello, CodeForge!
            ```

            ### Dữ liệu vào (Input)
            Không có dữ liệu vào.

            ### Kết quả (Output)
            In ra dòng chữ `Hello, CodeForge!`.

            ---

            ## Hướng dẫn chi tiết từng bước

            ### 1. Phân tích đầu vào / đầu ra
            - Bài tập không có dữ liệu đầu vào (`stdin` trống), bạn **không** gọi `cin` hay `scanf`.
            - Đầu ra phải khớp **từng ký tự** với chuỗi `Hello, CodeForge!` (chú ý chữ hoa `H`, `C`, `F`, dấu phẩy, khoảng trắng sau dấu phẩy và dấu `!` ở cuối).

            ### 2. Các bước giải chi tiết
            1. Nạp thư viện nhập xuất chuẩn `<iostream>` (nếu dùng C++) hoặc `<stdio.h>` (nếu dùng C).
            2. Trong hàm `main`, in ra đúng chuỗi `"Hello, CodeForge!\n"`.
            3. Trả về `return 0;` để báo chương trình kết thúc bình thường.

            ### 3. Lỗi thường gặp cần tránh
            - Viết sai chính tả (`Hello CodeForge` thiếu dấu phẩy hoặc thiếu `!`) sẽ bị chấm **WA**.
            - In thêm lời chào hay ký tự thừa như `"Output: Hello, CodeForge!"`.

            ## Code mẫu tham khảo

            ```cpp
            #include <iostream>
            using namespace std;

            int main() {
                cout << "Hello, CodeForge!\n"; // In chính xác chuỗi đề bài yêu cầu và xuống dòng
                return 0;                       // Kết thúc chương trình với mã thoát 0
            }
            ```

            ### Giải thích chi tiết từng dòng code
            - `#include <iostream>`: Nạp thư viện luồng vào/ra chuẩn của C++ để dùng `cout`.
            - `using namespace std;`: Cho phép viết ngắn gọn `cout` thay vì `std::cout`.
            - `int main()`: Điểm bắt đầu thực thi của chương trình C++.
            - `cout << "Hello, CodeForge!\n";`: Xuất chuỗi ký tự ra màn hình chuẩn (`stdout`); `\n` dùng để xuống dòng.
            - `return 0;`: Trả về `0` cho hệ điều hành / máy chấm biết chương trình chạy thành công.
            """,
            EditorialMarkdown = """
            ### Phân tích lời giải

            Bài toán kiểm tra thao tác xuất chuẩn cơ bản. Chỉ cần in chính xác chuỗi `Hello, CodeForge!` (phân biệt chữ hoa/thường và dấu chấm than).

            - **Độ phức tạp thời gian:** $O(1)$
            - **Độ phức tạp bộ nhớ:** $O(1)$

            ```cpp
            #include <iostream>
            using namespace std;

            int main() {
                cout << "Hello, CodeForge!\n";
                return 0;
            }
            ```
            """,
        },
        new Problem
        {
            Id = G("50000000-0000-0000-0000-000000000002"),
            OwnerId = G("10000000-0000-0000-0000-000000000002"),
            Code = "SUM2",
            Title = "Tổng hai số nguyên lớn",
            Difficulty = Difficulty.Easy,
            TimeLimitMs = 1000,
            MemoryLimitKb = 262144,
            Tags = ["Nhập xuất", "Số học"],
            IsPublic = true,
            CreatedAt = BaseTime.AddMinutes(1),
            StatementMarkdown = """
            ## Đề bài

            Cho hai số nguyên $a$ và $b$. Hãy tính và in ra tổng $a + b$.

            > **Lưu ý:** Giá trị tuyệt đối của $a, b$ có thể lên tới $10^{15}$, hãy sử dụng kiểu `long long` trong C++ hoặc `long` trong Java để tránh tràn số.

            ### Dữ liệu vào (Input)
            Một dòng duy nhất chứa hai số nguyên $a$ và $b$ ($-10^{15} \le a, b \le 10^{15}$).

            ### Kết quả (Output)
            Một số nguyên duy nhất là tổng $a + b$.

            ---

            ## Hướng dẫn chi tiết từng bước

            ### 1. Phân tích đầu vào / đầu ra & kiểu dữ liệu
            - Với $|a|, |b| \le 10^{15}$, tổng $|a + b|$ có thể đạt $2 \times 10^{15}$.
            - Kiểu `int` 32-bit chỉ chứa được tối đa khoảng $\pm 2.14 \times 10^9$ $\Rightarrow$ **chắc chắn bị tràn số (WA)** ở các test ẩn lớn!
            - Trong C++ phải dùng `long long` (64-bit, chứa tới $\pm 9.22 \times 10^{18}$); trong Java dùng `long`; trong Python kiểu `int` tự động có độ chính xác tùy ý.

            ### 2. Các bước giải chi tiết
            1. Khai báo hai biến `long long a, b;` (hoặc dùng `input().split()` / `sys.stdin.read().split()` trong Python).
            2. Đọc lần lượt `a` và `b` từ `stdin`.
            3. Tính và in ra tổng `a + b`.
            4. Kiểm tra tay: `3 5` $\rightarrow$ `8`, `-10 25` $\rightarrow$ `15`, `1000000000000 2000000000000` $\rightarrow$ `3000000000000`.

            ### 3. Lỗi thường gặp cần tránh
            - **Khai báo `int a, b;`:** chạy đúng với ví dụ mẫu nhỏ (`3 5`) nhưng sai toàn bộ test ẩn có giá trị $10^{12}$!
            - **Dùng `int sum = a + b;` dù `a, b` là `long long`:** biến nhận kết quả cũng phải là `long long`.

            ## Code mẫu tham khảo

            **C++17**
            ```cpp
            #include <iostream>
            using namespace std;

            int main() {
                ios::sync_with_stdio(false); // Tăng tốc độ đọc/ghi của cin/cout
                cin.tie(nullptr);

                long long a, b;              // Dùng long long (64-bit) vì |a|, |b| có thể lên tới 10^15
                cin >> a >> b;               // Đọc hai số nguyên từ đầu vào chuẩn
                cout << a + b << '\n';       // Tính và in tổng a + b
                return 0;
            }
            ```

            **Python 3.12**
            ```python
            import sys

            tokens = sys.stdin.read().split() # Đọc toàn bộ các số từ stdin (kể cả khi cách nhau nhiều dấu cách)
            a, b = int(tokens[0]), int(tokens[1]) # Python int tự mở rộng độ chính xác, không lo tràn 64-bit
            print(a + b)
            ```

            ### Giải thích chi tiết từng dòng code
            - `ios::sync_with_stdio(false); cin.tie(nullptr);`: Ngắt đồng bộ với luồng C giúp `cin`/`cout` chạy nhanh hơn khi gặp bài nhiều dữ liệu.
            - `long long a, b;`: Chọn kiểu nguyên 64-bit có dấu để lưu được giá trị tới $10^{15}$ và tổng tới $2 \times 10^{15}$.
            - `cin >> a >> b;`: Tự động bỏ qua khoảng trắng và xuống dòng để đọc hai số `a`, `b`.
            - `cout << a + b << '\n';`: Phép cộng thực hiện trên `long long` nên không bị tràn số.
            - Ở bản Python: `sys.stdin.read().split()` tách mọi token theo khoảng trắng, rất tiện cho mọi dạng input của Online Judge.
            """,
            EditorialMarkdown = """
            ### Phân tích & Bẫy thường gặp

            Với $|a|, |b| \le 10^{15}$, tổng $|a + b|$ có thể đạt $2 \times 10^{15}$, vượt quá giới hạn kiểu `int` 32-bit ($\approx 2.14 \times 10^9$).

            1. **Trong C++:** Khai báo `long long a, b;` (64-bit có dấu, tối đa $\approx 9.22 \times 10^{18}$).
            2. **Trong Java:** Dùng `long a = sc.nextLong();`.
            3. **Trong Python:** Kiểu `int` tự động mở rộng độ chính xác tùy ý nên cộng trực tiếp.

            - **Độ phức tạp:** Thời gian $O(1)$, Bộ nhớ $O(1)$.

            ```cpp
            #include <iostream>
            using namespace std;

            int main() {
                long long a, b;
                cin >> a >> b;
                cout << a + b << '\n';
                return 0;
            }
            ```
            """,
        },
        new Problem
        {
            Id = G("50000000-0000-0000-0000-000000000003"),
            OwnerId = G("10000000-0000-0000-0000-000000000002"),
            Code = "EVENODD",
            Title = "Kiểm tra số chẵn hay số lẻ",
            Difficulty = Difficulty.Easy,
            TimeLimitMs = 1000,
            MemoryLimitKb = 262144,
            Tags = ["Rẽ nhánh", "Cơ bản"],
            IsPublic = true,
            CreatedAt = BaseTime.AddMinutes(2),
            StatementMarkdown = """
            ## Đề bài

            Cho một số nguyên $n$. Hãy kiểm tra xem $n$ là số chẵn hay số lẻ.

            ### Dữ liệu vào (Input)
            Một dòng duy nhất chứa số nguyên $n$ ($-10^9 \le n \le 10^9$).

            ### Kết quả (Output)
            In ra `EVEN` nếu $n$ là số chẵn, ngược lại in ra `ODD`.

            ---

            ## Hướng dẫn chi tiết từng bước

            ### 1. Phân tích đầu vào / đầu ra & kiểu dữ liệu
            - Đầu vào là một số nguyên $n$ trong đoạn $[-10^9, 10^9]$ $\rightarrow$ dùng kiểu `int` là đủ.
            - Chú ý miền giá trị có **cả số âm** (như `-13`) và **số `0`** (`0` chia hết cho `2` nên là `EVEN`).

            ### 2. Các bước giải chi tiết
            1. Đọc số nguyên `n`.
            2. Kiểm tra điều kiện `n % 2 == 0`:
               - Nếu đúng $\rightarrow$ in `EVEN`.
               - Ngược lại $\rightarrow$ in `ODD`.
            3. Chạy tay kiểm tra: `4` $\rightarrow$ `EVEN`, `0` $\rightarrow$ `EVEN`, `-13` $\rightarrow$ `(-13) % 2 == -1 != 0` $\rightarrow$ `ODD`.

            ### 3. Lỗi thường gặp cần tránh
            - **Bẫy số âm kinh điển:** viết `if (n % 2 == 1)` để kiểm tra số lẻ! Trong C/C++, `(-13) % 2` cho kết quả `-1` (khác `1`), nên `-13` bị rơi nhầm vào nhánh `else` thành `EVEN`! Luôn kiểm tra chẵn bằng `n % 2 == 0`.
            - In sai chữ hoa/thường (`Even`, `odd`).

            ## Code mẫu tham khảo

            ```cpp
            #include <iostream>
            using namespace std;

            int main() {
                int n;                               // Lưu số nguyên cần kiểm tra (-10^9 <= n <= 10^9)
                cin >> n;

                if (n % 2 == 0) {                    // Luôn kiểm tra == 0 để đúng cho cả số âm và số 0
                    cout << "EVEN\n";
                } else {
                    cout << "ODD\n";
                }
                return 0;
            }
            ```

            ### Giải thích chi tiết từng dòng code
            - `int n;` và `cin >> n;`: Khai báo và đọc số nguyên có dấu $n$.
            - `if (n % 2 == 0)`: Phép chia lấy dư cho `2` trả về `0` khi và chỉ khi $n$ chẵn (bất kể âm, dương hay `0`).
            - `else`: Mọi trường hợp còn lại (`n % 2` bằng `1` hoặc `-1`) đều là số lẻ, in `ODD`.
            """,
            EditorialMarkdown = """
            ### Phân tích lời giải

            Số nguyên $n$ là số chẵn khi và chỉ khi phần dư của $n$ khi chia cho $2$ bằng $0$. Kiểm tra `n % 2 == 0` tránh hoàn toàn lỗi của `n % 2 == 1` khi gặp số âm trong C++.

            - **Độ phức tạp:** Thời gian $O(1)$, Bộ nhớ $O(1)$.

            ```cpp
            #include <iostream>
            using namespace std;

            int main() {
                int n;
                cin >> n;
                cout << (n % 2 == 0 ? "EVEN" : "ODD") << '\n';
                return 0;
            }
            ```
            """,
        },
        new Problem
        {
            Id = G("50000000-0000-0000-0000-000000000004"),
            OwnerId = G("10000000-0000-0000-0000-000000000002"),
            Code = "MAXARR",
            Title = "Tìm giá trị lớn nhất trong mảng",
            Difficulty = Difficulty.Easy,
            TimeLimitMs = 1000,
            MemoryLimitKb = 262144,
            Tags = ["Mảng", "Vòng lặp"],
            IsPublic = true,
            CreatedAt = BaseTime.AddMinutes(3),
            StatementMarkdown = """
            ## Đề bài

            Cho mảng gồm $N$ số nguyên $a_1, a_2, \dots, a_N$. Hãy tìm giá trị lớn nhất trong mảng.

            ### Dữ liệu vào (Input)
            - Dòng đầu tiên chứa số nguyên dương $N$ ($1 \le N \le 10^5$).
            - Dòng thứ hai chứa $N$ số nguyên $a_i$ ($-10^9 \le a_i \le 10^9$).

            ### Kết quả (Output)
            In ra giá trị lớn nhất tìm được.

            ---

            ## Hướng dẫn chi tiết từng bước

            ### 1. Phân tích đầu vào / đầu ra & kiểu dữ liệu
            - $N \le 10^5$, mỗi phần tử nằm trong $[-10^9, 10^9]$ $\rightarrow$ dùng `long long` (hoặc `int`).
            - Không nhất thiết phải lưu cả $10^5$ phần tử vào mảng: có thể đọc từng phần tử và cập nhật giá trị lớn nhất ngay trong vòng lặp!

            ### 2. Các bước giải chi tiết
            1. Đọc `n`.
            2. Đọc **phần tử đầu tiên** và gán làm giá trị lớn nhất ban đầu: `long long maxVal; cin >> maxVal;`.
            3. Lặp `n - 1` lượt còn lại (`for (int i = 1; i < n; i++)`):
               - Đọc `x`.
               - Nếu `x > maxVal` thì cập nhật `maxVal = x;` (hoặc dùng `maxVal = max(maxVal, x);`).
            4. In ra `maxVal`.

            ### 3. Lỗi thường gặp cần tránh
            - **Khởi tạo `maxVal = 0;`:** khi toàn bộ dãy là số âm (như `-5 -2 -10 -3`), không phần tử nào lớn hơn `0` nên kết quả bị sai thành `0` thay vì `-2`!
            - **Quên tăng tốc `cin`** với $N = 10^5$: nên thêm `ios::sync_with_stdio(false); cin.tie(nullptr);`.

            ## Code mẫu tham khảo

            ```cpp
            #include <algorithm>
            #include <iostream>
            using namespace std;

            int main() {
                ios::sync_with_stdio(false); // Tăng tốc nhập xuất khi N lên tới 10^5
                cin.tie(nullptr);

                int n;
                cin >> n;

                long long maxVal;            // Khởi tạo bằng chính phần tử đầu tiên (tránh sai khi dãy toàn số âm)
                cin >> maxVal;
                for (int i = 1; i < n; i++) {
                    long long x;
                    cin >> x;
                    maxVal = max(maxVal, x); // Cập nhật cực đại nếu gặp phần tử lớn hơn
                }

                cout << maxVal << '\n';
                return 0;
            }
            ```

            ### Giải thích chi tiết từng dòng code
            - `#include <algorithm>`: Cung cấp hàm `max(a, b)` tiện lợi và rõ ràng.
            - `long long maxVal; cin >> maxVal;`: Dùng phần tử đầu tiên làm ứng viên ban đầu thay vì số `0`, nhờ đó đúng với mọi dãy toàn số âm lẫn dãy chỉ có `1` phần tử.
            - `for (int i = 1; i < n; i++)`: Đọc tiếp `n - 1` phần tử còn lại và cập nhật `maxVal`, bộ nhớ sử dụng chỉ là $O(1)$.
            """,
            EditorialMarkdown = """
            ### Phân tích lời giải

            Luôn khởi tạo biến giữ cực đại bằng phần tử đầu tiên (hoặc `LLONG_MIN`) để tránh lỗi khi mọi phần tử trong mảng đều âm. Duyệt một lượt cập nhật `maxVal` cho độ phức tạp tối ưu.

            - **Độ phức tạp:** Thời gian $O(N)$, Bộ nhớ $O(1)$.

            ```cpp
            #include <algorithm>
            #include <iostream>
            using namespace std;

            int main() {
                ios::sync_with_stdio(false);
                cin.tie(nullptr);
                int n;
                long long ans, x;
                cin >> n >> ans;
                for (int i = 1; i < n; i++) {
                    cin >> x;
                    ans = max(ans, x);
                }
                cout << ans << '\n';
                return 0;
            }
            ```
            """,
        },
        new Problem
        {
            Id = G("50000000-0000-0000-0000-000000000005"),
            OwnerId = G("10000000-0000-0000-0000-000000000002"),
            Code = "PRIME",
            Title = "Kiểm tra số nguyên tố tối ưu",
            Difficulty = Difficulty.Medium,
            TimeLimitMs = 1000,
            MemoryLimitKb = 262144,
            Tags = ["Số học", "Toán học"],
            IsPublic = true,
            CreatedAt = BaseTime.AddMinutes(4),
            StatementMarkdown = """
            ## Đề bài

            Một số nguyên dương $n > 1$ được gọi là **số nguyên tố** nếu nó chỉ có đúng hai ước dương là $1$ và chính nó.
            Cho số nguyên $n$, hãy kiểm tra xem $n$ có phải là số nguyên tố hay không.

            ### Dữ liệu vào (Input)
            Một dòng chứa số nguyên $n$ ($0 \le n \le 10^{12}$).

            ### Kết quả (Output)
            In ra `YES` nếu $n$ là số nguyên tố, ngược lại in ra `NO`.

            ### Gợi ý độ phức tạp
            Chỉ cần duyệt ước từ $2$ đến $\sqrt{n}$ với độ phức tạp $O(\sqrt{n})$. Nếu duyệt đến $n$ sẽ bị **TLE**!

            ---

            ## Hướng dẫn chi tiết từng bước

            ### 1. Phân tích đầu vào / đầu ra & kiểu dữ liệu
            - $n$ có thể lên tới $10^{12}$ ($> 2{,}14 \times 10^9$), vì vậy cả biến `n` lẫn biến chạy `i` **phải dùng `long long`**.
            - Nếu duyệt từ $2 \to n-1$ ($O(N)$), khi $n \approx 10^{10}$ vòng lặp mất vài chục giây và bị **TLE**.

            ### 2. Ý tưởng tối ưu $O(\sqrt{N})$
            - Nếu $n$ có một ước $d > \sqrt{n}$ thì thương $n / d$ chắc chắn là một ước khác thỏa $2 \le n / d < \sqrt{n}$. Do đó chỉ cần tìm ước trong đoạn $[2, \sqrt{n}]$!
            - Với $n \le 10^{12}$, $\sqrt{n} \le 10^6$ bước lặp — chạy chưa tới `15 ms`.

            ### 3. Các bước giải chi tiết
            1. Viết hàm `bool isPrime(long long n)`:
               - Nếu `n < 2` $\rightarrow$ `return false;` (xử lý biên `0` và `1`).
               - Lặp `for (long long i = 2; i * i <= n; i++)`: nếu `n % i == 0` $\rightarrow$ `return false;`.
               - Hết vòng lặp $\rightarrow$ `return true;`.
            2. In `YES` nếu `isPrime(n)` đúng, ngược lại in `NO`.

            ### 4. Lỗi thường gặp cần tránh
            - **Dùng `int i` trong `i * i <= n`:** khi $n = 9\,999\,999\,967$, `i` tới $10^5$ thì `i * i` vượt $2^{31}-1$ và tràn số thành âm, gây vòng lặp vô hạn (**TLE**)!
            - **Quên kiểm tra `n < 2`:** làm `n = 1` hoặc `n = 0` bị trả nhầm `YES`.

            ## Code mẫu tham khảo

            ```cpp
            #include <iostream>
            using namespace std;

            bool isPrime(long long n) {
                if (n < 2) {                         // 0 và 1 không phải số nguyên tố
                    return false;
                }
                for (long long i = 2; i * i <= n; i++) { // i phải là long long để i * i không bị tràn int
                    if (n % i == 0) {                // Tìm thấy một ước khác 1 và n -> hợp số
                        return false;
                    }
                }
                return true;
            }

            int main() {
                long long n;                         // n có thể lên tới 10^12 -> dùng long long
                cin >> n;
                cout << (isPrime(n) ? "YES" : "NO") << '\n';
                return 0;
            }
            ```

            ### Giải thích chi tiết từng dòng code
            - `if (n < 2) return false;`: Loại ngay hai trường hợp biên `n = 0` và `n = 1`.
            - `for (long long i = 2; i * i <= n; i++)`: Kiểm tra điều kiện `i * i <= n` bằng số nguyên 64-bit, nhanh và chính xác tuyệt đối hơn việc gọi `sqrt(n)` (tránh sai số số thực).
            - Nếu `n = 2`, vòng lặp không chạy lượt nào vì `4 <= 2` sai ngay, hàm trả đúng `true` (`YES`).
            """,
            EditorialMarkdown = """
            ### Phân tích thuật toán $O(\sqrt{N})$

            - Đặc biệt chú ý biên $n < 2$ (`n = 0` và `n = 1`) **không phải** số nguyên tố $\Rightarrow$ in `NO`.
            - Nếu $n$ là hợp số, tồn tại ước $d$ sao cho $2 \le d \le \sqrt{n}$. Với $n \le 10^{12}$, $\sqrt{n} \le 10^6$ phép chia — chạy trong chưa đầy `15 ms`.
            - Dùng điều kiện lặp `i * i <= n` với biến `long long i` để tránh sai số dấu phẩy động của `sqrt()` và tránh tràn `int`.

            ```cpp
            #include <iostream>
            using namespace std;

            bool isPrime(long long n) {
                if (n < 2) return false;
                for (long long i = 2; i * i <= n; i++) {
                    if (n % i == 0) return false;
                }
                return true;
            }

            int main() {
                long long n;
                cin >> n;
                cout << (isPrime(n) ? "YES" : "NO") << '\n';
                return 0;
            }
            ```
            """,
        },
        new Problem
        {
            Id = G("50000000-0000-0000-0000-000000000006"),
            OwnerId = G("10000000-0000-0000-0000-000000000002"),
            Code = "PALIN",
            Title = "Kiểm tra xâu đối xứng",
            Difficulty = Difficulty.Medium,
            TimeLimitMs = 1000,
            MemoryLimitKb = 262144,
            Tags = ["Chuỗi", "Hai con trỏ"],
            IsPublic = true,
            CreatedAt = BaseTime.AddMinutes(5),
            StatementMarkdown = """
            ## Đề bài

            Cho một xâu ký tự $S$ chỉ gồm các chữ cái thường không có khoảng trắng. Xâu $S$ được gọi là **đối xứng (Palindrome)** nếu đọc từ trái sang phải hay từ phải sang trái đều giống nhau.

            ### Dữ liệu vào (Input)
            Một dòng duy nhất chứa xâu $S$ ($1 \le |S| \le 2 \times 10^5$).

            ### Kết quả (Output)
            In ra `YES` nếu $S$ đối xứng, ngược lại in ra `NO`.

            ---

            ## Hướng dẫn chi tiết từng bước

            ### 1. Phân tích đầu vào / đầu ra & kiểu dữ liệu
            - Độ dài xâu $S$ có thể tới $2 \times 10^5$ ký tự và không chứa khoảng trắng $\rightarrow$ dùng `string s; cin >> s;` (C++) hoặc `s = sys.stdin.read().strip()` (Python).

            ### 2. Kỹ thuật Hai con trỏ (Two Pointers)
            1. Đặt con trỏ trái `l = 0` (ký tự đầu) và con trỏ phải `r = s.size() - 1` (ký tự cuối).
            2. Trong khi `l < r`:
               - Nếu `s[l] != s[r]` $\rightarrow$ xâu **không** đối xứng $\rightarrow$ in `NO` và dừng ngay!
               - Ngược lại, dịch hai con trỏ tiến vào giữa: `l++; r--;`.
            3. Nếu thoát vòng lặp mà không gặp cặp nào khác nhau $\rightarrow$ in `YES`.
            - Với Python, bạn cũng có thể so sánh trực tiếp `s == s[::-1]`.

            ### 3. Lỗi thường gặp cần tránh
            - Tự tạo xâu đảo ngược bằng vòng lặp nối từng ký tự `rev = rev + s[i]` trong một số ngôn ngữ có thể chậm $O(|S|^2)$ khi $|S| = 2 \times 10^5$! Kỹ thuật hai con trỏ chỉ tốn $O(|S|)$ thời gian và $O(1)$ bộ nhớ phụ.
            - Quên xử lý xâu có đúng 1 ký tự (như `"a"`): vòng `while (l < r)` chạy 0 lần và in đúng `YES`.

            ## Code mẫu tham khảo

            **C++17 (Hai con trỏ)**
            ```cpp
            #include <iostream>
            #include <string>
            using namespace std;

            int main() {
                ios::sync_with_stdio(false);
                cin.tie(nullptr);

                string s;
                cin >> s;                            // Đọc xâu S (không có khoảng trắng)

                int l = 0;                           // Con trỏ bắt đầu từ đầu xâu
                int r = (int)s.size() - 1;           // Con trỏ bắt đầu từ cuối xâu
                while (l < r) {
                    if (s[l] != s[r]) {              // Phát hiện một cặp đối xứng không khớp
                        cout << "NO\n";
                        return 0;                    // Kết thúc ngay không cần kiểm tra tiếp
                    }
                    l++;
                    r--;
                }

                cout << "YES\n";                    // Mọi cặp đều khớp -> xâu đối xứng
                return 0;
            }
            ```

            **Python 3.12**
            ```python
            import sys

            s = sys.stdin.read().strip()             # Đọc xâu và bỏ ký tự xuống dòng ở hai đầu
            print("YES" if s == s[::-1] else "NO")   # s[::-1] tạo bản sao đảo ngược của xâu s
            ```

            ### Giải thích chi tiết từng dòng code
            - `int l = 0; int r = (int)s.size() - 1;`: Ép `s.size()` sang `int` trước khi trừ `1` (thói quen an toàn với `size_t` không dấu).
            - `while (l < r)`: Chỉ cần đối chiếu nửa đầu với nửa cuối xâu; khi `|S| = 1` (`l == r == 0`), điều kiện sai ngay nên trả `YES`.
            - `return 0;` ngay trong `if (s[l] != s[r])` giúp thoát sớm mà không cần thêm biến cờ `bool ok`.
            """,
            EditorialMarkdown = """
            ### Phân tích lời giải

            Sử dụng hai con trỏ `l = 0` và `r = |S| - 1` đối chiếu đối xứng dần vào giữa. Không tốn bộ nhớ phụ để đảo xâu và thoát ngay khi phát hiện cặp lệch đầu tiên.

            - **Độ phức tạp:** Thời gian $O(|S|)$, Bộ nhớ phụ $O(1)$.

            ```cpp
            #include <iostream>
            #include <string>
            using namespace std;

            int main() {
                ios::sync_with_stdio(false);
                cin.tie(nullptr);
                string s;
                cin >> s;
                int l = 0, r = (int)s.size() - 1;
                while (l < r) {
                    if (s[l++] != s[r--]) {
                        cout << "NO\n";
                        return 0;
                    }
                }
                cout << "YES\n";
                return 0;
            }
            ```
            """,
        },
        new Problem
        {
            Id = G("50000000-0000-0000-0000-000000000007"),
            OwnerId = G("10000000-0000-0000-0000-000000000006"),
            Code = "TWOSUM",
            Title = "Đếm cặp số có tổng bằng K",
            Difficulty = Difficulty.Hard,
            TimeLimitMs = 1500,
            MemoryLimitKb = 262144,
            Tags = ["Bảng băm", "Hai con trỏ", "Sắp xếp"],
            IsPublic = true,
            CreatedAt = BaseTime.AddMinutes(6),
            StatementMarkdown = """
            ## Đề bài

            Cho dãy $N$ số nguyên $a_1, a_2, \dots, a_N$ và số nguyên $K$. Hãy đếm số cặp chỉ số $(i, j)$ sao cho $1 \le i < j \le N$ và $a_i + a_j = K$.

            ### Dữ liệu vào (Input)
            - Dòng 1: Hai số nguyên $N$ và $K$ ($1 \le N \le 2 \times 10^5$, $-10^9 \le K \le 10^9$).
            - Dòng 2: $N$ số nguyên $a_1, a_2, \dots, a_N$ ($|a_i| \le 10^9$).

            ### Kết quả (Output)
            Một số nguyên duy nhất là số cặp thỏa mãn.

            ---

            ## Hướng dẫn chi tiết từng bước

            ### 1. Phân tích độ phức tạp & kiểu dữ liệu
            - Với $N = 2 \times 10^5$, hai vòng lặp lồng nhau ($O(N^2)$) thực hiện tới $\approx 2 \times 10^{10}$ phép toán $\Rightarrow$ **chắc chắn bị TLE**!
            - Số cặp thỏa mãn có thể đạt tối đa $\dfrac{N(N-1)}{2} \approx 2 \times 10^{10}$ (khi mọi phần tử bằng nhau và $a_i + a_j = K$), **vượt ngưỡng `int`** $\Rightarrow$ biến kết quả `pairs` **bắt buộc dùng `long long`**!
            - Các giá trị `k` và `x` cũng nên dùng `long long` để hiệu `k - x` (tối đa $\pm 2 \times 10^9$) không gặp rủi ro tràn số.

            ### 2. Ý tưởng Bảng băm một lượt duyệt ($O(N)$)
            1. Duy trì bảng tần suất `freq` (dùng `unordered_map<long long, long long>` trong C++ hoặc `dict` trong Python) lưu số lần mỗi giá trị đã xuất hiện **trước** vị trí đang xét.
            2. Khi đọc phần tử thứ `i` có giá trị `x`:
               - Giá trị cần ghép cặp với `x` là `need = k - x`.
               - Cộng `freq[need]` vào biến đếm `pairs` (vì mọi vị trí trước đó mang giá trị `need` đều tạo thành một cặp hợp lệ `(i', i)` với `i' < i`).
               - Sau đó mới tăng `freq[x]++` để `x` không tự ghép với chính mình!

            ### 3. Lỗi thường gặp cần tránh
            - **Dùng `int` cho `pairs`:** test lớn gồm nhiều số giống nhau (ví dụ $2 \times 10^5$ số `1` với `K = 2`) sẽ bị tràn số 32-bit!
            - **Cập nhật `freq[x]++` trước khi tìm `k - x`:** nếu `K = 2 * x`, phần tử `x` sẽ tự đếm ghép với chính nó (`i == j`) và cho kết quả sai.

            ## Code mẫu tham khảo

            ```cpp
            #include <iostream>
            #include <unordered_map>
            using namespace std;

            int main() {
                ios::sync_with_stdio(false);
                cin.tie(nullptr);

                int n;
                long long k;
                cin >> n >> k;

                unordered_map<long long, long long> freq; // Lưu số lần mỗi giá trị đã xuất hiện ở bên trái
                long long pairs = 0;                      // Tổng số cặp có thể lên tới ~2*10^10 -> dùng long long
                for (int i = 0; i < n; i++) {
                    long long x;
                    cin >> x;
                    auto it = freq.find(k - x);           // Kiểm tra phần tử bù (k - x) đã gặp trước đó chưa
                    if (it != freq.end()) {
                        pairs += it->second;              // Cộng toàn bộ số lần xuất hiện của (k - x)
                    }
                    freq[x]++;                            // Chỉ thêm x vào bảng sau khi đã đếm xong (tránh i == j)
                }

                cout << pairs << '\n';
                return 0;
            }
            ```

            ### Giải thích chi tiết từng dòng code
            - `unordered_map<long long, long long> freq;`: Ánh xạ giá trị số sang số lần xuất hiện, tra cứu trung bình $O(1)$.
            - `auto it = freq.find(k - x);`: Dùng `.find()` thay vì `freq[k - x]` để tránh tự động chèn thêm các khóa rác có giá trị `0` vào bảng băm (tiết kiệm bộ nhớ và thời gian).
            - `pairs += it->second;`: Nếu đã gặp `3` số bằng `k - x` trước đó thì `x` hiện tại tạo thêm `3` cặp hợp lệ mới.
            - `freq[x]++;`: Đặt sau bước tìm kiếm để bảo đảm chỉ số `i < j` chặt chẽ.
            """,
            EditorialMarkdown = """
            ### Phân tích lời giải $O(N)$

            Dùng bảng băm `unordered_map<long long, long long>` lưu tần suất các phần tử đã đi qua. Với mỗi phần tử `x` đang đọc, cộng `freq[k - x]` vào đáp án rồi mới tăng `freq[x]++` để bảo đảm `i < j` và tránh tự ghép. Chú ý kiểu `long long` cho đáp án.

            - **Độ phức tạp:** Thời gian trung bình $O(N)$, Bộ nhớ $O(N)$.

            ```cpp
            #include <iostream>
            #include <unordered_map>
            using namespace std;

            int main() {
                ios::sync_with_stdio(false);
                cin.tie(nullptr);
                int n;
                long long k, x, pairs = 0;
                cin >> n >> k;
                unordered_map<long long, long long> freq;
                for (int i = 0; i < n; i++) {
                    cin >> x;
                    auto it = freq.find(k - x);
                    if (it != freq.end()) pairs += it->second;
                    freq[x]++;
                }
                cout << pairs << '\n';
                return 0;
            }
            ```
            """,
        },
    ];

    public static IReadOnlyList<TestCase> TestCases() =>
    [
        // HELLO
        new TestCase { Id = G("60000000-0000-0000-0000-000000000001"), ProblemId = G("50000000-0000-0000-0000-000000000001"), Input = "", ExpectedOutput = "Hello, CodeForge!", IsSample = true, OrderIndex = 1 },
        new TestCase { Id = G("60000000-0000-0000-0000-000000000002"), ProblemId = G("50000000-0000-0000-0000-000000000001"), Input = "", ExpectedOutput = "Hello, CodeForge!", IsSample = false, OrderIndex = 2 },
        // SUM2
        new TestCase { Id = G("60000000-0000-0000-0000-000000000003"), ProblemId = G("50000000-0000-0000-0000-000000000002"), Input = "3 5", ExpectedOutput = "8", IsSample = true, OrderIndex = 1 },
        new TestCase { Id = G("60000000-0000-0000-0000-000000000004"), ProblemId = G("50000000-0000-0000-0000-000000000002"), Input = "-10 25", ExpectedOutput = "15", IsSample = true, OrderIndex = 2 },
        new TestCase { Id = G("60000000-0000-0000-0000-000000000005"), ProblemId = G("50000000-0000-0000-0000-000000000002"), Input = "1000000000000 2000000000000", ExpectedOutput = "3000000000000", IsSample = false, OrderIndex = 3 },
        new TestCase { Id = G("60000000-0000-0000-0000-000000000006"), ProblemId = G("50000000-0000-0000-0000-000000000002"), Input = "0 0", ExpectedOutput = "0", IsSample = false, OrderIndex = 4 },
        new TestCase { Id = G("60000000-0000-0000-0000-000000000007"), ProblemId = G("50000000-0000-0000-0000-000000000002"), Input = "-999999999999 -1", ExpectedOutput = "-1000000000000", IsSample = false, OrderIndex = 5 },
        // EVENODD
        new TestCase { Id = G("60000000-0000-0000-0000-000000000008"), ProblemId = G("50000000-0000-0000-0000-000000000003"), Input = "4", ExpectedOutput = "EVEN", IsSample = true, OrderIndex = 1 },
        new TestCase { Id = G("60000000-0000-0000-0000-000000000009"), ProblemId = G("50000000-0000-0000-0000-000000000003"), Input = "7", ExpectedOutput = "ODD", IsSample = true, OrderIndex = 2 },
        new TestCase { Id = G("60000000-0000-0000-0000-000000000010"), ProblemId = G("50000000-0000-0000-0000-000000000003"), Input = "0", ExpectedOutput = "EVEN", IsSample = false, OrderIndex = 3 },
        new TestCase { Id = G("60000000-0000-0000-0000-000000000011"), ProblemId = G("50000000-0000-0000-0000-000000000003"), Input = "-13", ExpectedOutput = "ODD", IsSample = false, OrderIndex = 4 },
        // MAXARR
        new TestCase { Id = G("60000000-0000-0000-0000-000000000012"), ProblemId = G("50000000-0000-0000-0000-000000000004"), Input = "5\n1 9 3 7 2", ExpectedOutput = "9", IsSample = true, OrderIndex = 1 },
        new TestCase { Id = G("60000000-0000-0000-0000-000000000013"), ProblemId = G("50000000-0000-0000-0000-000000000004"), Input = "4\n-5 -2 -10 -3", ExpectedOutput = "-2", IsSample = true, OrderIndex = 2 },
        new TestCase { Id = G("60000000-0000-0000-0000-000000000014"), ProblemId = G("50000000-0000-0000-0000-000000000004"), Input = "1\n42", ExpectedOutput = "42", IsSample = false, OrderIndex = 3 },
        new TestCase { Id = G("60000000-0000-0000-0000-000000000015"), ProblemId = G("50000000-0000-0000-0000-000000000004"), Input = "6\n100 200 300 999999999 0 -1", ExpectedOutput = "999999999", IsSample = false, OrderIndex = 4 },
        // PRIME
        new TestCase { Id = G("60000000-0000-0000-0000-000000000016"), ProblemId = G("50000000-0000-0000-0000-000000000005"), Input = "17", ExpectedOutput = "YES", IsSample = true, OrderIndex = 1 },
        new TestCase { Id = G("60000000-0000-0000-0000-000000000017"), ProblemId = G("50000000-0000-0000-0000-000000000005"), Input = "15", ExpectedOutput = "NO", IsSample = true, OrderIndex = 2 },
        new TestCase { Id = G("60000000-0000-0000-0000-000000000018"), ProblemId = G("50000000-0000-0000-0000-000000000005"), Input = "1", ExpectedOutput = "NO", IsSample = false, OrderIndex = 3 },
        new TestCase { Id = G("60000000-0000-0000-0000-000000000019"), ProblemId = G("50000000-0000-0000-0000-000000000005"), Input = "2", ExpectedOutput = "YES", IsSample = false, OrderIndex = 4 },
        new TestCase { Id = G("60000000-0000-0000-0000-000000000020"), ProblemId = G("50000000-0000-0000-0000-000000000005"), Input = "9999999967", ExpectedOutput = "YES", IsSample = false, OrderIndex = 5 },
        // PALIN
        new TestCase { Id = G("60000000-0000-0000-0000-000000000021"), ProblemId = G("50000000-0000-0000-0000-000000000006"), Input = "racecar", ExpectedOutput = "YES", IsSample = true, OrderIndex = 1 },
        new TestCase { Id = G("60000000-0000-0000-0000-000000000022"), ProblemId = G("50000000-0000-0000-0000-000000000006"), Input = "hust", ExpectedOutput = "NO", IsSample = true, OrderIndex = 2 },
        new TestCase { Id = G("60000000-0000-0000-0000-000000000023"), ProblemId = G("50000000-0000-0000-0000-000000000006"), Input = "abba", ExpectedOutput = "YES", IsSample = false, OrderIndex = 3 },
        new TestCase { Id = G("60000000-0000-0000-0000-000000000024"), ProblemId = G("50000000-0000-0000-0000-000000000006"), Input = "a", ExpectedOutput = "YES", IsSample = false, OrderIndex = 4 },
        // TWOSUM
        new TestCase { Id = G("60000000-0000-0000-0000-000000000025"), ProblemId = G("50000000-0000-0000-0000-000000000007"), Input = "5 6\n1 5 7 -1 5", ExpectedOutput = "3", IsSample = true, OrderIndex = 1 },
        new TestCase { Id = G("60000000-0000-0000-0000-000000000026"), ProblemId = G("50000000-0000-0000-0000-000000000007"), Input = "4 2\n1 1 1 1", ExpectedOutput = "6", IsSample = true, OrderIndex = 2 },
        new TestCase { Id = G("60000000-0000-0000-0000-000000000027"), ProblemId = G("50000000-0000-0000-0000-000000000007"), Input = "3 100\n1 2 3", ExpectedOutput = "0", IsSample = false, OrderIndex = 3 },
    ];

    private static Guid G(string value) => Guid.Parse(value);

    private static DateTime Utc(string iso) =>
        DateTime.Parse(iso, null, System.Globalization.DateTimeStyles.AdjustToUniversal | System.Globalization.DateTimeStyles.AssumeUniversal);
}
