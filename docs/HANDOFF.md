# Handoff: LLMoon (Last-minute Language Moon)

Cập nhật: 28/12/2026, xong code giai đoạn 10A (giao diện dễ dùng hơn), cả hai đợt, trên nhánh `feat/easier-ui`, chưa merge. Giai đoạn 9B đã merge vào `main`.

Web: https://llmoon.pages.dev · API: https://llm-lang-api.onrender.com

Đọc file này trước khi bắt đầu một phiên làm việc mới, dù là người hay AI agent. Thứ tự đọc tiếp theo: `AGENTS.md` → `CONTEXT.md` → `docs/CONVENTIONS.md`.

---

## 1. Dự án là gì

- Web **học ngoại ngữ**, miễn phí, giao diện chủ đề **mèo mun**. Người học đầu tiên là người thân, học cả **giao tiếp** lẫn **luyện thi**.
- Ngôn ngữ đầu tiên: **tiếng Trung** (mới bắt đầu, HSK 3.0, TOCFL, giản thể + phồn thể) và **tiếng Anh** (mới bắt đầu, TOEIC, IELTS). Sau mở rộng 15–20 ngôn ngữ.
- **Một người làm** cả backend lẫn frontend. **Không thu phí, không đặt mốc thời gian.**
- Repo copy từ CodeForge (web dạy code có chấm bài tự động, đồ án môn học). Phần chấm code, chế độ Mock và tên cũ đã gỡ; các giai đoạn còn lại ở mục 4 chuyển dần sang học ngoại ngữ.

## 2. Quyết định đã chốt

Muốn đổi điểm nào thì sửa file này cùng tài liệu liên quan.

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

## 3. Trạng thái hiện tại

Repo: `duknm/llm-lang`. Commit gốc `eab0f9e` (import từ CodeForge). PR #5 (giai đoạn 6), PR #6 (vá package frontend), PR #7 (giai đoạn 7A), PR #8 (giai đoạn 7B), PR #9 (giai đoạn 7C), PR #10 (giai đoạn 7D), PR #11 (giai đoạn 8A), PR #12 (giai đoạn 8B1), PR #13 (giai đoạn 8B2), PR #14 (giai đoạn 8C) và PR #15 (giai đoạn 8D, 26/12/2026) đã merge vào `main` và đã lên web thật; người dùng đã nghiệm thu 8D trên web thật ngày 26/12/2026. PR #16 (giai đoạn 9A, commit `bc07aa2`, 28/12/2026, có migration `AddQuizPassages`) và PR #17 (giai đoạn 9B, commit `f666e3a`, 28/12/2026, không có migration) đã merge vào `main`. Nhánh đang làm: `feat/easier-ui` (giai đoạn 10A), chỉ sửa frontend, không đổi API.

**Code hiện có:** khóa học, chương, bài học Markdown, ghi danh, danh sách từ của bài, quiz cuối bài (soạn tay hoặc sinh từ danh sách từ), tiến độ (đạt quiz, hoặc tự đánh dấu khi bài không có quiz; có khóa tuần tự), ngôn ngữ và nhãn kỳ thi của khóa học, trang quản lý cho Author/Admin, trang gia sư (tiến độ lớp và từng người học), thống kê quản lý, hồ sơ (tài khoản + khóa đang học), cấp quyền, từ vựng và trang Ôn tập (`/review`). Không còn chấm code, chế độ Mock hay tên cũ: namespace/assembly là `Llm.*` (`Llm.Api.dll`), JWT Issuer/Audience `llm`, package frontend `llm-frontend`, khóa localStorage `llm_*`, sự kiện `llm:unauthorized`, compose `llm-dev`, DB dev `llm`, email tài khoản mẫu `@example.com`. **Migration:** `InitialCreate` (6 bảng), `AddVocabularyAndReviews` (`languages`, `words`, `word_lists`, `word_list_entries`, `review_cards`, `review_logs`) và `AddQuizzes` (`quizzes`, `quiz_questions`, `quiz_attempts`, `quiz_attempt_answers`, thêm `language_id` và `track` vào `courses`), `AddQuizVersion` (`quizzes.version`), `AddLessonWords` (`lesson_words`, `lesson_word_sets`, thêm `word_text` vào `quiz_questions` và `quiz_attempt_answers`), `AddLessonWordReviewCards` (`review_cards.lesson_word_id`, `word_id` cho phép null, CHECK đúng một trong hai), `AddCourseVisibility` (`courses.visibility`, `courses.invite_code`, CHECK khóa Riêng tư phải có mã), `AddWordForms` (`user_word_forms`, thêm `text_name`, `text_alt_name`, `text_alt_lang`, `text_alt_font_family` vào `languages`), `AddQuizPassages` (`quiz_passages`, `quiz_questions.passage_id`, `quizzes.time_limit_minutes`), đã áp lên Postgres dev. **Còn của dự án cũ:** nội dung bài học seed vẫn là lập trình (C++, Python).

**Quiz và tiến độ (giai đoạn 7A):**
- Mỗi bài tối đa một quiz. Dạng câu: chọn một đáp án, gõ đáp án; cả hai có thể kèm nút nghe (trình duyệt đọc `AudioText`). Author soạn ở trang Quản lý, nút "Quiz" của từng bài.
- API người học: `GET /api/lessons/{id}/quiz` (không có đáp án), `POST /api/lessons/{id}/quiz/attempts`. API quản lý: `GET / PUT / DELETE /api/manage/lessons/{id}/quiz`. `POST /api/lessons/{id}/complete` trả 409 khi bài có quiz chưa đạt.
- Đạt khi `số câu đúng * 100 >= PassPercent * tổng số câu`. Phần trăm hiển thị làm tròn xuống.
- Nộp bài khi Author đã đổi quiz (khác tập câu, hoặc lựa chọn đã bị sửa) thì trả 409, người học tải lại đề. Câu bỏ trống vẫn phải gửi với đáp án rỗng.
- Trình soạn gửi lại `version` đã tải (`null` khi tạo mới). Quiz đã được sửa, tạo hoặc xóa ở nơi khác thì `PUT` trả 409, bản đang soạn vẫn còn trên màn hình. Hai thao tác lưu/xóa khóa chéo nhau (deadlock) thì backend tự lưu lại một lần rồi mới trả 409.
- Xóa quiz thì xóa luôn các lần làm; tiến độ đã có thì giữ. Author và Admin cũng làm được quiz và lần làm được lưu, nhưng trang gia sư chỉ tính người đã ghi danh, trừ chủ khóa.
- Khóa cũ chưa có ngôn ngữ vẫn chạy; lần sửa kế tiếp bắt buộc chọn ngôn ngữ.

**Từ của bài học và tự sinh quiz (giai đoạn 7B):**
- Author soạn ở trang Quản lý, nút "Từ vựng" của từng bài: tối đa 200 từ, sửa trên bảng, nhập từ file CSV (UTF-8, tối đa 1 MB) hoặc dán từ Excel / Google Sheets. Nhập chỉ đổ vào bảng, bấm "Lưu từ vựng" mới ghi vào DB. Đọc CSV ở frontend (`lib/wordCsv.ts`). Dấu phân cách và dòng tiêu đề được tự nhận, Author chỉnh lại được và xem trước ngay. Khung "Nhập nhanh" còn nội dung thì không cho lưu, để không mất từ chưa đưa vào bảng.
- Đang lưu từ, lưu quiz hay xóa quiz thì cả cửa sổ bị khóa (`Modal isBusy`): không sửa, không đóng được. Lỗi thì mở khóa và giữ bản nháp.
- API: `GET /api/lessons/{id}` trả thêm `words` và `language`; `GET / PUT /api/manage/lessons/{id}/words` đọc và thay cả danh sách. `version` là 0 khi chưa lưu lần nào; danh sách đã đổi ở nơi khác thì `PUT` trả 409. Bài học bị xóa đúng lúc đang lưu từ, lưu quiz hoặc xóa quiz thì trả 404 (`SaveLessonPartAsync`).
- Lưu danh sách từ **giữ `LessonWord.Id`**: API quản lý trả và nhận `id` của từng từ. Dòng không có id (nhập CSV, tab cũ) được ghép với từ cũ theo chữ + phiên âm + nghĩa, rồi chữ + phiên âm (chỉ khi có phiên âm), rồi chữ + nghĩa. Từ cũ không còn dòng nào nhận thì bị xóa cùng thẻ ôn; trình soạn hỏi trước khi lưu. Id lạ hoặc của bài khác: 400.
- Xóa khóa, chương, bài học tự lưu lại một lần khi deadlock với nơi đang lưu từ của bài.
- Nút "Tạo câu hỏi từ danh sách từ" trong trình soạn quiz sinh 5 dạng câu ở frontend (`lib/quizGenerator.ts`) và thêm vào bản nháp. Từ nào có thể đúng thì không làm lựa chọn sai và không bị chấm sai. Từ thiếu phiên âm bị bỏ qua ở dạng nghe; nếu cả danh sách không có phiên âm thì vẫn sinh câu nghe, kèm cảnh báo không loại được từ đồng âm.
- Câu nghe loại cả dạng chữ khi chỉ một dòng của nó đồng âm với đáp án (行 có cách đọc háng nên không đi cùng 航). So phiên âm bỏ qua `/ [ ] ˈ ˌ` và dấu chấm; ô ghi nhiều cách đọc tách bằng `/` hoặc `;`.
- Câu gõ phiên âm nhận mọi cách ghép của từ 2 đến 4 âm tiết (dài hơn chỉ nhận dạng cách và dạng liền), tối đa 10 đáp án: vượt thì bớt các cách ghép một phần trước, vẫn vượt mới bỏ qua từ.
- `QuizQuestion.WordText` là từ mà câu hỏi kiểm tra; `QuizAttemptAnswer.WordText` là bản chụp lúc nộp, để trang gia sư biết người học sai từ nào.

