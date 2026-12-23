# Handoff: LLM (Last-minute Language Model)

Cập nhật: 23/12/2026, sau giai đoạn 7C (trang gia sư).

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
| D7 | Giản thể / phồn thể là hai biến thể chữ của cùng `Language` `zh`. Mỗi `Word` lưu `Text` + `TextAlt`; người học chọn dạng hiển thị trong hồ sơ |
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

## 3. Trạng thái hiện tại

Repo: `duknm/llm-lang`. Commit gốc `eab0f9e` (import từ CodeForge). PR #5 (giai đoạn 6), PR #6 (vá package frontend), PR #7 (giai đoạn 7A) và PR #8 (giai đoạn 7B) đã merge vào `main`. Nhánh đang làm: `feat/tutor-page` (giai đoạn 7C, chưa commit).

**Code hiện có:** khóa học, chương, bài học Markdown, ghi danh, danh sách từ của bài, quiz cuối bài (soạn tay hoặc sinh từ danh sách từ), tiến độ (đạt quiz, hoặc tự đánh dấu khi bài không có quiz; có khóa tuần tự), ngôn ngữ và nhãn kỳ thi của khóa học, trang quản lý cho Author/Admin, trang gia sư (tiến độ lớp và từng người học), thống kê quản lý, hồ sơ (tài khoản + khóa đang học), cấp quyền, từ vựng và trang Ôn tập (`/review`). Không còn chấm code, chế độ Mock hay tên cũ: namespace/assembly là `Llm.*` (`Llm.Api.dll`), JWT Issuer/Audience `llm`, package frontend `llm-frontend`, khóa localStorage `llm_*`, sự kiện `llm:unauthorized`, compose `llm-dev`, DB dev `llm`, email tài khoản mẫu `@example.com`. **Migration:** `InitialCreate` (6 bảng), `AddVocabularyAndReviews` (`languages`, `words`, `word_lists`, `word_list_entries`, `review_cards`, `review_logs`) và `AddQuizzes` (`quizzes`, `quiz_questions`, `quiz_attempts`, `quiz_attempt_answers`, thêm `language_id` và `track` vào `courses`), `AddQuizVersion` (`quizzes.version`), `AddLessonWords` (`lesson_words`, `lesson_word_sets`, thêm `word_text` vào `quiz_questions` và `quiz_attempt_answers`), đã áp lên Postgres dev. **Còn của dự án cũ:** nội dung bài học seed vẫn là lập trình (C++, Python), icon `Code2`, vài placeholder ("Nhập môn Java...").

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
- Mỗi lần lưu xóa hết dòng cũ rồi chèn lại, nên `LessonWord.Id` không ổn định. API không trả id này.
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

**Từ vựng và ôn tập (giai đoạn 6):**
- Dữ liệu tham chiếu nạp mỗi lần khởi động, ở mọi môi trường: 2 ngôn ngữ (`zh`, `en`), bộ HSK 3.0 cấp 1. DB còn migration chưa áp thì bỏ qua cả dữ liệu tham chiếu lẫn tạo Admin đầu tiên, và log cảnh báo `Database has pending migrations`: bật `Database__AutoMigrate` hoặc chạy migration rồi khởi động lại. Nguồn, giấy phép, cách chọn âm: `backend/src/Infrastructure/Persistence/ReferenceData/ATTRIBUTION.md`.
- `MeaningVi` của mọi từ đang trống; giao diện hiện nghĩa tiếng Anh từ CC-CEDICT.
- API: `GET /api/languages`, `GET /api/word-lists`, `POST /api/word-lists/{id}/start`, `GET /api/review-cards/due`, `POST /api/review-cards/{id}/reviews`. Thẻ của người khác luôn trả 404, kể cả với Admin; gửi lại một lần ôn đã lưu trả 409.
- Thẻ đang học (1, 10 phút) hiện khi tới giờ hoặc còn dưới 20 phút; thẻ ôn hiện bất cứ lúc nào trong ngày đến hạn.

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

**Tài liệu:** `AGENTS.md`, `CONTEXT.md`, `README.md`, `frontend/README.md`, `docs/CONVENTIONS.md` và file này đã khớp với code sau giai đoạn 7C.

**Build/test (23/12/2026, Windows):**

