# Quy ước code

Tài liệu này là luật chung cho cả nhóm và cho các AI agent. Có điểm nào chưa hợp lý thì sửa file này trong một PR riêng, đừng mỗi người làm một kiểu.

**Nguồn tham khảo**
- Dự án .NET cũ của Đức: cách chia project Api / Application / Domain / Infrastructure, các loại exception, hằng số thông báo lỗi.
- Repo `digital-sat`: tách quy tắc cho agent (`AGENTS.md`, `CONTEXT.md`), phân quyền theo người tạo (Admin hoặc chủ sở hữu), kiểm tra trước khi báo xong.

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
├── backend/
│   ├── App.sln
│   ├── Dockerfile             # image API (deploy lên Render)
│   ├── src/
│   │   ├── Api/               # Program.cs, Controllers, xử lý lỗi, cấu hình auth
│   │   ├── Application/       # Services, DTOs, Validators, interfaces
│   │   ├── Domain/            # Entities, Enums
│   │   └── Infrastructure/    # AppDbContext, cấu hình EF, Migrations, Seed
│   └── tests/
│       └── Application.Tests/ # xUnit
├── frontend/
│   ├── functions/             # Cloudflare Pages Function, chỉ có kho hình /images
│   └── src/                   # test Vitest trong src/test/
├── scripts/                   # script Node sinh dữ liệu tham chiếu, kèm test (node --test)
├── deploy/
│   └── docker-compose.dev.yml # chỉ postgres, dùng lúc code
└── docs/
    ├── CONVENTIONS.md
    ├── DEPLOY.md              # cách deploy, biến môi trường, sao lưu
    ├── FEATURES.md            # từng tính năng: cách hoạt động, quy tắc, nợ riêng
    └── HANDOFF.md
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
- **Không có Repository.** Service dùng thẳng `IAppDbContext`, giống dự án cũ. Đây là chỗ sửa lại kế hoạch ban đầu (từng ghi Controller → Service → Repository).

### 3.2 Tổ chức theo tính năng (trong `Application/`)

```
Application/
├── Abstractions/        # IAppDbContext, ICurrentUser
├── Common/              # Exceptions, PagedResult, PageQuery, ErrorMessages, Roles
├── Auth/                # AuthService, Dtos/, Validators/
├── Courses/             # CourseService (đọc), CourseManageService (Author/Admin), CourseProgressService (tiến độ lớp, chỉ đọc)
├── Lessons/
├── Quizzes/             # QuizService (làm bài), QuizManageService (soạn), QuizGrading (chấm)
├── Dashboard/           # ManageStatsService
├── Vocabulary/          # VocabularyService: ngôn ngữ, bộ từ
├── Reviews/             # ReviewService: thẻ ôn tập (từ chung và từ của bài), LocalDay
├── Users/               # UserProfileService: hồ sơ, lựa chọn dạng chữ
└── DependencyInjection.cs
```

- **Mỗi file một class.** Dự án cũ hay để interface và class chung một file `ICampaignService.cs` dài gần 1.000 dòng; ở đây không làm vậy.
- **Service là class thường, không có interface.** Chỉ 2 boundary dưới đây có interface, vì cần thay được khi test:
  - `IAppDbContext`: để test.
  - `ICurrentUser`: đọc người dùng hiện tại từ JWT.
- Đăng ký DI gom ở `DependencyInjection.cs` của từng project (`AddApplication()`, `AddInfrastructure(config)`), giống dự án cũ.

### 3.3 Đặt tên

