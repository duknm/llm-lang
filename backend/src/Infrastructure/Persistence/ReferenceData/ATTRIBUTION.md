# Ghi công và giấy phép dữ liệu tham chiếu

## `hsk3-2026-1.json`: từ vựng HSK 3.0 cấp 1

| | |
| --- | --- |
| Nguồn | [drkameleon/complete-hsk-vocabulary](https://github.com/drkameleon/complete-hsk-vocabulary), file `complete.json` |
| Commit | `7ac65bf1a6387d35f1ade478906172a19311c7f9` |
| Lấy phần nào | Các mục có nhãn `newest-1` (nguồn ghi là danh sách theo đề cương 2026): **294 mục** |
| Giấy phép của nguồn | MIT, toàn văn ở cuối file |
| Nghĩa tiếng Anh, pinyin, chữ phồn thể, lượng từ | [CC-CEDICT](https://www.mdbg.net/chinese/dictionary?page=cc-cedict), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |

Vì chứa nội dung từ CC-CEDICT, `hsk3-2026-1.json` được phân phối theo **CC BY-SA 4.0**. Trang Ôn tập có dòng ghi công CC-CEDICT; giữ dòng này khi sửa giao diện.

Đề cương thường được nhắc tới với 300 từ, còn nguồn có 294 mục chữ khác nhau. File chỉ chứa những gì nguồn có, không tự thêm.

### Đã thay đổi gì so với nguồn

File do `scripts/build-hsk-word-list.mjs` sinh ra. Muốn sửa thì sửa script rồi chạy lại, không sửa tay.

- Chỉ giữ cấp `newest-1`, xếp theo tần suất (từ hay gặp trước), bỏ bộ thủ và các kiểu phiên âm khác pinyin.
- `textAlt` là `null` khi chữ phồn thể giống hệt chữ giản thể (你, 年, 玩, 回...).
- Mỗi mục chỉ giữ **một** dạng. Bỏ họ người, dị thể và dạng chỉ trỏ sang từ khác ("used in...", "see..."); mục nào vẫn còn nhiều âm thì chọn theo bảng `READINGS` trong script.
- Không có nghĩa tiếng Việt: `MeaningVi` để trống trong DB và sẽ bổ sung sau.

### Lý do chọn âm

- **哪里, 那里, 这里 đều ghi `lǐ`** (`nǎ lǐ`, `nà lǐ`, `zhè lǐ`). Nguồn ghi `lǐ` cho 哪里 và 这里 nhưng ghi thanh nhẹ `nà li` cho 那里. Các từ điển (國語辭典 và zdic, tra 那里 và 这里; Wiktionary, tra cả ba từ) lấy `lǐ` làm dạng chính; Wiktionary ghi `li` là biến thể thanh nhẹ. Vì vậy chỉ sửa 那里.
- **只 chọn `zhī` (隻, lượng từ)** và **喂 chọn `wèi`**: khớp với hai danh sách HSK 1 bản mới đã đối chiếu (hanyuguide.com, studycli.org).
- Các âm khác giữ nguyên cách ghi của nguồn, kể cả chỗ lệch thanh nhẹ giữa 那边 `nà bian`, 外边 `wài bian` và 这边 `zhè biān`.

## `languages.json`

Tự viết, không lấy từ nguồn ngoài.

## Thư viện tính lịch ôn

| Package | Phiên bản | Giấy phép |
| --- | --- | --- |
| [`ts-fsrs`](https://github.com/open-spaced-repetition/ts-fsrs) | 6.0.1 | MIT |
| `@open-spaced-repetition/srs-kit` (phụ thuộc của `ts-fsrs`) | 1.0.1 | BSD-3-Clause |

Toàn văn giấy phép nằm trong từng package ở `node_modules`.

## Giấy phép MIT của complete-hsk-vocabulary

> MIT License
>
> Copyright (c) 2026 Yanis Zafirópulos
>
> Permission is hereby granted, free of charge, to any person obtaining a copy
> of this software and associated documentation files (the "Software"), to deal
> in the Software without restriction, including without limitation the rights
> to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
> copies of the Software, and to permit persons to whom the Software is
> furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all
> copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
> IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
> FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
> AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
> LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
> OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
> SOFTWARE.