| Lệnh | Sau giai đoạn 6 | Sau khi vá package | Sau giai đoạn 7A | Sau giai đoạn 7B | Sau giai đoạn 7C |
| --- | --- | --- | --- | --- | --- |
| `dotnet build backend/App.sln` | 0 lỗi, 0 warning | 0 lỗi, 0 warning | 0 lỗi, 0 warning | 0 lỗi, 0 warning | 0 lỗi, 0 warning |
| `dotnet test backend/App.sln` | 121 passed, 0 failed | 121 passed, 0 failed | 200 passed, 0 failed | 223 passed, 0 failed | 248 passed, 0 failed |
| `dotnet list backend/App.sln package --vulnerable --include-transitive` | Không chạy lại | Không có | Không chạy lại (không thêm package) | Không chạy lại (không thêm package) | Không chạy lại (không thêm package) |
| `node --test scripts/*.test.mjs` | 8 passed, 0 failed | Không chạy lại | Không chạy lại (không đổi `scripts/`) | Không chạy lại (không đổi `scripts/`) | Không chạy lại (không đổi `scripts/`) |
| `npm run lint` (frontend) | Không lỗi | Không lỗi | Không lỗi | Không lỗi | Không lỗi |
| `npm test` (frontend) | 3 file, 34 passed, 0 failed | 3 file, 34 passed, 0 failed | 4 file, 54 passed, 0 failed | 7 file, 134 passed, 0 failed | 8 file, 165 passed, 0 failed |
| `npm run build` (frontend) | Thành công | Thành công | Thành công | Thành công | Thành công |
| `npm audit` (frontend) | 14 (3 critical, 3 high, 4 moderate, 4 low) | 4 low | Không chạy lại (không thêm package) | Không chạy lại (không thêm package) | Không chạy lại (không thêm package) |

### Biến môi trường khi deploy API (Render)

| Biến | Giá trị |
| --- | --- |
| `ASPNETCORE_ENVIRONMENT` | `Production` (mặc định khi không đặt). **Không đặt `Development`**: sẽ seed tài khoản có mật khẩu công khai |
| `ConnectionStrings__Default`, `Jwt__Secret` | Bí mật, xem `.env.example` |
| `Database__AutoMigrate` | `true` để tự áp migration. Không seed dữ liệu mẫu |
| `Bootstrap__AdminEmail`, `Bootstrap__AdminPassword` | Admin đầu tiên, mật khẩu 12–100 ký tự. Chỉ có tác dụng khi DB chưa có Admin; tạo xong nên xóa biến mật khẩu. Không thấy Admin thì xem cảnh báo `First admin not created` trong log |
| `Proxy__ForwardLimit` | Số proxy đứng trước API, số nguyên >= 1. Không đặt thì là `1`; giá trị sai (kể cả chuỗi rỗng) thì API dừng lúc khởi động |

### Build frontend (Cloudflare Pages)

**Phải đặt biến môi trường build `NODE_VERSION=24`**: `ts-fsrs` 6 yêu cầu Node >= 24. CI frontend cũng dùng Node 24.

### Kiểm tra proxy sau khi deploy API

**ForwardedHeaders chỉ an toàn khi API chỉ truy cập được qua proxy.** Với `Proxy__ForwardLimit = N`, API lấy mục thứ N tính từ phải của `X-Forwarded-For` làm IP của client (N = 1 là mục ngoài cùng bên phải), vì N mục cuối do N proxy đứng trước API ghi. Header có ít hơn N mục thì lấy mục ngoài cùng bên trái. Nếu API lộ trực tiếp ra Internet, client tự ghi được header này, giả mạo IP và vượt qua rate limit. Đặt `Proxy__ForwardLimit` cao hơn số proxy thật cũng gây lỗi tương tự.

Render không công bố số proxy, nên **phải kiểm tra sau lần deploy đầu**:
1. Máy A đăng nhập sai đến khi nhận 429. Máy B ở mạng khác (vd 4G) phải vẫn đăng nhập được. Nếu B cũng bị 429 thì mọi người đang chung một IP proxy: tăng `Proxy__ForwardLimit` thêm 1 rồi thử lại.
2. Khi A đang bị 429, gửi lại kèm header `X-Forwarded-For` giả: phải vẫn 429. Nếu không thì giá trị đang quá cao.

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
| 7D | CORS + deploy (Cloudflare Pages, Render, Neon) |
| 8 | Nghĩa tiếng Việt cho từ vựng, giao diện mèo mun, Công khai / Riêng tư, chọn giản thể / phồn thể trong hồ sơ. Đề xuất: đưa từ của bài vào trang Ôn tập, làm cùng phần nghĩa tiếng Việt (cần `LessonWord.Id` ổn định, hiện mỗi lần lưu là chèn lại) |
| 9 | Đủ 6 khóa (Trung: mới bắt đầu, HSK, TOCFL; Anh: mới bắt đầu, TOEIC, IELTS) + khóa ôn tiếng Anh thi vào 10 kèm đề thi thực tế do Sở GD&ĐT công bố, ghi nguồn |
| 10 | Mở rộng ngôn ngữ |

