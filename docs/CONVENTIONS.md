# Quy ước code

Tài liệu này là luật chung cho cả nhóm và cho các AI agent. Có điểm nào chưa hợp lý thì sửa file này trong một PR riêng, đừng mỗi người làm một kiểu.

**Nguồn tham khảo**
- Dự án .NET cũ của Đức: cách chia project Api / Application / Domain / Infrastructure, worker chạy nền, các loại exception, hằng số thông báo lỗi.
- Repo `digital-sat`: tách quy tắc cho agent (`AGENTS.md`, `CONTEXT.md`), phân quyền theo người tạo (Admin hoặc chủ sở hữu), chấm bất đồng bộ + polling, kiểm tra trước khi báo xong.

Những chỗ cố ý **làm khác** dự án cũ được ghi rõ ở từng mục.

---

## 1. Ngôn ngữ

| Thứ | Ngôn ngữ |
| --- | --- |
| Tên biến, class, file, route, commit, comment trong code | Tiếng Anh |
| Chữ trên giao diện, thông báo lỗi trả cho người dùng | Tiếng Việt |
| Tài liệu trong `docs/` | Tiếng Việt |

## 2. Cấu trúc repo

```
/
├── AGENTS.md              # quy tắc cho AI agent
├── CLAUDE.md              # chỉ chứa: @AGENTS.md
├── CONTEXT.md             # thuật ngữ + bẫy
├── README.md              # cách chạy local
├── .env.example           # mọi biến môi trường, giá trị giả
├── docker-compose.yml     # cả hệ thống: postgres + api + frontend
├── backend/
│   ├── App.sln
│   ├── src/
│   │   ├── Api/               # Program.cs, Controllers, xử lý lỗi, cấu hình auth
│   │   ├── Application/       # Services, DTOs, Validators, Judging, interfaces
│   │   ├── Domain/            # Entities, Enums
│   │   └── Infrastructure/    # AppDbContext, cấu hình EF, Migrations, DockerJudgeClient
│   └── tests/
│       └── Application.Tests/ # xUnit
├── frontend/
│   ├── src/
│   └── e2e/                   # Playwright (Miz phụ trách)
├── deploy/
│   ├── docker-compose.dev.yml # chỉ postgres, dùng lúc code
│   └── judge/                 # run.sh cho từng ngôn ngữ, chép vào container chấm
└── docs/
    ├── CONVENTIONS.md
    └── test-plan.md
```

**Chiều phụ thuộc** (giống dự án cũ): `Api → Infrastructure → Application → Domain`. Domain không tham chiếu project nào.

**Khác dự án cũ:** không có project `Shared`. Những thứ dùng chung (exception, phân trang) nằm trong `Application/Common`.

## 3. Backend

**Phiên bản:** .NET 10 (LTS). .NET 8 mà dự án cũ dùng đã hết hỗ trợ từ 10/11/2026.

### 3.1 Luồng xử lý

```
Controller  →  Service  →  IAppDbContext (EF Core)
   mỏng        nghiệp vụ      truy vấn
```

- **Controller** chỉ nhận request, gọi một method của service, trả kết quả. Không `try/catch`, không truy vấn DB, không có logic.
- **Service** chứa toàn bộ nghiệp vụ, kiểm tra quyền và ném exception khi có lỗi.
- **Không có Repository.** Service dùng thẳng `IAppDbContext`, giống dự án cũ dùng `ICrmContext`. Đây là chỗ sửa lại kế hoạch ban đầu (từng ghi Controller → Service → Repository).

### 3.2 Tổ chức theo tính năng (trong `Application/`)

```
Application/
├── Abstractions/        # IAppDbContext, IJudgeClient, ICurrentUser
├── Common/              # Exceptions, PagedResult, PageQuery, ErrorMessages, Roles
├── Auth/                # AuthService, Dtos/, Validators/
├── Courses/             # CourseService (đọc), CourseManageService (Author/Admin)
├── Lessons/
├── Problems/
├── Submissions/
├── Judging/             # JudgeQueue, JudgeWorker, OutputComparer, VerdictAggregator
├── Leaderboard/
└── DependencyInjection.cs
```