| Thứ | Quy ước | Ví dụ |
| --- | --- | --- |
| Entity | PascalCase, số ít | `Course`, `Lesson`, `LessonProgress` |
| Bảng và cột trong DB | snake_case, tự sinh | `courses`, `owner_id` |
| Khóa chính | `Guid Id` | |
| DTO nhận vào | `<Động từ><Danh từ>Request` | `CreateCourseRequest`, `UpsertLessonRequest` |
| DTO trả ra | `<Danh từ>Response`, `<Danh từ>ListItem` | `CourseDetailResponse`, `CourseListItem` |
| Tham số lọc / phân trang | `<Danh từ>Query`, kế thừa `PageQuery` | `PageQuery` |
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
- Index bắt buộc: unique `Users.Email`, `Courses.Slug`, `Courses.InviteCode` (kèm CHECK `ck_courses_private_has_code`: khóa Riêng tư phải có mã); unique `LessonProgress(UserId, LessonId)` và `Enrollments(UserId, CourseId)`, `UserWordForms(UserId, LanguageId)`, `ReviewCards(UserId, WordId)`, `ReviewCards(UserId, LessonWordId)` (kèm CHECK `ck_review_cards_one_word`: đúng một trong hai cột có giá trị); unique `Languages.Code`, `WordLists.Code`; unique `Quizzes.LessonId`, `LessonWordSets.LessonId`; unique `Words(LanguageId, Text, Reading, TextAlt)` với `NULLS NOT DISTINCT`.

### 3.5 API

- **Hợp đồng API là `frontend/src/api/client.ts` và `frontend/src/types/api.ts`** (frontend xong trước). Đường dẫn, tên trường, kiểu và giá trị enum của backend phải khớp hai file này.
- **REST**, prefix `/api`, danh từ số nhiều, kebab-case: `GET /api/courses/{slug}`, `POST /api/lessons/{id}/complete`.
  **Khác dự án cũ** (kiểu `campaign/get-detail`, `campaign/create`, tên route để trong class hằng số): REST dễ đọc trên Swagger và sinh client TypeScript gọn hơn. Route viết thẳng trong attribute, không cần class hằng số.
- API cho Author / Admin nằm dưới `/api/manage/*`, API chỉ Admin dùng nằm dưới `/api/admin/*`.
- **JSON camelCase** (mặc định của ASP.NET). Enum trả dạng chuỗi (`"Published"`, `"Learner"`) qua `JsonStringEnumConverter`.
- **Thời gian:** UTC, ISO 8601. API cần biết "hôm nay" của người dùng thì nhận mốc đầu ngày / cuối ngày địa phương (UTC) từ client và kiểm tra bằng `LocalDay`, không tự lấy nửa đêm UTC.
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
| 401 | Chưa đăng nhập, token hết hạn, hoặc mật khẩu đã đổi sau lần đăng nhập đó. Chỉ dùng cho token hỏng: frontend gặp 401 là đăng xuất |
| 403 | Đã đăng nhập nhưng không có quyền |
| 404 | Không tìm thấy, **hoặc** có tồn tại nhưng người xem không được thấy (vd khóa Draft) |
| 409 | Xung đột (email đã dùng, slug trùng) |
| 429 | Vượt giới hạn theo IP: đăng nhập 10 lần/phút, đăng ký 5 lần/giờ. Theo tài khoản: nhập mã mời và tự đổi mật khẩu, mỗi việc 10 lần/10 phút (`Api/RateLimiting/AuthRateLimiting.cs`) |

### 3.6 Xử lý lỗi

Service **ném exception**, một `GlobalExceptionHandler` (`IExceptionHandler`) đổi sang `ProblemDetails`:

| Exception | HTTP |
| --- | --- |
| `NotFoundException` | 404 |
| `BadRequestException` | 400 |
| `ForbiddenException` | 403 |
| `ConflictException` | 409 |
| `UnauthorizedException`; lưu bị hỏng vì tài khoản đang gọi vừa bị xóa | 401 |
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
- Giới hạn cứng: Markdown bài học tối đa 200 KB.
- **Khác dự án cũ:** dự án cũ cài FluentValidation nhưng không viết validator nào, mà gọi `request.Validate(context)` bên trong service. Ở đây dùng validator thật.

### 3.8 Xác thực và phân quyền