**Trang gia sư (giai đoạn 7C):**
- Chỉ đọc, cho chủ khóa và Admin. Vào từ nút "Tiến độ lớp" của khóa ở trang Quản lý; danh sách người học đã chuyển hẳn từ đó sang đây. Trang: `/manage/courses/{id}/progress` (người học, từ lớp hay sai) và `/manage/courses/{id}/learners/{userId}` (các bài, mục còn yếu, lần làm; `?attempt=` mở một lần làm).
- API, đều dưới `/api/manage/courses/{id}`: `/learners` (trả `{ total, learners }`), `/weak-words`, `/learners/{userId}`, `/learners/{userId}/attempts/{attemptId}`. Tất cả nằm trong `CourseProgressService`. Author khác nhận 403, kể cả với khóa Nháp (giống các API `/api/manage` khác); người ngoài lớp, lần làm của khóa hay người khác nhận 404.
- Giới hạn: 500 người học, 50 mục của lớp, 100 mục của một người, 20 lần làm gần đây. `total` luôn là số thật. Lần gần nhất của mỗi bài luôn mở được, dù nằm ngoài 20 lần.
- Số truy vấn mỗi API cố định: 8 / 4 / 13 / 5. Không cần migration hay index mới.
- Đáp án khi xem lại một lần làm lấy từ câu hỏi hiện tại: câu không đổi thì hiện "Đáp án đúng"; có lưu lại sau lần làm nhưng đề còn giống bản chụp, hoặc chấm lại bằng đáp án hiện tại ra kết quả khác lúc nộp, thì hiện "Đáp án hiện tại" kèm cảnh báo; đề khác bản chụp hoặc câu đã xóa thì API không trả đáp án.

**Giao diện mèo mun (giai đoạn 8A):**
- Bảng màu ở `tailwind.config.js`, thay hẳn màu mặc định của Tailwind; mỗi vai trò là một biến CSS có giá trị cho nền sáng và nền tối.
- `index.html` mang sẵn lớp `dark`; `public/theme.js` chạy trong `<head>` trước lần vẽ đầu, chỉ gỡ lớp đó khi `llm_theme_choice` là `light`. Khóa cũ `llm_theme` bị xóa vì bản cũ tự ghi `light` cho mọi người.
- `Cat.tsx`: một SVG, bốn tư thế (bình thường, ngủ, vui, bối rối), luôn `aria-hidden`. `EmptyCard` cho danh sách trống, `StatusText` cho câu báo có icon. Không đặt mèo trong câu hỏi quiz và cửa sổ soạn.
- `localStorage` bị trình duyệt chặn hoặc đầy thì token nằm trong bộ nhớ của tab (`getStoredToken` / `setStoredToken`), F5 là phải đăng nhập lại. Token đó được dùng tới khi đăng xuất, gặp 401, hoặc tới lần ghi thành công kế tiếp; ghi được rồi thì trong tab không còn token.

**Deploy (giai đoạn 7D):** đã chạy thật từ 24/12/2026. Cách làm và kết quả kiểm tra: `docs/DEPLOY.md`. Trên Render phải có `Proxy__ForwardLimit=3`, thiếu thì rate limit đăng nhập không chặn được.
- CORS (`Api/Cors/FrontendCors.cs`): origin lấy từ `Cors__AllowedOrigins`, khớp chính xác; trống là tắt, sai là API dừng lúc khởi động. Mọi response lỗi đều có header CORS, preflight không tính vào rate limit.
- Mọi request ở frontend có timeout 120 giây (cả lúc đọc body). Lỗi mạng và timeout là `ConnectionError`, tách khỏi `ApiError`; với request ghi, câu báo nói chưa chắc đã lưu. Timeout không tự gửi lại; lỗi mạng khi đọc vẫn thử lại một lần.
- Chỉ 401 mới đăng xuất. Lỗi khác khi kiểm tra phiên thì giữ token, `AppLayout` hiện khung báo và nút "Thử lại", "Đăng xuất" (`sessionError` trong `AuthContext`), không chuyển về `/login`.
- Phiên theo kịp tab khác (sự kiện `storage`): tab kia đăng xuất thì tab này cũng ra; cùng người đăng nhập lại thì trang và nháp giữ nguyên; người khác thì gỡ trang, xóa cache rồi mới hiện người mới.
- Tải lại nền bị lỗi thì giữ dữ liệu đang xem, kèm khung báo có nút "Tải lại" (`QueryStatus`, `shownData`). Riêng 403 và 404 thì bỏ dữ liệu cũ.
- Mất phản hồi khi ghi ở trang Quản lý: tự tải lại, các nút dễ gây trùng hoặc đảo trạng thái khóa tới khi có dữ liệu mới.
- Request chờ quá 5 giây thì hiện dòng "Máy chủ đang khởi động..." (`SlowRequestNotice`), nằm trên cả cửa sổ soạn. Header, `Modal` và mục lục bài học né dòng này bằng biến CSS `--notice-height` (đo bằng `useHeightVariable`).
- Pool Npgsql bỏ kết nối rảnh sớm (`Connection Idle Lifetime` mặc định 60) để không giữ kết nối tới lúc Neon ngủ. Không bật `EnableRetryOnFailure`.
- Image chạy bằng user thường; Production chỉ log ra console.

**Từ vựng và ôn tập (giai đoạn 6):**
- Dữ liệu tham chiếu nạp mỗi lần khởi động, ở mọi môi trường: 2 ngôn ngữ (`zh`, `en`), bộ HSK 3.0 cấp 1. DB còn migration chưa áp thì bỏ qua cả dữ liệu tham chiếu lẫn tạo Admin đầu tiên, và log cảnh báo `Database has pending migrations`: bật `Database__AutoMigrate` hoặc chạy migration rồi khởi động lại. Nguồn, giấy phép, cách chọn âm: `backend/src/Infrastructure/Persistence/ReferenceData/ATTRIBUTION.md`.
- Cả 294 từ có nghĩa tiếng Việt (giai đoạn 8B1). Trang Ôn tập hiện nghĩa Việt, từ nào thiếu thì hiện nghĩa tiếng Anh từ CC-CEDICT.
- Sửa nghĩa: sửa `scripts/hsk3-2026-1.vi.tsv`, chạy `node scripts/build-hsk-word-list.mjs` (cần mạng), rồi deploy; API ghi nghĩa mới vào DB lúc khởi động. Script dừng và liệt kê mọi lỗi khi thiếu, thừa, trùng dòng, sai pinyin, nghĩa rỗng, quá 80 ký tự, có khoảng trắng thừa ở đầu, cuối cột hoặc có ký tự điều khiển.
- API: `GET /api/languages`, `GET /api/word-lists`, `POST /api/word-lists/{id}/start`, `GET /api/review-cards/due`, `POST /api/review-cards/{id}/reviews`. Thẻ của người khác luôn trả 404, kể cả với Admin; gửi lại một lần ôn đã lưu trả 409.
- Thẻ đang học (1, 10 phút) hiện khi tới giờ hoặc còn dưới 20 phút; thẻ ôn hiện bất cứ lúc nào trong ngày đến hạn.

**Từ của bài trong Ôn tập (giai đoạn 8B2):**
- Trang bài học có khung "Thêm vào Ôn tập" dưới bảng từ: số từ đã thêm, số từ mới còn thêm được hôm nay. Trang Ôn tập có thêm mục "Từ trong khóa học", ôn theo từng khóa. Khóa chưa có ngôn ngữ thì chưa thêm được.
- API: `GET / POST /api/lessons/{id}/review-cards` (quyền như mở bài học), `GET /api/review-cards/courses`, `GET /api/review-cards/due?courseId=`. Thẻ trả thêm `courseId`, `courseTitle`; từ trả thêm `ttsLocale`, `example`. Thẻ đang ẩn hoặc đã mất thì chấm trả 404, giao diện tự tải lại.
- Bài học chỉ chuyển được giữa các chương trong cùng khóa (khác khóa: 400), vì thẻ lấy ngôn ngữ và giọng đọc từ khóa. Giao diện quản lý không có chỗ đổi chương của bài.
- Mỗi lần vào phiên ôn đều chờ danh sách thẻ mới từ API, không dùng lại danh sách của lần trước. Mất mạng thì báo lỗi, có nút "Tải lại".
- Mặt sau thẻ có ví dụ và nút nghe (giọng của trình duyệt), cho cả từ HSK. Không tự phát; đổi thẻ hoặc rời trang thì dừng.
- Giao diện mới gặp API cũ thì các phần trên tự ẩn. Giao diện cũ gặp API mới vẫn lưu từ được, id được ghép lại.

