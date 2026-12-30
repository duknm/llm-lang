# Viết file chương để nhập vào khóa học

Tài liệu này chủ yếu nói về file chương JSON. Chỉ có đề hoặc danh sách từ bằng Word, Excel thì xem [Soạn quiz bằng Word hoặc Excel](#soạn-quiz-bằng-word-hoặc-excel) và [Từ vựng bằng Excel](#từ-vựng-bằng-excel).

Một file chứa một hoặc nhiều **chương**, mỗi chương có các **bài học**, mỗi bài có thể có **từ vựng** và **quiz**. Nhập ở trang Quản lý → chọn khóa → **Nhập file** (khóa chưa có gì thì nút là **Nhập từ file**).

- File mẫu chạy được ngay: [`frontend/public/chuong-mau.json`](../frontend/public/chuong-mau.json). Trong cửa sổ nhập cũng có nút "Tải file mẫu". Chương có hình thì xem [Hình](#hình), file mẫu là [`chuong-mau.zip`](../frontend/public/chuong-mau.zip).
- Chương mới được thêm vào **cuối khóa**, theo thứ tự trong file. Không sửa hay ghi đè chương đã có.
- **Nhập hết hoặc không nhập gì**: còn một lỗi thì không có gì được lưu.
- Khóa **đang xuất bản** thì người học thấy ngay. Nên nhập vào khóa Nháp, xem lại rồi mới xuất bản.
- **Repo này công khai:** không để file nội dung hay đề thi thật trong repo. Chỉ có file mẫu tự nghĩ ra.

## Khung file

File JSON, bảng mã UTF-8, tối đa 5 MB.

```json
{
  "format": "llmoon-chapters",
  "formatVersion": 1,
  "chapters": [
    {
      "title": "Tên chương",
      "lessons": [
        { "title": "Tên bài", "contentMarkdown": "Nội dung" }
      ]
    }
  ]
}
```

Trường không bắt buộc thì bỏ hẳn hoặc ghi `null`. Trường có tên lạ bị báo lỗi, để gõ nhầm tên không làm mất nội dung. Không có `id` ở bất cứ đâu, và không có thứ tự: thứ tự là vị trí trong danh sách.

Mỗi file tối đa **20 chương, 100 bài một chương, 200 bài tất cả**.

## Các trường

### Chương

| Trường | Bắt buộc | Ghi chú |
| --- | --- | --- |
| `title` | có | Tối đa 200 ký tự. Không trùng chương khác trong file hoặc trong khóa (không phân biệt hoa thường, khoảng trắng thừa) |
| `lessons` | có | Ít nhất một bài |

### Bài học

| Trường | Bắt buộc | Ghi chú |
| --- | --- | --- |
| `title` | có | Tối đa 200 ký tự |
| `contentMarkdown` | không | Markdown, tối đa 200 KB. Trang bài học đã hiện tên bài, không cần viết lại bằng `#` |
| `videoUrl` | không | Tối đa 500 ký tự |
| `words` | không | Tối đa 200 từ |
| `quiz` | không | Có quiz thì người học phải đạt quiz mới xong bài; không có thì tự đánh dấu |

### Từ vựng (`words`)

| Trường | Bắt buộc | Ghi chú |
| --- | --- | --- |
| `text` | có | Từ ở dạng chính, tối đa 200 ký tự. Tiếng Trung: **giản thể** |
| `textAlt` | không | Dạng chữ thứ hai, tối đa 200. Tiếng Trung: **phồn thể** |
| `reading` | không | Phiên âm, tối đa 200. Pinyin viết cách từng âm tiết: `bù kè qi` |
| `meaningVi` | có | Nghĩa tiếng Việt, tối đa 300 |
| `example` | không | Câu ví dụ, tối đa 500 |

Hai từ giống hệt cả chữ, phiên âm và nghĩa trong cùng một bài bị báo trùng.

### Quiz (`quiz`)

| Trường | Bắt buộc | Ghi chú |
| --- | --- | --- |
| `questions` | có | 1 đến 100 câu |
| `passPercent` | không | 1 đến 100, mặc định 80 |
| `timeLimitMinutes` | không | 1 đến 300 phút. Bỏ trống là không giới hạn |
| `passages` | không | Tối đa 20 bài đọc |

### Bài đọc (`passages`)

| Trường | Bắt buộc | Ghi chú |
| --- | --- | --- |
| `content` | có | Tối đa 10.000 ký tự |
| `title` | không | Tối đa 200 |
| `source` | không | Nguồn, tối đa 300. Nội dung lấy từ nơi khác thì ghi ở đây |

Mỗi bài đọc phải có ít nhất một câu hỏi, và các câu của cùng một bài phải **đứng liền nhau**.

### Câu hỏi (`questions`)

| Trường | Bắt buộc | Ghi chú |
| --- | --- | --- |
| `type` | có | `"SingleChoice"` (chọn một), `"TypedAnswer"` (gõ đáp án) hoặc `"NumberAnswer"` (trả lời bằng số) |
| `prompt` | có | Câu hỏi, tối đa 1.000 ký tự |
| `options` | câu chọn | 2 đến 6 lựa chọn khác nhau, mỗi cái tối đa 300 ký tự. Câu gõ và câu số thì không có trường này |
| `answers` | có | Câu chọn: đúng **một** đáp án, chép y nguyên một lựa chọn. Câu gõ, câu số: 1 đến 10 đáp án được chấp nhận, mỗi cái tối đa 300 |
| `audioText` | không | Chữ để trình duyệt đọc thành tiếng (câu nghe), tối đa 500 |
| `explanation` | không | Giải thích, hiện sau khi nộp, tối đa 2.000 |
| `wordText` | không | Từ mà câu này kiểm tra, tối đa 200. Giúp trang gia sư biết người học hay sai từ nào |
| `passageIndex` | không | Vị trí bài đọc trong `passages`, **đếm từ 0**: bài đọc đầu tiên là `0` |

Câu gõ tự bỏ qua hoa thường, khoảng trắng thừa và dấu chấm, chấm hỏi, chấm than ở cuối, nên không cần liệt kê các cách viết đó.

### Đáp án của câu số (`NumberAnswer`)

So theo giá trị, nên chỉ cần ghi **một** cách viết: đáp án `1/2` thì người học gõ `0,5`, `0.5` hay `2/4` đều đúng.

| Viết | Nghĩa |
| --- | --- |
| `"0,5"`, `"0.5"` | Dấu phẩy và dấu chấm đều là dấu thập phân |
| `"-3"`, `"1/2"`, `"1 1/2"` | Số âm, phân số, hỗn số |
| `"2;-2"` | Nhiều số, tối đa 6; người học gõ thứ tự nào cũng đúng nhưng phải đủ |
| `"1234"` | Số lớn: không viết dấu nhóm |

- `"1.234"` **bị từ chối** vì có thể là 1234 hoặc 1,234. Viết `"1234"` hoặc `"1,234"`.
- Không ghi đơn vị (`"5 cm"`), `%`, căn hay π: ghi đơn vị trong câu hỏi. Đáp án có căn thì dùng câu chọn.
- Không có sai số: đáp án `1/3` thì `0,33` là sai. Nhận cả số làm tròn thì ghi thêm nó: `["1/3", "0,33"]`.

## Gạch chân và in đậm

Trong câu hỏi, lựa chọn, giải thích và bài đọc: `[u]gạch chân[/u]`, `[b]in đậm[/b]`. Dấu phải có đủ cặp. Không dùng trong `wordText`, `audioText` và từ vựng.

Lựa chọn có dấu thì **đáp án cũng phải có dấu y hệt**:

```json
{
  "type": "SingleChoice",
  "prompt": "Chọn từ có phần gạch chân phát âm khác các từ còn lại.",
  "options": ["s[u]ea[/u]t", "br[u]ea[/u]d", "m[u]ea[/u]t"],
  "answers": ["br[u]ea[/u]d"]
}
```

`contentMarkdown` thì dùng Markdown, không dùng hai dấu này.

## Công thức

Dùng LaTeX trong câu hỏi, lựa chọn, giải thích và bài đọc: `$...$` nằm trong dòng, `$$...$$` đứng riêng một dòng. Trong JSON, mỗi dấu `\` phải viết thành `\\`:

```json
{
  "type": "NumberAnswer",
  "prompt": "Tính $\\frac{3}{4}-\\frac{1}{4}$.",
  "answers": ["1/2"],
  "explanation": "$$\\frac{3}{4}-\\frac{1}{4}=\\frac{2}{4}=\\frac{1}{2}$$"
}
```

- Sát bên trong hai dấu `$` không để khoảng trắng: `$x$`, không phải `$ x $`. Công thức trong dòng không xuống dòng ở giữa.
- Trước `$` mở và sau `$` đóng không được là chữ số. Nhờ vậy `$5 and $10` hay `0.2$` vẫn là tiền.
- **Một dòng có hai giá tiền viết khác kiểu** (`$5 or 10$`) thì bị hiểu là công thức. Viết `\$` ở mỗi dấu đô la: `\$5 or 10\$`; trong JSON là `\\$5 or 10\\$`.
- Lựa chọn có công thức thì đáp án chép y hệt, như với hai dấu ở trên.
- `answers` của câu gõ và câu số không dùng công thức.
- `contentMarkdown` cũng nhận `$...$` và `$$...$$`, nhưng ở đó `$5 and $10` cũng bị hiểu là công thức: có tiền thì luôn viết `\$`.

## Hình

Chương có hình thì nén file `.json` cùng một thư mục tên `hinh` thành **file `.zip`**, rồi chọn file zip đó khi nhập:

```
chuong-tam-giac.zip
├── chuong-tam-giac.json      # đúng một file .json, nằm ngoài cùng
└── hinh/
    ├── tam-giac.png
    └── duong-cao.png
```

Trong chữ viết `![mô tả](hinh/ten-hinh.png)`:

```json
{
  "type": "SingleChoice",
  "prompt": "![Tam giác ABC, đáy BC nằm ngang](hinh/tam-giac.png)\nĐường cao kẻ từ A được vẽ ở hình nào?",
  "options": ["![AH vuông góc với BC](hinh/duong-cao.png)", "Không có hình nào"],
  "answers": ["![AH vuông góc với BC](hinh/duong-cao.png)"]
}
```

- Dùng được trong `contentMarkdown`, câu hỏi, lựa chọn, giải thích, tiêu đề và nội dung bài đọc. Không dùng trong từ vựng, tên bài, và đáp án của câu gõ, câu số.
- Lựa chọn là hình thì đáp án chép **y hệt**, như với hai dấu ở trên.
- Tên file phải giống hệt, kể cả chữ hoa, chữ thường. Tên có dấu tiếng Việt được, nhưng không có dấu `(` lẻ.
- **Mô tả** nói hình vẽ gì, cho người không xem được hình. Mô tả nằm trên một dòng. Có dấu `[` `]` thì phải đủ cặp và không lồng nhau: `![Đoạn [0, 1]](hinh/truc-so.png)` được, `[` lẻ thì không. Đừng để mô tả lộ đáp án.
- PNG, JPEG hoặc WebP. Web tự thu nhỏ còn cạnh dài 1600px, nên không cần chỉnh trước. Hình vẽ nên là PNG.
- File zip tối đa 20 MB, tối đa 200 hình. Hình trong zip mà không bài nào dùng thì web báo tên và bỏ qua. Hai file trùng tên thì web báo lỗi.
- Quiz không nhận hình từ địa chỉ web khác (`https://...`).
- **Ai có đường dẫn đều xem được hình.** Đừng đưa vào ảnh có thông tin riêng.

## Lỗi hay gặp

| Lỗi | Cách sửa |
| --- | --- |
| Dấu `"` nằm trong chữ | Viết `\"`: `"prompt": "Từ \"cat\" nghĩa là gì?"` |
| Xuống dòng trong chữ | Viết `\n`. Hai lần `\n\n` là sang đoạn mới |
| Dấu `\` trong chữ (công thức LaTeX) | Viết `\\`: `"$\\frac{1}{2}$"` |
| Dấu phẩy sau phần tử cuối, hoặc thiếu giữa hai phần tử | JSON không cho phép. Thông báo có ghi số dòng, nếu trình duyệt cho biết |
| Số nằm trong dấu ngoặc kép | `"passPercent": 80`, không phải `"80"` |
| Một trường viết hai lần trong cùng một chỗ | Không báo lỗi được: chỉ giá trị viết sau được dùng |
| "File này không phải UTF-8" | Lưu lại file với bảng mã UTF-8. BOM ở đầu file không sao |
| Câu hỏi hiện sai bài đọc | `passageIndex` đếm từ 0 |
| "File .json đang nằm trong thư mục con" | Mở thư mục ra, chọn file `.json` cùng thư mục `hinh` rồi mới nén, đừng nén cả thư mục ngoài |

Lỗi được ghi theo vị trí **trong file, đếm từ 1**: "Chương 2, bài 1, câu 3: ..." là câu thứ ba của bài đầu tiên trong chương thứ hai.

## Nhập lại

- Khóa đã có chương trùng tên thì cả file bị từ chối, không lưu gì. Vì vậy bấm lại sau khi mất mạng không tạo chương trùng.
- Muốn thay nội dung đã nhập: sửa thẳng trên web, hoặc xóa chương rồi nhập lại. **Xóa chương xóa luôn tiến độ, lần làm quiz và thẻ ôn của người học** với chương đó.

## Soạn quiz bằng Word hoặc Excel

Trang Quản lý → mở bài → tab "Quiz" → "Sửa quiz" (hoặc "Tạo quiz") → **Nhập từ Word, Excel**. Câu hỏi được thêm vào cuối bản nháp; xem lại rồi mới bấm "Lưu quiz". Câu nào web không chắc thì để trống đáp án và báo, không tự đoán. File `.docx` hoặc `.xlsx`, tối đa 10 MB; mỗi quiz tối đa 100 câu.

**Word** (file mẫu: [`de-mau.docx`](../frontend/public/de-mau.docx)):

```
Câu 1. She ____ to school every day.
A. go    B. goes    C. going    D. gone

Read the following passage and answer the questions from 2 to 3.
(các đoạn của bài đọc)
Câu 2. ...

ĐÁP ÁN
1.B 2.A 3.C
```

- Câu: `Câu 1.`, `Question 1.` hoặc `1.`, gõ tay hay để Word đánh số đều được. Không có lựa chọn thì thành câu gõ đáp án.
- Lựa chọn: `A.`, `A)` hoặc `(A)`, đúng thứ tự từ A, tối đa 6 (tới F); mỗi dòng một lựa chọn hoặc nhiều lựa chọn trên một dòng.
- Đáp án, chọn **một** trong ba cách: bảng đáp án ở cuối file; dòng `Đáp án: B` ngay dưới câu; hoặc đánh dấu đúng một lựa chọn (màu chữ, tô nền, in đậm, gạch chân chữ cái, dấu `*` trước chữ cái).
- Đánh dấu bằng **chữ đậm** chỉ được nhận khi ít nhất một nửa số câu chọn đáp án trong file có đúng một lựa chọn in đậm. Một lựa chọn được đánh dấu trọn mà lựa chọn khác được đánh dấu một phần thì web để trống và báo.
- Tiêu đề bảng đáp án phải có chữ như `ĐÁP ÁN`, `ANSWER KEY`. Sau dòng `HẾT` mà không có tiêu đề thì chỉ nhận đáp án là chữ cái.
- Mỗi file một đề. Có mã đề khác ở phía sau thì web chỉ đọc đề đầu và không lấy đáp án phía sau.
- Câu gõ có nhiều đáp án được chấp nhận: cách nhau bằng `;` hoặc ` / ` (có khoảng trắng hai bên).
- Bài đọc: có câu dẫn ghi rõ khoảng câu ("from 2 to 3", "từ câu 2 đến câu 3").
- Nhiều phần cùng đếm lại từ câu 1 thì bảng đáp án phải ghi tên từng phần. Đánh số liên tục cả đề là chắc nhất.
- Gạch chân một phần của từ được giữ lại. Ảnh và công thức của Word không đọc được (ảnh thì chèn trong trang soạn sau khi nhập); công thức gõ dạng `$...$` thì giữ nguyên.
- Câu không có lựa chọn luôn là câu gõ đáp án, kể cả trong Excel. Đáp án là số thì vào trang soạn đổi loại câu thành "Trả lời bằng số".
  - Đổi xong phải xem lại ô đáp án, vì khi nhập, dấu `;` và ` / ` tách thành nhiều dòng, mà **mỗi dòng là một đáp án đúng riêng**: `2; -2` thành hai dòng, nên chỉ gõ `2` cũng được tính đúng; `1 / 2` thành hai đáp án `1` và `2`.
  - Phải trả lời đủ các số thì viết chung một dòng: `2; -2`. Phân số viết liền: `1/2`.

**Excel** (file mẫu: [`de-mau.xlsx`](../frontend/public/de-mau.xlsx)): mỗi dòng một câu, dòng đầu là tên cột.

| Cột | Bắt buộc | Nội dung |
| --- | --- | --- |
| Câu hỏi | có | |
| A, B, C, D (tới F) | không | Để trống hết thì là câu gõ đáp án |
| Đáp án | có | Chữ cái, hoặc đúng chữ của lựa chọn. Câu gõ thì ghi đáp án |
| Giải thích | không | |
| Bài đọc | không | Số của bài đọc trong trang tính "Bài đọc", có các cột Số, Tiêu đề, Nội dung, Nguồn |

## Từ vựng bằng Excel

Trang Quản lý → mở bài → tab "Từ vựng" → "Sửa từ vựng" → "Nhập nhanh". File `.xlsx` tối đa 5 MB (mẫu: [`tu-vung-mau.xlsx`](../frontend/public/tu-vung-mau.xlsx)), các cột **Từ**, Phiên âm, **Nghĩa**, Ví dụ, Dạng chữ thứ hai; từ và nghĩa là bắt buộc. File có nhiều trang tính thì chọn trang cần nhập.