- JWT chứa claims `sub` (UserId), `role`, `name`, `session_version`. Mỗi request đọc lại vai trò và số phiên từ DB trong một truy vấn (`CurrentUser.RefreshRoleAsync`). Thời hạn 7 ngày, chưa cần refresh token trong MVP.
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
- Chèn nhiều dòng có index unique mà request có thể chạy đồng thời: cấp `Id` tăng dần theo một thứ tự cố định (`Guid.CreateVersion7`), vì EF chèn theo thứ tự `Id` và `Id` ngẫu nhiên gây deadlock.
- Migration đặt tên PascalCase dạng động từ: `AddEnrollments`, `RemoveJudging`.
- Cột mới `NOT NULL` trên bảng đã có phải có `DEFAULT` trong DB (`HasDefaultValue`), để API bản trước vẫn thêm được dòng khi hai bản chạy lệch nhau. Vd `courses.visibility`.

### 3.9.1 Dữ liệu tham chiếu và dữ liệu mẫu

| | Dữ liệu tham chiếu | Dữ liệu mẫu |
| --- | --- | --- |
| Gồm | `Language`, `Word`, `WordList` | Tài khoản và khóa học thử |
| Môi trường | Mọi môi trường | Chỉ Development |
| Nguồn | JSON nhúng trong `Infrastructure/Persistence/ReferenceData/` | `Persistence/Seed/SeedData.cs` |
| Nạp | `ReferenceDataLoader`, mỗi lần khởi động, chạy lại không nhân đôi | `DbSeeder`, chỉ khi DB chưa có user |

- Thêm bộ từ: thêm một file JSON cùng dạng `hsk3-2026-1.json`, không sửa code. Ghi nguồn và giấy phép vào `ATTRIBUTION.md`. **Mọi file JSON trong thư mục này đều bị coi là bộ từ** (trừ `languages.json`), nên file soạn nghĩa nằm ở `scripts/`.
- Sửa nghĩa tiếng Việt: sửa `scripts/hsk3-2026-1.vi.tsv` rồi chạy `node scripts/build-hsk-word-list.mjs`.
- Ngôn ngữ có hai dạng chữ: điền `textName`, `textAltName`, `textAltLang`, `textAltFontFamily` trong `languages.json`, không sửa code. Điền đủ hai tên thì khung "Dạng chữ" trong hồ sơ tự hiện. Muốn nhập CSV nhận tên cột riêng của ngôn ngữ đó (vd "Từ (Giản thể)") thì thêm tên vào `HEADER_NAMES` trong `frontend/src/lib/wordCsv.ts`.
- Loader không xóa dòng và không ghi đè `Language.IsActive`. `MeaningVi` thì ghi đè khi file có nghĩa, giữ giá trị trong DB khi file không có; nhiều bộ chung một từ thì lấy nghĩa đầu tiên theo thứ tự mã bộ từ. Đổi `Text`, `Reading` hay `TextAlt` trong file tạo ra `Word` **mới**; từ cũ và thẻ của nó vẫn còn, nên cần migration dữ liệu.

### 3.10 Cấu hình và bí mật

- `appsettings.json` **chỉ chứa giá trị không bí mật** (mức log, giới hạn mặc định).
- Bí mật lấy từ biến môi trường: `ConnectionStrings__Default`, `Jwt__Secret`. Lúc dev dùng `dotnet user-secrets` hoặc file `.env` (không commit).
- `Database__AutoMigrate=true` để API tự áp migration khi khởi động (Development luôn bật). Dữ liệu mẫu chỉ seed ở Development, không có cờ bật ở môi trường khác.
- `Bootstrap__AdminEmail` + `Bootstrap__AdminPassword`: tạo Admin đầu tiên khi DB chưa có Admin (`AdminBootstrapper`).
- `Proxy__ForwardLimit`: số proxy đứng trước API (mặc định 1), dùng để lấy IP thật của client.
- `Cors__AllowedOrigins`: các origin của frontend, cách nhau bằng dấu phẩy (`Api/Cors/FrontendCors.cs`). Trống là không bật CORS.
- Cách đặt từng biến khi deploy: `docs/DEPLOY.md`.
- `.env.example` liệt kê **mọi** key, giá trị giả, kèm một dòng mô tả.
- Không commit bí mật dưới bất kỳ dạng nào. `.gitignore` phải chặn `appsettings.*.local.json`, `.env`, `*.pem`, `*.pfx`.