**Khóa Công khai / Riêng tư (giai đoạn 8C):**
- Form khóa học chọn Công khai hoặc Riêng tư. Khóa Riêng tư có khung mã mời ở trang Quản lý (chép mã, chép link, đổi mã) và nút "Xóa khỏi lớp" ở trang Tiến độ lớp. Người học vào bằng `/join`; link mời để mã sau dấu `#` nên mã không tới server và không vào log.
- API: `POST /api/courses/join`; `GET / POST /api/manage/courses/{id}/invite-code` (xem / đổi, khóa Công khai trả 409); `DELETE /api/manage/courses/{id}/learners/{userId}`. `visibility` có trong mọi API trả khóa học, mã thì **không**.
- Mã sai, mã cũ, khóa Nháp, khóa đã về Công khai: cùng một câu 404. Giới hạn 10 lần / 10 phút theo tài khoản, đếm cả lần đúng.
- `PUT` khóa học không có `visibility` thì giữ nguyên. Khi sửa, giao diện chỉ gửi trường này nếu người dùng đổi nó hoặc lần lưu trước mất phản hồi, và luôn hỏi trước khi gửi Công khai. Khi tạo thì luôn gửi. Lưu xong giao diện so lại với phản hồi.
- Giao diện mới gặp API cũ thì ẩn lựa chọn, nhãn và khung mã; `/join` báo máy chủ đang cập nhật. **Ngoại lệ:** chưa có khóa nào (hoặc danh sách chưa tải xong) thì chưa biết API cũ hay mới, nên form tạo khóa vẫn hiện lựa chọn; chọn Riêng tư mà API cũ bỏ qua thì lưu xong báo lỗi đỏ, khóa vẫn ở Nháp. Giao diện cũ gặp API mới vẫn chạy, sửa khóa Riêng tư vẫn là Riêng tư.

**Chọn dạng chữ (giai đoạn 8D):**
- Trang Hồ sơ có khung "Dạng chữ" cho mỗi ngôn ngữ có hai dạng (hiện chỉ có tiếng Trung): Cả hai, Giản thể, Phồn thể. Chọn là lưu ngay, theo tài khoản nên máy khác cũng thấy. Áp dụng cho thẻ ôn và bảng từ của bài; từ chỉ có một dạng thì vẫn hiện dạng đó.
- Nút nghe luôn đọc `Text`, dù đang hiện dạng nào. Dạng thứ hai có `lang` và font riêng (`zh-Hant`, Noto Sans TC), không tải font từ mạng.
- Tên hai dạng, `lang` và font là dữ liệu trong `languages.json` (`textName`, `textAltName`, `textAltLang`, `textAltFontFamily`). Ngôn ngữ nào có đủ hai tên thì mới có lựa chọn. Trình soạn từ dùng hai tên này làm nhãn cột và luôn hiện cả hai cột.
- API: `PUT /api/users/me/word-forms/{mã ngôn ngữ}` với `{ "form": "Both" | "Text" | "TextAlt" }`, trả về người dùng. `wordForms` có trong đăng ký, đăng nhập, `/api/auth/me` và hồ sơ; API Admin trả `null`, vì đây là lựa chọn riêng của từng người.
- Bấm nhanh nhiều lần thì gửi lần lượt, lần cuối thắng. Mất phản hồi thì giao diện hỏi lại `/api/auth/me` rồi hiện đúng lựa chọn server đang giữ; `/api/auth/me` cũng lỗi thì giữ lựa chọn đã biết và báo lỗi.
- Giao diện mới gặp API cũ thì khung tự ẩn, mọi nơi hiện cả hai dạng như trước. Giao diện cũ gặp API mới cũng hiện cả hai dạng (suy từ code, chưa chạy thử cặp này).

**Bài đọc dùng chung và thi tính giờ (giai đoạn 9A):**
- Quiz có tối đa 20 **bài đọc** (`quiz_passages`), mỗi bài dùng cho một đoạn câu **liền nhau**. Không có cột thứ tự: bài đọc đứng ở câu đầu tiên của nó. Xóa bài đọc thì câu vẫn còn.
- Hai dấu `[u]...[/u]` và `[b]...[/b]` trong bài đọc, câu hỏi, lựa chọn và giải thích (`MarkedText`). Trình soạn có bản xem trước ngay dưới ô có dấu.
- `Quiz.TimeLimitMinutes` từ 1 đến 300, để trống là không giới hạn. **Đồng hồ do trình duyệt giữ**: không chống gian lận, backend không kiểm tra giờ và không từ chối bài nộp trễ.
- Có giới hạn thì người học bấm "Bắt đầu làm bài", mốc kết thúc tính từ lúc câu hỏi tải xong. Bài đang làm lưu trong `localStorage`, theo người dùng và bài học, nên F5 hay đóng tab vẫn làm tiếp với mốc cũ.
- Hết giờ thì khóa câu trả lời và tự nộp đúng một lần; lỗi thì giữ câu trả lời, có nút "Nộp lại". **Chưa trả lời câu nào thì không nộp**: xóa bản nháp, báo, cho làm lại. Đề vừa bị sửa (409) thì có nút "Tải lại đề và nộp".
- Hai tab cùng một đề: tab mở sau giữ bài, tab trước khóa lại và có nút "Làm tiếp ở đây".
- API: đề và trình soạn trả thêm `timeLimitMinutes`, `passages`, `passageId` ở mỗi câu; tóm tắt quiz trong bài học có `timeLimitMinutes`. `PUT` gửi `passages` và `passageIndex` (vị trí trong danh sách). `PUT` **không có** `passages` là giao diện cũ: 409 nếu quiz đang có bài đọc hoặc giới hạn, còn lại lưu như trước.
- Câu gõ bỏ qua dấu `. ! ? 。 ！ ？` ở cuối. Điểm của lần làm cũ không đổi, nhưng lần từng bị tính sai chỉ vì dấu chấm sẽ hiện như câu đã bị sửa ở trang gia sư.

**Nhập chương từ file (giai đoạn 9B):**
- Nút "Nhập từ file" của từng khóa ở trang Quản lý: chọn file JSON, xem tóm tắt, bấm nhập. Chương mới luôn nằm **cuối khóa**; chương đã có không bị đụng tới. Cách viết file: `docs/CONTENT-FORMAT.md`; file mẫu `frontend/public/chuong-mau.json` tải được ngay trong cửa sổ nhập.
- API: `POST /api/manage/courses/{id}/chapters/import`, trả 201 `{ chapters, lessons, words, questions }`. **Lưu hết hoặc không lưu gì.** Mỗi lần tối đa 5 MB (quá thì 413), 20 chương, 100 bài mỗi chương, 200 bài.
- Khóa đã có chương trùng tên (bỏ qua hoa thường, khoảng trắng thừa) thì trả 409. Nhờ vậy nhập lại sau khi mất phản hồi, hoặc hai người nhập cùng một file, không tạo trùng. Trùng tên ngay trong file thì 400.
- Giao diện kiểm tra **cấu trúc** (`lib/chapterFile.ts`: trường lạ, thiếu, sai kiểu, số ngoài `Int32`, danh sách quá dài), vì API bỏ qua trường lạ và báo sai kiểu bằng tiếng Anh. Danh sách từ, câu hỏi, bài đọc vượt giới hạn thì cả giao diện lẫn validator chỉ báo một lỗi, không kiểm tra từng phần tử. Quy tắc nội dung còn lại chỉ nằm ở backend, dùng lại validator của ba trình soạn. Lỗi ghi rõ chỗ: "Chương 2, bài 1, câu 3: ...".
- Lưu dùng chung code với trình soạn: `QuizManageService.Apply`, `LessonWordManageService.Apply`.
- Giao diện mới gặp API cũ thì báo máy chủ đang cập nhật. Khóa đang xuất bản thì chỉ cảnh báo, không chặn.

**Giao diện dễ dùng hơn (giai đoạn 10A):**
- Mục lục (`CourseOutline`) dùng chung cho trang khóa học, cột trái của bài học (từ `lg`) và tấm trượt "Mục lục" (dưới `lg`). Chương gập được, chỉ mở sẵn chương đang học; bài khóa ghi rõ lý do.
- Bài học chỉ còn một cụm nút chuyển bài: dính đáy màn hình dưới `lg`, nằm cuối bài từ `lg`. Bài chưa xong thì nút chính là "Làm quiz" hoặc "Đã học, bài sau".
- Trang chủ khi đã đăng nhập (`LearnerHome`): học tiếp, ôn tập hôm nay, khóa khác. Khách vẫn thấy trang giới thiệu. Khóa "Học tiếp" là khóa của bài mở gần nhất **trên trình duyệt đó** (`llm_last_course_<userId>` trong `localStorage`), không có thì lấy khóa ghi danh đầu tiên chưa xong.
- Menu: từ `md` nằm ngang trên đầu trang; dưới `md` có thanh đáy 4 mục cho người đã đăng nhập (trang bài học thì nhường chỗ cho cụm chuyển bài), nút ☰ luôn có đủ mọi mục.
- `App.tsx` dùng data router: trang mới bắt đầu từ đầu trang, Back về chỗ cũ. Đổi query mà vẫn ở nguyên trang, hoặc link `#...`, thì có quy tắc riêng, xem `docs/CONVENTIONS.md` mục 4.2. Trang bị lỗi khi vẽ thì hiện `CrashPage` tiếng Việt.
- Quiz làm ở trang riêng `/lessons/:id/quiz` (`QuizPage`, `QuizAttempt`), không có khung chung của web, mỗi lần một câu. Bài đọc và câu hỏi nằm cạnh nhau từ `lg`, trên dưới ở màn hình nhỏ hơn, mỗi bên tự cuộn; màn hình thấp (`short`, tối đa 500px) thì gộp thành một khung cuộn.
- Bảng câu hỏi (`QuestionGrid`) cho biết câu đã làm, bỏ trống, đánh dấu; nút nộp thật chỉ nằm trong đó. Kết quả (`AttemptReview`) có bộ lọc và từng câu với đủ lựa chọn. Hai component này chỉ nhận props, để 10B dùng lại.
- Cuối bài học chỉ còn khung giới thiệu quiz (`QuizIntro`). Khung này **chỉ đọc** bản nháp, không giữ bài. Bài hết giờ thì tự chuyển sang trang quiz để nộp, một lần mỗi lượt làm trong mỗi tab; nháp của tab khác thì đợi 5 giây trước.
- Rời quiz bằng Back hoặc "Thoát" thì hỏi trước, nếu câu trả lời sẽ mất hoặc đồng hồ còn chạy. Web tự chuyển trang (401, đăng xuất, sang bài sau) thì không hỏi. Rời lúc đang gửi thì khung quiz báo "Đang nộp bài..." rồi hiện điểm.
- Ô mật khẩu ở trang đăng nhập và đăng ký (`PasswordInput`) có nút hiện chữ; gửi form thì ẩn lại trước khi gửi, để trình duyệt lưu mật khẩu đúng cách.

