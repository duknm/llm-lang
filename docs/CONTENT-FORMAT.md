# Viết file chương để nhập vào khóa học

Một file chứa một hoặc nhiều **chương**, mỗi chương có các **bài học**, mỗi bài có thể có **từ vựng** và **quiz**. Nhập ở trang Quản lý → chọn khóa → **Nhập từ file**.

- File mẫu chạy được ngay: [`frontend/public/chuong-mau.json`](../frontend/public/chuong-mau.json). Trong cửa sổ nhập cũng có nút "Tải file mẫu".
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
| `type` | có | `"SingleChoice"` (chọn một) hoặc `"TypedAnswer"` (gõ đáp án) |
| `prompt` | có | Câu hỏi, tối đa 1.000 ký tự |
| `options` | câu chọn | 2 đến 6 lựa chọn khác nhau, mỗi cái tối đa 300 ký tự. Câu gõ thì không có trường này |
| `answers` | có | Câu chọn: đúng **một** đáp án, chép y nguyên một lựa chọn. Câu gõ: 1 đến 10 đáp án được chấp nhận, mỗi cái tối đa 300 |
| `audioText` | không | Chữ để trình duyệt đọc thành tiếng (câu nghe), tối đa 500 |
| `explanation` | không | Giải thích, hiện sau khi nộp, tối đa 2.000 |
| `wordText` | không | Từ mà câu này kiểm tra, tối đa 200. Giúp trang gia sư biết người học hay sai từ nào |
| `passageIndex` | không | Vị trí bài đọc trong `passages`, **đếm từ 0**: bài đọc đầu tiên là `0` |

Câu gõ tự bỏ qua hoa thường, khoảng trắng thừa và dấu chấm, chấm hỏi, chấm than ở cuối, nên không cần liệt kê các cách viết đó.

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

Lỗi được ghi theo vị trí **trong file, đếm từ 1**: "Chương 2, bài 1, câu 3: ..." là câu thứ ba của bài đầu tiên trong chương thứ hai.

## Nhập lại

- Khóa đã có chương trùng tên thì cả file bị từ chối, không lưu gì. Vì vậy bấm lại sau khi mất mạng không tạo chương trùng.
- Muốn thay nội dung đã nhập: sửa thẳng trên web, hoặc xóa chương rồi nhập lại. **Xóa chương xóa luôn tiến độ, lần làm quiz và thẻ ôn của người học** với chương đó.