### 3.11 Log và health check

- Serilog ghi ra console; chỉ Development ghi thêm file theo ngày (`appsettings.Development.json`). Serilog gộp mảng `WriteTo` theo chỉ số, nên file Development phải liệt kê lại cả Console ở vị trí đầu. Không log source code, mật khẩu, token hay nguyên request body.
- Endpoint `/health`, dùng cho health check của Render. **Không truy vấn DB ở đây**: Render gọi liên tục nên Neon sẽ không bao giờ ngủ.

## 4. Frontend

> **Ghi chú 08/12:** frontend đã làm xong theo cấu trúc khác mục này: `src/pages/` thay cho `features/`, component tự viết trong `components/ui/primitives.tsx` thay cho shadcn/ui, type viết tay trong `src/types/api.ts` thay cho type sinh từ Swagger. Giữ nguyên, không refactor trong đồ án. Các quy tắc an toàn (không `rehype-raw`, không đưa bí mật vào frontend) vẫn áp dụng.

### 4.1 Cấu trúc

```
frontend/src/
├── api/
│   ├── client.ts            # fetch wrapper: gắn JWT, timeout, gặp 401 thì đăng xuất (hoặc gửi lại, nếu mật khẩu vừa đổi)
│   └── generated/           # type sinh từ Swagger, KHÔNG sửa tay
├── components/
│   ├── ui/                  # component shadcn/ui
│   └── ...                  # component dùng chung: Layout, Markdown
├── features/
│   ├── auth/                # pages/, components/, hooks.ts
│   ├── courses/
│   └── manage/              # trang quản lý cho Author/Admin
├── routes.tsx
└── lib/                     # utils, format ngày giờ, hằng số
```

### 4.2 Quy tắc

- **Đặt tên:** component `PascalCase.tsx`, hook `useXxx.ts`, một component một file, **dùng named export** (không `export default`).
- **Gọi API chỉ qua hook TanStack Query** đặt trong `features/<x>/hooks.ts` (`useCourse(slug)`, `useCompleteLesson()`). Component không gọi `fetch` trực tiếp.
- **Query key thống nhất:** `['courses']`, `['course', slug]`, `['lesson', id]`, `['manage', 'courses']`.
- **Type lấy từ `api/generated`**, sinh bằng `openapi-typescript` từ Swagger. Không tự khai lại DTO. Backend đổi API thì chạy lại lệnh sinh type trong cùng PR.
- **Form:** `react-hook-form` + `zod` (đi kèm shadcn Form). Quy tắc validate giống phía backend.
- **Phân quyền ở giao diện:** `<RequireAuth roles={['Author', 'Admin']}>` bọc các route quản lý. Đây chỉ là để ẩn hiện; backend vẫn phải tự kiểm tra quyền.
- **Markdown:** `react-markdown` + `remark-gfm`. **Không bật `rehype-raw`** (cho chạy HTML thô = lỗ hổng XSS).
- **Token:** lưu `localStorage` trong MVP. Chấp nhận được vì đã chặn HTML thô ở trên. Trình duyệt chặn `localStorage` hoặc `localStorage` đầy thì token chỉ giữ trong tab, tải lại trang là mất và phải đăng nhập lại.
- **Màu theo vai trò:** bảng màu khai báo một nơi trong `tailwind.config.js`, mỗi vai trò tự có giá trị cho nền sáng và nền tối. Trang chỉ viết `bg-surface`, `text-ink-muted`, `border-line`..., không viết cặp `dark:` và không dùng màu mặc định của Tailwind. Màu mặc định đã bị gỡ khỏi cấu hình: viết nhầm thì phần tử **mất màu mà build, lint và test không báo**. Thiếu màu thì thêm vai trò mới, đủ hai giá trị, chữ đạt tương phản 4.5:1 ở cả hai nền.
  - `accent` là nền nút chính, chữ trên đó là `on-accent`; link, icon và viền focus dùng `accent-text`.
  - `success` / `danger` / `warning` / `info` có thêm `-soft` (nền nhạt), `-fill` (nền nút, chữ trắng) và `-line` (viền, trừ `info`).