**Bảo mật (giai đoạn 5):**
- `DbInitializer` chạy lúc khởi động: migration khi Development hoặc `Database__AutoMigrate=true`; dữ liệu mẫu **chỉ** ở Development; sau đó `AdminBootstrapper` tạo Admin đầu tiên từ `Bootstrap__*` nếu DB chưa có Admin.
- Email bootstrap đã thuộc tài khoản thường thì bỏ qua và log cảnh báo, không nâng quyền: đăng ký đang mở nên tài khoản đó có thể của người khác.
- Rate limit theo IP: đăng nhập 10 lần/phút, đăng ký 5 lần/giờ, đếm cả lần thành công. IPv6 gom theo /64; không có IP thì gom chung một nhóm `unknown`. Bộ đếm nằm trong RAM của từng instance.

**Chạy thử thật (23/12/2026, Postgres dev):** Development trên DB `llm` giữ nguyên dữ liệu, trên DB trống seed đủ 6 user / 3 khóa; Production trên DB trống với `AutoMigrate` + `Bootstrap__*` chỉ có đúng 1 Admin và 0 khóa, đăng nhập được, khởi động lại không tạo thêm; đăng nhập sai liên tục nhận 429 tiếng Việt cả qua API lẫn giao diện. Lần khởi động đầu trên DB trống có một dòng `ERR Failed executing DbCommand ... __EFMigrationsHistory`; đây là log bình thường của EF khi bảng lịch sử chưa có.

**Chạy thử thật giai đoạn 6 (23/12/2026):** trên DB `llm`, migration giữ nguyên 7 user / 4 khóa / 8 bài học cũ; có 2 ngôn ngữ, 294 từ, 294 dòng trong bộ, 0 từ có `TextAlt` trùng `Text`; khởi động lại không đổi số dòng. Một Learner ôn trên trình duyệt bằng cả 4 nút, thẻ và log khớp; Learner khác không thấy và không chấm được thẻ đó; nhiều request đồng thời chỉ lưu một lần. Production trên Postgres tạm: `AutoMigrate=false` với DB trống thì cảnh báo và vẫn chạy, `AutoMigrate=true` có đủ dữ liệu tham chiếu, 0 user, 0 khóa.

**Vá package frontend (23/12/2026):** `react-router-dom` 6 → 7, `vitest` 2 → 4, `jsdom` 25 → 27; `npm audit` từ 14 lỗ hổng (3 critical, 3 high) còn 4 low (mục 5). Chạy thử thật với Postgres dev: đăng nhập quay lại đúng trang, danh sách khóa, mở bài, lật và chấm thẻ, back/forward, F5 ở `/review` và `/lessons/:id`, trang 404.

**Chạy thử thật giai đoạn 7A (23/12/2026, Postgres dev):** migration giữ nguyên dữ liệu cũ (9 user, 4 khóa, 8 bài, 294 từ, 70 thẻ). Trên trình duyệt: Author soạn quiz đủ 4 dạng; Learner ở cỡ điện thoại làm trượt 75% rồi đạt 100%, bài 2 của khóa tuần tự mở khóa. Ép 8 request đạt cùng lúc tranh ghi tiến độ: tất cả trả 200, đủ 8 lần làm, một dòng tiến độ. Hai `PUT` đồng thời xóa chéo hai câu, 156 lượt: luôn một bên 200, một bên 409, quiz luôn còn đúng 1 câu; `DELETE` đồng thời 80 lượt và `PUT` cùng `DELETE` 80 lượt: không có 500. Tắt API khi đang làm quiz: trang và câu trả lời còn nguyên, bật lại rồi bấm "Thử lại" thì tải được đề mới. **Chưa nghe thử âm thanh thật**: máy dev không có giọng `zh-CN`, chỉ thử được nhánh báo không có giọng.

**Chạy thử thật giai đoạn 7B (23/12/2026, Postgres dev):** migration giữ nguyên từng dòng của mọi bảng cũ (so checksum); xóa khóa thử xong, các bảng cũ trở lại đúng như trước (9 user, 4 khóa, 8 bài, 294 từ, 70 thẻ). Trên trình duyệt: Author nhập file CSV tiếng Trung 20 từ (dấu chấm phẩy, có BOM), lưu, sinh 20 câu đủ 5 dạng, lưu quiz; Learner ở cỡ 375px xem bảng từ, làm trượt 75% rồi đạt 100%, 5 câu sai ghi đúng từ. Hai `PUT` danh sách từ đồng thời, 140 cặp (40 cặp là lần lưu đầu tiên): luôn một bên 200, một bên 409, danh sách còn lại đúng của bên thắng. `PUT` từ cùng lúc với `DELETE` bài học 40 cặp, với `PUT` bài học 60 cặp: không có 500. **Chưa nghe thử âm thanh thật** (máy dev không có giọng `zh-CN`), chưa thử file do chính Excel lưu và dán thật từ Excel / Google Sheets.

**Sau review 7B (23/12/2026, Postgres dev):** API bị làm chậm 10 giây: khi đang lưu từ, lưu quiz và xóa quiz, mọi ô nhập và nút đều khóa, gõ thêm, Esc và X đều không có tác dụng; gặp 409 thì mở khóa và còn nguyên bản nháp. Xóa bài cùng lúc tạo / sửa / xóa quiz và lưu từ (lần đầu và đã có danh sách): 200 lượt qua API và 20 lượt giữ sẵn lệnh xóa chưa commit, không có 500, lượt đến sau lệnh xóa nhận 404. Xóa khóa thử xong, mọi bảng giống hệt trước khi thử.

**Chạy thử thật giai đoạn 7C (23/12/2026, Postgres dev):** một khóa thử 3 bài (một bài không quiz), 3 người học: An làm lại tới khi đúng, Bình lần cuối vẫn sai, Chi chưa học; thêm lần làm của chính chủ khóa, một câu bị xóa, một câu sửa đáp án, một câu sửa đề, hai lần làm trùng `created_at`. Mọi số của 4 API khớp với SQL viết riêng bằng `DISTINCT ON`. Truy vấn "lần gần nhất" dịch thành `NOT EXISTS`, khớp `ORDER BY created_at DESC, id DESC` ở 300 quiz có lần làm trùng giờ; số truy vấn không đổi giữa lớp 3 người / 3 bài và 40 người / 12 bài. Quyền qua API: chủ khóa và Admin 200, Author khác và người học 403, chưa đăng nhập 401, id lạ 404. Trên trình duyệt: 375px không tràn ngang, mở và đóng lần làm bằng bàn phím, F5 giữ đúng chỗ, id lần làm lạ báo không tìm thấy và trang sau vẫn dùng được, tắt API khi đang xem thì dữ liệu còn nguyên và "Tải lại" phục hồi khi API bật lại. Xóa dữ liệu thử xong, mọi bảng giống hệt trước khi thử (so checksum).

**Sau review 7C (23/12/2026, Postgres dev):** đóng một lần làm mở từ trong trang thì lùi lại lịch sử, nên xem bao nhiêu lần làm cũng chỉ cần bấm Back một lần là về Tiến độ lớp (đã thử 3 lần làm, có F5 ở giữa); mở thẳng bằng `?attempt=` thì đóng lại vẫn ở trang đó. Tên và tên bài dài 60 ký tự không khoảng trắng không tràn ở 375px và 700px. Lần làm 25 câu cuộn được bằng mũi tên, PageDown, End. Xóa bài rồi mở Tiến độ lớp ngay thì thấy số mới. Dữ liệu thử đã xóa, mọi bảng giống hệt trước khi thử.