- **Mỗi file một class.** Dự án cũ hay để interface và class chung một file `ICampaignService.cs` dài gần 1.000 dòng; ở đây không làm vậy.
- **Service là class thường, không có interface.** Chỉ 3 boundary dưới đây có interface, vì cần thay được hoặc mock được:
  - `IAppDbContext`: để test.
  - `IJudgeClient`: hiện là `DockerJudgeClient`. Sau này muốn đưa lên VPS thì đổi sang Judge0 mà không động vào code khác.
  - `ICurrentUser`: đọc người dùng hiện tại từ JWT.
- Đăng ký DI gom ở `DependencyInjection.cs` của từng project (`AddApplication()`, `AddInfrastructure(config)`), giống dự án cũ.

### 3.3 Đặt tên

| Thứ | Quy ước | Ví dụ |
| --- | --- | --- |
| Entity | PascalCase, số ít | `Course`, `TestCase`, `LessonProgress` |
| Bảng và cột trong DB | snake_case, tự sinh | `courses`, `owner_id` |
| Khóa chính | `Guid Id` | |
| DTO nhận vào | `<Động từ><Danh từ>Request` | `CreateCourseRequest`, `SubmitSolutionRequest` |
| DTO trả ra | `<Danh từ>Response`, `<Danh từ>ListItem` | `CourseDetailResponse`, `CourseListItem` |
| Tham số lọc / phân trang | `<Danh từ>Query` | `ProblemQuery : PageQuery` |
| Validator | `<Request>Validator` | `CreateCourseRequestValidator` |
| Method async | đuôi `Async`, nhận `CancellationToken ct` | `GetBySlugAsync(string slug, CancellationToken ct)` |
| Hằng số role | `Roles.Learner`, `Roles.Author`, `Roles.Admin` | |

**Khác dự án cũ:**
- Dự án cũ đặt tên class theo kiểu bảng (`campaign`, `organization_id`) và id là `string`. Ở đây class theo chuẩn C#, id kiểu `Guid`. Tên bảng snake_case do package `EFCore.NamingConventions` sinh qua `UseSnakeCaseNamingConvention()`.
- DTO dùng đuôi `Request` / `Response` thay vì `Creating` / `DetailView`, vì frontend sinh type từ Swagger và tên này dễ đọc hơn ở phía TypeScript.

### 3.4 Entity

```csharp
public abstract class Entity
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public DateTime CreatedAt { get; set; }   // set trong SaveChangesAsync, UTC
    public DateTime? UpdatedAt { get; set; }  // set trong SaveChangesAsync, UTC
}
```

- `AppDbContext.SaveChangesAsync` tự điền `CreatedAt` / `UpdatedAt` theo UTC. Không gán tay trong service.
- Không xóa mềm (soft delete) trong MVP. Dự án cũ có `deleted`, `deleted_by`; ở đây chưa cần.
- Cấu hình EF mỗi entity một file `IEntityTypeConfiguration<T>` trong `Infrastructure/Persistence/Configurations/`, giống `*_configuration.cs` của dự án cũ.
- Index bắt buộc: unique `Users.Email`, `Courses.Slug`, `Problems.Code`; thường `Submissions(ProblemId, UserId)` và `Submissions(Status)`.

### 3.5 API

- **Hợp đồng API là `frontend/src/api/client.ts` và `frontend/src/types/api.ts`** (frontend xong trước). Đường dẫn, tên trường, kiểu và giá trị enum của backend phải khớp hai file này.
- **REST**, prefix `/api`, danh từ số nhiều, kebab-case: `GET /api/courses/{slug}`, `POST /api/submissions`.
  **Khác dự án cũ** (kiểu `campaign/get-detail`, `campaign/create`, tên route để trong class hằng số): REST dễ đọc trên Swagger và sinh client TypeScript gọn hơn. Route viết thẳng trong attribute, không cần class hằng số.
