# Thuật ngữ và bẫy của dự án

Tên hiển thị của web là **LLMoon**, tên đầy đủ "LLMoon — Last-minute Language Moon". Tên kỹ thuật vẫn là `llm` (D20 trong `docs/HANDOFF.md`).

Dùng đúng các tên dưới đây trong code, test và tài liệu. Muốn đổi tên một khái niệm thì sửa file này trước.

Cột "Trạng thái": **có** = đã có trong code; **dự kiến** = đã chốt nhưng chưa code.

## Thuật ngữ

| Thuật ngữ | Trong code | Trạng thái | Nghĩa |
| --- | --- | --- | --- |
| Ngôn ngữ | `Language` | có | Một ngôn ngữ để học, là **một dòng dữ liệu** trong bảng `languages` (mã, tên, chiều chữ, font, giọng đọc). Không viết cứng. Bắt đầu với tiếng Trung (`zh`) và tiếng Anh (`en`). |
| Khóa học | `Course` | có | Một lộ trình học gồm nhiều chương, thuộc một `Language` hoặc **không gắn ngôn ngữ** (`LanguageId` là `null`: Toán, môn khác). Có chủ sở hữu (`OwnerId`). Người soạn phải tự chọn một trong hai. Trạng thái (`Status`): `Draft` / `Published`. |
| Chế độ hiển thị | `Course.Visibility` | có | `Public` (Công khai) hoặc `Private` (Riêng tư), do chủ khóa hoặc Admin đặt. **Độc lập với `Status`**: khóa Nháp ẩn với người học dù ở chế độ nào, kể cả người đã ghi danh. |
| Mã mời | `Course.InviteCode`, `InviteCode` | có | 10 ký tự để vào khóa Riêng tư, không có `0 O 1 I L`. Mỗi khóa một mã; khóa về Công khai vẫn giữ mã để dùng lại. Chỉ chủ khóa và Admin xem được. |
| Người ngoài | không có tên riêng | có | Với một khóa: chưa đăng nhập, hoặc chưa ghi danh và không có quyền sửa (`Ownership.CanEdit`). Author khác cũng là người ngoài. |
| Nhãn kỳ thi | `Course.Track` | có | Chữ tự do, tối đa 50 ký tự, vd HSK, TOCFL, TOEIC, IELTS. Trống là khóa không luyện thi. |
| Chương | `Chapter` | có | Nhóm bài học trong một khóa, có thứ tự (`OrderIndex`). |
| Bài học | `Lesson` | có | Nội dung Markdown, có thể kèm video, kèm tối đa một `Quiz`. |
| Bài kiểm tra | `Quiz`, `QuizQuestion` | có | Bộ câu hỏi của **một bài học hoặc một bài về nhà** (đúng một trong hai, DB chặn bằng CHECK), có ngưỡng đạt (`PassPercent`). Câu có ba loại: `SingleChoice`, `TypedAnswer` và `NumberAnswer` (trả lời bằng số, so theo giá trị); câu có `AudioText` thì có nút nghe. Đạt quiz của bài học thì bài học tính là xong. |
| Bài đọc | `QuizPassage` | có | Đoạn văn dùng chung cho nhiều câu **liền nhau** của một quiz. Không có thứ tự riêng: đứng ở câu đầu tiên của nó. Bài đọc không còn câu nào thì không trả ra, lần lưu sau xóa luôn. |
| Giới hạn thời gian | `Quiz.TimeLimitMinutes` | có | Số phút làm bài, `null` là không giới hạn. Trình duyệt giữ đồng hồ, backend không kiểm tra. |
| Hai dấu và công thức | `MarkedText`, `lib/formulas.ts` | có | `[u]...[/u]` gạch chân, `[b]...[/b]` in đậm, `$...$` công thức LaTeX trong dòng, `$$...$$` công thức đứng riêng, trong chữ của quiz. Lưu nguyên dấu trong DB; thiếu cặp hoặc công thức viết sai thì hiện nguyên chữ. |
| Hình | `lib/pictureFile.ts`, `lib/pictures.ts`, `Picture` | có | Ảnh hoặc hình vẽ trong bài giảng và quiz, viết `![mô tả](/images/<32 ký tự hex>.png)` ngay trong chữ. File nằm ở kho **Cloudflare KV**, database chỉ có đường dẫn. Tên là 32 ký tự đầu của SHA-256 của nội dung, nên một hình chỉ có một đường dẫn và nội dung sau đường dẫn không bao giờ đổi. |
| Lần làm quiz | `QuizAttempt`, `QuizAttemptAnswer` | có | Mỗi lần nộp một dòng, kèm từng câu trả lời và **bản chụp** đề bài lúc nộp. Xóa câu hỏi thì `QuestionId` thành `null`, lịch sử còn; xóa cả quiz thì mất hết lần làm. |
| Sổ câu sai | `MistakeService`, `MistakeRules` | có | Các câu một người đã làm sai (kể cả bỏ trống) trong quiz của bài học và bài về nhà, và chưa đúng đủ hai lần sau lần sai gần nhất. **Không có bảng nào lưu câu nào đang trong sổ**: mỗi lần mở đều tính lại từ mọi câu trả lời. Câu giống hệt nhau trong cùng một khóa (quiz của chương và bài về nhà chép từ nó) là **một câu**. Khác "Còn yếu": mục đó chỉ xét lần làm gần nhất. |
| Lượt làm lại | `MistakeAnswer` | có | Một câu trả lời trong phiên làm lại của Sổ câu sai. **Không phải lần làm quiz**: không vào điểm, tiến độ, "Còn yếu" hay số liệu của lớp. `Id` do trình duyệt sinh, gửi lại cùng `Id` thì nhận lại kết quả cũ, trừ khi câu đã được sửa (409). |
| Ghép đề | `QuizMixService`, `QuestionPicker` | có | Lấy ngẫu nhiên câu có sẵn trong quiz của một khóa, **chép** vào đề đang soạn. Máy chủ chỉ chọn và trả về, không lưu: người dạy xem lại rồi lưu như quiz thường. Bài đọc luôn đi cả cụm. |
| Bài về nhà | `Assignment` | có | Một đề giao cho người học của **một khóa**, có hạn nộp. Có `Quiz` riêng (bản chép hoặc soạn riêng), không thuộc bài học nào, không tính vào tiến độ. `AssignedAt` là `null` khi còn nháp. Khác "tab Bài tập": tab đó gồm cả quiz trong chương. |
| Người được giao | `AssignmentLearner`, `AssignedLearners` | có | `AssignmentLearner` chỉ có dòng cho người được **chọn riêng** hoặc có **hạn riêng**; giao cả lớp thì không có dòng nào. Ai phải làm bài nào, hạn nào: luôn hỏi qua `AssignedLearners`. |
| Đóng, quá hạn | `RefusalCode`, `Overdue` | có | **Quá hạn**: qua hạn và 2 phút châm chước mà chưa nộp. **Đóng** (`AssignmentClosed`): không nộp được nữa. Bài cho nộp trễ thì quá hạn mà chưa đóng. |
| Mã lượt làm | `QuizAttempt.ClientId` | có | Mã trình duyệt sinh cho mỗi lượt làm, gửi kèm bài nộp. Gửi lại cùng mã thì nhận lại kết quả cũ. |
| Từ của bài | `LessonWord` | có | Từ Author soạn riêng cho một `Lesson`: `Text`, `TextAlt`, `Reading`, `MeaningVi`, `Example`, có thứ tự. **Khác `Word`**: thuộc một bài, Author sửa được, không liên kết với `Word` dù trùng chữ. Người học tự thêm vào Ôn tập theo từng bài. `Id` **ổn định** qua các lần lưu, vì thẻ ôn trỏ vào nó. |
| Phiên bản danh sách từ | `LessonWordSet` | có | Một dòng cho mỗi bài đã từng lưu danh sách từ, chỉ giữ `Version`. |
| Từ vựng | `Word` | có | Kho dùng chung, Author không sửa. Một mục từ thuộc một `Language`: `Text` (dạng chính), `TextAlt` (dạng chữ thứ hai, `null` khi giống `Text`), `Reading` (phiên âm), `MeaningVi`, `Extra` (jsonb: nghĩa tiếng Anh, từ loại, lượng từ, cấp, tần suất). Từ đồng tự khác âm là các `Word` khác nhau. |
| Dạng chữ | `WordForm`, `UserWordForm` | có | Lựa chọn của **một người** cho **một ngôn ngữ**: hiện cả hai (`Both`), chỉ `Text`, hay chỉ `TextAlt`. **Không có dòng nào nghĩa là `Both`.** Chỉ ngôn ngữ có đủ `TextName` và `TextAltName` mới chọn được. |
| Bộ từ | `WordList`, `WordListEntry` | có | Danh sách từ có thứ tự để học, vd HSK 3.0 cấp 1. Một `Word` nằm được trong nhiều bộ và vẫn chỉ có một thẻ cho mỗi người. |
| Thẻ ôn tập | `ReviewCard` | có | Thẻ ôn của **một người học** với **đúng một** từ: `Word` (từ chung) hoặc `LessonWord` (từ của bài), DB chặn bằng CHECK. Lưu trạng thái FSRS (độ ổn định, độ khó, hạn ôn kế tiếp...). Lịch ôn do thư viện `ts-fsrs` tính, không tự viết thuật toán. |
| Nhật ký ôn | `ReviewLog` | có | Mỗi lần ôn một dòng: mức đánh giá, thời điểm, trạng thái thẻ trước và sau. Chỉ thêm, không sửa: cần đủ lịch sử để tính lại lịch ôn khi đổi mô hình FSRS. |
| Đăng ký khóa | `Enrollment` | có | Người học tham gia một khóa. |
| Tiến độ | `LessonProgress` | có | Bài học đã hoàn thành. **Bài có quiz**: ghi khi đạt quiz. **Bài không có quiz**: người học tự đánh dấu (`POST /api/lessons/{id}/complete`). Đã xong thì không bị gỡ khi làm lại quiz bị trượt, hay khi quiz được sửa hoặc xóa. |
| Lần làm gần nhất | `CourseProgressService.LatestOnly` | có | Lần làm mới nhất của **một người** ở **một quiz**. Hai lần trùng thời điểm thì `Id` lớn hơn là gần nhất, do DB so. |
| Còn yếu | `WeakWords`, `WeakTotal` | có | Từ mà người học trả lời sai ở **lần làm gần nhất** của một quiz. Xét riêng từng quiz: sai ở một quiz là còn yếu, làm lại đúng quiz đó thì hết. Câu không có `WordText` gom theo đề bài và tính là **câu hỏi**, đếm riêng với từ. |
| Người học của lớp | `ClassEnrollments` | có | Người có `Enrollment` ở khóa đó, trừ chủ khóa. Không xét role: Admin tự ghi danh cũng là người học của lớp. |
| Người học | `Learner` | có | Role mặc định. Học viên **tự đăng ký** tài khoản. |
| Tác giả | `Author` | có | Được Admin cấp quyền. Tạo và sửa khóa học **của chính mình**. |
| Quản trị | `Admin` | có | Mọi quyền, kể cả sửa nội dung của người khác và cấp quyền Author. |
| Chủ sở hữu | `OwnerId` | có | Người tạo khóa học, hoặc Admin đã xóa tài khoản của người tạo. Quyết định ai được sửa. |
| Số phiên | `User.SessionVersion` | có | Tăng mỗi lần đổi mật khẩu. Token mang số lúc đăng nhập (claim `session_version`), khác số trong DB thì 401. Token không có số tính là 0. |