**Chạy thử thật giai đoạn 7D (23/12/2026):** image Docker ở Production với Postgres 17 tạm trống, frontend bản build ở origin khác. Trên trình duyệt: đăng nhập, tạo khóa, lưu từ, sinh và làm quiz, F5 ở `/lessons/:id`; origin không được phép bị trình duyệt chặn. API bị đóng băng: dòng báo chờ hiện sau 5 giây, không cắt chữ và không đè header ở 320px, 375px và cỡ chữ lớn; sau 120 giây cửa sổ soạn từ mở khóa, còn nguyên nháp; lưu lại với `version` cũ nhận 409. Tắt API rồi F5: còn phiên, bật lại và bấm "Thử lại" thì vào đúng trang. Dừng container khi còn request đang chạy: request trả 200, exit code 0. Pool bỏ kết nối rảnh cuối cùng sau 45 đến 92 giây (10 lần đo); DB cắt kết nối sau đó thì request kế tiếp trả 200, cắt sớm hơn thì có request lỗi 500 (bảng đo: `docs/DEPLOY.md` mục 7). Tắt Postgres: `/health` vẫn 200.

**Chạy thử thật phần sửa sau review (24/12/2026):** API chạy bằng `dotnet` ở Production với Postgres 17 tạm trống, frontend bản build ở origin khác. Hai tab: đăng xuất, đổi tài khoản, cùng người đăng nhập lại khi đang soạn dở (nháp còn nguyên). Tắt API và báo offline cho trang: nộp quiz và lưu bài báo lỗi ngay, còn nguyên nội dung. Tắt API rồi xuất bản: nút khóa tới khi tải lại được. Quay lại tab đang mở khi API tắt: trang giữ nguyên, có API thì "Tải lại" chạy được. Cửa sổ khóa học ở cao 280px cuộn tới được nút cuối.

**Chạy thử thật giai đoạn 8A (24/12/2026, Postgres dev, bản build):** mọi trang ở hai nền, 375px và 1280px: không tràn ngang, không lỗi console. CSS và JS bị làm chậm vài giây: màn hình đúng màu nền từ lần vẽ đầu, ở cả hai lựa chọn. Chặn `localStorage`, hoặc giả lỗi đầy bộ nhớ khi ghi: đăng nhập, mở trang Quản lý, đăng xuất được. Dòng báo chờ ở 320px và 375px, cả khi đang mở cửa sổ soạn quiz: không đè header và hộp thoại. Đi bằng phím Tab ở menu, bảng, các cửa sổ soạn và lần làm bài: viền focus thấy được ở mọi điểm dừng. Dữ liệu thử đã xóa.

**Chạy thử thật giai đoạn 8B1 (24/12/2026, Postgres dev có dữ liệu cũ):** trước đó 0/294 từ có nghĩa. Khởi động lần một log ghi 294 dòng, chỉ `meaning_vi` và `updated_at` của `words` đổi; lần hai không ghi gì, mọi bảng giống hệt (so checksum). Sau review sửa 11 nghĩa: lần một ghi đúng 11 dòng, lần hai không ghi gì. 70 thẻ và 7 log ôn giữ nguyên. Trên trình duyệt: `/review` ở hai nền, 375px và 1280px hiện nghĩa tiếng Việt và dòng ghi công, không tràn ngang, không lỗi console. Tài khoản thử đã xóa.

**Chạy thử thật giai đoạn 8B2 (24/12/2026, Postgres dev và một bản sao tạm của nó):** Up, Down khi đã có thẻ từ bài học, rồi Up lại: 70 thẻ và 7 log cũ giống hệt (so checksum). Tranh chấp qua API, mỗi loại 120 lượt: hai người cùng lưu từ (luôn một bên 200, một bên 409), lưu từ cùng lúc chấm thẻ hoặc thêm thẻ, bấm thêm nhiều lần, xóa bài cùng lúc thêm hoặc chấm thẻ: không có 500, số thẻ luôn khớp số từ còn lại. Xóa bài, chương, khóa chỉ mất thẻ của phần đó. Một người có 5.000 thẻ, bảng 100.000 thẻ: truy vấn đến hạn khoảng 5 ms, không cần thêm index. API trước 8B2 trên schema mới: `docs/DEPLOY.md` mục 9. Trên trình duyệt: hai nền, 375px và 1280px, từ dài không tràn, lật thẻ và bấm nghe bằng bàn phím; giao diện mới với API cũ và ngược lại đều dùng được. Máy dev chỉ có giọng `en-US`: với tiếng Anh, trình duyệt báo đã đọc xong; **chưa ai nghe thử giọng tiếng Trung**.

**Chạy thử thật giai đoạn 8C (25/12/2026, Postgres dev và một bản sao tạm của nó):** Up, Down, Up lại trên bản sao: mọi bảng giống hệt, trừ hai cột mới (so checksum); trên `llm` chỉ chạy Up. Tranh chấp qua API: 10 lần đổi mã cùng lúc × 15 lượt, 20 lần ghi danh cùng lúc × 15 lượt (DB báo trùng 1.416 lần), vào khóa cùng lúc với đổi mã và xóa người học, ghi danh và lưu cùng lúc với xóa khóa: không có 500, không trùng ghi danh, mã cuối cùng dùng được. Tìm các mã đã sinh trong log API: không có. Trên trình duyệt: hai nền, 375px và 1280px, chọn chế độ và lưu bằng bàn phím; khách mở link mời, đăng ký rồi quay lại đúng mã; trình duyệt chặn chép vẫn đọc và bôi chọn được; đăng xuất rồi không còn thấy khóa Riêng tư; giao diện mới với API cũ và ngược lại đều dùng được. API trước 8C trên schema mới: `docs/DEPLOY.md` mục 9.

**Chạy thử thật giai đoạn 8D (26/12/2026, Postgres dev và một bản sao tạm của nó):** Up, Down, Up lại trên bản sao: 18 bảng cũ giống hệt (so checksum). Loader lần một ghi đúng dòng `zh`, lần hai không ghi gì. Trên `llm` chỉ chạy Up và loader: 17 bảng giống hệt, `languages` chỉ thêm tên dạng chữ. Tranh chấp qua API: 8 lần lưu đầu tiên cùng lúc × 40 lượt (DB báo trùng 261 lần) và 6 lần đổi cùng lúc × 40 lượt: không có 500, luôn đúng một dòng. Trên trình duyệt: hồ sơ, thẻ ôn, bảng từ và trình soạn ở 375px và 1280px, không tràn ngang; chọn bằng phím mũi tên; tắt API rồi chọn thì báo lỗi và quay về lựa chọn cũ; giao diện mới với API trước 8D vẫn dùng được. API trước 8D trên schema mới: `docs/DEPLOY.md` mục 9. Máy dev không có giọng tiếng Trung, nên việc nút nghe luôn đọc giản thể mới chỉ kiểm tra bằng test tự động.

**Chạy thử thật giai đoạn 9A (28/12/2026, Postgres dev và một bản sao tạm của nó):** Up, Down, Up lại trên bản sao có quiz và lần làm tạo bằng bản cũ: 19 bảng cũ giống hệt (so checksum, trừ hai cột mới); trên `llm` chỉ chạy Up, 19 bảng giống hệt. Tranh chấp qua API: 200 cặp vừa xóa bài đọc vừa gán câu vào bài đó, 30 cặp cùng tạo quiz: luôn một bên 200, một bên 409. Lần chạy đầu có 1/60 cặp trả nhầm 400, đã sửa bằng cách đọc bài đọc trước quiz. Trên trình duyệt: đề 40 câu có 3 bài đọc, để hết giờ thật; F5 giữa chừng; hai tab; tắt API lúc hết giờ rồi nộp lại; bài trắng không nộp; soạn và làm bài bằng bàn phím; 375px và 1280px, hai nền, không tràn ngang; giao diện mới với API cũ và ngược lại. API trước 9A trên schema mới: `docs/DEPLOY.md` mục 9.

**Chạy thử thật giai đoạn 9B (28/12/2026, bản sao tạm của Postgres dev):** file mẫu nhập được; 200 bài, 4.000 từ, 4.000 câu (2,3 MB) mất 0,8–1,4 giây, bộ nhớ API cao nhất 320 MB (từ 170 MB). Cùng một file gửi 3 lần cùng lúc, 40 lượt: luôn một 201, hai 409; bỏ lệnh khóa dòng thì 11/15 lượt tạo trùng. Hai file khác nhau cùng lúc, 30 lượt: đều 201, thứ tự không trùng. Nhập cùng lúc xóa khóa, ghi danh, thêm chương tay, mỗi loại 25 lượt: không có 500, không có dòng mồ côi. Trên trình duyệt: lỗi cú pháp, lỗi cấu trúc, lỗi từ API, nhập rồi học và làm đề tính giờ bằng tài khoản người học, phím Tab / Esc, 375px và 1280px, hai nền, mất phản hồi sau khi server đã lưu, API của `main`.

**Chạy thử thật giai đoạn 10A đợt 1 (28/12/2026, Postgres tạm trống, dữ liệu mẫu tự tạo qua API: khóa 11 chương, 63 bài):** Chrome, vai Learner, Author, Admin và khách, 18 màn hình × 5 cỡ (360, 390, 768, 1024, 1366px) × hai nền: không tràn ngang, thanh đầu trang không xuống dòng. Học hai bài, đạt quiz, trang chủ chuyển đúng sang bài kế tiếp. Bấm Tab hết trang không có mục nào bị thanh dính che. Lần chạy này tìm ra lỗi bấm chú thích trong bài không cuộn, đã sửa.