## 5. Hạn chế / nợ đã biết

- **Ghim `Microsoft.Bcl.Cryptography` 10.0.16** trong `Application.csproj` (GHSA-jhxf-6qff-p2jg). Bỏ dòng ghim khi `Microsoft.IdentityModel.*` tự kéo bản >= 10.0.16.
- **Runtime .NET <= 10.0.15 dính cùng lỗ hổng** (từ chối dịch vụ). Máy dev đang có 10.0.12, nên cập nhật. Khi deploy, build image mới từ `aspnet:10.0` và kiểm tra runtime >= 10.0.16.
- **CI** chỉ build + test; frontend CI chưa chạy `npm run lint`.
- **DB dev `llm`** được seed trước giai đoạn 5 nên vẫn giữ email cũ của 2 Learner mẫu; seed chỉ chạy trên DB trống.
- **`UserSecretsId`** đổi thành `llm-api-dev`: user-secrets đặt trước đây (`codeforge-api-dev`) không còn được đọc. Đặt lại, hoặc nạp `.env` bằng `set -a; . ./.env; set +a` trước `dotnet run`.
- **Docker cũ:** container `codeforge-dev-postgres-1` (đã dừng) và volume `codeforge-dev_pgdata` vẫn còn trên máy dev; không còn dùng, tự xóa khi chắc không cần (`docker rm`, `docker volume rm`).
- `localStorage` đổi khóa sang `llm_*`: trình duyệt từng chạy bản cũ sẽ mất phiên đăng nhập và lựa chọn giao diện một lần.
- API chưa có CORS. Khi tách frontend (Cloudflare Pages) và API (Render), cần cấu hình CORS với danh sách origin lấy từ biến môi trường.
- Rate limit chỉ đếm trong RAM: mất khi API khởi động lại, và không chung giữa nhiều instance. Người dùng chung một mạng cũng chung hạn mức đăng ký (5 lần/giờ).
- **Test frontend mỏng:** 8 file, 165 ca (utils, HTTP client, luồng ôn tập, quiz, đọc CSV, sinh quiz, soạn từ, trang gia sư, vài luồng UI bằng `fetch` giả). Chưa có test cho hồ sơ, cấp quyền và phần lớn trang quản lý.
- **`npm test` in ra một vết lỗi React** (`Cannot read properties of null (reading 'slice')`): đến từ ca thẻ hỏng cố ý trong `review.test.tsx`, không phải lỗi thật.
- **Nút nghe chỉ nhận giọng khớp đúng `ttsLocale`** của ngôn ngữ: máy chỉ có `en-GB` sẽ báo không có giọng `en-US`. Khi đó người học bấm "Hiện chữ" để làm câu nghe.
- **Author xóa câu đúng lúc người học nộp bài** có thể gây deadlock và trả 500. Người học nộp lại được.
- **Ký tự `\0` trong nội dung quiz do Author gửi** gây 500: PostgreSQL không lưu được, và validator chưa chặn ở các ô cũ của quiz: câu hỏi, chữ để đọc, lựa chọn, đáp án, giải thích. `WordText`, từ của bài và câu trả lời của người học thì đã chặn.
- **Bảng từ nằm ngay trên quiz**, nên người học kéo lên là thấy đáp án của câu sinh từ danh sách từ.
- **Tự sinh quiz chỉ so chữ của nghĩa:** "đi" và "di chuyển" được coi là hai nghĩa khác nhau, nên Author vẫn cần đọc lại câu hỏi trước khi lưu.
- **Bị 409 khi lưu từ hoặc quiz** thì bản nháp còn trên màn hình, nhưng Author phải tự chép ra, mở lại rồi nhập lại; chưa có gộp hay tải lại giữ nháp.
- **Phiên âm nên nhập cách từng âm tiết** ("bù kè qi"): "bù kèqi" không tự tách được thành "bù kè qi", nên câu gõ phiên âm sẽ không nhận cách viết đó.
- **Yêu cầu lưu không có timeout ở frontend:** API nhận mà không trả lời thì cửa sổ soạn khóa tới khi trình duyệt tự ngắt, hoặc Author tải lại trang và mất bản nháp.
- **Quiz bị xóa rồi tạo lại** đếm `version` lại từ 1. Tab còn mở bản cũ có thể trùng số: có câu cũ thì nhận 400, chỉ toàn câu mới thì lưu đè được.
- **Trang gia sư gom câu không có `WordText` theo đề bài:** nhiều câu nghe soạn tay cùng ghi "Nghe và chọn từ đúng" thành một mục. Cách tránh: Author điền ô từ được kiểm tra trong trình soạn quiz.
- **Từ đồng tự khác âm bị gộp ở trang gia sư** (行 xíng / háng), vì `WordText` chỉ lưu chữ.
- **Từ còn yếu có thể ở lại mãi:** người đã đạt quiz thường không làm lại, nên từ sai ở lần gần nhất vẫn tính là yếu, kể cả khi Author đã xóa câu đó.
- **Đổi thứ tự câu cũng bị coi là đã sửa** khi xem lại một lần làm (theo `QuizQuestion.UpdatedAt`): đáp án vẫn hiện, kèm cảnh báo. Muốn biết chắc đáp án lúc đó thì phải chụp lại khi nộp (cần migration, chỉ có tác dụng với lần làm mới). Thứ tự câu lúc làm bài cũng không được lưu.
- **Vẫn có thể ghi nhầm "Đáp án đúng"** khi Author sửa đáp án đúng lúc hệ thống đang chấm bài, mà câu trả lời đúng (hoặc sai) với cả đáp án cũ lẫn mới: chấm lại không thấy khác. Rất hiếm; cũng chỉ hết khi chụp lại đáp án lúc nộp.
- **EF InMemory khác Postgres:** không kiểm tra unique, `jsonb`, deadlock, và đọc `Word.Extra` khác Postgres. Hai lỗi của giai đoạn 6 chỉ lộ khi chạy thật; chưa có test tự động với Postgres.
- **FSRS-6 đếm số ngày theo ngày UTC** (cách của `ts-fsrs`), tức đổi ngày lúc 7 giờ sáng giờ Việt Nam. Chỉ ảnh hưởng nhẹ tới độ dài khoảng ôn, không ảnh hưởng danh sách "hôm nay".
- **Giới hạn 10 thẻ mới/ngày** là hằng số trong `ReviewService`, chưa cho người học tự chỉnh; bắt đầu hai bộ khác nhau đúng cùng lúc có thể vượt giới hạn.
- **Giới hạn 10 thẻ mới/ngày và kiểm tra trạng thái FSRS chỉ chặn lỗi, không chặn gian lận:** người gọi API trực tiếp vẫn tự gửi được `dayStart` hay trạng thái thẻ lạ cho chính mình. Chỉ ảnh hưởng thẻ của họ, không ảnh hưởng người khác.
- **Khi bổ sung `MeaningVi`:** 喂 (`wèi`) cần có nghĩa "alo" (nghe điện thoại), không chỉ dịch theo nghĩa tiếng Anh của nguồn.
- **Danh sách HSK 1 của nguồn có 294 mục**, đề cương thường được nhắc với 300 từ. Chưa đối chiếu với văn bản chính thức.
- **DB dev `llm`** có thêm 2 tài khoản thử `gd6-learner-a@example.com`, `gd6-learner-b@example.com` cùng thẻ của chúng.
- **`npm audit` còn 4 mức low**, cùng một gốc `katex` 0.16 (GHSA-238p-pmpm-9mq7): `katex`, `rehype-katex`, `remark-math`, `micromark-extension-math`. Chỉ khai thác được khi trang đã bị prototype pollution từ lỗi khác. Bản vá là `katex` >= 0.18.2, nhưng `rehype-katex` và `micromark-extension-math` mới nhất vẫn yêu cầu `^0.16`. Nâng khi hai gói này hỗ trợ bản mới; không chạy `npm audit fix --force`.
- CI chưa chạy test của `scripts/`.

## 6. Lưu ý quan trọng

- Không đưa code hay file từ dự án công ty vào repo.
- Không đưa bí mật vào repo, kể cả `.env`, user-secrets, connection string của Neon.
- Không chạy migration hay lệnh xóa dữ liệu trên Neon khi chưa xác nhận đúng database.

## 7. Câu hỏi còn mở

Hiện không có. (Bài không có quiz thì người học tự đánh dấu, xem D9.)

## 8. Cập nhật file này thế nào

Sau mỗi buổi làm, sửa mục 3 (trạng thái), mục 4 (giai đoạn), mục 5 (nợ) và mục 7 (câu hỏi còn mở) cho đúng hiện tại. **Ghi đè lên nội dung cũ, không viết nối thêm.** Lịch sử đã có trong git log. Quyết định mới thì thêm một dòng vào bảng ở mục 2.