- API cho Author / Admin nằm dưới `/api/manage/*`, API chỉ Admin dùng nằm dưới `/api/admin/*`.
- **JSON camelCase** (mặc định của ASP.NET). Enum trả dạng chuỗi (`"AC"`, `"Pending"`) qua `JsonStringEnumConverter`.
- **Thời gian:** UTC, ISO 8601.
- **Thành công thì trả thẳng DTO**, không bọc thêm lớp ngoài. **Khác dự án cũ** (`Response<T> { Result, Errors, Message }`): frontend đọc thẳng `data`, không phải `data.result`.
- **Phân trang:** query `page` (bắt đầu từ 1) và `pageSize` (mặc định 20, tối đa 100). Response:
  ```json
  { "items": [ ... ], "total": 135, "page": 1, "pageSize": 20 }
  ```
- **Status code:**

| Code | Khi nào |
| --- | --- |
| 200 | Đọc hoặc cập nhật thành công |
| 201 | Tạo mới thành công (kèm header `Location`) |
| 204 | Xóa thành công |
| 400 | Dữ liệu gửi lên sai |
| 401 | Chưa đăng nhập hoặc token hết hạn |
| 403 | Đã đăng nhập nhưng không có quyền |
| 404 | Không tìm thấy, **hoặc** có tồn tại nhưng người xem không được thấy (vd khóa Draft) |
| 409 | Xung đột (email đã dùng, slug trùng) |
| 429 | Gọi quá nhiều (Run, Submit) |

### 3.6 Xử lý lỗi

Service **ném exception**, một `GlobalExceptionHandler` (`IExceptionHandler`) đổi sang `ProblemDetails`:

| Exception | HTTP |
| --- | --- |
| `NotFoundException` | 404 |
| `BadRequestException` | 400 |
| `ForbiddenException` | 403 |
| `ConflictException` | 409 |
| Lỗi validation của FluentValidation | 400 (`ValidationProblemDetails`, có lỗi theo từng trường) |
| Mọi lỗi khác | 500. Môi trường Production chỉ trả thông báo chung, không lộ chi tiết |

- **Khác dự án cũ:** dự án cũ có cùng các loại exception nhưng bọc `try/catch` + `HandleException(ex)` trong **từng action**. Gom về một handler giúp controller ngắn và không ai quên bắt lỗi.
- Thông báo lỗi cho người dùng là hằng số tiếng Việt trong `Application/Common/ErrorMessages.cs` (giống `ApplicationErrorMessages` của dự án cũ):
  ```csharp
  public static class ErrorMessages
  {
      public const string CourseNotFound = "Không tìm thấy khóa học.";
      public const string EmailAlreadyUsed = "Email đã được sử dụng.";
  }
  ```

### 3.7 Validation

- Mỗi `...Request` có một `AbstractValidator` cho **hình dạng dữ liệu**: bắt buộc, độ dài, định dạng, khoảng giá trị. Tự chạy trước khi vào controller.
- **Kiểm tra nghiệp vụ** (email trùng, có quyền không, khóa đã xuất bản chưa) làm trong service và ném exception.
- Giới hạn cứng: source code tối đa 64 KB, input chạy thử tối đa 64 KB, Markdown bài học tối đa 200 KB.
- **Khác dự án cũ:** dự án cũ cài FluentValidation nhưng không viết validator nào, mà gọi `request.Validate(context)` bên trong service. Ở đây dùng validator thật.

### 3.8 Xác thực và phân quyền

- JWT chứa claims `sub` (UserId), `role`, `name`. Thời hạn 7 ngày, chưa cần refresh token trong MVP.
- `ICurrentUser` (đăng ký Scoped) đọc claims và có `Id`, `Role`, `IsAdmin`. Service inject vào khi cần biết ai đang gọi.
  **Khác dự án cũ:** dự án cũ đọc claims thành `UserHeader` trong controller rồi truyền `organizationId`, `userId` qua từng tham số của service.