**Chạy thử thật giai đoạn 10A đợt 2 (28/12/2026, Postgres tạm trống, dữ liệu tạo qua API):** Chrome, 10 màn hình × 5 cỡ × hai nền: không tràn ngang. Làm quiz bằng bàn phím; F5 giữa bài tính giờ; hết giờ khi đang đọc bài, khi mở lại sau, khi mở hai tab: server luôn nhận đúng một bài. Rời lúc đang gửi, 409 khi đề vừa sửa, đăng xuất ở tab khác, máy chủ chậm, màn hình cao 330–420px. Sau lượt sửa: hai tab, API chậm 15 giây, nộp khi còn 3 giây rồi về bài học: database có đúng một lần làm.

**Tài liệu:** `AGENTS.md`, `CONTEXT.md`, `README.md`, `frontend/README.md`, `docs/CONVENTIONS.md`, `docs/CONTENT-FORMAT.md`, `docs/DEPLOY.md` và file này đã khớp với code sau giai đoạn 10A.

**Build/test (23–28/12/2026, Windows):**

| Lệnh | Sau giai đoạn 6 | Sau khi vá package | Sau giai đoạn 7A | Sau giai đoạn 7B | Sau giai đoạn 7C | Sau giai đoạn 7D | Sau giai đoạn 8A | Sau giai đoạn 8B1 | Sau giai đoạn 8B2 | Sau giai đoạn 8C | Sau giai đoạn 8D | Sau giai đoạn 9A | Sau giai đoạn 9B | Sau giai đoạn 10A |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `dotnet build backend/App.sln` | 0 lỗi, 0 warning | 0 lỗi, 0 warning | 0 lỗi, 0 warning | 0 lỗi, 0 warning | 0 lỗi, 0 warning | 0 lỗi, 0 warning | Không chạy lại (không đổi backend) | 0 lỗi, 0 warning | 0 lỗi, 0 warning (`-warnaserror`) | 0 lỗi, 0 warning (`-warnaserror`) | 0 lỗi, 0 warning (`-warnaserror`) | 0 lỗi, 0 warning (`-warnaserror`) | 0 lỗi, 0 warning (`-warnaserror`) | Không chạy lại (không đổi backend) |
| `dotnet test backend/App.sln` | 121 passed, 0 failed | 121 passed, 0 failed | 200 passed, 0 failed | 223 passed, 0 failed | 248 passed, 0 failed | 289 passed, 0 failed | Không chạy lại (không đổi backend) | 297 passed, 0 failed | 333 passed, 0 failed | 400 passed, 0 failed | 418 passed, 0 failed | 455 passed, 0 failed | 478 passed, 0 failed | Không chạy lại (không đổi backend) |
| `dotnet list backend/App.sln package --vulnerable --include-transitive` | Không chạy lại | Không có | Không chạy lại (không thêm package) | Không chạy lại (không thêm package) | Không chạy lại (không thêm package) | Không chạy lại (không thêm package) | Không chạy lại (không đổi backend) | Không chạy lại (không thêm package) | Không chạy lại (không thêm package) | Không chạy lại (không thêm package) | Không chạy lại (không thêm package) | Không chạy lại (không thêm package) | Không chạy lại (không thêm package) | Không chạy lại (không thêm package) |
| `node --test scripts/*.test.mjs` | 8 passed, 0 failed | Không chạy lại | Không chạy lại (không đổi `scripts/`) | Không chạy lại (không đổi `scripts/`) | Không chạy lại (không đổi `scripts/`) | Không chạy lại (không đổi `scripts/`) | Không chạy lại (không đổi `scripts/`) | 30 passed, 0 failed | 30 passed, 0 failed | 30 passed, 0 failed | 30 passed, 0 failed | 30 passed, 0 failed | 30 passed, 0 failed | Không chạy lại (không đổi `scripts/`) |
| `npm run lint` (frontend) | Không lỗi | Không lỗi | Không lỗi | Không lỗi | Không lỗi | Không lỗi | Không lỗi | Không lỗi | Không lỗi | Không lỗi | Không lỗi | Không lỗi | Không lỗi | Không lỗi |
| `npm test` (frontend) | 3 file, 34 passed, 0 failed | 3 file, 34 passed, 0 failed | 4 file, 54 passed, 0 failed | 7 file, 134 passed, 0 failed | 8 file, 165 passed, 0 failed | 11 file, 244 passed, 0 failed | 12 file, 257 passed, 0 failed | 12 file, 260 passed, 0 failed | 13 file, 310 passed, 0 failed | 14 file, 370 passed, 0 failed | 15 file, 403 passed, 0 failed | 17 file, 478 passed, 0 failed | 18 file, 508 passed, 0 failed | 21 file, 621 passed, 0 failed |
| `npm run build` (frontend) | Thành công | Thành công | Thành công | Thành công | Thành công | Thành công | Thành công | Thành công | Thành công | Thành công | Thành công | Thành công | Thành công | Thành công |
| `npm audit` (frontend) | 14 (3 critical, 3 high, 4 moderate, 4 low) | 4 low | Không chạy lại (không thêm package) | Không chạy lại (không thêm package) | Không chạy lại (không thêm package) | Không chạy lại (không thêm package) | Không chạy lại (không thêm package) | Không chạy lại (không thêm package) | Không chạy lại (không thêm package) | Không chạy lại (không thêm package) | Không chạy lại (không thêm package) | Không chạy lại (không thêm package) | Không chạy lại (không thêm package) | Không chạy lại (không thêm package) |

### Deploy

Cách deploy, biến môi trường, kiểm tra số proxy, quay lại bản trước và lấy lại dữ liệu: `docs/DEPLOY.md`.

## 4. Thứ tự giai đoạn

| Giai đoạn | Việc |
| --- | --- |
| 1–2 (xong) | Lấy mốc build/test, thêm `.gitattributes`, viết lại tài liệu |
| 3 (xong) | Gỡ chấm code + Mock: `Problem`, `TestCase`, `Submission`, `SubmissionTestResult`, `Verdict`, Judge (`IJudgeClient`, `DockerJudgeClient`, `LocalProcessJudgeClient`, `JudgeWorker`, Run), `ProblemComment`, Leaderboard, chống sao chép code mẫu, Monaco Editor; chế độ Mock (`mockEngine.ts`, `seedData.ts`, cờ `VITE_USE_MOCK`, `VITE_ENABLE_P2`); test liên quan; file chỉ phục vụ chấm/demo cũ (`docker-compose.yml`, `Dockerfile`, `run_demo.py`, `start-tunnel.ps1`, `stop-tunnel.ps1`, `backend/data/*.sql`, `frontend/e2e/codeforge.spec.ts`) ; sửa `docs/CONVENTIONS.md` cho khớp |
| 4 (xong) | Đổi tên thành LLM (namespace, assembly, package, `.env.example`, compose, README, câu chữ chấm code trên giao diện và seed); email mẫu chuyển sang `example.com`; tạo lại migration thành một `InitialCreate`; chạy thử thật lần đầu với Postgres dev |
| 5 (xong) | Bảo mật trước khi deploy: không seed tài khoản mẫu ở Production; Admin đầu tiên lấy từ biến môi trường; rate limit đăng nhập / đăng ký; email mẫu còn lại sang `example.com`; vá `NU1903` |
| 6 (xong) | Lõi từ vựng + FSRS: `Language`, `Word`, `WordList`, `ReviewCard`, `ReviewLog`, dữ liệu HSK 3.0 cấp 1, trang Ôn tập dùng `ts-fsrs` |
| 7A (xong) | Quiz cuối bài học, tiến độ theo quiz, ngôn ngữ và nhãn kỳ thi của khóa học |
| 7B (xong) | Danh sách từ của bài, nhập CSV, tự sinh quiz |
| 7C (xong) | Trang gia sư: tiến độ lớp, từ lớp hay sai, chi tiết từng người và từng lần làm |
| 7D (xong, đã deploy 24/12/2026) | CORS, chịu được API và DB ngủ, Docker, `docs/DEPLOY.md`. Còn một điều chưa biết, xem mục 5 |
| 8A (xong, đã lên web 24/12/2026) | Giao diện mèo mun, nền tối mặc định, tên LLMoon, ghi kết quả deploy |
| 8B1 (xong, đã lên web 24/12/2026) | Nghĩa tiếng Việt cho 294 từ HSK 1 |
| 8B2 (xong, đã lên web) | Từ của bài học trong trang Ôn tập, `LessonWord.Id` ổn định, nút nghe và ví dụ trên thẻ |
| 8C (xong, đã lên web 25/12/2026) | Khóa học Công khai / Riêng tư, mã mời, xóa người học khỏi lớp |
| 8D (xong, đã lên web 26/12/2026) | Chọn giản thể / phồn thể trong hồ sơ |
| 9A (xong, đã merge 28/12/2026) | Công cụ thi: bài đọc dùng chung, gạch chân và in đậm, giới hạn thời gian |
| 9B (xong, đã merge 28/12/2026) | Nhập chương, bài, từ và đề từ file JSON |
| 9C | Khóa ôn tiếng Anh thi vào 10 kèm đề thi thực tế do Sở GD&ĐT công bố, ghi nguồn |
| 9 (các khóa còn lại) | Đủ 6 khóa: Trung (mới bắt đầu, HSK, TOCFL), Anh (mới bắt đầu, TOEIC, IELTS) |
| 10A (xong code, chưa merge) | Giao diện dễ dùng hơn. Đợt 1: mục lục, trang khóa học, trang chủ, menu. Đợt 2: trang làm quiz riêng |
| Sau 10A | Nhập câu hỏi và từ vựng từ Word, Excel |
| 10B | Xem bài làm chi tiết, nhận xét của người dạy, thống kê từng câu, trang tiến độ của người học (từ đã thuộc, chuỗi ngày học, kết quả quiz) |
| 10D | Admin quản lý tài khoản |
| 10C | Sổ câu sai |
| 10G | Gemini API, chỉ gọi từ backend (D11); việc đầu tiên là nút "Giải thích thêm" ở câu sai |
| 10E | Bài tập có hạn nộp |
| 10H | Môn Toán (khóa không gắn ngôn ngữ, công thức trong quiz, chấm đáp án số) và tải ảnh lên. Ảnh để ở kho riêng, database chỉ lưu đường dẫn |
| 10F | Công cụ chữ Hán: đổi nhanh giản thể / phồn thể trên thẻ, chọn từ từ kho, tự điền pinyin và chữ phồn thể, tập viết |
| 11 | Thêm ngôn ngữ (tiếng Nhật, tiếng Hàn trước) |

