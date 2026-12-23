// LỊCH SỬ THAY ĐỔI
// 2026-12-23: 2 Learner mẫu chuyển sang email @example.com
// 2026-12-18: đổi namespace sang Llm.*, email mẫu sang @example.com, bỏ câu chữ chấm tự động / Online Judge
// 2026-12-18: bỏ bài tập, test và ProblemId của bài học (gỡ chấm code); tài khoản và khóa học giữ nguyên

using Llm.Domain.Entities;
using Llm.Domain.Enums;

namespace Llm.Infrastructure.Persistence.Seed;

/// <summary>
/// Demo data converted from frontend/src/api/seedData.ts (generated once; edit here from now on).
/// Ids are fixed Guids so every fresh database gets the same ids. Passwords are hashed by DbSeeder.
/// Id prefixes: 1 users, 2 courses, 3 chapters, 4 lessons.
/// </summary>
public static class SeedData
{
    private static readonly DateTime BaseTime = new(2026, 12, 4, 8, 0, 0, DateTimeKind.Utc);

    public static IReadOnlyList<(User User, string Password)> Users() =>
    [
        (new User { Id = G("10000000-0000-0000-0000-000000000001"), Email = "admin@example.com", DisplayName = "Đức (Admin)", Role = UserRole.Admin, CreatedAt = Utc("2026-12-04T08:00:00Z") }, "Admin@123"),
        (new User { Id = G("10000000-0000-0000-0000-000000000002"), Email = "author@example.com", DisplayName = "Miz (Author)", Role = UserRole.Author, CreatedAt = Utc("2026-12-04T08:15:00Z") }, "Author@123"),
        (new User { Id = G("10000000-0000-0000-0000-000000000003"), Email = "learner@example.com", DisplayName = "Moi (Learner)", Role = UserRole.Learner, CreatedAt = Utc("2026-12-04T09:00:00Z") }, "Learner@123"),
        (new User { Id = G("10000000-0000-0000-0000-000000000004"), Email = "minh@example.com", DisplayName = "Trần Quang Minh", Role = UserRole.Learner, CreatedAt = Utc("2026-12-04T10:00:00Z") }, "123456"),
        (new User { Id = G("10000000-0000-0000-0000-000000000005"), Email = "linh@example.com", DisplayName = "Nguyễn Phương Linh", Role = UserRole.Learner, CreatedAt = Utc("2026-12-04T10:30:00Z") }, "123456"),
        (new User { Id = G("10000000-0000-0000-0000-000000000006"), Email = "thaygiaotre@example.com", DisplayName = "Hoàng Nam (Author)", Role = UserRole.Author, CreatedAt = Utc("2026-12-04T11:00:00Z") }, "Author@123"),
    ];

    public static IReadOnlyList<Course> Courses() =>
    [
        new Course
        {
            Id = G("20000000-0000-0000-0000-000000000001"),
            OwnerId = G("10000000-0000-0000-0000-000000000002"),
            Slug = "cpp-co-ban",
            Title = "C++ Cơ bản & Lập trình thi đấu nhập môn",
            Description = "Làm chủ cú pháp C++ hiện đại, nhập xuất tốc độ cao, cấu trúc rẽ nhánh, vòng lặp, mảng và kỹ thuật tối ưu độ phức tạp.",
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
            OrderIndex = 1,
            CreatedAt = BaseTime.AddMinutes(0),
            ContentMarkdown = """
            # Cấu trúc chương trình C++ đầu tiên

            Chào mừng bạn đến với khóa học **C++ Cơ bản**! Chương trình của bạn đọc dữ liệu từ luồng vào chuẩn (`stdin`) và in kết quả ra luồng ra chuẩn (`stdout`).

            ## Ví dụ mẫu

            ```cpp
            #include <iostream>
            using namespace std;

            int main() {
                cout << "Hello, LLM!\n";
                return 0;
            }
            ```

            ## Các lưu ý quan trọng khi nộp bài

            1. **Không in câu nhắc thừa** như `"Nhap n: "` vì output được so khớp từng dòng với đáp án chuẩn.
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
            OrderIndex = 1,
            CreatedAt = BaseTime.AddMinutes(4),
            ContentMarkdown = """
            # Tối ưu từ $O(N)$ xuống $O(\sqrt{N})$

            Máy tính thường xử lý khoảng $10^8$ phép tính mỗi giây. Với $n \le 10^{12}$:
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
            OrderIndex = 1,
            CreatedAt = BaseTime.AddMinutes(5),
            ContentMarkdown = """
            # Nhập xuất trong Python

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
            OrderIndex = 1,
            CreatedAt = BaseTime.AddMinutes(7),
            ContentMarkdown = """
            # Bài học nháp: Đếm cặp tổng bằng K với Hash Map

            Sử dụng `unordered_map` giúp giảm độ phức tạp từ $O(N^2)$ xuống $O(N)$.
            """,
        },
    ];

    private static Guid G(string value) => Guid.Parse(value);

    private static DateTime Utc(string iso) =>
        DateTime.Parse(iso, null, System.Globalization.DateTimeStyles.AdjustToUniversal | System.Globalization.DateTimeStyles.AssumeUniversal);
}