- **Phân quyền theo role:** `[Authorize(Roles = Roles.Author + "," + Roles.Admin)]` đặt trên controller `/api/manage/*`.
- **Phân quyền theo chủ sở hữu:** kiểm tra trong service bằng một helper dùng chung:
  ```csharp
  // Application/Common/Ownership.cs
  public static void EnsureCanEdit(this ICurrentUser user, Guid ownerId)
  {
      if (!user.IsAdmin && user.Id != ownerId)
          throw new ForbiddenException(ErrorMessages.NoPermission);
  }
  ```
  Danh sách trong trang quản lý: Author chỉ lấy `OwnerId == user.Id`, Admin lấy tất cả. Cách này lấy từ policy trong repo `digital-sat`: admin thì cho, giáo viên thì so với người tạo.
- Mật khẩu hash bằng `PasswordHasher<User>` có sẵn trong ASP.NET Core Identity, không tự viết.

### 3.9 Truy vấn

- **Đọc dữ liệu:** `AsNoTracking()` + `Select(...)` thẳng sang DTO. Không load cả entity rồi mới map.
- **Không dùng AutoMapper.** Bản mới cần license key (dự án cũ phải khai `AutoMapperKey` trong cấu hình); MVP map tay là đủ và dễ đọc hơn.
- Tránh N+1: dùng `Select` lồng hoặc `Include`, không gọi DB trong vòng lặp.
- Migration đặt tên PascalCase dạng động từ: `AddEnrollments`, `AddOwnerIdToProblems`.

### 3.10 Chấm bài (`Application/Judging/`)

```
POST /api/submissions ─► lưu Submission(Pending) ─► JudgeQueue.Enqueue(id) ─► trả 202 { id }
                                                          │
JudgeWorker (BackgroundService) ◄─────────────────────────┘
   1. Chuyển Pending → Judging bằng update có điều kiện (đã chuyển rồi thì bỏ qua)
   2. Gọi IJudgeClient với code + toàn bộ test
   3. OutputComparer so từng test, VerdictAggregator ra verdict tổng
   4. Lưu SubmissionTestResults + Verdict, chuyển sang Done
```

**`DockerJudgeClient`** (trong `Infrastructure/Judging/`) dùng thư viện **Docker.DotNet** để nói chuyện với Docker Engine. Trên Windows kết nối qua `npipe://./pipe/docker_engine`; khi API chạy trong container thì qua `/var/run/docker.sock` (mount vào trong `docker-compose.yml`). Mỗi lần chấm:

1. **Tạo** container (chưa chạy) từ image của ngôn ngữ, với `HostConfig`:
   `NetworkMode = "none"`, `Memory = 256 MB`, `MemorySwap = 256 MB`, `NanoCPUs = 1 CPU`, `PidsLimit = 64`.
2. **Chép vào** `/work` một file tar gồm `main.cpp` / `main.py` / `Main.java`, `tests/1.in`, `tests/2.in`... và `run.sh` (lấy từ `deploy/judge/`). Dùng API chép file của Docker, **không mount thư mục từ máy**: cách mount hỏng khi API chạy trong container.
3. **Chạy** và chờ, có timeout tổng = số test × giới hạn thời gian + 10 giây.
4. **Đọc kết quả** mà `run.sh` ghi ra: file `result.json` gồm lỗi biên dịch (nếu có) và với mỗi test có mã thoát, thời gian (ms), output (cắt ở 1 MB).
5. **Xóa container trong `finally`**, kể cả khi lỗi hay timeout.

`run.sh` biên dịch một lần, rồi với mỗi test chạy `timeout <giây> <lệnh chạy> < tests/i.in | head -c 1048576 > out/i.out`, ghi mã thoát và thời gian. Image dùng: `gcc:14` (`g++ -O2 -std=c++17`), `python:3.12-slim`, `eclipse-temurin:21-jdk` (chạy với `-Xmx192m`). Cách đọc verdict từ mã thoát nằm trong `CONTEXT.md`.

- `JudgeQueue` dùng `Channel<Guid>`, đăng ký Singleton. `JudgeWorker` đăng ký bằng `AddHostedService`.
- Mỗi bài nộp mở một scope riêng (`IServiceScopeFactory.CreateScope()`) để lấy `AppDbContext`, giống worker của dự án cũ.
  **Khác dự án cũ:** dự án cũ dùng `ConcurrentQueue` + vòng lặp chờ; `Channel` đợi được mà không phải sleep.