- **Không báo nghĩa chỉ bằng màu:** câu báo đúng, lỗi, cảnh báo dùng `StatusText` (có icon riêng). Nhãn tự viết thì phải có icon hoặc chữ nói rõ.
- **Viền focus** có một quy tắc chung trong `index.css`. Không tự thêm `focus:outline-none` hay `focus:ring-*`. Trong khung cuộn thì chừa chỗ cho viền bằng `scroll-p-*`.
- **Thanh dính đáy** chỉ làm bằng `BottomBar`, mỗi trang tối đa một thanh. Nó ghi chiều cao vào `--bottom-bar-height` để trang chừa chỗ, không để thanh che phần tử đang focus.
- **Trang làm quiz là ngoại lệ:** cao đúng `100dvh - --notice-height`, chỉ các khung bên trong cuộn, nên thanh đầu và thanh dưới không cần dính. Đặt route ngoài `AppLayout` thì phải tự hiện `SessionErrorNotice`.
- **Chặn rời trang:** trang làm quiz chỉ chặn `POP` (Back, Forward). Màn soạn trong khu Quản lý dùng `useLeaveGuard(isDirty, getQuestion)`, chặn mọi lần đổi đường dẫn hoặc query khi đang sửa dở.
  - Router chỉ giữ được **một** blocker: mỗi màn gọi `useLeaveGuard` một lần, không lồng hai màn có chặn.
  - Web tự chuyển trang sau khi lưu thì gọi hàm mà `useLeaveGuard` trả về trước `navigate`, nếu không người dùng bị hỏi oan.
  - `getQuestion` phải nói đúng thứ sẽ mất. Nút đăng xuất mới dùng `useLogout`, không gọi thẳng `logout()`.
- **Thẻ bấm được cả thẻ:** một link có `COVERS_CARD`, nút và link khác trong thẻ có `ABOVE_COVER` (`CourseCard.tsx`). Không đặt `z-index` cho cả thẻ, nếu không menu mở trong thẻ bị thẻ sau che.
- **Ô gõ có giữ trên địa chỉ trang** thì giá trị nằm ở state, địa chỉ chỉ ghi theo, và được đọc lại mỗi khi nó đổi mà không do bộ lọc ghi: Back, Forward, bấm lại tab đang mở. Phân biệt bằng loại điều hướng: bộ lọc luôn ghi bằng `replace`, nên trang đó không được có chỗ nào khác dùng `replace` để đổi bộ lọc. Lấy thẳng từ `useSearchParams` thì con trỏ nhảy khi gõ giữa chữ, vì router đổi địa chỉ chậm hơn một nhịp. Dùng `useAddressFilter` (`lib/addressFilter.ts`).
- **Trang nhiều khung** dùng `SplitView`, route khai `handle={SPLIT_PAGE}` (trang cao bằng màn hình từ `md`, không có footer), mọi thẻ ở giữa có `md:flex md:min-h-0 md:flex-1 md:flex-col`. Khung tự cuộn phải có `relative`. Dưới `md` mỗi lúc một khung và cuộn theo trang.
  - Danh sách chỉ nên hiện từ `lg` thì truyền `from="lg"`. Khung thứ ba (xem trước) truyền `aside`: hiện từ `xl`, hẹp hơn thì thay chỗ nội dung khi `isAsideOpen`.
  - Trang soạn toàn màn hình khai `handle={EDITOR_PAGE}`: như `SPLIT_PAGE`, cột trái luôn chỉ icon, không có thanh đáy. Đầu trang dính ghi chiều cao vào `--page-bar-height`.