Các mục từ 10A trở đi xếp đúng theo thứ tự làm, chốt ngày 28/12/2026 và còn có thể đổi. Giai đoạn 9 (soạn khóa học) vẫn tiếp tục, xen kẽ với giai đoạn 10. Câu hỏi nghe có file âm thanh: tạm gác, chưa xếp lịch.

Nội dung các khóa ở giai đoạn 9: Claude soạn, Gemini soát, người dùng duyệt.

## 5. Hạn chế / nợ đã biết

- **Ghim `Microsoft.Bcl.Cryptography` 10.0.16** trong `Application.csproj` (GHSA-jhxf-6qff-p2jg). Bỏ dòng ghim khi `Microsoft.IdentityModel.*` tự kéo bản >= 10.0.16.
- **Runtime .NET <= 10.0.15 dính cùng lỗ hổng** (từ chối dịch vụ). Máy dev đang có 10.0.12, nên cập nhật. Image build ngày 23/12/2026 có runtime 10.0.16.
- **CI** chỉ build + test; frontend CI chưa chạy `npm run lint`.
- **DB dev `llm`** được seed trước giai đoạn 5 nên vẫn giữ email cũ của 2 Learner mẫu; seed chỉ chạy trên DB trống.
- **`UserSecretsId`** đổi thành `llm-api-dev`: user-secrets đặt trước đây (`codeforge-api-dev`) không còn được đọc. Đặt lại, hoặc nạp `.env` bằng `set -a; . ./.env; set +a` trước `dotnet run`.
- **Docker cũ:** container `codeforge-dev-postgres-1` (đã dừng) và volume `codeforge-dev_pgdata` vẫn còn trên máy dev; không còn dùng, tự xóa khi chắc không cần (`docker rm`, `docker volume rm`).
- **Chưa biết trên web thật:** người ở mạng khác (vd 4G) có đăng nhập được khi một máy đang bị chặn không. Cách kiểm tra: `docs/DEPLOY.md` mục 6, ghi kết quả vào đây.
- **API ngủ:** đã dùng được trên web thật, chưa đo tab Network nên chưa biết Render giữ request hay trả 502/503.
- **Chưa xem màu thanh trình duyệt (`theme-color`) trên điện thoại thật.**
- Rate limit chỉ đếm trong RAM: mất khi API khởi động lại, và không chung giữa nhiều instance. Người dùng chung một mạng cũng chung hạn mức đăng ký (5 lần/giờ).
- **Test frontend dùng `fetch` giả:** 21 file, 621 ca (utils, nền sáng/tối và `localStorage` bị chặn, HTTP client, phiên giữa hai tab, mất kết nối và timeout, tải lại nền, luồng ôn tập, từ của bài trong Ôn tập, nút nghe, quiz, đọc CSV, sinh quiz, soạn từ, trang gia sư, trang quản lý khi lỗi, khóa Riêng tư và mã mời, chọn dạng chữ, thi tính giờ, bài đọc, nhập chương từ file, mục lục, trang chủ, menu, vị trí cuộn, trang làm quiz, nút hiện mật khẩu). Trang quản lý đã có test luồng chạy đúng cho tạo và sửa khóa, chế độ Riêng tư, mã mời và xóa người học khỏi lớp; xuất bản, xóa, chương và bài thì mới có ca lỗi. Hồ sơ (trừ nhãn Riêng tư và khung Dạng chữ) và cấp quyền cũng mới có ca lỗi.
- **Chưa có Content-Security-Policy** trong khi JWT nằm ở `localStorage`: script lạ chạy được trên trang là đọc được token.
- **Chỉ đăng nhập, đăng ký và nhập mã mời có rate limit.** Các API còn lại chưa giới hạn số lần gọi.
- **Bấm lại sau khi mất phản hồi vẫn có thể tạo trùng** chương, bài, lần làm quiz: API không nhận ra lần gửi lặp. Trang Quản lý chỉ giảm rủi ro bằng cách tải lại trước khi cho bấm lại. Riêng nhập chương từ file thì không tạo trùng (409). Nộp quiz tính giờ rồi tải lại trang khi còn giờ cũng có thể ra hai lần làm: server vẫn nhận bài đầu, rồi bài làm tiếp được tự nộp. Hướng sửa: mỗi lượt làm có một mã, server nhận mã đã có thì trả lại kết quả cũ. Dự kiến làm ở 10B.
- **Đặt slug trùng khóa Riêng tư của người khác thì nhận 409**, nên Author đoán được slug đó đã có người dùng (khóa Nháp cũng vậy). Chấp nhận: slug phải là duy nhất, và lỗi không lộ tên khóa.
- **Ai có mã cũng chuyển tiếp được cho người khác.** Muốn chặn thì đổi mã; người đã vào phải xóa từng người ở trang Tiến độ lớp.
- **Ở `/join`, mã gõ tay bị mất nếu bấm Đăng nhập / Đăng ký trên thanh đầu trang**: thanh đó chỉ biết mã trong link. Hai nút trong khung nhập mã thì giữ.
- **Đăng xuất ở `/join` vẫn giữ mã của link** cho người đăng nhập kế tiếp trên cùng tab. Cố ý, để đổi tài khoản rồi vào khóa.
- Lớp nền của cửa sổ ở trang Quản lý hở 24px phía trên, do `space-y-6` của trang.
- **`npm test` in ra lỗi `Cannot read properties of null (reading 'slice')` hai lần**, kèm vết lỗi React: đến từ ca thẻ hỏng cố ý trong `review.test.tsx`. Cũng cố ý: lỗi `Cannot read properties of null (reading 'flatMap')` hai lần (ca của `CrashPage` trong `easierUi.test.tsx`) và cảnh báo `... is not a decodable element ID` hai lần (link mời hỏng trong `privateCourses.test.tsx`; có khi chỉ hiện với `--reporter=verbose`). Có cảnh báo `not wrapped in act(...)` hay lỗi khác là do thay đổi mới.
- **Nút nghe chỉ nhận giọng khớp đúng `ttsLocale`** của ngôn ngữ: máy chỉ có `en-GB` sẽ báo không có giọng `en-US`. Khi đó, trong quiz người học bấm "Hiện chữ" để làm câu nghe; bảng từ của bài và mặt sau thẻ ôn thì ẩn nút nghe và báo máy không có giọng.
- **Author xóa câu đúng lúc người học nộp bài** có thể gây deadlock và trả 500. Người học nộp lại được.
- **Ký tự `\0`** đã bị chặn (400) ở chương, bài học, từ và quiz. Tên, slug, mô tả khóa học và tên người dùng thì chưa xem lại.
- **Nhập từ file chỉ thêm chương mới**, không cập nhật chương đã có và không xuất ra file. Muốn nhập lại thì xóa chương cũ trước; việc đó xóa cả tiến độ, lần làm quiz và thẻ ôn của người học với chương ấy.
- **Đổi tên chương rồi nhập lại cùng file thì tạo thêm một bản**: chỉ nhận ra trùng qua tên chương. Người khác thêm tay một chương cùng tên đúng lúc đang nhập thì cũng có thể trùng, vì trình soạn cho phép tên trùng.
- **`chuong-mau.json` nằm trong `frontend/`** nhưng test backend cũng đọc: chỉ sửa file này thì CI backend không chạy.
- **Thi tính giờ không chống gian lận:** chỉnh đồng hồ máy, xóa `localStorage` hoặc gọi thẳng API là có thêm giờ. Tab ở nền có thể bị trình duyệt làm chậm, nên tự nộp trễ tới khoảng một phút.
- **Bản nháp bài thi nằm trong trình duyệt của máy** và không mất khi đăng xuất, để làm tiếp được. Giao diện không hiện nháp của người khác, nhưng ai mở công cụ lập trình trên máy đó vẫn đọc được.
- **`localStorage` đầy giữa bài thi** thì các câu trả lời sau đó không được lưu vào bản nháp, nên F5 sẽ mất chúng và bài có thể tự nộp thêm một lần. Rất hiếm vì web chỉ lưu vài KB.
- **Trang gia sư chưa hiện bài đọc** khi xem lại một lần làm, và hiểu hai dấu ở mọi câu, kể cả câu gõ (API không trả loại câu).
- **Trình đọc màn hình thường không đọc phần gạch chân**, nên câu phát âm khó làm với người dùng nó.
- **Bảng từ nằm trong trang bài học**, nên người học thoát quiz ra (bài tính giờ vẫn làm tiếp được) hoặc mở tab khác là thấy đáp án của câu sinh từ danh sách từ.
- **Tự sinh quiz chỉ so chữ của nghĩa:** "đi" và "di chuyển" được coi là hai nghĩa khác nhau, nên Author vẫn cần đọc lại câu hỏi trước khi lưu.
- **Bị 409 khi lưu từ hoặc quiz** thì bản nháp còn trên màn hình, nhưng Author phải tự chép ra, mở lại rồi nhập lại; chưa có gộp hay tải lại giữ nháp.
- **Phiên âm nên nhập cách từng âm tiết** ("bù kè qi"): "bù kèqi" không tự tách được thành "bù kè qi", nên câu gõ phiên âm sẽ không nhận cách viết đó.
- **DB bị cắt kết nối đột ngột** (Neon bảo trì, hoặc cắt sớm hơn lúc pool bỏ kết nối rảnh) thì request kế tiếp lỗi 500 một lần, nhiều request cùng lúc thì lỗi nhiều cái. Sau đó tự hồi phục.
- **Quiz bị xóa rồi tạo lại** đếm `version` lại từ 1. Tab còn mở bản cũ có thể trùng số: có câu cũ thì nhận 400, chỉ toàn câu mới thì lưu đè được.
- **Trang gia sư gom câu không có `WordText` theo đề bài:** nhiều câu nghe soạn tay cùng ghi "Nghe và chọn từ đúng" thành một mục. Cách tránh: Author điền ô từ được kiểm tra trong trình soạn quiz.
- **Từ của bài trùng với từ HSK (hoặc từ của bài khác) là các thẻ riêng**, người học có thể ôn cùng một chữ hai lần. Chưa gộp.
- **Nhập lại CSV mà sửa chữ, hoặc sửa cả phiên âm lẫn nghĩa** thì từ đó thành từ mới và thẻ ôn cũ mất. Từ **không có phiên âm** thì chỉ sửa nghĩa cũng vậy. Trình soạn hỏi trước. Sửa thẳng trên bảng thì giữ thẻ, **nhưng chỉ ở giao diện mới**: tab còn mở bản cũ không gửi id nên theo cùng quy tắc như CSV, và không hỏi trước.
- **Người chọn Phồn thể vẫn gặp chữ giản thể** ở câu ví dụ, quiz và nội dung bài: các phần này chỉ lưu đúng chữ người soạn đã viết. Từ của bài mà Author bỏ trống ô Phồn thể cũng chỉ hiện dạng giản thể.
- **Author nhập ngược hai cột chữ** (phồn thể ở cột "Từ") thì người học thấy ngược theo. Nhãn cột mới chỉ giúp tránh về sau, từ đã nhập ngược phải tự sửa.
- **Hai tab cùng mở:** đổi dạng chữ ở tab này thì tab kia chỉ thấy sau khi tải lại trang.
- **Giọng máy có thể đọc sai âm của chữ nhiều âm** (还, 行): trình duyệt chỉ nhận chữ, không nhận phiên âm.
- **`word-match-cases.json` nằm trong `backend/`** nhưng test frontend cũng đọc: chỉ sửa file này thì CI frontend không chạy.
- **Từ đồng tự khác âm bị gộp ở trang gia sư** (行 xíng / háng), vì `WordText` chỉ lưu chữ.
- **Từ còn yếu có thể ở lại mãi:** người đã đạt quiz thường không làm lại, nên từ sai ở lần gần nhất vẫn tính là yếu, kể cả khi Author đã xóa câu đó.
- **Đổi thứ tự câu, hoặc chuyển câu sang bài đọc khác, cũng bị coi là đã sửa** khi xem lại một lần làm (theo `QuizQuestion.UpdatedAt`): đáp án vẫn hiện, kèm cảnh báo. Muốn biết chắc đáp án lúc đó thì phải chụp lại khi nộp (cần migration, chỉ có tác dụng với lần làm mới). Thứ tự câu lúc làm bài cũng không được lưu.
- **Vẫn có thể ghi nhầm "Đáp án đúng"** khi Author sửa đáp án đúng lúc hệ thống đang chấm bài, mà câu trả lời đúng (hoặc sai) với cả đáp án cũ lẫn mới: chấm lại không thấy khác. Rất hiếm; cũng chỉ hết khi chụp lại đáp án lúc nộp.
- **EF InMemory khác Postgres:** không kiểm tra unique, `jsonb`, deadlock, và đọc `Word.Extra` khác Postgres. Hai lỗi của giai đoạn 6 chỉ lộ khi chạy thật; chưa có test tự động với Postgres.
- **FSRS-6 đếm số ngày theo ngày UTC** (cách của `ts-fsrs`), tức đổi ngày lúc 7 giờ sáng giờ Việt Nam. Chỉ ảnh hưởng nhẹ tới độ dài khoảng ôn, không ảnh hưởng danh sách "hôm nay".
- **Giới hạn 10 thẻ mới/ngày** là hằng số trong `ReviewService`, chưa cho người học tự chỉnh; thêm từ hai bộ hoặc hai bài khác nhau đúng cùng lúc có thể vượt giới hạn.
- **Giới hạn 10 thẻ mới/ngày và kiểm tra trạng thái FSRS chỉ chặn lỗi, không chặn gian lận:** người gọi API trực tiếp vẫn tự gửi được `dayStart` hay trạng thái thẻ lạ cho chính mình. Chỉ ảnh hưởng thẻ của họ, không ảnh hưởng người khác.
- **`addMeanings` tra nghĩa theo chữ.** Thêm bộ từ có một chữ hai âm (vd 还 `hái` / `huán`) thì phải đổi sang tra theo chữ + pinyin.
- **Nghĩa tiếng Việt chưa được người biết tiếng Trung đọc lại.** Nghĩa do AI hỗ trợ soạn; thấy sai thì sửa trong `scripts/hsk3-2026-1.vi.tsv`.
- **Danh sách HSK 1 của nguồn có 294 mục**, đề cương thường được nhắc với 300 từ. Chưa đối chiếu với văn bản chính thức.
- **DB dev `llm`** có thêm 2 tài khoản thử `gd6-learner-a@example.com`, `gd6-learner-b@example.com` cùng thẻ của chúng.
- **`npm audit` còn 4 mức low**, cùng một gốc `katex` 0.16 (GHSA-238p-pmpm-9mq7): `katex`, `rehype-katex`, `remark-math`, `micromark-extension-math`. Chỉ khai thác được khi trang đã bị prototype pollution từ lỗi khác. Bản vá là `katex` >= 0.18.2, nhưng `rehype-katex` và `micromark-extension-math` mới nhất vẫn yêu cầu `^0.16`. Nâng khi hai gói này hỗ trợ bản mới; không chạy `npm audit fix --force`.
- **CI chưa chạy test của `scripts/`**, nên sửa `.tsv` mà quên chạy script thì chỉ phát hiện khi chạy `node --test scripts/*.test.mjs` ở máy.
- **6 chỗ đặt `Button` bên trong `Link`** (có từ trước 8A): hai phần tử lồng nhau đều nhận focus, nên phải bấm Tab hai lần cho một nút. Nằm ở `App.tsx`, `HomePage` (2), `CoursesPage`, `CourseDetailPage`, `ProfilePage`.
- **Ca test sinh quiz "for every seed"** mất khoảng 6 giây khi chạy riêng, giới hạn là 15 giây. Máy bận (chạy build hoặc nhiều lượt test cùng lúc) thì ca này có thể đỏ vì quá giờ; chạy lại một mình bằng `npm test`.
- **Tải lại trang (F5) giữa bài học thì về đầu trang**, giống trước 10A.
- **Chưa xem thanh đáy và trang làm quiz trên điện thoại thật** (vùng an toàn của iPhone, bàn phím ảo che ô trả lời).
- **Tab nền bị trình duyệt cho ngủ thì đồng hồ quiz của nó chạy trễ.** Người học đang mở bài học đó ở tab khác thì tab này nộp thay sau 5 giây; không có tab nào khác thì bài được nộp khi họ quay lại. Vẫn chỉ nộp một lần.
- **Trang Quản lý có thể hiện hai hộp thoại cùng lúc** (có từ trước 8A): bấm "Sửa" bài học khi mạng chậm rồi mở hộp thoại khác, thì hộp thoại bài học vẫn mở ra khi tải xong (`openEditLessonModal` trong `ManagePage.tsx`).

## 6. Lưu ý quan trọng

- Không đưa code hay file từ dự án công ty vào repo.
- Không đưa bí mật vào repo, kể cả `.env`, user-secrets, connection string của Neon.
- Không chạy migration hay lệnh xóa dữ liệu trên Neon khi chưa xác nhận đúng database.

## 7. Câu hỏi còn mở

Hiện không có. (Bài không có quiz thì người học tự đánh dấu, xem D9.)

## 8. Cập nhật file này thế nào

Sau mỗi buổi làm, sửa mục 3 (trạng thái), mục 4 (giai đoạn), mục 5 (nợ) và mục 7 (câu hỏi còn mở) cho đúng hiện tại. **Ghi đè lên nội dung cũ, không viết nối thêm.** Lịch sử đã có trong git log. Quyết định mới thì thêm một dòng vào bảng ở mục 2.