- **Chống chấm hai lần:**
  ```csharp
  var claimed = await db.Submissions
      .Where(s => s.Id == id && s.Status == SubmissionStatus.Pending)
      .ExecuteUpdateAsync(s => s.SetProperty(x => x.Status, SubmissionStatus.Judging), ct);
  if (claimed == 0) return; // đã có worker khác nhận, hoặc đã chấm xong
  ```
  Không bật retry tự động. Repo `digital-sat` cũng tắt retry cho job chấm vì chạy lại có thể làm hỏng trạng thái.
- **Khởi động lại server:** worker nạp lại các bài `Pending`, và đưa bài `Judging` quá 5 phút về `Pending`.
- **Chấm tối đa 2 bài cùng lúc** (`SemaphoreSlim(2)` trong worker) để laptop không bị treo.
- Lỗi phía hệ thống chấm (Docker không phản hồi, timeout tổng, không đọc được `result.json`): verdict `IE`, ghi log, **không** tính là lỗi của người học.
- `POST /api/run` gọi thẳng `IJudgeClient` và chờ kết quả, timeout 15 giây, không lưu DB.
- **Chỉ chạy trên máy nhóm.** API có quyền điều khiển Docker, tức gần như toàn quyền trên máy, nên không mở API công khai lên Internet ngoài buổi demo.
- **Giới hạn tần suất** bằng `AddRateLimiter` của ASP.NET: Run 10 lần/phút/người, Submit 5 lần/phút/người.

### 3.11 Cấu hình và bí mật

- `appsettings.json` **chỉ chứa giá trị không bí mật** (mức log, giới hạn mặc định).
- Bí mật lấy từ biến môi trường: `ConnectionStrings__Default`, `Jwt__Secret`. Cấu hình chấm: `Judge__MaxConcurrency` (mặc định 2), `Docker__Endpoint` (để trống thì tự chọn theo hệ điều hành). Lúc dev dùng `dotnet user-secrets` hoặc file `.env` (không commit).
- `.env.example` liệt kê **mọi** key, giá trị giả, kèm một dòng mô tả.
- **Bài học từ dự án cũ:** dự án cũ commit connection string, mật khẩu DB, JWT secret và license key vào `appsettings.Development.json` / `appsettings.Testing.json`, kèm một file private key trong repo. Ở đây không bao giờ làm vậy. `.gitignore` phải chặn `appsettings.*.local.json`, `.env`, `*.pem`, `*.pfx`.

### 3.12 Log và health check

- Serilog ghi ra console và file theo ngày (như dự án cũ). Không log source code, mật khẩu, token hay nguyên request body.
- Endpoint `/health`, dùng cho healthcheck của Docker (như dự án cũ).

## 4. Frontend

> **Ghi chú 08/12:** frontend đã làm xong theo cấu trúc khác mục này: `src/pages/` thay cho `features/`, component tự viết trong `components/ui/primitives.tsx` thay cho shadcn/ui, type viết tay trong `src/types/api.ts` thay cho type sinh từ Swagger. Giữ nguyên, không refactor trong đồ án. Các quy tắc an toàn (không `rehype-raw`, không đưa bí mật vào frontend) vẫn áp dụng.

### 4.1 Cấu trúc

```
frontend/src/
├── api/
│   ├── client.ts            # fetch wrapper: gắn JWT, gặp 401 thì đăng xuất
│   └── generated/           # type sinh từ Swagger, KHÔNG sửa tay
├── components/
│   ├── ui/                  # component shadcn/ui
│   └── ...                  # component dùng chung: Layout, Markdown, CodeEditor, VerdictBadge
├── features/
│   ├── auth/                # pages/, components/, hooks.ts
│   ├── courses/
│   ├── problems/
│   ├── submissions/
│   ├── leaderboard/
│   └── manage/              # trang quản lý cho Author/Admin
├── routes.tsx
└── lib/                     # utils, format ngày giờ, hằng số
```

### 4.2 Quy tắc

