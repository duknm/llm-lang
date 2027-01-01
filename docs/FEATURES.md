# Tính năng

**Chỉ cần đọc mục của tính năng sắp sửa**, không cần đọc cả file. Mỗi mục ghi cách hoạt động, quy tắc, trường hợp đặc biệt và nợ riêng.

Quy tắc bất biến (vi phạm là hỏng dữ liệu hoặc lộ thông tin) nằm ở [CONTEXT.md](../CONTEXT.md), phần "Bẫy và quy tắc bất biến". Quyết định D1, D2... nằm ở [HANDOFF.md](HANDOFF.md) mục 7. Nợ chung của dự án: HANDOFF mục 9.

1. [Khóa học, bài học và tiến độ](#1-khóa-học-bài-học-và-tiến-độ)
2. [Khóa Riêng tư và mã mời](#2-khóa-riêng-tư-và-mã-mời)
3. [Quiz: soạn, chấm, nộp](#3-quiz-soạn-chấm-nộp)
4. [Bài đọc, hai dấu và công thức trong quiz](#4-bài-đọc-hai-dấu-và-công-thức-trong-quiz)
5. [Trang làm quiz](#5-trang-làm-quiz)
6. [Thi tính giờ](#6-thi-tính-giờ)
7. [Từ của bài](#7-từ-của-bài)
8. [Tự sinh quiz từ danh sách từ](#8-tự-sinh-quiz-từ-danh-sách-từ)
9. [Nhập chương từ file](#9-nhập-chương-từ-file)
10. [Kho từ HSK và nghĩa tiếng Việt](#10-kho-từ-hsk-và-nghĩa-tiếng-việt)
11. [Ôn tập (FSRS)](#11-ôn-tập-fsrs)
12. [Nút nghe](#12-nút-nghe)
13. [Chọn dạng chữ](#13-chọn-dạng-chữ)
14. [Trang gia sư](#14-trang-gia-sư)
15. [Khu Quản lý](#15-khu-quản-lý)
16. [Giao diện chung](#16-giao-diện-chung)
17. [Đăng nhập và phiên](#17-đăng-nhập-và-phiên)
18. [Mất kết nối và máy chủ ngủ](#18-mất-kết-nối-và-máy-chủ-ngủ)
19. [Khởi động API và database](#19-khởi-động-api-và-database)
20. [Tài khoản và mật khẩu](#20-tài-khoản-và-mật-khẩu)
21. [Bài về nhà có hạn nộp](#21-bài-về-nhà-có-hạn-nộp)
22. [Hình ảnh](#22-hình-ảnh)
23. [Sổ câu sai](#23-sổ-câu-sai)
24. [Ghép đề](#24-ghép-đề)
25. [In đề](#25-in-đề)

## 1. Khóa học, bài học và tiến độ

- Khóa học → chương → bài học Markdown (có thể kèm video). Khóa có ngôn ngữ (hoặc không gắn ngôn ngữ), nhãn môn hoặc kỳ thi, và tùy chọn khóa tuần tự (học xong bài trước mới mở bài sau).
- **Khóa không gắn ngôn ngữ** (Toán, môn khác): người soạn chọn rõ "Không gắn ngôn ngữ" trong form, gửi `languageCode: ""`. Khóa cũ chưa có ngôn ngữ mở form ra ở lựa chọn này. Khóa đã có từ vựng thì không bỏ ngôn ngữ được (409).
  - Tab "Từ vựng", nút sinh quiz từ danh sách từ, ô "Chữ để đọc thành tiếng" và "Từ được kiểm tra" ẩn đi. Phần nào đã có dữ liệu thì vẫn hiện.
- Bài có quiz: xong khi đạt quiz. Bài không có quiz: người học tự đánh dấu. `POST /api/lessons/{id}/complete` trả 409 khi bài có quiz chưa đạt.
- Bài học chỉ chuyển được giữa các chương trong cùng khóa (khác khóa: 400). Giao diện quản lý không có chỗ đổi chương của bài.
- Xóa khóa, chương, bài học tự lưu lại một lần khi deadlock với nơi đang lưu từ của bài.
- **Trang một khóa** (`CourseDetailPage`): đầu trang có tên, tiến độ và một nút chính (Học tiếp / Đăng ký / Đăng nhập). Bên dưới, chương bên trái (`ChapterList`), bài của chương đang chọn bên phải. Chương nằm trong địa chỉ (`?chapter=<id>`), không có thì mở chương đang học. Trên điện thoại: danh sách chương trước, bấm mới sang bài. Phần giới thiệu gập lại khi đã vào khóa, mở sẵn khi chưa.
- **Mục lục** của trang bài học (`CourseOutline`): cột trái từ `lg`, tấm trượt "Mục lục" dưới `lg`. Chương gập được, chỉ mở sẵn chương đang học. Một dòng bài (`LessonRow`) dùng chung với trang khóa: bài khóa ghi rõ lý do.
- Bài học có đúng một cụm nút chuyển bài: dính đáy màn hình dưới `lg`, nằm cuối bài từ `lg`. Bài chưa xong thì nút chính là "Làm quiz" hoặc "Đã học, bài sau".

**Nợ**
- Tải lại trang (F5) giữa bài học thì về đầu trang.

## 2. Khóa Riêng tư và mã mời

- Quyết định D24. Form khóa học chọn Công khai hoặc Riêng tư. Khóa Riêng tư có khung mã mời ở tab Cài đặt của khóa (chép mã, chép link, đổi mã) và nút "Xóa khỏi lớp" ở tab Học viên.
- Người học vào bằng `/join`; link mời để mã sau dấu `#` nên mã không tới server và không vào log.
- API: `POST /api/courses/join`; `GET / POST /api/manage/courses/{id}/invite-code` (xem / đổi, khóa Công khai trả 409); `DELETE /api/manage/courses/{id}/learners/{userId}`. `visibility` có trong mọi API trả khóa học, mã thì **không**.
- Mã sai, mã cũ, khóa Nháp, khóa đã về Công khai: cùng một câu 404. Giới hạn 10 lần / 10 phút theo tài khoản, đếm cả lần đúng.
- `PUT` khóa học không có `visibility` thì giữ nguyên. Khi sửa, giao diện chỉ gửi trường này nếu người dùng đổi nó hoặc lần lưu trước mất phản hồi, và luôn hỏi trước khi gửi Công khai. Khi tạo thì luôn gửi. Lưu xong giao diện so lại với phản hồi.
- Đăng xuất ở `/join` vẫn giữ mã của link cho người đăng nhập kế tiếp trên cùng tab. Cố ý, để đổi tài khoản rồi vào khóa.
- **Giao diện mới gặp API cũ** thì ẩn lựa chọn, nhãn và khung mã; `/join` báo máy chủ đang cập nhật. Ngoại lệ: chưa có khóa nào (hoặc danh sách chưa tải xong) thì chưa biết API cũ hay mới, nên form tạo khóa vẫn hiện lựa chọn; chọn Riêng tư mà API cũ bỏ qua thì lưu xong báo lỗi đỏ, khóa vẫn ở Nháp. Giao diện cũ gặp API mới vẫn chạy, sửa khóa Riêng tư vẫn là Riêng tư.
- **Lùi API về bản trước 8C là lộ khóa Riêng tư**: làm theo [DEPLOY.md](DEPLOY.md) mục 9 trước khi lùi.

**Nợ**
- Ai có mã cũng chuyển tiếp được cho người khác. Muốn chặn thì đổi mã; người đã vào phải xóa từng người ở tab Học viên.
- Mã gõ tay ở `/join` bị mất nếu bấm Đăng nhập / Đăng ký trên thanh đầu trang: thanh đó chỉ biết mã trong link. Hai nút trong khung nhập mã thì giữ.
- Đặt slug trùng khóa Riêng tư (hoặc khóa Nháp) của người khác thì nhận 409, nên Author đoán được slug đó đã có người dùng. Chấp nhận: slug phải là duy nhất, và lỗi không lộ tên khóa.

## 3. Quiz: soạn, chấm, nộp

- Mỗi bài tối đa một quiz, tối đa 100 câu. Dạng câu: chọn một đáp án, gõ đáp án, trả lời bằng số; đều có thể kèm nút nghe (trình duyệt đọc `AudioText`). Author soạn ở khu Quản lý: mở bài, tab "Quiz" cho xem câu hỏi kèm đáp án, nút "Sửa quiz" mở trang soạn ([mục 15](#15-khu-quản-lý)).
- API người học: `GET /api/lessons/{id}/quiz` (không có đáp án), `POST /api/lessons/{id}/quiz/attempts`. API quản lý: `GET / PUT / DELETE /api/manage/lessons/{id}/quiz`.
- Đạt khi `số câu đúng * 100 >= PassPercent * tổng số câu`. Phần trăm hiển thị làm tròn xuống.
- **Câu trả lời bằng số** (`NumberAnswer`): so theo giá trị nên `0,5`, `0.5`, `1/2`, `2/4` như nhau. Nhận số âm, phân số, hỗn số (`1 1/2`), dấu nhóm nghìn, và nhiều số cách nhau bằng `;` (tối đa 6, không kể thứ tự). Không nhận đơn vị, `%`, căn, π; không có sai số.
  - Người học được nhắc khi rời ô mà chữ không đọc được thành số, nhưng vẫn nộp được. Người soạn thì không lưu được đáp án không đọc được hoặc có hai nghĩa (`1.234`).
  - Đổi qua lại giữa "Gõ đáp án" và "Trả lời bằng số" giữ nguyên đáp án đã nhập. Mỗi dòng là một đáp án đúng riêng, nên câu số có từ hai dòng thì trang soạn nhắc (vẫn lưu được).
  - Đang có chữ không đọc được thành số mà bấm Enter hoặc "Sau" thì ở lại câu đó một lần để thấy lời nhắc; bấm lần nữa thì đi tiếp. Không chặn "Trước", bảng câu hỏi hay nộp bài.
- Cách so đáp án của ba loại câu: `CONTEXT.md`. Từ 9A, câu gõ bỏ qua dấu câu ở cuối: điểm của lần làm cũ không đổi, nhưng lần từng bị tính sai chỉ vì dấu chấm sẽ hiện như câu đã bị sửa ở trang gia sư.
- Nộp bài khi Author đã đổi quiz (khác tập câu, hoặc lựa chọn đã bị sửa) thì trả 409 (`code: QuizChanged`), người học tải lại đề. Câu bỏ trống vẫn phải gửi với đáp án rỗng.
- **Nộp lại không ra hai lần làm:** mỗi lượt làm có một mã (`clientId`, trình duyệt sinh lúc bắt đầu, nằm trong bản nháp). Máy chủ gặp mã đã có của **chính người đó** thì trả lại kết quả lần đầu, kèm `isRepeat`. Giao diện cũ không gửi mã thì vẫn nộp được như trước.
- Trình soạn gửi lại `version` đã tải (`null` khi tạo mới). Quiz đã được sửa, tạo hoặc xóa ở nơi khác thì `PUT` trả 409, bản đang soạn vẫn còn trên màn hình. Hai thao tác lưu/xóa khóa chéo nhau (deadlock) thì backend tự lưu lại một lần rồi mới trả 409. Bài học bị xóa đúng lúc đang lưu hoặc xóa quiz thì trả 404 (`SaveLessonPartAsync`).
- `QuizQuestion.WordText` là từ mà câu hỏi kiểm tra; `QuizAttemptAnswer.WordText` là bản chụp lúc nộp, để trang gia sư biết người học sai từ nào.
- **Nhập từ Word, Excel** (10W): nút "Nhập từ Word, Excel" ở mục "Thông tin chung" của trang soạn quiz, file `.docx` hoặc `.xlsx` tối đa 10 MB. Cách trình bày file: [CONTENT-FORMAT.md](CONTENT-FORMAT.md#soạn-quiz-bằng-word-hoặc-excel).
  - Đọc ngay trong trình duyệt, không gửi file lên server. Phần đọc (`lib/examFile.ts`) chỉ tải khi chọn file. Các tầng: `docxFile.ts` (Word → đoạn), `examText.ts` (đoạn → câu), `xlsxFile.ts` + `examSheet.ts` (Excel → câu); kết quả chung là `ImportedExam`.
  - **Không đoán đáp án:** hai nguồn trái nhau, nhiều lựa chọn được đánh dấu, hoặc số câu bị lặp thì để trống và báo.
  - Câu và bài đọc **thêm vào cuối bản nháp**, không ghi đè câu đang có; bấm "Lưu quiz" mới ghi vào DB. Còn file chưa đưa vào bản nháp thì không cho lưu. File đang chờ không vào nháp trên máy: rời trang thì câu hỏi nói rõ là mất file.
  - Danh sách "Câu cần xem lại" đi theo câu khi sắp xếp hay xóa. Câu chọn một đáp án phải được đánh dấu đáp án mới lưu được, kể cả câu soạn tay.
- Xóa quiz thì xóa luôn các lần làm; tiến độ đã có thì giữ. Author và Admin cũng làm được quiz và lần làm được lưu, nhưng trang gia sư chỉ tính người đã ghi danh, trừ chủ khóa.

**Nợ**
- Mất phản hồi lúc nộp, sửa câu trả lời rồi nộp lại: máy chủ đã lưu lần đầu thì phần sửa sau đó không được tính. Trang kết quả ghi rõ điều này.
- Author xóa câu đúng lúc người học nộp bài có thể gây deadlock và trả 500. Người học nộp lại được.
- Quiz bị xóa rồi tạo lại đếm `version` lại từ 1. Tab còn mở bản cũ có thể trùng số: có câu cũ thì nhận 400, chỉ toàn câu mới thì lưu đè được.
- Bị 409 khi lưu quiz (hoặc lưu từ của bài) thì bản đang soạn còn trên màn hình, nhưng Author phải tự chép ra, mở lại rồi nhập lại; chưa có gộp. Nháp quiz cũ hơn máy chủ thì chỉ mở ra xem, không lưu được.
- **Nhập từ Word, Excel, các hạn chế đã biết:**
  - Chưa thử với đề thật của người dạy, chỉ với file tự tạo.
  - Danh sách đánh số 1, 2 bên trong bài đọc, hoặc trong câu của đề đánh số trần (`1.` thay vì `Câu 1.`) có thể bị đọc thành câu hỏi (có báo ở các câu đó).
  - Nhiều phần cùng đếm từ câu 1 mà bảng đáp án không ghi tên phần thì không ghép đáp án (có báo).
  - Bảng đáp án có cột lạ (`Vì sao`), ba cột mà không có tên cột, ô gộp dọc, hoặc đọc theo hàng hay theo cột đều được: không đọc, hiện ở "Phần không dùng". Cột `Điểm` thì đọc được.
  - Nhiều đề trong một file: chỉ đọc đề đầu, không lấy đáp án phía sau (có báo).
  - Có chú thích cuối trang thì chỉ báo ở câu đó, không đọc nội dung. Đầu trang, chân trang không đọc và không báo.
  - Ảnh và công thức của Word không đọc được (có báo ở câu đó). Công thức gõ sẵn dạng `$...$` thì giữ nguyên.
  - Câu không có lựa chọn luôn thành câu gõ đáp án, kể cả khi đáp án là số: phải tự đổi loại câu thành "Trả lời bằng số".
- Bảng từ nằm trong trang bài học, nên người học thoát quiz ra (bài tính giờ vẫn làm tiếp được) hoặc mở tab khác là thấy đáp án của câu sinh từ danh sách từ.

## 4. Bài đọc, hai dấu và công thức trong quiz

- Quiz có tối đa 20 **bài đọc** (`quiz_passages`), mỗi bài dùng cho một đoạn câu **liền nhau**. Không có cột thứ tự: bài đọc đứng ở câu đầu tiên của nó. Xóa bài đọc thì câu vẫn còn.
- Hai dấu `[u]...[/u]` và `[b]...[/b]` dùng trong bài đọc, câu hỏi, lựa chọn và giải thích (`MarkedText`). Trang soạn hiện bản xem trước ngay dưới ô có dấu; từ `xl` thì đã có khung xem trước bên phải nên không hiện.
- **Công thức** `$...$` (trong dòng) và `$$...$$` (đứng riêng dòng) dùng ở cùng những chỗ đó, vẽ bằng KaTeX. Quy tắc nhận ra công thức chặt để không nhầm với tiền: `CONTEXT.md`; `\$` luôn là dấu đô la. Đáp án của câu gõ và câu số hiện nguyên chữ.
  - Công thức viết sai thì người học thấy nguyên mã; trang soạn báo ngay dưới ô, không chặn lưu. Công thức quá rộng thì cuộn trong khung riêng, trang không cuộn ngang.
  - Lựa chọn có công thức vẫn được nộp và so bằng đúng chữ gốc.
  - **Hàng nút chèn** (`InsertBar`) có nút "Chèn hình" luôn hiện ([mục 22](#22-hình-ảnh)) và 15 mẫu công thức; chèn vào ô được dùng gần nhất, Ctrl+Z lùi lại được. Không bao giờ làm hỏng công thức đang có: công thức đang gõ dở thì tự đóng `$`, chỗ không chèn được thì giữ nguyên chữ và báo lý do. Các mẫu công thức chỉ hiện khi khóa không gắn ngôn ngữ, hoặc quiz có công thức hay câu số. Dính ở đầu phần soạn, trừ khi màn hình thấp hơn 420px.
- **Hình** viết `![mô tả](/images/...)` ở cùng những chỗ đó, kể cả lựa chọn: [mục 22](#22-hình-ảnh).
- API: đề và trình soạn trả thêm `timeLimitMinutes`, `passages`, `passageId` ở mỗi câu; tóm tắt quiz trong bài học có `timeLimitMinutes`. `PUT` gửi `passages` và `passageIndex` (vị trí trong danh sách). `PUT` **không có** `passages` là giao diện cũ: 409 nếu quiz đang có bài đọc hoặc giới hạn, còn lại lưu như trước.
- Lùi về bản trước 9A: [DEPLOY.md](DEPLOY.md) mục 9.

**Nợ**
- Trang gia sư hiểu hai dấu trong câu trả lời của câu đã đổi đề hoặc đã xóa, kể cả câu gõ, vì không còn biết loại câu.
- Ở danh sách câu bên trái của trang soạn và danh sách câu sai của lớp, công thức hiện nguyên mã `$...$`, vì đó là chữ rút gọn.
- Công thức dài hơn một dòng thì chiếm cả khối: chữ ngay trước và sau nó (kể cả dấu chấm) nằm ở dòng khác. Nên viết công thức dài bằng `$$...$$`.
- Trình đọc màn hình thường không đọc phần gạch chân, nên câu phát âm khó làm với người dùng nó.

## 5. Trang làm quiz

- Quiz làm ở trang riêng `/lessons/:id/quiz` (`QuizPage`), bài về nhà ở `/assignments/:id/quiz`. Hai trang dùng chung `QuizRunner` và `QuizAttempt`; khác nhau ở đâu thì nằm trong `QuizSource` (`lib/quizSource.ts`). Không có khung chung của web, mỗi lần một câu. Bài đọc và câu hỏi nằm cạnh nhau từ `lg`, trên dưới ở màn hình nhỏ hơn, mỗi bên tự cuộn; màn hình thấp (`short`, tối đa 500px) thì gộp thành một khung cuộn.
- Bảng câu hỏi (`QuestionGrid`) cho biết câu đã làm, bỏ trống, đánh dấu; nút nộp thật chỉ nằm trong đó. Kết quả (`AttemptReview`) là bộ lọc và lưới số câu gom theo bài đọc; bấm một số thì mở cửa sổ của câu đó, có Trước / Sau (hoặc phím ← →) đi theo bộ lọc. Câu không có bài đọc thì cửa sổ chỉ cao bằng nội dung; mép trên và bề ngang giữ nguyên trong cả danh sách nên nút Trước / Sau đứng yên. Phần lưới và cửa sổ là `AttemptQuestions`, dùng chung với trang bài làm của người dạy, chỉ nhận props; `options`, `passage`, `explanation` là tùy chọn. Khung bài đọc cạnh câu hỏi là `QuizPanes`, phần cuộn và đặt focus khi sang câu là `useShowQuestion` (màn hình thấp: bài đọc mới thì ở đầu bài đọc, cùng bài đọc thì cuộn tới câu); cả hai dùng chung với phiên làm lại của [Sổ câu sai](#23-sổ-câu-sai). Câu bỏ trống ghi "(bỏ trống)" phía trên các lựa chọn.
- Cuối bài học chỉ có khung giới thiệu quiz (`QuizIntro`). Khung này **chỉ đọc** bản nháp, không giữ bài. Bài hết giờ thì tự chuyển sang trang quiz để nộp, một lần mỗi lượt làm trong mỗi tab; nháp của tab khác thì đợi 5 giây trước.
- **Bài không giới hạn giờ cũng có bản nháp**, ghi từ câu trả lời đầu tiên: F5, đóng tab, thoát ra đều làm tiếp được. Khung cuối bài học ghi "Đang làm dở, đã trả lời x/y câu", có nút "Làm tiếp" và "Làm lại từ đầu" (hỏi trước). Loại này **không bao giờ tự nộp** (trừ khi hạn của bài về nhà cắt ngang). Nộp xong thì "Làm lại" luôn là đề trống. Nháp quá 30 ngày không đụng tới thì tự dọn.
- Rời quiz bằng Back hoặc "Thoát" thì hỏi trước, nếu câu trả lời sẽ mất (trình duyệt không ghi được nháp) hoặc đồng hồ còn chạy. Web tự chuyển trang (401, đăng xuất, sang bài sau) thì không hỏi. Rời lúc đang gửi thì khung quiz báo "Đang nộp bài..." rồi hiện điểm; nộp lỗi thì báo lỗi cho tới khi mở lại quiz.

**Nợ**
- Chưa thử trên điện thoại thật: bàn phím ảo có che ô trả lời không, vùng an toàn của iPhone.

## 6. Thi tính giờ

- `Quiz.TimeLimitMinutes` từ 1 đến 300, để trống là không giới hạn. **Đồng hồ do trình duyệt giữ**: backend không kiểm tra giờ và không từ chối bài nộp trễ.
- Người học bấm "Bắt đầu làm bài", mốc kết thúc tính từ lúc câu hỏi tải xong. Bài đang làm lưu trong `localStorage` theo người dùng và bài học (`lib/quizDraft.ts`), nên F5 hay đóng tab vẫn làm tiếp với mốc cũ.
- Hết giờ thì khóa câu trả lời và tự nộp đúng một lần; lỗi thì giữ câu trả lời, có nút "Nộp lại". **Chưa trả lời câu nào thì không nộp**: xóa bản nháp, báo, cho làm lại. Đề vừa bị sửa (409) thì có nút "Tải lại đề và nộp".
- Hai tab cùng một đề: tab mở sau giữ bài, tab trước khóa lại và có nút "Làm tiếp ở đây". Bài không giới hạn giờ thì tab nào trả lời trước giữ bài.
- Khi nào đánh dấu và bỏ dấu "đã nộp" (`sent`): `CONTEXT.md`. Đọc trước khi sửa phần này.

**Nợ**
- Không chống gian lận: chỉnh đồng hồ máy, xóa `localStorage` hoặc gọi thẳng API là có thêm giờ.
- Tab nền bị trình duyệt làm chậm hoặc cho ngủ thì đồng hồ chạy trễ (tự nộp trễ tới khoảng một phút, hoặc tới khi quay lại). Đang mở bài học đó ở tab khác thì tab ấy nộp thay sau 5 giây. Vẫn chỉ nộp một lần.
- Mở lại **bài học** sau khi đóng tab hoặc F5 thì bài đã hết giờ phải đợi 5 giây mới tự nộp: trang không phân biệt được tab đã đóng với tab đang mở.
- Bản nháp không mất khi đăng xuất, để làm tiếp được. Giao diện không hiện nháp của người khác, nhưng ai mở công cụ lập trình trên máy đó vẫn đọc được.
- `localStorage` đầy giữa bài thi thì các câu trả lời sau đó không vào bản nháp, nên F5 sẽ mất chúng và bài có thể tự nộp thêm một lần. Rất hiếm vì web chỉ lưu vài KB. Mã lượt làm nằm trong nháp, nên lần tự nộp thêm này vẫn mang mã cũ nếu nháp còn đọc được.

## 7. Từ của bài

- Author soạn ở khu Quản lý: mở bài, tab "Từ vựng", nút "Sửa từ vựng". Tối đa 200 từ, sửa trên bảng, nhập từ file CSV (UTF-8, tối đa 1 MB), file Excel (`.xlsx`, tối đa 5 MB, chọn được trang tính) hoặc dán từ Excel / Google Sheets.
- Nhập chỉ đổ vào bảng, bấm "Lưu từ vựng" mới ghi vào DB. Đọc ở frontend: `lib/wordCsv.ts` cho CSV, `lib/wordSheet.ts` cho Excel; cả hai kiểm tra từng dòng bằng `readWordRows`. Dấu phân cách và dòng tiêu đề được tự nhận, Author chỉnh lại được và xem trước ngay. Khung "Nhập nhanh" còn nội dung thì không cho lưu, để không mất từ chưa đưa vào bảng.
- API: `GET /api/lessons/{id}` trả `words` và `language`; `GET / PUT /api/manage/lessons/{id}/words` đọc và thay cả danh sách. `version` là 0 khi chưa lưu lần nào; danh sách đã đổi ở nơi khác thì `PUT` trả 409. Bài học bị xóa đúng lúc đang lưu thì 404.
- Lưu danh sách **giữ `LessonWord.Id`**: API trả và nhận `id` của từng từ. Dòng không có id (nhập CSV, tab cũ) được ghép với từ cũ, thứ tự ghép ở `CONTEXT.md`. Từ cũ không còn dòng nào nhận thì bị xóa cùng thẻ ôn; trình soạn hỏi trước khi lưu. Id lạ hoặc của bài khác: 400.
- Giao diện cũ gặp API mới vẫn lưu từ được, id được ghép lại. **Chiều ngược lại thì mất thẻ ôn**: xem [DEPLOY.md](DEPLOY.md) mục 9, phần 8B2.

**Nợ**
- Nhập lại CSV mà sửa chữ, hoặc sửa cả phiên âm lẫn nghĩa thì từ đó thành từ mới và thẻ ôn cũ mất. Từ **không có phiên âm** thì chỉ sửa nghĩa cũng vậy. Trình soạn hỏi trước. Sửa thẳng trên bảng thì giữ thẻ, **nhưng chỉ ở giao diện mới**: tab còn mở bản cũ không gửi id nên theo cùng quy tắc như CSV, và không hỏi trước.
- Phiên âm nên nhập cách từng âm tiết ("bù kè qi"): "bù kèqi" không tự tách được, nên câu gõ phiên âm sẽ không nhận cách viết đó.
- Chưa thử file do chính Excel lưu, và dán thật từ Excel / Google Sheets.

## 8. Tự sinh quiz từ danh sách từ

- Nút "Tạo câu hỏi từ danh sách từ" trong trình soạn quiz sinh 5 dạng câu ở frontend (`lib/quizGenerator.ts`) và thêm vào bản nháp.
- Từ nào có thể đúng thì không làm lựa chọn sai và không bị chấm sai. Từ thiếu phiên âm bị bỏ qua ở dạng nghe; nếu cả danh sách không có phiên âm thì vẫn sinh câu nghe, kèm cảnh báo không loại được từ đồng âm.
- Câu nghe loại cả dạng chữ khi chỉ một dòng của nó đồng âm với đáp án (行 có cách đọc háng nên không đi cùng 航). So phiên âm bỏ qua `/ [ ] ˈ ˌ` và dấu chấm; ô ghi nhiều cách đọc tách bằng `/` hoặc `;`.
- Câu gõ phiên âm nhận mọi cách ghép của từ 2 đến 4 âm tiết (dài hơn chỉ nhận dạng cách và dạng liền), tối đa 10 đáp án: vượt thì bớt các cách ghép một phần trước, vẫn vượt mới bỏ qua từ.

**Nợ**
- Chỉ so chữ của nghĩa: "đi" và "di chuyển" được coi là hai nghĩa khác nhau, nên Author vẫn cần đọc lại câu hỏi trước khi lưu.

## 9. Nhập chương từ file

- Nút "Nhập file" trên mục lục của khóa (khu Quản lý, tab Nội dung): chọn file JSON, xem tóm tắt, bấm nhập. Chương mới luôn nằm **cuối khóa**; chương đã có không bị đụng tới. Cách viết file: [CONTENT-FORMAT.md](CONTENT-FORMAT.md); file mẫu `frontend/public/chuong-mau.json` tải được ngay trong cửa sổ nhập.
- **Có hình thì nhập file `.zip`** (`lib/chapterPictures.ts`): một file `.json` ở ngoài cùng và thư mục `hinh`, trong bài viết `![mô tả](hinh/ten.png)`. File mẫu: `chuong-mau.zip`. Tối đa 20 MB, bung ra tối đa 50 MB hình, 200 hình.
  - Trình duyệt mở zip, chuẩn bị **mọi** hình, tải lên (3 hình một lúc), đổi thành đường dẫn thật rồi mới gửi chương. Một hình lỗi thì **không nhập gì**; bấm lại thì không tải lại hình đã xong. API nhập chương không đổi.
  - Báo lỗi đúng chỗ ("Chương 1, bài 2, câu 3"): thiếu hình, sai chữ hoa chữ thường, hình ở chỗ không nhận hình (từ vựng, đáp án gõ), file không phải hình. Hình thừa trong zip chỉ báo, không tải.
  - Đọc được zip tạo trên Mac (tên có dấu, `__MACOSX`) và zip dùng `\` trên Windows. Zip có mật khẩu hoặc quá lớn thì báo.
- API: `POST /api/manage/courses/{id}/chapters/import`, trả 201 `{ chapters, lessons, words, questions }`. **Lưu hết hoặc không lưu gì.** Mỗi lần tối đa 5 MB (quá thì 413), 20 chương, 100 bài mỗi chương, 200 bài.
- Khóa đã có chương trùng tên (bỏ qua hoa thường, khoảng trắng thừa) thì trả 409. Nhờ vậy nhập lại sau khi mất phản hồi, hoặc hai người nhập cùng một file, không tạo trùng. Trùng tên ngay trong file thì 400.
- Giao diện kiểm tra **cấu trúc** (`lib/chapterFile.ts`: trường lạ, thiếu, sai kiểu, số ngoài `Int32`, danh sách quá dài), vì API bỏ qua trường lạ và báo sai kiểu bằng tiếng Anh. Danh sách từ, câu hỏi, bài đọc vượt giới hạn thì cả giao diện lẫn validator chỉ báo một lỗi, không kiểm tra từng phần tử. Quy tắc nội dung còn lại chỉ nằm ở backend, dùng lại validator của ba trình soạn. Lỗi ghi rõ chỗ: "Chương 2, bài 1, câu 3: ...".
- Lưu dùng chung code với trình soạn: `QuizManageService.Apply`, `LessonWordManageService.Apply`.
- Giao diện mới gặp API cũ thì báo máy chủ đang cập nhật. Khóa đang xuất bản thì chỉ cảnh báo, không chặn.
- Đã đo (28/12/2026): 200 bài, 4.000 từ, 4.000 câu (2,3 MB) mất 0,8–1,4 giây, bộ nhớ API cao nhất 320 MB (từ 170 MB).

**Nợ**
- Chỉ thêm chương mới, không cập nhật chương đã có và không xuất ra file. Muốn nhập lại thì xóa chương cũ trước; việc đó xóa cả tiến độ, lần làm quiz và thẻ ôn của người học với chương ấy.
- Đổi tên chương rồi nhập lại cùng file thì tạo thêm một bản: chỉ nhận ra trùng qua tên chương. Người khác thêm tay một chương cùng tên đúng lúc đang nhập thì cũng có thể trùng, vì trình soạn cho phép tên trùng.

## 10. Kho từ HSK và nghĩa tiếng Việt

- Dữ liệu tham chiếu nạp mỗi lần khởi động, ở mọi môi trường: 2 ngôn ngữ (`zh`, `en`), bộ HSK 3.0 cấp 1 (294 từ, đều có nghĩa tiếng Việt). Cách thêm bộ từ và quy tắc ghi đè: [CONVENTIONS.md](CONVENTIONS.md) mục 3.9.1. Nguồn, giấy phép, cách chọn âm: `backend/src/Infrastructure/Persistence/ReferenceData/ATTRIBUTION.md`.
- Sửa nghĩa: sửa `scripts/hsk3-2026-1.vi.tsv`, chạy `node scripts/build-hsk-word-list.mjs` (cần mạng), rồi deploy; API ghi nghĩa mới vào DB lúc khởi động. Script dừng và liệt kê mọi lỗi khi thiếu, thừa, trùng dòng, sai pinyin, nghĩa rỗng, quá 80 ký tự, có khoảng trắng thừa ở đầu, cuối cột hoặc có ký tự điều khiển.
- API: `GET /api/languages`, `GET /api/word-lists`, `POST /api/word-lists/{id}/start`.

**Nợ**
- Nghĩa tiếng Việt do AI hỗ trợ soạn, chưa được người biết tiếng Trung đọc lại. Thấy sai thì sửa trong file `.tsv`.
- Nguồn có 294 mục, đề cương thường được nhắc với 300 từ. Chưa đối chiếu với văn bản chính thức.
- `addMeanings` tra nghĩa theo chữ. Thêm bộ từ có một chữ hai âm (vd 还 `hái` / `huán`) thì phải đổi sang tra theo chữ + pinyin.
- CI không chạy test của `scripts/`: sửa `.tsv` mà quên chạy script thì chỉ phát hiện khi chạy `node --test scripts/*.test.mjs` ở máy.

## 11. Ôn tập (FSRS)

- Trang `/review`: ôn theo bộ từ (HSK) hoặc theo từng khóa (mục "Từ trong khóa học"). Hiện nghĩa Việt, từ nào thiếu thì hiện nghĩa tiếng Anh từ CC-CEDICT. Mặt sau thẻ có ví dụ và nút nghe.
- Trang bài học có khung "Thêm vào Ôn tập" dưới bảng từ: số từ đã thêm, số từ mới còn thêm được hôm nay. Khóa chưa có ngôn ngữ thì chưa thêm được.
- API: `GET /api/review-cards/due` (lọc được theo bộ từ hoặc `courseId`), `GET /api/review-cards/courses`, `POST /api/review-cards/{id}/reviews`, `GET / POST /api/lessons/{id}/review-cards` (quyền như mở bài học). Thẻ có `courseId`, `courseTitle`; từ có `ttsLocale`, `example`.
- Thẻ của người khác luôn trả 404, kể cả với Admin; gửi lại một lần ôn đã lưu trả 409. Thẻ đang ẩn hoặc đã mất thì chấm trả 404, giao diện tự tải lại.
- Thẻ đang học (1, 10 phút) hiện khi tới giờ hoặc còn dưới 20 phút; thẻ ôn hiện bất cứ lúc nào trong ngày đến hạn.
- Mỗi lần vào phiên ôn đều chờ danh sách thẻ mới từ API, không dùng lại danh sách của lần trước. Mất mạng thì báo lỗi, có nút "Tải lại".
- Giao diện mới gặp API cũ thì các phần về từ của bài tự ẩn.
- Đã đo (24/12/2026): một người có 5.000 thẻ, bảng 100.000 thẻ, truy vấn đến hạn khoảng 5 ms, không cần thêm index.

**Nợ**
- Từ của bài trùng với từ HSK (hoặc từ của bài khác) là các thẻ riêng, người học có thể ôn cùng một chữ hai lần. Chưa gộp.
- FSRS-6 đếm số ngày theo ngày UTC (cách của `ts-fsrs`), tức đổi ngày lúc 7 giờ sáng giờ Việt Nam. Chỉ ảnh hưởng nhẹ tới độ dài khoảng ôn, không ảnh hưởng danh sách "hôm nay".
- Giới hạn 10 thẻ mới/ngày là hằng số trong `ReviewService`, chưa cho người học tự chỉnh; thêm từ hai bộ hoặc hai bài khác nhau đúng cùng lúc có thể vượt giới hạn.
- Giới hạn đó và kiểm tra trạng thái FSRS chỉ chặn lỗi, không chặn gian lận: người gọi API trực tiếp vẫn tự gửi được `dayStart` hay trạng thái thẻ lạ cho chính mình. Không ảnh hưởng người khác.

## 12. Nút nghe

- Dùng giọng của trình duyệt (`lib/speech.ts`), có ở quiz, bảng từ của bài và mặt sau thẻ ôn. Không tự phát; đổi thẻ, đổi câu hoặc rời trang thì dừng.
- Luôn đọc `Text`, dù đang hiện dạng chữ nào.
- **Chỉ nhận giọng khớp đúng `ttsLocale`** của ngôn ngữ (`zh-CN`, `en-US`): máy chỉ có `en-GB` sẽ báo không có giọng `en-US`. Khi đó, trong quiz người học bấm "Hiện chữ" để làm câu nghe; bảng từ và thẻ ôn thì ẩn nút nghe và báo máy không có giọng.

**Nợ**
- **Chưa ai nghe thử giọng tiếng Trung**: máy dev không có giọng `zh-CN`. Việc luôn đọc giản thể mới chỉ kiểm tra bằng test tự động.
- Giọng máy có thể đọc sai âm của chữ nhiều âm (还, 行): trình duyệt chỉ nhận chữ, không nhận phiên âm.

## 13. Chọn dạng chữ

- Quyết định D7. Trang Hồ sơ có khung "Dạng chữ" cho mỗi ngôn ngữ có hai dạng (hiện chỉ có tiếng Trung): Cả hai, Giản thể, Phồn thể. Chọn là lưu ngay, theo tài khoản nên máy khác cũng thấy. Áp dụng cho thẻ ôn và bảng từ của bài; từ chỉ có một dạng thì vẫn hiện dạng đó.
- Dạng thứ hai có `lang` và font riêng (`zh-Hant`, Noto Sans TC), không tải font từ mạng.
- Tên hai dạng, `lang` và font là dữ liệu trong `languages.json`. Ngôn ngữ nào có đủ hai tên thì mới có lựa chọn. Trình soạn từ dùng hai tên này làm nhãn cột và luôn hiện cả hai cột.
- API: `PUT /api/users/me/word-forms/{mã ngôn ngữ}` với `{ "form": "Both" | "Text" | "TextAlt" }`, trả về người dùng. `wordForms` có trong đăng ký, đăng nhập, `/api/auth/me` và hồ sơ; API Admin trả `null`, vì đây là lựa chọn riêng của từng người.
- Bấm nhanh nhiều lần thì gửi lần lượt, lần cuối thắng. Mất phản hồi thì giao diện hỏi lại `/api/auth/me` rồi hiện đúng lựa chọn server đang giữ; `/api/auth/me` cũng lỗi thì giữ lựa chọn đã biết và báo lỗi.
- Giao diện mới gặp API cũ thì khung tự ẩn, mọi nơi hiện cả hai dạng. Giao diện cũ gặp API mới cũng hiện cả hai dạng (suy từ code, chưa chạy thử cặp này).

**Nợ**
- Người chọn Phồn thể vẫn gặp chữ giản thể ở câu ví dụ, quiz và nội dung bài: các phần này chỉ lưu đúng chữ người soạn đã viết. Từ của bài mà Author bỏ trống ô Phồn thể cũng chỉ hiện dạng giản thể.
- Author nhập ngược hai cột chữ (phồn thể ở cột "Từ") thì người học thấy ngược theo. Từ đã nhập ngược phải tự sửa.
- Hai tab cùng mở: đổi dạng chữ ở tab này thì tab kia chỉ thấy sau khi tải lại trang.

## 14. Trang gia sư

- Chỉ đọc (trừ nút "Xóa khỏi lớp"), cho chủ khóa và Admin. Là tab "Học viên" của khóa trong khu Quản lý. Trang: `/manage/courses/{id}/learners` (bảng người học, tỉ lệ đúng theo chương, từ lớp hay sai; link cũ `/progress` tự chuyển sang, giữ nguyên query) và `/manage/courses/{id}/learners/{userId}` (bài đã làm, bản đồ bài học, mục còn yếu). Tab "Bài tập" bên cạnh cho xem theo từng bài: `/manage/courses/{id}/exercises` và `.../exercises/lessons/{lessonId}`.
- API, đều dưới `/api/manage/courses/{id}`: `/learners` (trả `{ total, learners }`), `/weak-words`, `/learners/{userId}`, `/learners/{userId}/attempts/{attemptId}`, `/quizzes` (mọi quiz của khóa và tỉ lệ đúng theo chương), `/quizzes/{lessonId}` (một quiz: ai đã làm, ai chưa, từng câu). Phần đọc nằm trong `CourseProgressService`. Author khác nhận 403, kể cả với khóa Nháp (giống các API `/api/manage` khác); người ngoài lớp, lần làm của khóa hay người khác nhận 404.
- Giới hạn: 500 người học, 50 mục của lớp, 100 mục của một người, 20 lần làm gần đây. `total` luôn là số thật. Lần gần nhất của mỗi bài luôn mở được, dù nằm ngoài 20 lần.
- Số truy vấn mỗi API cố định, không tăng theo số người hay số bài: 8 / 4 / 13 / 6 / 5 / 9 (chưa tính lần kiểm tra vai trò chung của mọi API). Thêm tính năng thì giữ như vậy.
- Mọi số ở mục này chỉ tính quiz trong chương. Ngoại lệ duy nhất: **"Lần học gần nhất" tính cả bài về nhà**, nếu không thì người tuần nào cũng nộp bài về nhà vẫn hiện "nghỉ hơn 7 ngày".
- Đáp án khi xem lại một lần làm lấy từ câu hỏi hiện tại: câu không đổi thì hiện "Đáp án đúng"; có lưu lại sau lần làm nhưng đề còn giống bản chụp, hoặc chấm lại bằng đáp án hiện tại ra kết quả khác lúc nộp, thì hiện "Đáp án hiện tại" kèm cảnh báo; đề khác bản chụp hoặc câu đã xóa thì API không trả đáp án.
- **Bảng người học:** tiến độ, lần học gần nhất, số mục còn yếu; dòng tóm tắt đếm người học trong 7 ngày qua, nghỉ hơn 7 ngày và chưa học. Tất cả tính từ dữ liệu đã tải; danh sách bị cắt ở 500 thì ghi rõ "trong phần đang hiện". Link mang theo `?sort=` để "Người trước / Người sau" đi đúng thứ tự của bảng. Từ `lg`, trang một người có danh sách lớp bên trái, có ô tìm.
- **Xem một lần làm** cũng ở trang của người đó: `?attempt=<id>` là đúng lần ấy; `?lesson=<id>` là lần gần nhất của bài (lấy `latestAttemptId` trong `lessons`, không lấy từ `recentAttempts` vì danh sách đó bị cắt ở 20). "Người sau" ở đây sang cùng bài của người kế tiếp; người đó chưa làm, hoặc bài không có quiz, thì ghi rõ và vẫn đi tiếp được.
- **Cửa sổ câu** giống của người học: bài đọc, các lựa chọn, giải thích, nút nghe. API lấy từ câu hỏi **hiện tại** (`options`, `explanation`, `audioText`, `passageId`), chỉ khi câu là `Unchanged` hoặc `Edited`; bài đọc nằm ở `passages`, mỗi bài một lần. Các trường này là tùy chọn ở frontend: API cũ chưa gửi thì trang hiện như trước.
  - Đúng / Sai luôn theo điểm lúc chấm. Câu `Edited` ghi "Đáp án hiện tại" và có cảnh báo; câu trả lời không còn trong các lựa chọn hiện nay thì ghi "Đã trả lời: ...".
  - Bài đọc có cờ riêng `isEdited` (lưu đúng lúc nộp hoặc sau đó, kể cả bài mới thêm), vì sửa bài đọc không làm câu hỏi thành `Edited`. Có cờ thì đầu bài đọc có dòng cảnh báo.
  - Câu đã đổi đề không có `passageId`, nên trong quiz có bài đọc thì lưới số câu xếp riêng vào nhóm "Câu đã sửa đề sau lần làm".

- **Tab Bài tập** tính trên **cả lớp** (người đã ghi danh, trừ chủ khóa) theo **lần làm gần nhất** của mỗi người, ở máy chủ; chỉ hai danh sách tên bị cắt ở 500. Phần trăm luôn làm tròn xuống. Điểm trung bình tính từ số câu đúng của từng người rồi làm tròn một lần, không lấy trung bình của các số đã làm tròn.
  - `ExerciseRow` là một dòng bài, chỉ nhận chữ và đường dẫn. Nhóm "Bài về nhà" nằm phía trên các chương, xem [mục 21](#21-bài-về-nhà-có-hạn-nộp). Bốn ô số và phần "Câu nào lớp hay sai" dùng chung (`ClassResults`).
  - Danh sách lọc bằng `?q=&state=homework|waiting|lessons|taken|untaken`; đang lọc thì có nút "Xóa bộ lọc", bấm lại tab Bài tập cũng về danh sách đủ. Trang một bài sắp học viên bằng `?sort=high|recent|name` (không có là điểm thấp trước).
  - **Thống kê từng câu** chỉ đếm câu trả lời cho đúng đề hiện tại: câu đổi đề thì đếm lại từ đầu. Đúng / sai lấy theo lúc nộp. Bỏ trống tính là sai. Câu tự gõ gom theo cách so của lúc chấm (`QuizGrading.NormalizeTyped`), hiện nhiều nhất 5 câu trả lời sai. Câu lưu lại sau khi có người làm thì có cảnh báo và ghi "Đáp án hiện tại".
  - Câu đang mở mà bị xóa ở nơi khác (dữ liệu tự tải lại): cửa sổ đóng hẳn, focus về tiêu đề "Câu nào lớp hay sai" (không còn phần đó thì về tên bài), có lời báo. Xử lý ở `ExerciseResultPage`, vì cả phần thống kê cũng có thể mất theo.
  - "Sai nhiều nhất" là câu có nhiều người sai nhất; bằng nhau thì câu có ít người trả lời hơn.
  - **Mở bài làm từ đây** dùng lại trang của người học: `?lesson=<id>&from=exercises&sort=`. Có `from=exercises` thì tab Bài tập sáng, nút quay lại về đúng bài, "Người trước / Người sau" đi theo danh sách người đã làm bài ấy. Đọc và viết địa chỉ này chỉ ở `lib/exercises.ts` (`takerLink`, `readTakerLink`). Bài về nhà có cặp riêng ở cùng file: `?attempt=<id>&from=homework&assignment=<id>`.
  - Cửa sổ một câu và cách gom câu theo bài đọc nằm ở `QuestionWindow.tsx`, dùng chung với xem bài làm.

**Nợ**
- Thống kê từng câu không báo khi **bài đọc** bị sửa sau lúc làm, chỉ báo khi câu hỏi bị sửa. Trang một lần làm thì có báo.
- Điểm của người làm trước khi đổi đề vẫn tính cả câu cũ, nên số ở ô "Điểm trung bình" không suy ra được từ lưới số câu.
- Câu không có `WordText` gom theo đề bài: nhiều câu nghe soạn tay cùng ghi "Nghe và chọn từ đúng" thành một mục. Cách tránh: Author điền ô từ được kiểm tra trong trình soạn quiz.
- Từ đồng tự khác âm bị gộp (行 xíng / háng), vì `WordText` chỉ lưu chữ.
- Từ còn yếu có thể ở lại mãi: người đã đạt quiz thường không làm lại, nên từ sai ở lần gần nhất vẫn tính là yếu, kể cả khi Author đã xóa câu đó.
- Đổi thứ tự câu, hoặc chuyển câu sang bài đọc khác, cũng bị coi là đã sửa (theo `QuizQuestion.UpdatedAt`): đáp án vẫn hiện, kèm cảnh báo. Thứ tự câu lúc làm bài cũng không được lưu.
- Vẫn có thể ghi nhầm "Đáp án đúng" khi Author sửa đáp án đúng lúc hệ thống đang chấm bài, mà câu trả lời đúng (hoặc sai) với cả đáp án cũ lẫn mới. Rất hiếm.
- Hai nợ trên chỉ hết khi chụp lại đáp án lúc nộp: cần migration, và chỉ có tác dụng với lần làm mới.

## 15. Khu Quản lý

- Cho Author (khóa của mình) và Admin (mọi khóa). Trang Tài khoản chỉ cho Admin ([mục 20](#20-tài-khoản-và-mật-khẩu)).

| Đường dẫn | Là gì |
| --- | --- |
| `/manage` | Chuyển sang `/manage/courses` (`replace`) |
| `/manage/courses` | Danh sách khóa: mỗi khóa một thẻ, bộ lọc, số liệu một dòng, nút tạo khóa |
| `/manage/courses/{id}` | Tab **Nội dung**: mục lục bên trái, chương hoặc bài đang chọn bên phải |
| `/manage/courses/{id}/learners`, `.../learners/{userId}` | Tab **Học viên**, xem [mục 14](#14-trang-gia-sư) |
| `/manage/courses/{id}/exercises`, `.../exercises/lessons/{lessonId}` | Tab **Bài tập**: kết quả của lớp theo từng bài, xem [mục 14](#14-trang-gia-sư) |
| `/manage/courses/{id}/exercises/new`, `.../exercises/homework/{id}`, `.../edit` | Giao bài, theo dõi, sửa bài về nhà, xem [mục 21](#21-bài-về-nhà-có-hạn-nộp) |
| `/manage/courses/{id}/lessons/{lessonId}/quiz`, `.../homework/{id}/quiz` | **Trang soạn quiz** của bài học, của bài về nhà; không có đầu trang của khóa. `?mix=1`: mở sẵn khung ghép đề ([mục 24](#24-ghép-đề)) |
| `/manage/courses/{id}/lessons/{lessonId}/print`, `.../homework/{id}/print` | **Trang in đề**, nằm ngoài khung chung của web ([mục 25](#25-in-đề)) |
| `/manage/courses/{id}/settings` | Tab **Cài đặt**: thông tin khóa, xuất bản, mã mời, xóa khóa |

- **Thẻ khóa** (`ManagedCourseCard`): Soạn bài, Học viên, xuất bản / về Nháp và menu ⋯ (sửa thông tin, đổi chế độ, mã mời, kết quả bài tập, xem như người học, cài đặt, xóa). Dưới `sm` nút xuất bản nằm ở đầu menu. Cửa sổ sửa dùng chung `CourseForm` với tab Cài đặt.
- **Xuất bản, đổi chế độ, xóa** nằm ở một chỗ, `useCourseActions`, cho cả thẻ và tab Cài đặt. Nút khóa theo **khóa học** (`mutationKey`), không theo thẻ: thẻ bị lọc mất rồi hiện lại khi đang gửi thì vẫn khóa. Lúc bấm còn hỏi thẳng `queryClient.isMutating`, vì nút chỉ mờ đi ở lần vẽ sau: hai lần bấm liền nhau chỉ gửi một. Đổi chế độ từ thẻ thì tải khóa mới nhất rồi mới gửi, vì API lưu cả khóa.
- **Bộ lọc** (`lib/courseFilter.ts`): tên khóa (Admin: cả tác giả), trạng thái, chế độ; lọc trên danh sách đã tải, giữ ở `?q=&status=&visibility=`. Khóa của API cũ không có `visibility` chỉ hiện khi không lọc chế độ. Khóa vừa đổi mà không còn khớp thì thẻ mất, focus về tiêu đề trang.
- Mục đang chọn nằm trong query: `?lesson=<id>&tab=words|quiz`, `?chapter=<id>`, `?chapter=<id>&new=1` (thêm bài). Chọn mục khác thì thêm một bước lịch sử, đổi tab của bài thì thay bước hiện tại, nên trên điện thoại bấm Back một lần là về mục lục. `CourseContentPage` chọn màn bên phải ở một chỗ duy nhất.
- `ManageArea` là route cha, giữ dòng báo kết quả và trạng thái "mất phản hồi" cho cả khu: đổi tab không mở khóa nút quá sớm. Lời báo mất ở lần chuyển trang kế tiếp; thao tác tự chuyển trang sau khi báo thì truyền `state: KEEP_FEEDBACK` cho `navigate`. Mất phản hồi khi ghi thì trang tự tải lại, các nút dễ gây trùng hoặc đảo trạng thái khóa tới khi có dữ liệu mới.
- Phần **xem** từ vựng lấy từ `GET /api/lessons/{id}`, phần xem quiz dùng key riêng `manage-quiz-view`: không dùng chung key với trình soạn (lý do ở [CONTEXT.md](../CONTEXT.md)).
- Chọn mục khác (kể cả bằng link, Back hay tải lại trang) mà mục đó nằm ngoài khung thì mục lục cuộn vừa đủ để thấy. Gập, mở chương hay tự cuộn thì không bị kéo về.
- Tìm trong mục lục bỏ qua dấu và hoa thường (`searchText`), không gọi API. Mỗi màn gọi API theo khóa hoặc theo bài đang mở, không gọi cho từng dòng.
- **Bài giảng** soạn ngay ở khung phải, cạnh phần xem trước từ `xl`, hẹp hơn thì đổi qua lại bằng nút. Form Cài đặt và bài đang soạn không bị dữ liệu tải lại nền ghi đè.
- **Trang soạn quiz** (`QuizEditorPage`, kiểu nháp và phần kiểm tra ở `lib/quizForm.ts`): danh sách câu bên trái, một mục ở giữa, xem trước bên phải từ `xl` (hẹp hơn thì bấm nút "Xem trước"). Mục đầu "Thông tin chung" có ngưỡng đạt, giới hạn giờ, tạo câu từ danh sách từ, nhập Word / Excel, xóa quiz. Trên điện thoại mỗi lúc một khung. Xóa câu đã có nội dung thì hỏi lại, câu còn trống thì xóa luôn.
  - Form tự kiểm tra **mọi** câu khi bấm Lưu, không chỉ câu đang mở: câu lỗi có nhãn "Cần sửa" trong danh sách, trang mở câu lỗi đầu tiên và đưa con trỏ vào đúng ô. Lỗi API trả về theo số câu được gắn vào câu ngay lúc gửi, nên đổi chỗ câu sau đó vẫn bấm tới đúng.
  - Khung nhập file luôn được gắn, chỉ ẩn đi khi xem câu khác: gỡ ra là mất file đang chờ.
  - Bài chưa có quiz thì trang hỏi lại máy chủ xem bài còn trong khóa không rồi mới cho soạn, vì API trả 404 giống nhau cho "chưa có quiz" và "bài không còn". Đã mở để soạn thì không gỡ ra nữa, dù khóa tải lại bị lỗi, 403 hay 404.
  - Lưu, Hủy hoặc "Để sau" thì về tab Quiz của bài, con trỏ bàn phím ở nút "Sửa quiz" (`FROM_QUIZ`).
- **Rời màn đang soạn dở thì được hỏi** (`useLeaveGuard`, `useLogout`): đổi mục, đổi tab, menu, Back, Forward, đăng xuất, tải lại trang. Câu hỏi nói đúng điều sẽ xảy ra: bài giảng và quiz còn nháp trên máy (trừ khi trình duyệt không ghi được); từ vựng, Cài đặt và file Word / Excel đang chờ thì mất. Hết phiên hoặc đăng xuất ở tab khác thì không hỏi.
- **Nháp trên máy** (`lib/authorDraft.ts`) của bài giảng và quiz: khóa `llm_author_draft_<userId>_lesson_<lessonId>`, bài mới là `new-<chapterId>`; quiz là `llm_author_draft_<userId>_quiz_<lessonId>`, đề của bài về nhà là `llm_author_draft_<userId>_quiz_hw_<id của bài>`. Chỉ ghi khi đã sửa thật, theo người mở màn soạn. Mở lại thì mời "Soạn tiếp" / "Bỏ", báo thêm nếu bài trên máy chủ đã khác bản mà nháp bắt đầu từ đó; soạn tiếp thì nháp vẫn giữ bản gốc ấy, nên lần mở sau còn báo. Riêng nháp quiz giữ `version` nó bắt đầu từ đó: quiz trên máy chủ đã khác thì nháp chỉ mở ra xem được, nút Lưu và nút Xóa quiz bị khóa. Xóa khi lưu xong, xóa quiz, sửa về y như cũ, bấm "Bỏ", hoặc bấm "Hủy" rồi đồng ý: chỉ xóa bản do tab này ghi hoặc đúng bản đã nhận lại (cùng `owner` và `savedAt`), bản tab khác ghi sau đó thì còn; quá 30 ngày thì tự dọn. Nháp còn lại sau khi đăng xuất.
- Đang lưu thì form hoặc cửa sổ bị khóa: không sửa, không đóng được. Lỗi thì mở khóa và giữ chữ đang soạn.
- Đường dẫn (slug) của khóa học gõ tự do, tự dọn khi rời ô và khi lưu. Không sửa thì giữ nguyên slug cũ.

**Nợ**
- Bấm lại sau khi mất phản hồi vẫn có thể tạo trùng chương, bài: API không nhận ra lần gửi lặp, việc tải lại chỉ giảm rủi ro.
- Bài học không có `version`: hai người cùng sửa một bài thì người lưu sau thắng.
- Ký tự `\0` đã bị chặn (400) ở chương, bài học, từ và quiz. Tên, slug, mô tả khóa học và tên người dùng thì chưa xem lại.
- Trình soạn từ vựng vẫn là cửa sổ và không có nháp trên máy.

## 16. Giao diện chung

- Quyết định D20, D21; quy tắc màu, viền focus, thanh dính đáy, cuộn trang: [CONVENTIONS.md](CONVENTIONS.md) mục 4.2.
- `index.html` mang sẵn lớp `dark`; `public/theme.js` chạy trong `<head>` trước lần vẽ đầu, chỉ gỡ lớp đó khi `llm_theme_choice` là `light`.
- `Cat.tsx`: một SVG, bốn tư thế (bình thường, ngủ, vui, bối rối), luôn `aria-hidden`. `EmptyCard` cho danh sách trống, `StatusText` cho câu báo có icon. Không đặt mèo trong câu hỏi quiz và cửa sổ soạn.
- **Trang chủ** khi đã đăng nhập (`LearnerHome`): bài cần nộp, số câu sai cần làm lại, học tiếp, ôn tập hôm nay, khóa khác. Khách thấy trang giới thiệu. Khóa "Học tiếp" là khóa của bài mở gần nhất **trên trình duyệt đó** (`llm_last_course_<userId>` trong `localStorage`), không có thì lấy khóa ghi danh đầu tiên chưa xong.
- **Danh sách khóa** (`/courses`) và "Khóa khác" ở trang chủ dùng chung `CourseCards`: mỗi khóa một thẻ, cả thẻ bấm được nhưng bàn phím chỉ dừng một lần. Khung thẻ và số cột (`CourseCard`, `CourseGrid`: 1, 2 từ `lg`, 3 từ `2xl`) chung với khu Quản lý.
- **Menu nổi** (`PopupMenu`) mở xuống; thiếu chỗ mà bên trên rộng hơn thì mở lên. Không cao hơn chỗ trống, dài quá thì cuộn bên trong.
- **Menu:** người đã đăng nhập có cột trái từ `md` (`SideNav`): chỉ icon ở `md`, đủ chữ từ `lg`, riêng trang bài học và trang soạn quiz luôn chỉ icon. Nhóm "Dạy học" chỉ hiện với Author, Admin. Khách có thanh ngang trên đầu trang. Dưới `md` là thanh trên đầu với nút ☰ đủ mọi mục, và thanh đáy 5 mục cho người đã đăng nhập (trang bài học thì nhường chỗ cho cụm chuyển bài, trang soạn quiz thì không có). Máy còn token thì vẽ cột trái ngay, không nháy khi đang kiểm tra phiên.
- `App.tsx` dùng data router: trang mới bắt đầu từ đầu trang, Back về chỗ cũ. Trang bị lỗi khi vẽ thì hiện `CrashPage` tiếng Việt.

**Nợ**
- Chưa xem trên điện thoại thật: thanh đáy (vùng an toàn của iPhone), màu thanh trình duyệt (`theme-color`).

## 17. Đăng nhập và phiên

- Rate limit theo IP: đăng nhập 10 lần/phút, đăng ký 5 lần/giờ, đếm cả lần thành công. IPv6 gom theo /64; không có IP thì gom chung một nhóm `unknown`. Cần `Proxy__ForwardLimit` đúng, xem [DEPLOY.md](DEPLOY.md) mục 6.
- Chỉ 401 mới đăng xuất. Lỗi khác khi kiểm tra phiên thì giữ token, hiện khung báo có nút "Thử lại", "Đăng xuất" (`SessionErrorNotice`, `sessionError` trong `AuthContext`), không chuyển về `/login`.
- Phiên theo kịp tab khác (sự kiện `storage`): tab kia đăng xuất thì tab này cũng ra; cùng người đăng nhập lại thì trang và nháp giữ nguyên; người khác thì gỡ trang, xóa cache rồi mới hiện người mới.
- Bấm "Đăng xuất" thì sang `/login` trước rồi mới xóa phiên, để người đăng nhập kế tiếp không bị đưa về trang của người trước.
- Bị đăng xuất khi đang làm quiz thì về `/login`, đăng nhập lại là quay lại đúng quiz đó. Bài đang làm vẫn còn, có giới hạn giờ hay không, vì cả hai đều có nháp trên máy ([mục 6](#6-thi-tính-giờ)).
- `localStorage` bị chặn hoặc đầy thì token nằm trong bộ nhớ của tab (`getStoredToken` / `setStoredToken`), F5 là phải đăng nhập lại. Token đó được dùng tới khi đăng xuất, gặp 401, hoặc tới lần ghi thành công kế tiếp; ghi được rồi thì trong tab không còn token.
- Ô mật khẩu (`PasswordInput`) có nút hiện chữ; gửi form thì ẩn lại **trước khi** gửi, để trình duyệt lưu mật khẩu đúng cách.

**Nợ**
- Rate limit chỉ đếm trong RAM: mất khi API khởi động lại, và không chung giữa nhiều instance. Người dùng chung một mạng cũng chung hạn mức.
- Chưa thử trên điện thoại thật: bấm hiện mật khẩu thì bàn phím có đứng yên không.

## 18. Mất kết nối và máy chủ ngủ

- Mọi request ở frontend có timeout 120 giây (cả lúc đọc body). Lỗi mạng và timeout là `ConnectionError`, tách khỏi `ApiError`; với request ghi, câu báo nói chưa chắc đã lưu. Timeout không tự gửi lại; lỗi mạng khi đọc vẫn thử lại một lần. Request bị 401 chỉ vì chính người đó vừa đổi mật khẩu thì được gửi lại một lần bằng token mới ([mục 20](#20-tài-khoản-và-mật-khẩu)).
- Tải lại nền bị lỗi thì giữ dữ liệu đang xem, kèm khung báo có nút "Tải lại" (`QueryStatus`, `shownData`). Riêng 403 và 404 thì bỏ dữ liệu cũ.
- Request chờ quá 5 giây thì hiện dòng "Máy chủ đang khởi động..." (`SlowRequestNotice`), nằm trên cả cửa sổ soạn. Header, `Modal`, mục lục bài học và trang làm quiz né dòng này bằng biến CSS `--notice-height` (đo bằng `useHeightVariable`).

**Nợ**
- Chưa đo tab Network khi API ngủ, nên chưa biết Render giữ request hay trả 502/503. Cách đo: [DEPLOY.md](DEPLOY.md) mục 5, bước 7.

## 19. Khởi động API và database

- `DbInitializer` chạy lúc khởi động: migration khi Development hoặc `Database__AutoMigrate=true`; dữ liệu mẫu **chỉ** ở Development và chỉ khi DB trống; sau đó `AdminBootstrapper` tạo Admin đầu tiên từ `Bootstrap__*` nếu DB chưa có Admin.
- DB còn migration chưa áp thì bỏ qua cả dữ liệu tham chiếu lẫn tạo Admin, và log cảnh báo `Database has pending migrations`: bật `Database__AutoMigrate` hoặc chạy migration rồi khởi động lại.
- Email bootstrap đã thuộc tài khoản thường thì bỏ qua và log cảnh báo, không nâng quyền: đăng ký đang mở nên tài khoản đó có thể của người khác.
- CORS (`Api/Cors/FrontendCors.cs`): origin lấy từ `Cors__AllowedOrigins`, khớp chính xác; trống là tắt, sai là API dừng lúc khởi động. Mọi response lỗi đều có header CORS, preflight không tính vào rate limit.
- Pool Npgsql bỏ kết nối rảnh sớm (`Connection Idle Lifetime` mặc định 60) để không giữ kết nối tới lúc Neon ngủ; số đo ở [DEPLOY.md](DEPLOY.md) mục 7. Không bật `EnableRetryOnFailure`.
- Image chạy bằng user thường; Production chỉ log ra console. Dừng container khi còn request đang chạy thì request đó vẫn được trả lời.

**Nợ**
- Bài học mẫu của môi trường Development vẫn có nội dung lập trình (C++, Python) của dự án cũ.
- DB bị cắt kết nối đột ngột (Neon bảo trì, hoặc cắt sớm hơn lúc pool bỏ kết nối rảnh) thì request kế tiếp lỗi 500 một lần, nhiều request cùng lúc thì lỗi nhiều cái. Sau đó tự hồi phục.

## 20. Tài khoản và mật khẩu

LLMoon không gửi được email nên không có "quên mật khẩu": ai quên thì nhắn Admin đặt lại, rồi tự đổi ở trang Hồ sơ.

**Trang Tài khoản** (`/admin/users`, chỉ Admin)
- Mỗi người có nút cấp hoặc thu quyền Tác giả, và menu ⋯: "Đặt lại mật khẩu", "Xóa tài khoản". Tài khoản Admin, kể cả của mình, không có thao tác nào; gọi thẳng API thì nhận 403.
- Đang gửi thì chỉ khóa các nút của **người đó**, theo khóa mutation `['change-user', id]`.
- `GET /api/admin/users` có thêm `courseCount`, số khóa người đó làm chủ. Đăng nhập, `/me` và hồ sơ không có trường này.

**Đặt lại mật khẩu** (`PUT /api/admin/users/{id}/password`, 204)
- Hộp thoại tạo sẵn mật khẩu 10 ký tự, hiện chữ. Đổi xong hộp vẫn mở để chép; đóng rồi thì không xem lại được. Mật khẩu chỉ nằm trong state của hộp.
- Người đó bị đăng xuất ở mọi nơi. Mất phản hồi thì bấm lại, gửi cùng mật khẩu nhiều lần không sao.

**Xóa tài khoản** (`DELETE /api/admin/users/{id}`, 204)
- Phải gõ lại email. Ghi danh, tiến độ, bài làm, thẻ ôn, lựa chọn dạng chữ mất theo (cascade). **Khóa học chuyển sang Admin đang bấm**, giữ nguyên học viên, mã mời, trạng thái: xóa khóa là mất bài làm của người khác.
- Chuyển khóa và xóa nằm trong một lần `SaveChanges`. Người đó vừa tạo thêm khóa hay đổi mật khẩu đúng lúc ấy thì làm lại một lần, vẫn vướng thì 409.
- Mất phản hồi hoặc 404 thì giao diện tải lại danh sách rồi mới kết luận: 404 cũng có thể do API bản cũ chưa có đường dẫn này.
- Request của chính người vừa bị xóa mà đang lưu dở thì nhận 401 (`GlobalExceptionHandler`), không phải 500.

**Tự đổi mật khẩu** (trang Hồ sơ, `PUT /api/users/me/password`)
- Mọi vai trò. Admin cần ít nhất 12 ký tự, người khác 6. Sai mật khẩu hiện tại là **400**, không phải 401. Tối đa 10 lần / 10 phút theo tài khoản.
- Trả token mới như lúc đăng nhập. Thiết bị khác bị đăng xuất; tab này và các tab cùng trình duyệt ở lại, trang và cache giữ nguyên (`changePassword` trong `AuthContext`).
- Chỉ lưu khi số phiên trong DB vẫn là bản vừa kiểm tra; Admin vừa đặt lại thì 409.
- API từ chối token cũ trước khi trình duyệt kịp có token mới. Vì vậy lúc đổi, tab giữ khóa `llm_password_change` (Web Locks, chung mọi tab); request khác gặp 401 thì chờ khóa xong, có token mới của cùng người thì gửi lại, không thì đăng xuất như thường.

**Nợ**
- Trình duyệt không có Web Locks (rất cũ, hoặc trang `http` không phải localhost): request đang chạy đúng lúc đổi mật khẩu có thể làm người đó bị đăng xuất. Đăng nhập lại bằng mật khẩu mới là được.
- Mất phản hồi khi đổi mật khẩu thì không biết đã đổi chưa; giao diện chỉ dặn thử mật khẩu mới rồi mật khẩu cũ.
- Không có nhật ký ai đã đặt lại hay xóa tài khoản nào. Chưa khóa được tài khoản, chưa đổi được tên và email (phần còn lại của 10D).
- Trên điện thoại, nút × ở góc hộp thoại cao 28px (`Modal` dùng chung); các nút khác từ 44px.

## 21. Bài về nhà có hạn nộp

Người dạy giao một đề cho cả lớp hoặc vài người, có hạn nộp. Bài về nhà thuộc **khóa học**, không thuộc chương hay bài học nào, và **không tính vào tiến độ khóa**.

**Quy tắc** (`AssignmentTerms`, chỉ máy chủ xét; giao diện dùng `refusalCode`, `closesInSeconds`, `answersOpenAt` chứ không tự tính lại; máy sai giờ thì chỉnh theo `serverNow`):
- Đề là **bản chép** của một quiz trong chương, hoặc đề soạn riêng. Sửa quiz trong chương sau đó thì đề đã giao không đổi.
- Trễ tối đa 2 phút sau hạn vẫn tính là đúng hạn (mạng chậm). Sau đó: bài cho nộp trễ thì người **chưa nộp lần nào** được nộp đúng một lần, ghi "Nộp trễ"; bài không cho thì đóng.
- Số lần làm: đếm số lần **nộp**, không giới hạn hoặc 1 đến 20 (form cho chọn 1, 2, 3, không giới hạn). Điểm tính theo lần gần nhất.
- Đáp án mở ngay sau khi nộp, hoặc 2 phút sau hạn **của chính người đó**. Trước lúc đó API không trả đúng / sai từng câu.
- Hạn xa nhất 366 ngày. Mỗi người có thể có hạn riêng (gia hạn, kể cả sớm hơn hạn chung).
- Giao cho cả lớp: gồm cả người vào lớp trước hạn. Vào sau hạn thì không phải làm, trừ khi được gia hạn riêng.
- Khóa về Nháp hoặc người học bị xóa khỏi lớp thì bài ẩn đi, dữ liệu còn.

**Người học:**
- Trang chủ có khung "Bài cần nộp" **chỉ khi còn bài nộp được**. Quá hạn mà vẫn nộp trễ được thì ở lại khung này, ghi "Quá hạn, vẫn nộp được". Đã đóng thì chỉ còn ở trang Bài tập của khóa, nhóm "Hết hạn, chưa nộp".
- Kết quả đã mở đáp án mà có câu sai thì có dòng dẫn tới [Sổ câu sai](#23-sổ-câu-sai). Còn giấu đáp án thì không có dòng này, và sổ cũng chưa có các câu đó.
- `/courses/:slug/assignments` (mọi bài của khóa), `/assignments/:id` (trước khi làm), `.../quiz` (làm bài), `.../result` (lần gần nhất).
- **Hạn cắt ngang bài đang làm** khi bài không nhận nộp trễ, hoặc người đó đã nộp rồi: đồng hồ đếm tới hạn, đến giờ thì tự nộp. Bài tính giờ lấy mốc nào tới trước. Còn cho nộp trễ thì không cắt.
- Trang đang mở tải lại đúng hai lần: lúc đến hạn và 2 phút sau. Không hỏi máy chủ đều đặn.
- Bài bị thu hồi, đóng hoặc hết lượt lúc đang làm: **giữ câu trả lời** trên máy, nói rõ lý do. Được gia hạn thì làm tiếp.
- Nháp có khóa riêng `hw_<id>`, không lẫn với quiz của bài học.

**Người dạy** (tab Bài tập):
- Nhóm "Bài về nhà": bài còn hạn theo thứ tự hạn, rồi bài nháp, rồi bài đã qua hạn. Nút "Giao bài", và "Giao bài này" ở từng quiz.
- Form: mặc định cả lớp, 21:00 sau 3 ngày, 1 lần, cho nộp trễ, đáp án ngay sau khi nộp. Có khung "Học viên sẽ thấy". Chọn "Soạn đề riêng" thì lưu nháp rồi mở trang soạn; nháp có đề mới giao được.
- Người được chọn đã rời lớp thì form báo số người, có nút "Bỏ khỏi danh sách", chưa bỏ thì chưa lưu được. Lớp trên 500 người thì API không trả đủ danh sách nên form không kết luận.
- Mất phản hồi khi giao: tìm được bài vừa lưu thì dẫn tới bài đó. Lúc bấm mà danh sách bài chưa tải xong thì không đoán, chỉ nhắc xem lại danh sách.
- Form cảnh báo, không chặn: cho làm lại sau khi đã xem đáp án; đáp án "Sau hạn nộp" mà đề lấy từ quiz trong chương; dời hạn khi hạn cũ đã qua.
- Trang theo dõi: ai nộp, ai trễ, ai quá hạn; gia hạn từng người, bỏ hạn riêng; mở bài làm rồi đi "Người trước / Người sau" trong bài đó; câu lớp hay sai; người vào lớp sau hạn. Quá hạn tính sau 2 phút châm chước.
- "Thu hồi" xóa luôn đề và bài đã nộp, câu hỏi nói rõ số người đã nộp (`learnersWithAttempts`, gồm cả người đã rời lớp).
- Giờ hiện theo thiết bị. Sửa bài mà không đụng ô hạn thì gửi lại đúng chuỗi cũ, vì ô chỉ có tới phút.

**API:** người học `GET /api/assignments`, `/{id}`, `/{id}/quiz`, `/{id}/result`, `POST /{id}/quiz/attempts`. Người dạy `GET / POST /api/manage/courses/{id}/assignments`; `GET / PUT / DELETE /api/manage/assignments/{id}`, `POST .../assign`, `GET .../results`, `PUT / DELETE .../learners/{userId}/due`, `GET / PUT .../quiz`.
- Số truy vấn cố định, không tăng theo số người hay số bài (chưa tính lần kiểm tra vai trò): người học 1 / 1 / 2 / 5 (danh sách, chi tiết, đề, kết quả), người dạy 3 (danh sách) và 8 (`results`).
- API cũ chưa có các đường dẫn này: khung ở trang chủ, nhóm "Bài về nhà" và nút "Giao bài" ẩn đi.

**Nợ**
- **Lộ đáp án qua quiz trong chương:** đề lấy từ quiz của chương thì người học vẫn làm quiz đó và xem đáp án ở đó, dù bài về nhà để "Sau hạn nộp". Form chỉ cảnh báo lúc giao; lúc sửa thì không, vì API không cho biết đề lấy từ đâu. Muốn giấu hẳn thì soạn đề riêng.
- **Xem đề trước rồi thoát ra:** web chỉ đếm lần nộp, không đếm lần mở đề.
- **Từ sai trong bài về nhà chưa tính vào "Còn yếu"** và "Tỉ lệ đúng theo chương".
- **Có thể giao trùng** khi mất phản hồi lúc bấm "Giao bài": API không nhận ra lần gửi lặp. Form tải lại danh sách, thấy bài vừa lưu thì khóa nút và đưa link tới bài đó; chỉ giảm rủi ro.
- Thu hồi rồi giao lại là một bài mới: câu trả lời dở của bài cũ không chuyển sang.
- Người học chỉ xem lại được lần gần nhất.

## 22. Hình ảnh

Hình trong bài giảng và quiz. Chỉ Author và Admin tải lên được; **ai có đường dẫn đều xem được hình**, kể cả hình của khóa Riêng tư (đường dẫn dài 32 ký tự, không đoán được).

**Kho** (`frontend/functions/images/[[path]].ts`, Cloudflare Pages Function, chạy trên chính địa chỉ của web):

| Request | Ai | Việc |
| --- | --- | --- |
| `GET /images/<tên>` | Mọi người | Trả hình, trình duyệt giữ một năm |
| `POST /images` | Author, Admin | Nhận PNG, JPEG, WebP tối đa 500 KB (xem byte đầu, không tin `Content-Type`), trả `{ path }` |
| `GET /images` | Admin | Danh sách hình: dung lượng, ngày tải, có đang dùng không, xóa được không |
| `DELETE /images` | Admin | Xóa tối đa 100 hình, trả hình đã xóa và hình được giữ kèm lý do |

- Function không đọc token. Nó gửi token đó cho API và hỏi: `GET /api/auth/me` khi tải lên, `GET /api/admin/images/used` khi liệt kê và xóa. API ngủ thì chờ tối đa 100 giây; mọi trường hợp không rõ là 503.
- Cloudflare báo hết lượt trong ngày thì người dạy thấy "Hôm nay đã hết lượt tải ảnh, mai thử lại." Giới hạn miễn phí: [DEPLOY.md](DEPLOY.md) mục 3.

**Chèn hình** (`lib/pictureUpload.ts`, `InsertBar`): nút "Chèn hình", dán, hoặc kéo thả vào ô câu hỏi, lựa chọn, giải thích, bài đọc, nội dung bài. Mỗi lần tối đa 10 hình.
- Trình duyệt thu nhỏ trước (`lib/shrinkPicture.ts`): cạnh dài nhất 1600px, khoảng 200 KB, WebP (Safari thì JPEG). PNG nhỏ thì giữ nguyên từng byte để nét vẽ không nhòe, trừ khi có siêu dữ liệu (`eXIf`, `iTXt`, `zTXt`, `tEXt`). Vẽ lại hình nên bỏ luôn vị trí GPS trong ảnh chụp. Từ chối file trên 25 MB hoặc trên 50 triệu điểm ảnh.
- **Mã hình vào chữ ngay, tải lên chạy nền**: tên hình tính được từ nội dung nên việc tải xong không phải sửa lại chữ. Hình hiện ngay từ máy.
- Đang tải hoặc tải lỗi thì **khóa mọi đường lưu**. Lỗi thì có "Thử lại" và "Bỏ hình"; xóa mã hình khỏi chữ cũng mở khóa. Mã viết khác kiểu thường (mô tả xuống dòng, có tiêu đề, kiểu tham chiếu) thì "Bỏ hình" không gỡ được: vẫn khóa, và web nói phải tự xóa.
- Mô tả nhận cặp `[ ]` không lồng nhau, vd `Đoạn [0, 1]`.
- Nháp còn hình tải dở lúc đóng trang: khi Lưu, web hỏi kho về mọi `/images/<tên>` trong chữ, dù viết kiểu nào (trừ địa chỉ của trang khác); hình nào chắc chắn không có (404) thì báo đúng câu và không lưu.
- Hình là lựa chọn thì đáp án đổi theo cùng lúc. Chưa viết mô tả thì nhắc, không chặn.
- Dán từ Word, Excel thì lấy chữ, không lấy ảnh chụp của chữ đó.

**Hiện hình** (`components/Picture.tsx`): luôn trên nền trắng để nét đen thấy rõ ở nền tối. Bấm hình thì mở cửa sổ phóng to, có "Cỡ thật". Lựa chọn có hình thì nút phóng to nằm **ngoài** lựa chọn, để xem không thành chọn. Trong cửa sổ hình, phím ← → không đổi câu. Hình lỗi thì hiện mô tả và "Không tải được hình". Danh sách rút gọn ghi `[hình: mô tả]`.

**Trang Hình ảnh của Admin** (`/admin/images`): tổng số, dung lượng trên 1 GB, lưới hình không còn dùng, chọn rồi xóa. Chỉ xóa được hình **không dùng và tải lên quá 60 ngày** (nháp trên máy người dạy sống 30 ngày). Function xét lại ngay trước khi xóa, không tin danh sách trình duyệt gửi. "Đang dùng" gồm bài giảng, quiz, bài về nhà, lần làm cũ và lượt làm lại trong Sổ câu sai.

**Nợ**
- Người học chưa nộp được hình (để tới 10B). Ảnh trong đề Word chưa đọc được.
- Nút Back của điện thoại rời trang chứ không đóng cửa sổ hình.
- Ảnh chụp màn hình rất dài (vd 1000×8000) bị thu còn cạnh dài 1600px nên chữ khó đọc. Tránh bằng cách cắt thành nhiều hình.
- Hình cao làm chữ bên dưới nhảy một lần khi tải xong, vì mã hình không có kích thước.
- Khe hẹp: ai đó dùng lại một hình cũ đúng trong khoảng một phút Admin đang xóa nó thì hình có thể mất.
- Hình đã xóa có thể còn mở được một thời gian, vì trình duyệt và Cloudflare còn giữ bản sao.
- Chưa có chỗ chọn lại hình đã tải: muốn dùng lại thì chèn lại từ máy (không tốn thêm chỗ trong kho) hoặc chép mã hình.
- Mở web bằng địa chỉ `http://` trong mạng nội bộ thì không chèn hình được (trình duyệt không cho tính tên hình); web có báo.

## 23. Sổ câu sai

Mọi câu người học làm sai hoặc bỏ trống, trong quiz của bài học và bài về nhà, tự vào sổ để làm lại. Quyết định D28; thuật ngữ và các bẫy ở [CONTEXT.md](../CONTEXT.md).

**Quy tắc** (`MistakeRules`, chỉ máy chủ xét):
- **Rời sổ sau hai lần đúng, cách nhau ít nhất 8 giờ**, tính từ lần sai gần nhất. Đúng lần nữa khi chưa đủ 8 giờ thì không tính, cũng không hại gì. Sai lại là về từ đầu.
- Lần đúng ở đâu cũng tính: làm lại trong sổ, làm lại quiz, hay bài về nhà có cùng câu đó.
- Câu giống hệt nhau trong cùng một khóa là một câu. Khác khóa thì tính riêng.
- Rời khóa, khóa về Nháp, hoặc bài về nhà bị thu hồi thì câu ẩn đi. Bài bị khóa tuần tự lại thì câu vẫn còn.
- Khóa của chính mình không vào sổ. Vì vậy kết quả quiz của bài học chỉ dẫn tới sổ khi vai trò là Learner (trang quiz không biết ai là chủ khóa); bài về nhà thì luôn dẫn.
- Lượt làm lại nằm ở bảng riêng `mistake_answers`, nên **không** vào điểm, tiến độ, "Còn yếu" hay số liệu của lớp.

**Trang sổ** (`/mistakes`, mục "Câu sai" trong menu): số câu cần làm lại, nút "Làm lại", lọc theo khóa (khi có từ 2 khóa, giữ trong `?course=`), rồi các câu gom theo khóa và bài. Bấm một câu thì mở cửa sổ có đủ bài đọc, câu trả lời sai gần nhất, đáp án và giải thích. Trạng thái có icon kèm chữ: "Cần làm lại" hoặc "Đúng 1 lần, làm lại sau ...". Ba kiểu trống được phân biệt: chưa sai câu nào, đã nhớ hết, chỉ còn câu đang chờ. "Câu tiếp theo lúc ..." lấy từ `nextDueAt` của API, tính trên cả sổ hoặc cả khóa chứ không chỉ 300 câu trong danh sách; tới giờ đó trang tự tải lại.

**Phiên làm lại** (`/mistakes/practice`): tối đa 20 câu tới lượt, câu lâu chưa đụng tới trước, câu chung bài đọc đứng cạnh nhau. Các bản chép của một bài đọc (cùng tiêu đề, cùng nội dung) là một bài: API trả chung một `passageId`. Mỗi câu kiểm tra ngay, hiện đúng / sai và khi nào làm lại. Không đồng hồ, không phần trăm, không bản nháp: câu nào đã kiểm tra là đã lưu.
- **Mất phản hồi hoặc lỗi 5xx:** câu trả lời bị khóa, có "Gửi lại" (cùng `Id`, không tính hai lần) và "Bỏ qua". Đã bỏ qua thì phiên đó không tự gửi lại câu ấy.
- Câu vừa được sửa (409) hoặc không còn trong sổ (404) thì báo rõ rồi sang câu khác. Gửi lại một lượt đã lưu mà câu đã sửa thì cũng là 409, không trả đáp án mới; lượt đã lưu vẫn còn.
- Câu số không đọc được thành số thì giữ lại một lần, như ở trang làm quiz.

**Trang chủ** có dòng "Bạn có N câu sai cần làm lại", chỉ khi N > 0. Menu không gọi API nào: nó chỉ xem kết quả mà trang chủ hoặc trang sổ đã tải, và ẩn mục "Câu sai" khi API cũ trả 404.

**API:** `GET /api/mistakes` (300 câu sai gần nhất, số đếm là của cả sổ), `/summary`, `/practice?courseId=`; `POST /api/mistakes/{questionId}/answers`.
- Số lệnh SQL cố định, chưa tính 1 lệnh kiểm tra phiên: mỗi `GET` 5, `POST` 7. `POST` không đọc cả sổ: nó đọc các câu cùng đề trong mọi quiz người học thấy được, rồi mới lọc theo khóa.
- Đo ngày 31/12/2026 trên Postgres 17 với 150.040 câu trả lời, trong đó 5.040 của người đang đo cùng khoảng 2.000 lượt làm lại (trung vị): danh sách 129 ms, `summary` 105 ms, `practice` 99 ms, `POST` 30 ms.

**Nợ**
- **Không trộn thứ tự lựa chọn**, nên người học có thể nhớ theo vị trí. Lựa chọn kiểu "Cả A và B" không có cách nhận ra chắc chắn, mà trộn sai thì câu thành vô nghĩa.
- Câu bỏ qua vẫn là câu lâu chưa đụng tới nhất nên đứng đầu phiên sau.
- Chưa bỏ được một câu ra khỏi sổ bằng tay. Câu sai đáp án thì phải nhờ người dạy sửa.
- Sổ trên 300 câu thì danh sách chỉ có 300 câu mới nhất; phiên làm lại vẫn lấy từ cả sổ.
- Chưa thử trên điện thoại thật, Safari, Firefox và trình đọc màn hình.

## 24. Ghép đề

Người dạy lấy câu ngẫu nhiên từ quiz của các bài trong khóa, chép vào đề đang soạn, xem lại rồi mới lưu. Dùng được cho quiz của bài học và bài về nhà.

**Lối vào:** khung "Lấy câu từ khóa này" ở "Thông tin chung" của trang soạn quiz; nút "Ghép đề" ở tab Bài tập; lựa chọn "Ghép đề từ câu có sẵn" trong form giao bài. Hai lối sau lưu nháp bài về nhà trước, rồi mở trang soạn với khung mở sẵn.

**Quy tắc** (`QuestionPicker` chọn, `QuizMixService` đọc và ghép):
- Nguồn là quiz trong các chương của **chính khóa đó**. Không lấy từ bài về nhà và từ bài đang soạn.
- Chọn số câu theo chương, hoặc theo từng bài trong chương, không cả hai cùng lúc. Lọc được theo loại câu.
- **Bài đọc đi cả cụm.** Chỉ lấy khi mọi câu của nó đúng loại đã lọc, và không bao giờ vượt số câu xin: "xin 10, lấy được 8, vì bài đọc đi cả cụm". Trong một bài đọc có hai câu giống hệt nhau thì chỉ giữ một.
- **Không lấy câu trùng**, cũng không trùng với câu đang có trong đề. Trùng hay không là theo `RevisionOf`, cùng cách với Sổ câu sai.
- Mọi câu có cơ hội như nhau. Bật "Ưu tiên câu lớp hay sai" thì câu sai nhiều dễ được lấy hơn; bài đọc tính theo tỉ lệ sai trung bình của các câu. Chỉ tính câu trả lời có đề bài còn giống đề hiện tại. Bật ưu tiên không làm một mục lấy ít câu đi để được câu hay sai. Chỉ khi nhiều mục tranh nhau câu trùng hoặc chỗ bài đọc thì số câu mới có thể lệch với lúc tắt.
- Cùng một bài đọc có bản dài, bản ngắn: bản nhiều câu hơn số xin bị bỏ trước khi loại bản trùng, nên không che bản ngắn. Lý do thiếu vẫn tính cả những bản quá dài.
- Xin từ hai mục trở lên mà có mục thiếu: thử lại theo thứ tự mục khác, tổng cộng tối đa 10 lượt, giữ lượt nhiều câu nhất. Không bảo đảm là nhiều nhất có thể. Lượt đầu đủ thì dùng luôn.
- Giữ thứ tự của khóa, hoặc "Trộn thứ tự câu" (cụm vẫn đứng cạnh nhau). Không trộn lựa chọn.
- Câu lấy về là **bản chép**: có giải thích, hình, công thức, từ được kiểm tra, không có `Id`. Sửa nó không đổi quiz gốc. Câu sai ở bản chép và bản gốc là một câu trong Sổ câu sai, miễn là chưa sửa.
- Đề tối đa 100 câu, 20 bài đọc; vượt thì báo trước khi lấy.

**Sau khi lấy:** số câu từng chương kèm lý do nếu thiếu; "Bỏ lượt vừa lấy"; ở từng câu có "Đổi câu khác", câu của bài đọc thì "Đổi cả bài đọc". Bài đọc đã bị xóa khỏi nháp, hay có câu đã tách ra, thì nhãn ghi rõ câu nào sẽ bị đổi ("Đổi câu 2 đến 4"). Câu đã đổi đi không quay lại trong lần mở trang đó. Câu đã sửa tay, hoặc câu tự thêm vào bài đọc vừa lấy, thì hỏi trước khi mất. Trong lúc chờ vẫn xem được mục khác; có kết quả hoặc lỗi thì trang mở lại mục đã bấm và đưa focus tới lời báo. Tải lại trang thì các câu vẫn còn trong nháp nhưng không đổi hay bỏ theo lượt được nữa.

**API:** `POST /api/manage/courses/{id}/quiz-mix`, chỉ đọc, không lưu gì. `avoid` là những câu không được lấy: câu trong đề, **bản gốc** của câu đã lấy rồi sửa tay, và câu đã đổi đi. Máy chủ chuẩn hóa `avoid` như lúc lưu rồi mới so. Tối đa 300 câu và 100 bài đọc; đầy thì trang bỏ câu đã đổi đi lâu nhất. `GET .../quizzes` có thêm `questionGroups` để khung biết mỗi bài có bao nhiêu câu loại nào. API cũ không có trường đó thì mọi lối vào ẩn đi.
- Đo ngày 01/01/2027 trên Postgres 18 ở máy, khóa 1.000 câu, 40 người học, 40.000 câu trả lời (trung vị, kể cả kiểm tra phiên): lấy 100 câu 15 đến 21 ms (5 lệnh SQL), có ưu tiên câu hay sai khoảng 80 ms (7 lệnh), `GET .../quizzes` 14 đến 16 ms (7 lệnh).
- Đo lại cùng ngày với dữ liệu nặng hơn (bài đọc dài, 100 cụm), năm chương, phải thử lại đủ 10 lượt: khoảng 50 ms; có ưu tiên câu hay sai khoảng 280 ms, tắt JIT của Postgres thì khoảng 150 ms. Bản trước khi thêm phần thử lại cũng 297 ms, nên chậm là do truy vấn câu trả lời, không phải do thử lại.

**Nợ**
- Bài đọc có nhiều câu hơn số câu xin thì không bao giờ được lấy. Các bài đọc dài ngắn khác nhau mà số câu xin chỉ nhỉnh hơn một cụm thì cơ hội chỉ gần bằng nhau.
- Chọn "Sau hạn nộp" cho bài ghép thì học viên vẫn xem được đáp án ở quiz gốc trong chương nếu đã làm. Form có nhắc, không chặn.
- Chưa có nhiều mã đề, ma trận đề, nhãn độ khó hay chủ đề, lấy câu từ khóa khác. Cố ý.

## 25. In đề

Nút "In đề" ở tab Quiz của bài, trang kết quả của một bài, và bài về nhà (cả bản nháp đã có đề). Mở một trang xem trước, bấm "In" là hộp thoại in của trình duyệt; lưu PDF cũng ở đó.

- In **bản đã lưu**, tải mới mỗi lần mở trang (key `manage-quiz-print`, không dùng chung cache với chỗ xem quiz), và không tự đổi khi trang đang mở. Tải lỗi thì không có nút "In". Tên đề đi theo tên bài mới nhất cho tới khi người dạy gõ tên khác. Trên máy còn nháp khác bản đã lưu thì trang nói rõ, không đụng vào nháp.
- Tùy chọn, không lưu lại: tên đề (cũng là tên file PDF), thời gian, dòng "Họ tên, Lớp, Điểm", cỡ chữ vừa / to, phần đáp án (không in, bảng đáp án, bảng kèm giải thích). Mặc định không in đáp án.
- **Phần đề không bao giờ có đáp án, chữ của câu nghe hay từ được kiểm tra**, kể cả dạng ẩn: chọn không in đáp án thì chúng không có trong trang. Lớp MathML ẩn của công thức cũng bỏ khi in, nên file PDF không có chữ thừa để tìm hay chép.
- Giấy A4, lề 15 mm, luôn đen trên trắng (`.paper`), số trang "Trang 1" không có tổng. Câu không bị cắt đôi; lời "Đọc đoạn văn và trả lời câu ..." và dòng nguồn đi cùng bài đọc; bài đọc dài được sang trang. Đáp án bắt đầu ở trang mới.
- Lựa chọn xếp 4, 2 hoặc 1 cột: đo bề ngang thật sau khi font và hình tải xong (`arrangePaper`), vì đếm chữ thì sai với công thức, hình và chữ Hán.
- Công thức không xuống dòng được (phân số, căn dài) mà rộng hơn chỗ của nó thì riêng nó nhỏ lại. Để nó tràn thì Chrome thu nhỏ **cả tờ đề** khi in.
- Nút "In" khóa tới khi font và hình tải xong, chờ tối đa 30 giây. Hình lỗi thì nêu câu nào, có nút tải lại (cũng chờ tối đa 30 giây), vẫn in được.
- Câu nghe ghi "(câu nghe)"; chữ cần đọc nằm ở phần đáp án. Trang báo trước có bao nhiêu câu nghe.
- Chỉ dùng API có sẵn nên chạy được cả với API cũ. Khóa của người khác thì API trả 403.
- `@page` nằm trong trang in và mất khi rời trang, nên in các trang khác không đổi.

**Nợ**
- Bản xem trước không có chỗ sang trang; phải xem trong hộp thoại in.
- Ngày giờ và địa chỉ web chỉ tự ẩn ở Chrome và Edge. Trình duyệt khác thì tự tắt "Đầu trang và chân trang"; trang có nhắc.
- Công thức quá dài trong cột "Giải thích" có thể nhỏ tới khó đọc.
- Hình trong đề cao tối đa 100 mm, trong lựa chọn 45 mm.
- Chưa in ra giấy thật, chưa thử Safari, Firefox và điện thoại thật.