## Quyết định đã chốt

- **Giản thể / phồn thể là hai biến thể chữ của cùng một `Language` (`zh`)**, không phải hai Language. Mỗi `Word` lưu cả hai dạng: `Text` và `TextAlt`. Với tiếng Trung, `Text` là giản thể và `TextAlt` là phồn thể. Người học chọn dạng hiển thị trong hồ sơ của mình.
- **Kỳ thi (HSK, TOCFL, TOEIC, IELTS) là nhãn trên khóa học** (`Course.Track`), không phải bảng riêng.

## Bẫy và quy tắc bất biến

- **Không viết cứng ngôn ngữ.** Không `enum`, `switch` hay `if` theo mã ngôn ngữ. Thêm ngôn ngữ thứ 3 đến thứ 20 chỉ là thêm dữ liệu.
- **Không viết cứng hệ chữ.** Hiển thị `Text` hay `TextAlt` theo lựa chọn trong hồ sơ người học; từ không có `TextAlt` thì luôn hiện `Text`. Ở frontend, thẻ ôn và bảng từ của bài đi qua `shownForms` (`lib/wordForms.ts`); trình soạn thì luôn hiện cả hai. Tên dạng chữ lấy từ `Language`, không viết chữ "giản thể" trong code.
- **Nút nghe luôn đọc `Text`**, dù đang hiện dạng nào: giọng `zh-CN` ứng với `Text`.
- **`ReviewCard` là dữ liệu của từng người.** Không bao giờ trả thẻ ôn của người này cho người khác, kể cả Author của khóa học.
- **Mọi truy vấn thẻ để hiện hay chấm phải bắt đầu từ `ReviewService.VisibleCards`.** Mất quyền xem khóa (bị xóa khỏi lớp, khóa về Nháp) thì thẻ **ẩn, không xóa**; có quyền lại thì hiện lại. Bài bị khóa tuần tự lại thì thẻ đã có vẫn ôn được.
- **Không xóa rồi chèn lại `LessonWord`.** Xóa một dòng là xóa luôn thẻ và nhật ký ôn của mọi người học với từ đó (cascade). Khi lưu, dòng không có id được ghép với từ cũ (`LessonWordManageService.MatchStored`): chữ + phiên âm + nghĩa, rồi chữ + phiên âm (**chỉ khi có phiên âm**), rồi chữ + nghĩa; frontend có bản y hệt (`matchSavedWords`) để cảnh báo trước. Đổi một bên thì đổi cả hai và thêm ca vào `word-match-cases.json`, bộ ca chung của hai bên.
- **Bài học không chuyển được sang khóa khác** (400), chỉ chuyển giữa các chương trong cùng khóa: thẻ ôn lấy ngôn ngữ và giọng đọc từ khóa của bài.
- **Giờ trong DB luôn là UTC**, kể cả hạn ôn của FSRS. Frontend đổi sang giờ địa phương khi hiển thị.
- **"Hôm nay" là ngày địa phương của người học.** Frontend gửi mốc đầu ngày / cuối ngày dạng UTC (`localDay`), backend kiểm tra mốc trong khoảng 25 giờ (cộng 1 phút lệch đồng hồ). Không dùng nửa đêm UTC, không lưu múi giờ.
- **Lịch ôn đang dùng mô hình FSRS-6.** Đổi sang FSRS-7 phải chạy lại toàn bộ `ReviewLog`, không chỉ đổi `version` trong `frontend/src/lib/fsrs.ts`.
- **Không sửa `Word.MeaningVi` thẳng trong DB.** Nguồn là `scripts/hsk3-2026-1.vi.tsv`; lần khởi động sau, `ReferenceDataLoader` ghi đè theo nguồn. `LessonWord.MeaningVi` thì khác: Author sửa trên web, loader không đụng.
- **Không đọc `Word.Extra.<trường>` trong truy vấn EF.** Trên PostgreSQL nó âm thầm trả `null`, còn EF InMemory trong test lại trả đúng. Lấy cả cột `Extra` rồi đọc ở C# (xem `ReviewService.MeaningsOf`).
- **Khóa `Draft` / Riêng tư không hiện với người không có quyền**, kể cả khi gọi thẳng API bằng slug: trả 404, không trả 403. Bài học của khóa Riêng tư cũng vậy; bài của khóa Công khai mà chưa ghi danh thì vẫn 403.
- **`Visibility` để trống khi sửa khóa nghĩa là giữ nguyên**, không phải Công khai: tab mở từ trước không gửi trường này. Frontend cũng chỉ gửi khi người dùng đổi nó.
- **Không đưa `InviteCode` vào DTO nào khác `InviteCodeResponse`**, và không để mã trong đường dẫn hay query của URL: log ghi đường dẫn. Link mời để mã sau dấu `#`.
- **Xóa khỏi lớp chỉ xóa `Enrollment`.** Tiến độ, lần làm quiz và thẻ ôn giữ nguyên, vào lại thì hiện lại.
- **Dữ liệu đổi khi người học vào hay rời khóa thì làm mới qua `refreshCourseData`** (`frontend/src/lib/courseCache.ts`). Thêm query mới phụ thuộc vào khóa học thì thêm key vào đó.
- **Author chỉ sửa nội dung có `OwnerId` là mình.** Kiểm tra trong service, không chỉ ẩn nút ở giao diện.
- **Bài có quiz chỉ ghi tiến độ khi đạt quiz**, chấm ở backend. Gọi `/complete` cho bài đó trả 409.
- **Mọi lần lưu quiz đều tăng `Quiz.Version`** (concurrency token), kể cả khi chỉ câu hỏi hay bài đọc thay đổi. Bỏ bước này thì hai tab cùng sửa sẽ ghi đè lên nhau.
- **Mọi lần lưu danh sách từ đều tăng `LessonWordSet.Version`** (concurrency token). Không chuyển nó sang `Lesson`: khi đó lưu hoặc xóa bài học bình thường sẽ lỗi nếu có người vừa lưu từ.
- **Nhập chương từ file phải khóa dòng khóa học trước khi đọc tên chương** (`IAppDbContext.LockCourseAsync`), và chỉ `SaveChanges` một lần. Bỏ khóa thì hai lần nhập cùng lúc đều không thấy nhau và tạo trùng chương. Test với EF InMemory không bắt được.
- **`PUT` quiz không có `passages` nghĩa là giao diện cũ, không phải "xóa hết".** Quiz đang có bài đọc hoặc giới hạn thì trả 409. Giao diện mới luôn gửi `passages`, trừ khi API cũ không trả trường này.
- **Khi lưu quiz, đọc bài đọc trước rồi mới đọc quiz.** Đọc ngược lại thì người khác lưu xen vào giữa, và lỗi hiện ra là 400 "bài đọc lạ" thay vì 409. Test với EF InMemory không bắt được.
- **Hết giờ thì trình duyệt tự nộp đúng một lần, và không nộp bài chưa trả lời câu nào.** Bản nháp ghi "đã nộp" (`sent`) **trước mọi lần gửi**, kể cả khi người học tự bấm nộp: tab khác thấy dấu thì không nộp thay, và F5 sau khi hết giờ chỉ hiện nút "Nộp lại", vì server có thể đã lưu mà mất phản hồi. Chỉ bỏ dấu khi **còn giờ**: gửi bị lỗi, hoặc bài được mở lại hay giành sang tab khác (`claim`). Quên bỏ thì bài không được tự nộp lúc hết giờ. Trước mỗi lần ghi hoặc nộp phải đọc lại nháp (`useQuizDraft`), vì tab khác có thể đang giữ bài. Trang bài học chỉ được đọc nháp (`QuizIntro`), không gọi `claim`: gọi là giành bài của tab đang làm.
- **Bài không giới hạn giờ không bao giờ tự nộp**, ở tab nào cũng vậy. Ngoại lệ duy nhất: hạn của bài về nhà cắt ngang (`QuizClosing`).
- **Mã lượt làm đổi khi bắt đầu lượt mới, không đổi khi nộp lại.** Sinh mã mới ở mỗi lần gửi là một lượt làm bị tính hai lần. Máy chủ chỉ tìm mã trong bài của **chính người gửi**: tìm rộng hơn là lộ bài của người khác.
- **409 khi nộp bài có ba nghĩa**, phân biệt bằng `code`: `QuizChanged` (tải lại đề), `AttemptsUsedUp`, `AssignmentClosed` (giữ câu trả lời, không mời nộp lại). Không có `code` là API cũ, tức là `QuizChanged`.
- **Mọi quy tắc hạn nộp xét theo một thời điểm: lúc nhận request**, đọc trước khi làm gì tốn thời gian. `QuizAttempt.CreatedAt` là đúng thời điểm đó, không phải lúc lưu. Trùng số lần làm thì thử lại, và mỗi vòng xét lại **cả** hạn lẫn số lần.
- **Giấu đáp án là việc của API.** Khi `answersOpenAt` khác `null` thì không trả `isCorrect`, câu trả lời hay đáp án, kể cả lúc nộp lại cùng mã.
- **Hạn hiện theo múi giờ của thiết bị, nhưng không so thẳng với đồng hồ của nó.** Đồng hồ máy người học có thể sai hàng giờ. API trả `serverNow`, là lúc nó xét quy tắc; mọi mốc của API (`dueAt`, `answersOpenAt`) phải qua `deviceTime()` trong `lib/assignments.ts` rồi mới so với `Date.now()`: nhãn "Còn x", hai lần tải lại quanh hạn, lúc mở đáp án. Riêng đồng hồ của bài đang làm tính từ `closesInSeconds`. Giờ hiện ra thì giữ nguyên `dueAt`, không cộng độ lệch.
- **Sửa bài về nhà mà không đụng ô hạn thì gửi lại đúng chuỗi `dueAt` cũ.** Ô nhập chỉ có tới phút: đổi qua lại là hạn lệch đi vài giây, và hạn đã qua sẽ bị từ chối.
- **Đếm quiz của khóa phải bỏ bài về nhà** (`Quiz.LessonId` khác `null`), trừ "Lần học gần nhất".
- **Lựa chọn gửi đi nguyên chuỗi có dấu `[u]`, `[b]`**, vì backend so chính xác. Không dùng `MarkedText` cho `WordText`, từ của bài và chữ để đọc thành tiếng.
- **Sửa danh sách từ không đổi quiz đã tạo.** Câu sinh ra là câu hỏi độc lập, `WordText` là chữ chép lại, không phải khóa ngoại. Muốn quiz theo từ mới thì sinh lại hoặc sửa tay.
- **Thư viện Excel (`read-excel-file`) âm thầm bỏ ô lỗi (`#N/A`) và mọi gạch chân.** Đọc file Excel qua `readXlsx` (`frontend/src/lib/xlsxFile.ts`), nơi lấy lại hai thứ đó từ XML; gọi thẳng thư viện thì mất đáp án mà không ai biết.
- **Không trả đáp án trước khi nộp.** `GET /api/lessons/{id}/quiz` không có `answers`, `explanation` và `wordText` (từ được kiểm tra thường chính là đáp án). `audioText` buộc phải có vì trình duyệt tự đọc. **Ngoại lệ duy nhất là `/api/mistakes`**: nó trả đáp án vì câu nào ở đó người học cũng đã nộp và được xem đáp án rồi. Đổi lại, phiên làm lại không được đưa đáp án, giải thích, `wordText` hay câu trả lời cũ vào trang (kể cả thuộc tính ẩn) trước khi kiểm tra: `toAsk` trong `MistakePracticePage`.
- **Mọi truy vấn của Sổ câu sai phải đi từ `MistakeService.VisibleQuizzesAsync`** (khóa đã xuất bản, đang ghi danh, không phải khóa của mình, bài về nhà vẫn được giao). Không có ngoại lệ cho Author hay Admin.
- **Bài về nhà đang giấu đáp án thì bỏ hẳn khỏi sổ, kể cả câu đúng.** Một câu vừa vào sổ hay vừa rời sổ cũng đủ cho người học biết mình đúng hay sai. Tới lúc mở đáp án thì các câu tự vào.
- **Câu lưu là sai mà đúng theo đáp án hiện tại thì tính là một lần đúng, tại thời điểm trả lời.** Người dạy sửa đáp án sai thì câu có thể rời sổ mà người học không làm gì. Chiều ngược lại không xét: đã đúng thì vẫn là đúng.
- **Sửa đề bài (`Prompt`) thì câu trả lời cũ không còn tính cho câu đó** trong sổ, vì mọi truy vấn so đề bài đã chụp lại với đề hiện tại.
- **Lượt làm lại gửi `revision` của câu**: 32 ký tự đầu SHA-256 của loại câu, đề, lựa chọn, đáp án, chữ để đọc, tiêu đề và nội dung bài đọc. Khác bản hiện tại thì 409 `QuizChanged` và không lưu, **kể cả khi gửi lại lượt đã lưu**: trang còn hiện đề cũ, trả đáp án của đề mới là sai. `Id` của người khác hoặc của câu khác thì xét trước và là 400. Thêm trường nào đổi điều được hỏi hoặc đáp án thì thêm vào `RevisionOf`. **Ghép đề cũng dùng `RevisionOf`** để biết hai câu có trùng không, nên đổi nó là đổi cả hai nơi.
- **Tờ đề in ra không được chứa đáp án, `audioText` hay `wordText`, kể cả dạng ẩn**: chữ ẩn vẫn tìm và chép được trong PDF, và ai mở công cụ lập trình cũng thấy. `QuizPaper` chỉ dựng phần đáp án khi người dạy chọn in; đừng đổi sang ẩn bằng CSS.
- **Ba loại câu so khớp khác nhau** (`QuizGrading`): `NumberAnswer` so theo giá trị, không có sai số (`0,33` không bằng `1/3`), nhiều số cách nhau bằng `;` thì không kể thứ tự; `SingleChoice` so chính xác, phân biệt hoa thường; `TypedAnswer` bỏ qua hoa thường, khoảng trắng thừa, kiểu dấu nháy (`‘` `’` `＇` như `'`), dấu `. ! ? 。 ！ ？` ở cuối và ký tự ẩn khi copy từ web (U+200B, U+2060, U+FEFF; **giữ** U+200C, U+200D vì có ngôn ngữ cần), nhưng **vẫn tính dấu thanh** (`ni hao` khác `nǐ hǎo`).
- **Hai bộ đọc số phải giống nhau:** `NumberAnswer.cs` (chấm, chặn đáp án) và `lib/numberAnswer.ts` (nhắc người học, báo lỗi trong trang soạn). Cả hai chạy `backend/tests/Application.Tests/Quizzes/number-cases.json`; đổi quy tắc thì thêm ca vào file đó trước. `1.234` có hai nghĩa (1234 và 1,234): người học viết vậy thì khớp nghĩa nào cũng đúng, còn đáp án của người soạn thì bị từ chối. Không dùng `double`: so bằng phân số chính xác.
- **Thống kê câu số gom theo giá trị** (`QuizGrading.GroupKey`): `0,3` và `3/10` là một nhóm. Câu trả lời nhiều nghĩa gom theo cả tập nghĩa, không nhập vào nhóm `1234` hay `1,234`.
- **`$` trong quiz không phải lúc nào cũng là công thức**, vì có đề nói về tiền. Chỉ là công thức khi trước `$` mở và sau `$` đóng không phải chữ số, sát bên trong hai dấu không có khoảng trắng, và cả hai ở cùng một dòng. `$$...$$` phải đứng riêng dòng. Vì vậy `2$x$` không phải công thức; trang soạn nhắc đưa chữ số vào trong: `$2x$`. Bài giảng Markdown dùng `remark-math`, quy tắc **khác**.
- **Mọi chỗ gọi KaTeX trong quiz đi qua `formulaHtml`.** `throwOnError: false` không đủ: công thức lồng hàng nghìn dấu ngoặc vẫn ném `RangeError`, làm trắng cả trang nếu không có `try/catch`.
- **Quiz chỉ hiện hình của chính web** (`/images/<tên>`), không nhận địa chỉ của trang khác: người học mở quiz là gửi IP cho trang đó. Tên hình chỉ khai báo ở `lib/pictureFile.ts`, dùng chung cho Function và giao diện.
- **Tìm hình trước, tìm công thức sau.** Mô tả hình có thể có `$`; tìm công thức trước thì mã hình bị cắt đôi.
- **Function `/images` chỉ trả 401 khi chính API trả 401.** API ngủ, lỗi, trả HTML hay chưa có đường dẫn thì là 503: 401 làm người dạy bị đăng xuất. Ngoài một phản hồi 200 đọc được thì không cho ai qua.
- **Muốn biết chữ còn hình nào thì dùng `findPicturePaths`, không dùng `findPictures`.** `findPictures` chỉ thấy mã viết kiểu thường; Markdown còn nhiều kiểu khác vẫn hiện hình.
- **Không xóa hình khi xóa bài hay sửa chữ.** Cùng một hình có thể đang ở bài khác, bài về nhà, lần làm cũ, hay nháp chưa lưu trên máy người dạy. Chỉ dọn ở trang Hình ảnh của Admin: không còn dùng **và** tải lên quá 60 ngày.
- **Thêm cột chữ hiện được hình thì thêm vào `ImageService.GetUsedAsync`.** Thiếu cột nào thì hình trong cột đó bị coi là thừa và bị xóa.
- **Dùng lại một hình thì vẫn phải `POST`**, kể cả khi biết hình đã có trong kho: ngày tải được ghi lại, nhờ vậy hình không bị dọn trước khi bài được lưu.
- **Không thử đọc KV trước khi ghi.** KV nhớ cả lần "không có" khoảng một phút. Trong tab vừa chèn thì hình hiện từ máy (`setLocalPicture`).
- **Xét hình đã có trên web chưa thì chỉ tin 404.** `/images/...` không vào Function (bản cũ, hết lượt) thì Pages trả `index.html` với mã 200.
- **Không tạo `wrangler.toml` hay `wrangler.jsonc`.** Có file đó thì Pages lấy cấu hình trong file thay cho cấu hình đặt trên trang của Cloudflare.
- **`languageCode` là `""` khác với `null`.** `""` là "không gắn ngôn ngữ"; `null` hoặc thiếu là chưa chọn, API trả 400. API trả ra thì luôn là `null`.
- **Khóa đã có từ vựng thì không bỏ ngôn ngữ được** (409): thẻ ôn lấy ngôn ngữ và giọng đọc từ khóa. `ReviewService.VisibleCards` vẫn ẩn thẻ của khóa không có ngôn ngữ, nhưng điều kiện đó chỉ áp dụng cho thẻ có `LessonWord`: thẻ của kho HSK phải còn.
- **Mọi số liệu quiz của một lớp phải bắt đầu từ `CourseProgressService.ClassAttempts`** (đúng khóa, đã ghi danh, không phải chủ khóa). Truy vấn thẳng `QuizAttempts` sẽ lẫn lần làm thử của Author/Admin.
- **Chọn hay sắp "lần làm gần nhất" trong DB**, theo `created_at DESC, id DESC`, không sắp lại ở C# hay frontend.
- **Không gọi đáp án của câu hỏi hiện tại là "đáp án đúng" của một lần làm cũ** khi chưa xét `QuestionState`: lần làm chỉ chụp lại đề bài và từ, không chụp đáp án.
- **`UseFrontendCors` đứng trước exception handler, status code pages và rate limiter.** Đặt sau thì response lỗi có thể thiếu header CORS, trình duyệt chỉ báo lỗi mạng, và preflight bị tính vào rate limit. Test dùng `TestApi`, là bản chép thứ tự của `Program.cs`: đổi một nơi thì sửa cả hai.
- **`UseRateLimiter` đứng sau `UseAuthentication`, trước `UseAuthorization`.** Đứng trước thì không biết tài khoản nào đang nhập mã mời. `UseAuthentication` không từ chối request nào, nên đăng nhập và đăng ký vẫn được đếm đủ theo IP.
- **`/health` không được đụng DB.** Render gọi liên tục, Neon sẽ không ngủ và hết giờ compute miễn phí. Tương tự, không thêm việc chạy nền truy vấn DB đều đặn.
- **Chỉ 401 mới đăng xuất.** Lỗi mạng, timeout, 429 và 5xx phải giữ token: API trên Render ngủ sau 15 phút là chuyện bình thường.
- **Chỗ nào đổi mật khẩu cũng phải tăng `User.SessionVersion`** (`AuthService.SetPassword`), kể cả sửa bằng tay trong DB. Nó vừa đăng xuất các phiên cũ, vừa là concurrency token: không tăng thì lần băm lại lúc đăng nhập có thể ghi đè mật khẩu mới bằng mật khẩu cũ. Đổi vai trò và băm lại thì **không** tăng.
- **Sai mật khẩu hiện tại là 400, không phải 401**, vì 401 là đăng xuất.
- **Xóa tài khoản thì khóa học chuyển sang Admin đang bấm, không xóa theo.** `courses.owner_id` là `Restrict`. Tìm khóa theo chủ, không theo vai trò: người đã bị thu quyền Tác giả vẫn còn khóa.
- **401 về muộn không được xóa phiên mới.** Request có thể chờ tới 120 giây, nên `requestJson` so token đã gửi với token đang lưu. Token đang lưu là của **cùng người** thì gửi lại một lần (401 nghĩa là chưa làm gì).
- **Timeout khi ghi không có nghĩa là chưa lưu.** Không tự gửi lại, và không tải lại `version` của từ hay quiz đang soạn: có `version` mới thì lần lưu sau ghi đè thay vì nhận 409.
- **Xem và soạn không dùng chung query key.** Trình soạn từ và quiz tải một lần rồi giữ `version` đó (`manage-lesson-words`, `manage-quiz`). Màn chỉ xem mà dùng chung key thì lần tải lại nền đưa `version` mới vào bản đang soạn, lưu là ghi đè người khác thay vì nhận 409. Màn xem quiz dùng `manage-quiz-view`.
- **Nháp quiz trên máy luôn gửi `version` mà nó bắt đầu từ đó**, không bao giờ thay bằng `version` mới của máy chủ. Thay là lưu đè lên người khác thay vì nhận 409.
- **Ô số trong nháp không được là `NaN`** (gõ dở "1e"): JSON ghi thành `null` và cả nháp không đọc lại được. `QuizSettings` đổi thành 0, phần kiểm tra khi Lưu sẽ báo.
- **Nháp của người dạy ghi theo người mở màn soạn, không theo `user` hiện tại.** Lần ghi cuối xảy ra lúc màn bị gỡ, khi đó `user` có thể đã trống hoặc là người khác. Dọn nháp chỉ đụng khóa bắt đầu bằng `llm_author_draft_`.
- **Hai tab dùng chung một token.** Token đổi ở tab kia thì tab này phải kiểm tra lại (`refreshMe`). `sub` đọc từ JWT chỉ để gỡ trang của người cũ sớm, không dùng để phân quyền.
- **Tải lại nền bị lỗi thì `data` vẫn còn.** Lấy dữ liệu để hiện qua `shownData(query)`, đừng xét `isError` trước; hàm này bỏ dữ liệu cũ khi gặp 403 và 404.
- **`getManageQuiz` trả `null` cả khi bài học không còn**, vì API đều trả 404. Trước khi cho tạo quiz phải hỏi lại khóa (`QuizLoader`), không tin khóa trong cache.
- **Offline:** mutation đặt `networkMode: 'always'` để báo lỗi ngay thay vì treo. Query giữ mặc định nên bị tạm dừng: lúc đó `isLoading` là false, phải dùng `isPending`.
- **Gemini API (nếu có) chỉ gọi từ backend.** Key không bao giờ ra frontend.