- **Đặt tên:** component `PascalCase.tsx`, hook `useXxx.ts`, một component một file, **dùng named export** (không `export default`).
- **Gọi API chỉ qua hook TanStack Query** đặt trong `features/<x>/hooks.ts` (`useCourse(slug)`, `useSubmitSolution()`). Component không gọi `fetch` trực tiếp.
- **Query key thống nhất:** `['courses']`, `['course', slug]`, `['problem', code]`, `['submission', id]`, `['manage', 'courses']`.
- **Type lấy từ `api/generated`**, sinh bằng `openapi-typescript` từ Swagger. Không tự khai lại DTO. Backend đổi API thì chạy lại lệnh sinh type trong cùng PR.
- **Polling kết quả chấm:**
  ```ts
  useQuery({
    queryKey: ['submission', id],
    queryFn: () => getSubmission(id),
    refetchInterval: (q) => (q.state.data?.status === 'Done' ? false : 1000),
  });
  ```
  Sau 60 giây vẫn chưa `Done` thì báo "Hệ thống chấm đang bận, thử tải lại sau".
- **Form:** `react-hook-form` + `zod` (đi kèm shadcn Form). Quy tắc validate giống phía backend.
- **Phân quyền ở giao diện:** `<RequireAuth roles={['Author', 'Admin']}>` bọc các route quản lý. Đây chỉ là để ẩn hiện; backend vẫn phải tự kiểm tra quyền.
- **Markdown:** `react-markdown` + `remark-gfm`. **Không bật `rehype-raw`** (cho chạy HTML thô = lỗ hổng XSS).
- **Token:** lưu `localStorage` trong MVP. Chấp nhận được vì đã chặn HTML thô ở trên.
- **Mọi trang có đủ 3 trạng thái:** đang tải, lỗi, không có dữ liệu.
- **Biến môi trường:** chỉ `VITE_API_URL`. Không đưa bí mật nào vào frontend.

## 5. Git và PR

- Nhánh: `feat/be-<tên>`, `feat/fe-<tên>`, `fix/<tên>`, `test/<tên>`, `chore/<tên>`.
- Commit theo Conventional Commits: `feat(courses): add publish endpoint`.
- PR nhỏ, khoảng dưới 400 dòng thay đổi (không tính code sinh tự động và migration). Ghi mã tính năng (F1...) trong tiêu đề.
- Cần 1 người approve, CI xanh. Squash merge vào `main`.
- AI agent không tự commit hay push (xem `AGENTS.md`).

## 6. Test

| Loại | Ở đâu | Ai | Test gì |
| --- | --- | --- | --- |
| Unit (xUnit) | `backend/tests/Application.Tests` | Đức | `OutputComparer`, `VerdictAggregator`, `EnsureCanEdit`, tính % tiến độ, xếp hạng khi bằng điểm |
| Hệ thống chấm | `backend/tests/Application.Tests` + tay | Đức, Miz | Mỗi verdict một bài mẫu; code độc: vòng lặp vô hạn, fork bomb, gọi mạng, in output cực lớn, cấp phát 1 GB RAM. Sau khi chạy, `docker ps -a` không còn container sót |
| API (Postman / Bruno) | `docs/api-tests/` | Miz | Mọi endpoint ở mục 5 của kế hoạch, kể cả trường hợp sai quyền |
| E2E (Playwright) | `frontend/e2e` | Miz | Đăng ký → học → nộp bài → AC; Author tạo khóa → xuất bản → Learner thấy |

Tên test mô tả hành vi: `Aggregate_ReturnsFirstFailingVerdict_InTestOrder`.

## 7. Trước khi báo "xong"

**Backend**
- [ ] `dotnet build` không có warning mới
- [ ] `dotnet test` pass
- [ ] Đổi entity → có migration và đã áp lên DB local
- [ ] Đổi API → Swagger đúng, đã nhắc frontend sinh lại type

**Frontend**
- [ ] `npm run lint` và `npm run build` pass
- [ ] Đã bấm thử luồng liên quan trên trình duyệt, đủ 3 trạng thái đang tải / lỗi / rỗng

**Chung**
- [ ] Không có bí mật nào trong diff
- [ ] Đã xóa code chết, `console.log`, code comment bỏ đi