- **`Modal` là nơi duy nhất giữ bẫy focus.** Nhiều cửa sổ chồng nhau thì chỉ cửa sổ trên cùng nhận Esc và Tab. Bấm ra ngoài không đóng, trừ khi truyền `closesOutside` (chỉ dùng cho cửa sổ xem, không có gì để mất). Cần nút ở đầu cửa sổ thì truyền `actions`; cửa sổ chia khung tự cuộn, đầy màn hình dưới `lg`, thì `hasPanes` (thêm `fitsContent` nếu từ `lg` chỉ cần cao bằng nội dung); đóng lại mà focus phải về chỗ khác nút đã mở thì `getReturnFocus`.
- **Nút Trước / Sau ở hai đầu** dùng `aria-disabled`, không dùng `disabled`: nút bị `disabled` làm mất focus.
- **Lỗi của từng mục** lấy bằng `itemErrors` trong `client.ts` (kèm vị trí, để bấm tới đúng mục); chỉ cần câu chữ thì `itemErrorMessages`.
- **Chừa chỗ cho thanh trên đầu** bằng `--header-height` (0 khi trang có cột trái) và `--notice-height`, không viết cứng `4rem`.
- **Đổi query mà vẫn ở nguyên trang** thì truyền `preventScrollReset`, nếu không trang nhảy lên đầu. Link `#...` tới một chỗ trong trang thì dùng `<Link>` của router, không dùng `<a>`: để trình duyệt tự đổi hash thì router trả trang về chỗ cũ.
- **Mọi trang có đủ 3 trạng thái:** đang tải, lỗi, không có dữ liệu.
- **`frontend/functions/`** chạy trên Cloudflare, không nằm trong bundle của web. Mỗi file ở đó là một đường dẫn, nên không để file phụ hay test trong đó (test ở `src/test/`). Import bằng đường dẫn tương đối, không dùng `@/`. Code dùng chung với web nằm ở `src/lib/` và không được đụng tới DOM. Chỉ đường dẫn có trong `public/_routes.json` mới gọi Function; thêm đường dẫn thì sửa file đó.
- **Ô nhận hình và công thức** đi qua `FieldProblem`/`data-takes-inserts` để `InsertBar` tìm thấy; màn soạn nào cho chèn hình thì khóa nút Lưu theo `isBlocking` của `usePictureUploads`.
- **Biến môi trường:** chỉ `VITE_API_BASE_URL`. Không đưa bí mật nào vào frontend.

## 5. Git và PR

- Nhánh: `feat/be-<tên>`, `feat/fe-<tên>`, `fix/<tên>`, `test/<tên>`, `chore/<tên>`.
- Commit theo Conventional Commits: `feat(courses): add publish endpoint`.
- PR nhỏ, khoảng dưới 400 dòng thay đổi (không tính code sinh tự động và migration). Ghi mã tính năng (F1...) trong tiêu đề.
- Cần 1 người approve, CI xanh. Squash merge vào `main`.
- AI agent không tự commit hay push (xem `AGENTS.md`).

## 6. Test

| Loại | Ở đâu | Ai | Test gì |
| --- | --- | --- | --- |
| Unit (xUnit) | `backend/tests/Application.Tests` | Đức | Service với EF InMemory: `EnsureCanEdit`, tính % tiến độ, khóa tuần tự, thống kê quản lý |
| Script (`node --test`) | `scripts/*.test.mjs` | Đức | Chuyển đổi dữ liệu HSK: chọn âm, `textAlt`, gộp nghĩa tiếng Việt, file đã sinh |
| Frontend (Vitest) | `frontend/src/test` | Đức | HTTP client và vài luồng UI chính, gọi API bằng `fetch` giả (`src/test/fakeApi.ts`) |

File test frontend nào render cả `App` thì `afterEach` phải chuyển sang `/join`, rồi phát `AUTH_UNAUTHORIZED_EVENT`, rồi mới `vi.restoreAllMocks()` (xem `exercises.test.tsx`). `App` dùng một cache cho cả file: thiếu bước này thì dữ liệu lọt sang test sau, CI lúc xanh lúc đỏ.

Tên test mô tả hành vi: `Complete_MarksFirstLessonDone_AndUnlocksNext_WhenSequentialLock`.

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
