# Handoff: LLMoon (Last-minute Language Moon)

Cập nhật: 01/01/2027. Đọc file này trước khi bắt đầu một phiên làm việc mới, dù là người hay AI agent.

1. [Mục tiêu](#1-mục-tiêu) · 2. [Tình trạng](#2-tình-trạng) · 3. [File liên quan](#3-file-liên-quan) · 4. [Đã thay đổi](#4-đã-thay-đổi) · 5. [Đã hỏng và lý do](#5-đã-hỏng-và-lý-do) · 6. [Bước tiếp theo](#6-bước-tiếp-theo) · 7. [Đã chốt và chưa chốt](#7-đã-chốt-và-chưa-chốt) · 8. [Quy tắc và quy trình](#8-quy-tắc-và-quy-trình) · 9. [Nợ](#9-nợ)

## 1. Mục tiêu

- Web **học ngoại ngữ**, dạy thêm **Toán**, miễn phí, giao diện chủ đề **mèo mun**. Người học đầu tiên là người thân, học cả **giao tiếp** lẫn **luyện thi**.
- Ngôn ngữ đầu tiên: **tiếng Trung** (mới bắt đầu, HSK 3.0, TOCFL, giản thể + phồn thể) và **tiếng Anh** (mới bắt đầu, TOEIC, IELTS). Sau mở rộng 15–20 ngôn ngữ.
- **Một người làm** cả backend lẫn frontend. **Không thu phí, không đặt mốc thời gian**, chỉ dùng hạ tầng gói miễn phí.
- Repo chuyển từ CodeForge (web dạy code, đồ án môn học). Phần chấm code, chế độ Mock và tên cũ đã gỡ hết.

## 2. Tình trạng

- **Đang ở:** giai đoạn 10C2 (ghép đề và in đề), nhánh `feat/mix-and-print`. Code đã xong, đã sửa sau review (báo cáo: `.ai/claude/10C2-fix-report.md`), chờ người dùng xem. Không có migration, không thêm package.
- **`main`:** tới hết giai đoạn 10C1 (PR #26, merge 01/01/2027), đang chạy trên web thật. Merge vào `main` là web thật tự deploy.
- **Web thật** (chạy từ 24/12/2026): https://llmoon.pages.dev · API: https://llm-lang-api.onrender.com. Người dùng đã nghiệm thu tới giai đoạn 8D; 9A và 9B đã merge 28/12/2026, chưa ghi kết quả nghiệm thu.
- **Đang có:** khóa học, chương, bài Markdown; khóa Riêng tư và mã mời; quiz (soạn tay, sinh từ danh sách từ, nhập từ Word / Excel, bài đọc, tính giờ); từ của bài; ôn tập FSRS với HSK 3.0 cấp 1; trang gia sư; nhập chương từ file JSON; chọn dạng chữ; đặt lại, đổi mật khẩu và xóa tài khoản; bài về nhà có hạn nộp; khóa không gắn ngôn ngữ, công thức và câu trả lời bằng số; hình trong bài giảng và quiz; sổ câu sai; ghép đề từ câu có sẵn, in đề. Chi tiết: [FEATURES.md](FEATURES.md).

**Kết quả kiểm tra mới nhất** (Windows):

| Lệnh | Kết quả | Chạy lúc |
| --- | --- | --- |
| `dotnet build backend/App.sln -warnaserror` | 0 lỗi, 0 warning | 10C2 |
| `dotnet test backend/App.sln` | 837 passed, 0 failed | 10C2 |
| `node --test scripts/*.test.mjs` | 30 passed, 0 failed | 9B |
| `npm run lint` (frontend) | Không lỗi | 10C2 |
| `npx vitest run --maxWorkers=10` (frontend) | 46 file, 1897 passed, 0 failed | 10C2 |
| `npm run build` (frontend) | Thành công | 10C2 |
| `npm audit` (frontend) | 4 low ([mục 9](#9-nợ)) | 23/12/2026 |
| `dotnet list backend/App.sln package --vulnerable --include-transitive` | Không có | 23/12/2026 |

`scripts/` không đổi từ 9B nên không chạy lại.

**Migration** (theo thứ tự; 10C2 không thêm cái nào):

| Migration | Thêm gì |
| --- | --- |
| `InitialCreate` | 6 bảng gốc |
| `AddVocabularyAndReviews` | `languages`, `words`, `word_lists`, `word_list_entries`, `review_cards`, `review_logs` |
| `AddQuizzes` | 4 bảng quiz; `courses.language_id`, `courses.track` |
| `AddQuizVersion` | `quizzes.version` |
| `AddLessonWords` | `lesson_words`, `lesson_word_sets`; `word_text` ở câu hỏi và câu trả lời |
| `AddLessonWordReviewCards` | `review_cards.lesson_word_id` |
| `AddCourseVisibility` | `courses.visibility`, `courses.invite_code` |
| `AddWordForms` | `user_word_forms`; tên, `lang`, font của dạng chữ trong `languages` |
| `AddQuizPassages` | `quiz_passages`, `quiz_questions.passage_id`, `quizzes.time_limit_minutes` |
| `AddUserSessionVersion` | `users.session_version` |
| `AddAssignments` | `assignments`, `assignment_learners`; `quizzes.assignment_id`; `quiz_attempts.client_id`, `quiz_attempts.number` |
| `AddMistakeAnswers` | `mistake_answers` |

**Deploy, việc cần nhớ** (chi tiết: [DEPLOY.md](DEPLOY.md)):
- PR có migration thì **sao lưu Neon trước khi merge** (mục 8, 10).
- Trên Pages phải gắn kho KV tên `IMAGES`, chỉ cho Production (mục 3). Hình không nằm trong bản sao lưu Neon (mục 10).
- Trên Render phải có `Proxy__ForwardLimit=3` (mục 6).
- Lùi về bản cũ: đọc mục 9 trước. Lùi API về trước 10H1 thì quiz có câu số lỗi 500. Lùi API về trước 8C mà không chuẩn bị là **lộ khóa Riêng tư**. Không chạy Down của migration trên web thật.

## 3. File liên quan

| Đọc | Khi nào |
| --- | --- |
| [AGENTS.md](../AGENTS.md) | Luôn đọc. Quy tắc cho AI agent |
| [CONTEXT.md](../CONTEXT.md) | Trước khi đụng tới tiến độ, phân quyền, quiz, thẻ ôn hoặc dữ liệu. Thuật ngữ và các bẫy |
| [CONVENTIONS.md](CONVENTIONS.md) | Trước khi viết code. Cấu trúc, đặt tên, API, lỗi, màu, test |
| [FEATURES.md](FEATURES.md) | Trước khi sửa một tính năng: chỉ đọc mục của tính năng đó |
| [DEPLOY.md](DEPLOY.md) | Khi deploy, đổi biến môi trường, sao lưu, quay lại bản trước, web thật có sự cố |
| [CONTENT-FORMAT.md](CONTENT-FORMAT.md) | Khi soạn file để nhập (chương JSON, đề Word / Excel, từ vựng), hoặc sửa phần nhập từ file |
| [README.md](../README.md) | Khi cần chạy local |

| Thư mục, file | Là gì |
| --- | --- |
| `backend/src/Application/` | Toàn bộ nghiệp vụ, chia theo tính năng |
| `backend/src/Api/` | Controller, CORS, rate limit, xử lý lỗi, `Program.cs` |
| `backend/src/Infrastructure/Persistence/` | EF, migration, dữ liệu mẫu, dữ liệu tham chiếu (HSK, ngôn ngữ) |
| `backend/tests/Application.Tests/` | Test backend (EF InMemory) |
| `frontend/src/api/client.ts`, `frontend/src/types/api.ts` | **Hợp đồng API**: đổi API thì sửa cả hai |
| `frontend/src/pages/`, `components/`, `lib/`, `test/` | Trang, component, logic thuần, test |
| `frontend/functions/` | Kho hình `/images`, chạy trên Cloudflare Pages |
| `scripts/` | Sinh dữ liệu HSK; nghĩa tiếng Việt ở `hsk3-2026-1.vi.tsv` |

## 4. Đã thay đổi

| Giai đoạn | Việc | PR |
| --- | --- | --- |
| 1–2 | Lấy mốc build/test, `.gitattributes`, viết lại tài liệu | #1 |
| 3 | Gỡ chấm code và chế độ Mock | #2 |
| 4 | Đổi tên thành LLM, tạo lại migration `InitialCreate` | #3 |
| 5 | Bảo mật trước khi deploy: Admin đầu tiên từ biến môi trường, rate limit | #4 |
| 6 | Từ vựng, HSK 3.0 cấp 1, trang Ôn tập FSRS | #5 |
| (vá) | Nâng package frontend: router 7, vitest 4, jsdom 27 | #6 |
| 7A | Quiz cuối bài, tiến độ theo quiz, ngôn ngữ và nhãn kỳ thi | #7 |
| 7B | Từ của bài, nhập CSV, tự sinh quiz | #8 |
| 7C | Trang gia sư | #9 |
| 7D | CORS, chịu được API và DB ngủ, Docker, deploy lên web thật | #10 |
| 8A | Giao diện mèo mun, nền tối mặc định, tên LLMoon | #11 |
| 8B1 | Nghĩa tiếng Việt cho 294 từ HSK 1 | #12 |
| 8B2 | Từ của bài trong Ôn tập, `LessonWord.Id` ổn định, nút nghe | #13 |
| 8C | Khóa Công khai / Riêng tư, mã mời | #14 |
| 8D | Chọn giản thể / phồn thể | #15 |
| 9A | Bài đọc dùng chung, gạch chân và in đậm, thi tính giờ | #16 |
| 9B | Nhập chương từ file JSON | #17 |
| 10A | Mục lục, trang chủ, menu; trang làm quiz riêng; nút hiện mật khẩu | #18 |
| 10W | Nhập câu hỏi từ Word / Excel, từ vựng từ Excel | #19 |
| 10L đợt 1 | Menu trái, khu Quản lý mới, chặn mất bản nháp | #20 |
| 10L đợt 2 | Trang soạn quiz có nháp trên máy, bảng Học viên, xem bài làm từng câu | #20 |
| 10L đợt 3 | Trang chủ, danh sách khóa mỗi khóa một dòng, trang một khóa chia chương / bài | #20 |
| 10L2 | Trang chọn khóa: `/manage` về danh sách, khóa thành thẻ, bộ lọc | #21 |
| 10L3 | Người dạy xem câu sai có đủ bài đọc, lựa chọn, giải thích | #21 |
| 10L4 | Tab Bài tập: kết quả theo từng bài, câu lớp hay sai, tỉ lệ đúng theo chương | #21 |
| 10D1 | Admin đặt lại mật khẩu, xóa tài khoản; tự đổi mật khẩu; đổi mật khẩu là đăng xuất phiên cũ | #22 |
| 10E | Bài về nhà có hạn nộp, hạn riêng, nộp trễ, giấu đáp án tới hạn; nộp lại không ra hai lần làm; quiz không giới hạn giờ có bản nháp | #23 |
| 10H1 | Khóa không gắn ngôn ngữ, công thức `$...$` trong quiz và hàng nút chèn, câu trả lời bằng số chấm theo giá trị | #24 |
| 10H2 | Hình trong bài giảng và quiz (chèn, dán, kéo thả), nhập chương từ file zip kèm hình, trang Hình ảnh của Admin | #25 |
| 10C1 | Sổ câu sai: tự gom câu sai của quiz và bài về nhà, phiên làm lại từng câu, rời sổ sau hai lần đúng cách nhau 8 giờ | #26 |
| 10C2 | Ghép đề ngẫu nhiên từ quiz có sẵn trong khóa, in đề ra giấy hoặc PDF kèm đáp án | chưa merge |

## 5. Đã hỏng và lý do

Đừng thử lại những cách này. Mỗi dòng: đã làm gì → hỏng ra sao, vì sao → giờ làm thế nào.

- **Nhập chương mà không khóa dòng khóa học** → 11/15 lượt gửi cùng lúc tạo chương trùng, vì hai bên cùng đọc tên chương trước khi bên kia lưu → `LockCourseAsync` trước khi đọc; khi đó 40/40 lượt chỉ một bên được lưu.
- **Chỉ tin test với EF InMemory** → hai lỗi của giai đoạn 6 chỉ lộ khi chạy thật, vì InMemory không kiểm tra unique, `jsonb`, deadlock, khóa dòng, và đọc `Word.Extra` khác Postgres → đổi truy vấn hay cách lưu thì chạy thử với Postgres thật.
- **`Proxy__ForwardLimit` để mặc định `1` trên Render** → đăng nhập sai 12 lần liền vẫn 401, không chặn được ai: trước API có nhiều lớp proxy nên số `1` không lấy đúng IP của client → **phải giữ `3`** (từ lần 11 nhận 429, IP giả cũng không qua). Số này do đo mà có, đổi nơi chạy thì đo lại (`DEPLOY.md` mục 6).
- **Lưu quiz: đọc quiz trước, đọc bài đọc sau** → 1/60 cặp lưu cùng lúc trả nhầm 400 thay vì 409, vì người khác lưu xen vào giữa → đọc bài đọc trước.
- **Xóa rồi chèn lại danh sách từ của bài** (cách của bản trước 8B2) → thẻ ôn của cả bài mất theo cascade, kể cả khi không sửa gì → giữ `LessonWord.Id`, ghép dòng không có id với từ cũ.
- **Để kết nối rảnh lâu (`Connection Idle Lifetime=300`)** → kết nối chỉ bị bỏ sau 298 giây, sát lúc Neon ngủ (5 phút); DB cắt trước thì request kế tiếp lỗi 500 → mặc định 60 giây, và không đặt `Minimum Pool Size` hay `Keepalive`.
- **Chèn nhiều dòng với `Id` ngẫu nhiên khi có request đồng thời** → deadlock, vì EF chèn theo thứ tự `Id` → `Guid.CreateVersion7` theo một thứ tự cố định (`CONVENTIONS.md` mục 3.9).
- **Khóa `llm_theme` trong `localStorage`** → bản cũ tự ghi `light` cho mọi người nên không biết ai thật sự chọn nền sáng → khóa mới `llm_theme_choice`, chỉ ghi khi người dùng bấm nút.
- **Khung tự cuộn không đặt `relative`** → cả trang dài ra và cuộn thêm một thanh thứ hai, vì chữ `sr-only` là `absolute` nên tính theo trang; chỉ thấy ở màn cao 768px, jsdom không bắt được → mỗi khung của `SplitView` có `relative`.
- **Dấu cách nằm trong `<span className="sr-only">`** → tên nút dính liền ("Sửabài giảng") → để dấu cách ở ngoài `span`.
- **Câu báo lỗi nằm thẳng trong `<label>`** → tên của ô nhập dài thêm cả câu lỗi, trình đọc màn hình đọc hai lần → phần chữ có `aria-hidden`, ô nhập trỏ tới nó bằng `aria-describedby` (`FieldProblem`).
- **Dùng `<a href="#...">` trong trang** → bấm chú thích trong bài không cuộn, vì router trả trang về chỗ cũ → dùng `<Link>` của router.
- **Đọc file Word bằng `mammoth`** → bỏ màu chữ mà không báo, và mất "Câu 1.", "A." khi Word đánh số tự động, tức là mất đáp án → tự đọc XML bằng `fflate` + `DOMParser` (`frontend/src/lib/docxFile.ts`).
- **Vá `katex` bằng `npm audit fix --force`** → đừng chạy: bản vá là `katex` >= 0.18.2, còn `rehype-katex` và `micromark-extension-math` mới nhất vẫn yêu cầu `^0.16` → chờ hai gói đó hỗ trợ.
- **Đếm "còn bao lâu" bằng `dueAt` trừ giờ của máy, và dùng `now` cũ hơn lúc tải** → chữ "Còn 1 giờ 21 phút" lệch một phút, máy sai giờ thì lệch cả hạn → đổi mốc của API sang giờ máy bằng `serverNow` (`deviceTime`), và không cho `now` nhỏ hơn lúc tải. Chỉ dựa vào `closesInSeconds` là chưa đủ: bài cho nộp trễ thì nó là `null`.
- **Cho công thức trong dòng một khung cuộn vừa khít** → mọi căn bậc hai hiện một thanh cuộn thừa, vì KaTeX vẽ căn dài hơn khung khoảng 2px; chụp ảnh bằng trình duyệt không giao diện với `--hide-scrollbars` thì không thấy → `.formula` chừa thêm 4px, và khi đo phải để thanh cuộn hiện.
- **Lấy mô tả hình làm tiêu đề cửa sổ phóng to** → mô tả dài đẩy nút đóng xuống dòng hai ở màn 360px, jsdom không bắt được → tiêu đề cố định "Hình phóng to".
- **Menu ⋯ nằm bên trái trên điện thoại** → danh sách của `PopupMenu` mở sang trái nên thò ra ngoài màn hình; jsdom không bắt được → nút ⋯ phải nằm sát bên phải.
- **Lọc câu của sổ bằng truy vấn con có sẵn điều kiện so đề bài** → Postgres đoán chỉ có 1 dòng nên so từng câu hỏi với từng câu trả lời (1.000 × 1.000), riêng truy vấn đó mất 157 ms → so `Prompt` thẳng với các câu trả lời sai, còn 27 ms. EF InMemory không cho thấy.
- **Nút gửi nằm ngoài `<form>`** → Chrome không gửi khi bấm Enter ở ô chọn (radio), dù jsdom vẫn gửi với ô gõ chữ → nút có `type="submit"` và `form="<id>"`.
- **Nhả khóa chống bấm đúp chỉ dựa vào `isPending` của mutation đổi giá trị** → API trả lời quá nhanh thì trang chưa kịp vẽ lúc đang chờ, `isPending` không đổi lần nào và khóa kẹt luôn → đếm thêm số lần xong ở `onSettled` (`QuizEditorPage`).
- **Chỉ đặt số trang trong lề giấy (`@page`, `@bottom-center`)** → Chrome vẫn tự in ngày giờ và tên trang ở lề trên → khai báo cả ô lề trên với nội dung rỗng (`QuizPrintPage`).
- **Để một công thức dài tràn lề trong tờ in** → Chrome thu nhỏ cả tờ đề cho vừa phần tràn (100 câu từ 8 trang còn 5), nhìn bản xem trước không thấy → `arrangePaper` đo và chỉ thu nhỏ công thức đó.

## 6. Bước tiếp theo

**Ngay bây giờ:** người dùng xem 10C2 (báo cáo: `.ai/claude/10C2-report.md` và `10C2-fix-report.md`, ảnh: `.ai/claude/10C2-anh/`), in thử một đề ra giấy thật, commit rồi merge. Không có migration nên không cần sao lưu Neon riêng cho lần này. Sau đó thử theo `DEPLOY.md` mục 5, bước 8 tới 10. Đề thi thật (khóa ôn tiếng Anh thi vào 10) **người dùng đang tự nhập trên web**: để khóa **Riêng tư**, ghi nguồn, không đưa đề vào repo. Thử 10W với vài đề Word thật của người dạy.

Thứ tự làm, chốt ngày 30/12/2026: làm hết 10C trước. **Nội dung Toán, 10H3 và 10B để đó tới khi người dùng gọi.** Từ 10D trở đi làm sau kỳ thi vào 10:

| # | Việc | Ghi chú |
| --- | --- | --- |
| 1 | **10C3** Bài kiểm tra đầu vào | |
| 2 | **10H3** Công thức từ Word | Chờ người dùng gọi. Đọc công thức của Word khi nhập đề, đổi thành `$...$` |
| 3 | **10B** Chi tiết bài làm và trang tiến độ của người học | Chờ người dùng gọi. Nhận xét của người dạy, người học nộp ảnh bài làm, chụp lại câu hỏi và đáp án lúc làm bài; từ đã thuộc, chuỗi ngày học, kết quả quiz và bài về nhà. Chỗ đã chừa ở 10L: "Tuần này" ở trang chủ, "Bài làm gần đây", nhận xét và thời gian từng câu |
| 4 | **10D** Admin quản lý tài khoản | Phần còn lại sau 10D1: khóa tài khoản, tạo tài khoản, đổi tên, đổi email, nhật ký thao tác |
| 5 | **10G** Gemini | Chỉ gọi từ backend (D11). Việc đầu tiên: nút "Giải thích thêm" ở câu sai |
| 6 | **10F** Công cụ chữ Hán | Đổi nhanh giản thể / phồn thể trên thẻ, chọn từ từ kho, tự điền pinyin và chữ phồn thể, tập viết |
| 7 | **Giai đoạn 11** Thêm ngôn ngữ | Tiếng Nhật, tiếng Hàn trước |

- **Soạn khóa học (giai đoạn 9)** làm xen kẽ: đủ 6 khóa, Trung (mới bắt đầu, HSK, TOCFL) và Anh (mới bắt đầu, TOEIC, IELTS). Claude soạn, Gemini soát, người dùng duyệt.
- **Phần nghe có file âm thanh:** tạm gác, chưa xếp lịch.

## 7. Đã chốt và chưa chốt

Muốn đổi điểm nào thì sửa bảng này cùng tài liệu liên quan. Mã D được nhắc ở file khác, **không đánh số lại**.

| # | Quyết định |
| --- | --- |
| D1 | Backend ASP.NET Core trên .NET 10 (LTS), EF Core, PostgreSQL |
| D2 | Frontend React + Vite + TypeScript, Tailwind, TanStack Query |
| D3 | Kiến trúc 4 project Api / Application / Domain / Infrastructure; Controller → Service → DbContext, không Repository |
| D4 | API REST `/api/...`, JSON camelCase, trả thẳng DTO, lỗi theo `ProblemDetails`. Hợp đồng API = `frontend/src/types/api.ts` + `frontend/src/api/client.ts`; đổi API thì sửa luôn hai file này |
| D5 | 3 role: **Learner**, **Author**, **Admin**. Học viên **tự đăng ký**. Author tạo khóa học và đặt **Công khai / Riêng tư**; Author chỉ sửa khóa có `OwnerId` là mình; Admin sửa tất cả và cấp quyền Author |
| D6 | **Ngôn ngữ là dữ liệu** (bảng `Language`), không viết cứng |
| D7 | Giản thể / phồn thể là hai biến thể chữ của cùng `Language` `zh`. Mỗi `Word` lưu `Text` + `TextAlt`; người học chọn dạng hiển thị trong hồ sơ, theo từng ngôn ngữ. Không chọn là hiện cả hai. Lựa chọn áp dụng cho thẻ ôn và bảng từ của bài, không đổi quiz, câu ví dụ và nội dung bài |
| D8 | Flashcard dùng **FSRS** qua thư viện `ts-fsrs` (6.0.1), mô hình **FSRS-6**. Frontend tính lịch, backend kiểm tra và lưu trạng thái + log |
| D9 | **Bài có quiz tính là xong khi đạt quiz**, chấm ở backend. **Bài không có quiz thì người học tự đánh dấu** |
| D10 | Deploy: **Cloudflare Pages** (frontend) + **Render** (API) + **Neon** (PostgreSQL) |
| D11 | Gemini API (nếu thêm) **chỉ gọi từ backend**, key không ra frontend |
| D12 | Frontend **không có chế độ Mock** (đã gỡ ở giai đoạn 3). Chỉ tính là đã thử thật khi chạy với backend và database thật |
| D13 | Quy tắc cho AI agent nằm trong `AGENTS.md`; `CLAUDE.md` chỉ chứa `@AGENTS.md`. Agent không commit, push, tạo nhánh hay thao tác GitHub |
| D14 | Mỗi file code được sửa có khối "LỊCH SỬ THAY ĐỔI" ở đầu file (chi tiết trong `AGENTS.md`) |
| D15 | Line ending LF cho mọi file text (`.gitattributes`: `* text=auto eol=lf`) |
| D16 | **"Hôm nay cần ôn" theo múi giờ người học.** Frontend gửi mốc đầu/cuối ngày địa phương dạng UTC; backend không lưu múi giờ |
| D17 | **Kỳ thi là nhãn `Course.Track`**, không phải bảng riêng |
| D18 | Từ vựng gom theo **bộ từ** (`WordList` + `WordListEntry`). HSK 3.0 cấp 1 theo đề cương **2026** (294 mục). Tối đa **10 thẻ mới mỗi ngày** cho mỗi người, tính chung mọi bộ |
| D19 | **Từ của bài (`LessonWord`) tách khỏi kho `Word` dùng chung.** Author tự soạn từ cho bài của mình, không sửa được kho; không liên kết giữa hai bảng |
| D20 | **Tên hiển thị là LLMoon**, đầy đủ "LLMoon — Last-minute Language Moon" (Moon, không phải Model). Đổi ngày 24/12/2026. **Tên kỹ thuật giữ nguyên:** repo `llm-lang`, namespace `Llm.*`, package `llm-frontend`, JWT Issuer/Audience `llm`, sự kiện `llm:*`, tiền tố `llm_*` trong localStorage, compose `llm-dev`, DB `llm` |
| D21 | **Giao diện mèo mun với trăng khuyết**, màu nhấn hổ phách, **nền tối mặc định**. Chỉ lưu lựa chọn nền khi người dùng bấm nút. Màu khai báo theo vai trò ở một nơi (`docs/CONVENTIONS.md` mục 4.2) |
| D22 | **Nghĩa tiếng Việt của kho `Word` soạn trong repo**, ở `scripts/hsk3-2026-1.vi.tsv`, là nguồn duy nhất: không có trang sửa, không gọi API dịch. Script gộp vào JSON, API ghi đè `MeaningVi` trong DB mỗi lần khởi động (nguồn trống thì giữ). Nghĩa tự viết với AI hỗ trợ, tham khảo CVDICT (CC BY-SA 4.0) |
| D23 | **Một thẻ ôn trỏ tới đúng một từ: `Word` hoặc `LessonWord`.** Từ của bài vào Ôn tập khi người học tự thêm, theo từng bài, chung hạn mức 10 thẻ mới/ngày. Mất quyền xem khóa thì thẻ ẩn, không xóa. Author xóa từ, bài, chương hay khóa thì thẻ mất theo, và giao diện hỏi trước |
| D24 | **Khóa Riêng tư chỉ vào được bằng mã mời**, không thu phí, không hết hạn, không giới hạn số người, không duyệt từng người. `Status` và `Visibility` độc lập. Người ngoài nhận 404 như khóa không tồn tại. Mỗi khóa một mã, chỉ chủ khóa và Admin xem được; muốn chặn ai thì xóa khỏi lớp **và** đổi mã. Xóa khỏi lớp chỉ xóa `Enrollment`, giữ tiến độ và thẻ ôn |
| D25 | **Khóa học có thể không gắn ngôn ngữ** (Toán, môn khác). Không tạo `Language` giả cho môn học. Người soạn phải chọn rõ; khóa đã có từ vựng thì không bỏ ngôn ngữ được |
| D26 | **Đáp án số so theo giá trị, chấm ở backend**, bằng phân số chính xác, không có sai số. Frontend đọc số chỉ để nhắc và báo lỗi khi soạn |
| D27 | **Hình nằm ở Cloudflare KV**, trả ra bằng Pages Function trên chính địa chỉ của web. Database chỉ giữ đường dẫn, nằm ngay trong chữ. **Quyền do API quyết định**, Function chỉ hỏi lại. Chỉ Author và Admin tải lên; ai có đường dẫn đều xem được. Hình không xóa theo bài, chỉ Admin dọn hình thừa quá 60 ngày |
| D28 | **Sổ câu sai tính từ các lần làm**, không lưu câu nào đang trong sổ. Câu rời sổ sau **hai lần đúng cách nhau ít nhất 8 giờ**. **Lượt làm lại không phải lần làm quiz**: không vào điểm, tiến độ, "Còn yếu" hay số liệu của lớp |

**Chưa chốt:** hiện không có câu hỏi nào đang chờ. Thứ tự ở [mục 6](#6-bước-tiếp-theo) còn có thể đổi; phần nghe có file âm thanh chưa có lịch.

## 8. Quy tắc và quy trình

Quy tắc đầy đủ ở [AGENTS.md](../AGENTS.md). Một việc đi theo thứ tự: **kế hoạch → người dùng duyệt → làm → báo cáo → review → sửa → người dùng tự commit và merge.**

- Không đưa code hay file từ dự án công ty vào repo.
- Repo công khai: không đưa bí mật vào repo, kể cả `.env`, user-secrets, connection string của Neon.
- Không chạy migration hay lệnh xóa dữ liệu trên Neon khi chưa xác nhận đúng database.

**Cập nhật file này sau mỗi giai đoạn: ghi đè, không nối thêm lịch sử** (lịch sử đã có trong git log).
- Mục 2: tình trạng và số test mới nhất. Mục 4: một dòng cho giai đoạn vừa xong. Mục 5: một dòng cho mỗi cách đã thử mà hỏng.
- Mục 6: bỏ việc đã xong. Mục 7: thêm dòng D mới nếu có quyết định mới. Mục 9: xóa nợ đã trả.
- Cách hoạt động và nợ riêng của một tính năng thì ghi ở [FEATURES.md](FEATURES.md), không ghi ở đây.

## 9. Nợ

Chỉ gồm nợ chung. Nợ riêng của từng tính năng nằm ở cuối mỗi mục trong [FEATURES.md](FEATURES.md).

**Bảo mật**
- **Chưa có Content-Security-Policy** trong khi JWT nằm ở `localStorage`: script lạ chạy được trên trang là đọc được token.
- **Chỉ đăng nhập, đăng ký, nhập mã mời và tự đổi mật khẩu có rate limit**, và chỉ đếm trong RAM của một instance.
- **Ghim `Microsoft.Bcl.Cryptography` 10.0.16** trong `Application.csproj` (GHSA-jhxf-6qff-p2jg). Bỏ dòng ghim khi `Microsoft.IdentityModel.*` tự kéo bản >= 10.0.16.
- **Runtime .NET <= 10.0.15 dính cùng lỗ hổng** (từ chối dịch vụ). Máy dev đang có 10.0.12, nên cập nhật. Image build ngày 23/12/2026 có 10.0.16.
- **`npm audit` còn 4 mức low**, cùng gốc `katex` 0.16 (GHSA-238p-pmpm-9mq7): `katex`, `rehype-katex`, `remark-math`, `micromark-extension-math`. Chỉ khai thác được khi trang đã bị prototype pollution từ lỗi khác. Cách xử lý: mục 5.

**Chưa thử trên web thật**
- Sổ câu sai: `DEPLOY.md` mục 5, bước 9.
- Ghép đề và in đề: `DEPLOY.md` mục 5, bước 10. Chưa in ra giấy thật, chưa thử in từ Safari, Firefox và điện thoại thật.
- Kho hình: gắn KV, giới hạn 10 ms CPU, lúc hết lượt trong ngày: `DEPLOY.md` mục 5, bước 8.
- Người ở mạng khác (vd 4G) có đăng nhập được khi một máy đang bị chặn không: `DEPLOY.md` mục 6, bước 3.
- API ngủ: Render giữ request hay trả 502/503: `DEPLOY.md` mục 5, bước 7.
- Điện thoại thật, Safari và Firefox. Trình đọc màn hình. Giọng đọc tiếng Trung.

**Lỗi chung của API**
- **Gửi lại sau khi mất phản hồi có thể tạo trùng** (chương, bài học, bài về nhà): API không nhận ra lần gửi lặp. Nộp quiz và nhập chương từ file thì không trùng.

**Test và CI**
- **Chưa có test tự động với Postgres**; test backend dùng EF InMemory (mục 5).
- **Test frontend dùng `fetch` giả.** Còn thiếu ca chạy đúng (mới có ca lỗi) cho: hồ sơ (trừ nhãn Riêng tư, khung Dạng chữ và khung Đổi mật khẩu).
- **CI chỉ build + test**: frontend chưa chạy `npm run lint`, `scripts/` không có CI.
- **Ba file dùng chung hai bên nhưng CI chỉ chạy một bên:** sửa `frontend/public/chuong-mau.json` thì CI backend không chạy; sửa `word-match-cases.json` hoặc `number-cases.json` (trong `backend/tests/Application.Tests/`) thì CI frontend không chạy. Tự chạy test bên kia ở máy.
- **`npm test` cố ý in ra vài lỗi:** `reading 'slice'` hai lần (thẻ hỏng, `review.test.tsx`), `reading 'flatMap'` hai lần (`CrashPage`, `easierUi.test.tsx`), `is not a decodable element ID` hai lần (link mời hỏng, `privateCourses.test.tsx`; có khi chỉ hiện với `--reporter=verbose`). Lỗi khác, hay cảnh báo `not wrapped in act(...)`, là do thay đổi mới.
- **Ca sinh quiz "for every seed"** mất khoảng 6 giây, giới hạn 15 giây. Máy bận thì có thể đỏ vì quá giờ: chạy lại một mình.
- **`examImport.test.tsx` chạy khoảng 45 giây**, có thể đỏ vì quá giờ khi máy bận (chưa kịp đọc xong file). Chạy lại một mình thì xanh.
- **Đừng chạy nhiều `vitest` cùng lúc** (vd ba `--shard` song song): mỗi tiến trình mở đủ luồng, trang hiện chậm hơn mốc chờ 1 giây nên vài ca đỏ ngẫu nhiên. Một lệnh `npm test` mất khoảng 1 phút.
- **`quizEditorPage` "gives the focus back … after saving"** từng đỏ một lần khi chạy cùng lúc với build và test backend, vì trang chưa kịp hiện trong 1 giây. Chạy lại một mình thì xanh.

**Máy dev**
- DB dev `llm` được seed trước giai đoạn 5 nên còn email cũ của 2 Learner mẫu, và có thêm 2 tài khoản thử `gd6-learner-a@example.com`, `gd6-learner-b@example.com`. Seed chỉ chạy trên DB trống.
- User-secrets đặt trước giai đoạn 4 (`codeforge-api-dev`) không còn được đọc; `UserSecretsId` giờ là `llm-api-dev`. Đặt lại, hoặc nạp `.env` bằng `set -a; . ./.env; set +a` trước `dotnet run`.
- Container `codeforge-dev-postgres-1` và volume `codeforge-dev_pgdata` không còn dùng, tự xóa khi chắc không cần.
