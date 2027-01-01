# Deploy

Ba phần, đều dùng gói miễn phí: DB ở **Neon** (Singapore), API ở **Render** (Docker, Singapore), frontend ở **Cloudflare Pages**, kèm kho hình ở **Cloudflare KV**. Làm theo đúng thứ tự dưới đây vì bước sau cần địa chỉ của bước trước.

Mọi giá trị trong file này là giả. Chuỗi kết nối, `Jwt__Secret` và mật khẩu chỉ nhập trên trang của Render, không ghi vào repo, chat hay ảnh chụp màn hình.

**Đã deploy ngày 24/12/2026** (PR #10):

| Phần | Địa chỉ |
| --- | --- |
| Web | https://llmoon.pages.dev |
| API | https://llm-lang-api.onrender.com |

Tên nút trên trang của ba dịch vụ có thể đổi. Chỗ nào ghi **(kiểm tra lại)** là lấy từ tài liệu của họ, chưa tự bấm thử.

## 1. Neon (DB)

1. Tạo project ở vùng Singapore, cùng vùng với Render.
2. Mở **Connect**, **tắt Connection pooling**, rồi copy chuỗi `postgresql://...`. Host **không** được có `-pooler`: API tự chạy migration lúc khởi động, việc này cần kết nối thẳng. Neon mặc định đưa chuỗi có pooling, nên rất dễ copy nhầm.
3. Không cần tạo bảng: API tự tạo ở lần chạy đầu.

Neon free ngủ sau 5 phút không có truy vấn và cắt mọi kết nối đang mở. API đã tự bỏ kết nối rảnh trước lúc đó (xem [mục 7](#7-kết-nối-tới-neon)).

## 2. Render (API)

Tạo **Web Service** từ repo này:

| Mục | Giá trị |
| --- | --- |
| Runtime | Docker |
| Region | Singapore |
| Branch | `main` |
| Root Directory | `backend` |
| Dockerfile Path | để mặc định (`Dockerfile` trong Root Directory) |
| Instance Type | Free |
| Health Check Path | `/health` |
| Auto-Deploy | **After CI Checks Pass** |

- `/health` không đụng DB. Render gọi nó liên tục, nên nếu có truy vấn thì Neon không bao giờ ngủ và sẽ hết giờ compute miễn phí.
- Chỉ sửa frontend thì Render không deploy lại, **vì Root Directory là `backend`**: Render chỉ tự deploy khi commit có đổi file trong thư mục đó. Việc này không liên quan tới CI.
- "After CI Checks Pass" chỉ quyết định *lúc nào* deploy: đợi CI của commit đó xanh. Commit không có lần chạy CI nào thì Render bỏ qua (theo tài liệu của Render); commit đổi `backend/` thì luôn có CI backend. Cần deploy lại mà không đổi code thì bấm deploy tay.
- Chỉ chạy **một** instance: bộ đếm rate limit nằm trong RAM, và migration chạy lúc khởi động.

### Biến môi trường của API

| Biến | Giá trị |
| --- | --- |
| `PORT` | `8080`. Render mặc định là 10000, còn API luôn nghe ở 8080 |
| `ConnectionStrings__Default` | **Bí mật.** Chuỗi copy ở bước 1, **không** có dấu ngoặc kép |
| `Jwt__Secret` | **Bí mật.** Chuỗi ngẫu nhiên từ 32 ký tự. Lệnh tạo ở ngay dưới bảng. Đổi giá trị này thì mọi người phải đăng nhập lại |
| `Database__AutoMigrate` | `true` để tự áp migration lúc khởi động. Không seed dữ liệu mẫu |
| `Bootstrap__AdminEmail`, `Bootstrap__AdminPassword` | Admin đầu tiên, mật khẩu 12–100 ký tự. Chỉ có tác dụng khi DB chưa có Admin; **tạo xong thì xóa biến mật khẩu**. Không thấy Admin thì tìm cảnh báo `First admin not created` trong log |
| `Cors__AllowedOrigins` | Chưa đặt ở bước này, xem [bước 4](#4-quay-lại-render-đặt-cors) |
| `Proxy__ForwardLimit` | **`3`, bắt buộc trên Render.** Thiếu biến này thì code dùng mặc định `1` và rate limit đăng nhập **không chặn được ai**. Giá trị sai (kể cả chuỗi rỗng) thì API dừng lúc khởi động. Số đo ở [mục 6](#6-số-proxy-trước-api) |
| `ASPNETCORE_ENVIRONMENT` | Không cần đặt (mặc định `Production`). **Không đặt `Development`**: sẽ tạo tài khoản mẫu có mật khẩu công khai |

Tạo `Jwt__Secret` ngẫu nhiên (chạy được trên Windows PowerShell 5.1), rồi copy thẳng vào trang Render, không lưu ra file:

```powershell
$b = New-Object byte[] 48; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b)
```

Deploy xong, mở `https://<tên-api>.onrender.com/health`: phải thấy `Healthy`.

Trong log, các dòng sau là bình thường:
- `ERR Failed executing DbCommand ... __EFMigrationsHistory`, chỉ ở lần đầu với DB trống.
- `Cannot load library libgssapi_krb5.so.2`: thư viện đăng nhập Kerberos, không dùng.
- `WRN Storing keys in a directory ... DataProtection-Keys`: app dùng JWT, không dùng các khóa này.

## 3. Cloudflare Pages (frontend)

Tạo project **Pages** (không phải Workers) nối với repo. Trang tạo ứng dụng của Cloudflare mặc định dẫn sang **Workers**: phải tìm link chuyển sang Pages trên trang đó.

**Chọn tên project cẩn thận:** địa chỉ `<tên>.pages.dev` không đổi được sau khi tạo.


| Mục | Giá trị |
| --- | --- |
| Production branch | `main` |
| Root directory | `frontend` |
| Build command | `npm run build` |
| Build output directory | `dist` |

| Biến lúc build | Giá trị |
| --- | --- |
| `NODE_VERSION` | `24` (`ts-fsrs` 6 yêu cầu Node >= 24). Đặt cho **cả Production và Preview**, nếu không bản preview build bằng Node mặc định của Pages |
| `VITE_API_BASE_URL` | `https://<tên-api>.onrender.com`, **không** có `/api` ở cuối |

- **Biến `VITE_*` là công khai**: giá trị nằm trong file JavaScript mà ai cũng tải được. Không bao giờ đặt bí mật vào đó.
- Giá trị được ghi vào bundle lúc build. Đổi biến thì phải build lại.
- Không thêm `404.html` hay `_redirects`: khi không có `404.html`, Pages tự trả `index.html` cho mọi đường dẫn, nhờ vậy F5 ở trang con vẫn chạy.
- `frontend/public/_headers` chặn trang khác nhúng web này vào khung (`X-Frame-Options: DENY`).

### Kho hình (Cloudflare KV)

Từ giai đoạn 10H2. Hình trong bài giảng và quiz nằm ở KV, do Function `frontend/functions/images` trả ra trên chính địa chỉ của web. **Làm trước khi merge 10H2**: kho chỉ có tác dụng từ lần deploy **sau** khi gắn. Đã merge mà chưa gắn thì gắn rồi bấm deploy lại; trong lúc đó tải hình báo "Kho hình chưa được cài đặt", phần còn lại của web vẫn chạy.

Tên nút dưới đây lấy từ tài liệu của Cloudflare **(kiểm tra lại)**:

1. Trang Cloudflare → **Storage & Databases** → **KV** → tạo một namespace, vd `llmoon-images`.
2. Project Pages → **Settings** → **Bindings** → **Add** → **KV namespace**. Variable name: `IMAGES` (đúng chữ hoa). Chọn namespace vừa tạo.
3. **Chỉ gắn cho Production, không gắn cho Preview.** Bản preview tải hình thì báo 503, nên không đụng tới kho thật.
4. Cũng ở Settings: biến `VITE_API_BASE_URL` của Production phải đang có. Function đọc chính biến này lúc chạy để hỏi API về quyền.

- **Không thêm `wrangler.toml`** vào repo: có file đó thì Pages lấy cấu hình trong file, bỏ qua cấu hình đặt trên trang.
- **Giới hạn miễn phí** (tra ngày 30/12/2026): KV 1 GB; mỗi ngày 100.000 lượt đọc, 1.000 ghi, 1.000 xóa, 1.000 liệt kê. Function 100.000 request mỗi ngày, 10 ms CPU mỗi request. Vượt thì lỗi tới hôm sau, không mất tiền. Chỉ `/images` gọi Function (`frontend/public/_routes.json`), các trang khác không tốn lượt.
- **1.000 lượt ghi là của cả web trong một ngày**, mỗi hình tải lên tốn một lượt. 5 file zip đầy 200 hình là hết. Hình được ghi ngay lúc chèn, chưa cần bấm Lưu, nên chèn rồi bỏ cũng tốn lượt.
- 1 GB là khoảng 5.000 hình 200 KB. Xem đã dùng bao nhiêu và dọn hình thừa ở trang **Hình ảnh** (Admin).

## 4. Quay lại Render đặt CORS

Đặt `Cors__AllowedOrigins` là địa chỉ của Pages (bản đang chạy: `https://llmoon.pages.dev`), rồi deploy lại API.

- Nhiều địa chỉ thì cách nhau bằng dấu phẩy: `https://llm-example.pages.dev,https://www.example.com`.
- Phải có `https://`, không có đường dẫn, không có `*`. Sai thì API dừng lúc khởi động và ghi rõ giá trị sai trong log. Dấu `/` cuối, chữ hoa trong tên miền và cổng mặc định được tự chuẩn hóa.
- Không đặt thì trình duyệt chặn mọi request từ Pages.
- Bản preview của Pages (`https://<mã>.llm-example.pages.dev`) là origin khác, nên không gọi được API. Đây là chủ ý: bản preview dùng chung DB thật.

## 5. Kiểm tra sau deploy

Kết quả trên web thật ngày 24/12/2026:

| Việc | Kết quả |
| --- | --- |
| CORS và preflight từ Pages sang Render | Đạt |
| `X-Frame-Options`, `X-Content-Type-Options: nosniff`, `Referrer-Policy` trên Pages | Đạt |
| F5 ở `/courses` | Đạt |
| Rate limit đăng nhập với `Proxy__ForwardLimit=3` | Đạt, số đo ở [mục 6](#6-số-proxy-trước-api) |
| Trang hiện gì khi API đang ngủ (bước 7) | Đạt: sau hơn 15 phút không dùng, trang hiện "Máy chủ đang khởi động, có thể mất khoảng 1 phút", chờ khoảng 1 phút rồi chạy bình thường. Chưa đo tab Network nên không kết luận Render giữ request hay trả 502/503 |
| Trang Ôn tập | Đạt |
| Xóa `Bootstrap__AdminPassword` trên Render | Đã xóa |
| Auto-Deploy trên Render | Đã là "After CI Checks Pass" |
| Người ở mạng khác có đăng nhập được khi một người đang bị chặn không | **Chưa biết** |

Các bước, làm lại sau mỗi lần đổi hạ tầng:

1. Mở trang Pages, đăng nhập bằng Admin, tạo một khóa thử, lưu từ, làm quiz, F5 ở một đường dẫn con (vd `/courses`). Thử xong thì xóa khóa thử ở trang Quản lý.
2. Đăng nhập được rồi thì xóa `Bootstrap__AdminPassword` trên Render.
3. Tab Network của trình duyệt: request `/api/...` đi tới địa chỉ Render, response có `Access-Control-Allow-Origin`.
4. Response của trang Pages có `X-Frame-Options: DENY`, `X-Content-Type-Options` và `Referrer-Policy`.
5. Runtime .NET phải từ 10.0.16 (bản cũ hơn có lỗ hổng từ chối dịch vụ). Image lấy bản `aspnet:10.0` hiện có lúc build. Xem bản đó là bao nhiêu, trên máy mình:

   ```powershell
   docker run --rm --pull always mcr.microsoft.com/dotnet/aspnet:10.0 dotnet --list-runtimes
   ```

6. Đo lại [số proxy](#6-số-proxy-trước-api).
7. **API ngủ:** không mở web hơn 15 phút, rồi mở lại với tab Network đang bật. Xem Render làm gì trong lúc API khởi động:
   - *Giữ request chờ rồi trả 200:* đúng như code đang giả định. Trang hiện "Máy chủ đang khởi động" rồi tự chạy tiếp.
   - *Trả ngay 502/503 không có header CORS:* trình duyệt chỉ báo lỗi mạng, người dùng thấy "Không kết nối được máy chủ" và phải bấm "Thử lại". Khi đó cần chỉnh cách thử lại ở frontend.

   Ghi kết quả vào bảng ở đầu mục này.
8. **Hình ảnh** (từ 10H2, **chưa thử trên web thật**): đăng nhập bằng Author, chèn một hình vào quiz của khóa thử, lưu, mở quiz ở máy khác: phải thấy hình. Mở thẳng địa chỉ `/images/...` của hình: `Content-Type` là hình, `Cache-Control` có `immutable`. Vào trang Hình ảnh bằng Admin: thấy tổng số và dung lượng.
9. **Sổ câu sai** (từ 10C1, **chưa thử trên web thật**): bằng tài khoản người học, làm sai một câu của khóa thử, bấm "Sổ câu sai" ở kết quả, làm lại câu đó: phải thấy "Đúng" và giờ làm lại. Trang chủ có dòng "Bạn có N câu sai cần làm lại" khi còn câu tới lượt.
10. **Ghép đề và in đề** (từ 10C2, **chưa thử trên web thật**): bằng Author, tab Bài tập, bấm "Ghép đề", lưu nháp, lấy vài câu, đổi một câu, lưu. Rồi bấm "In đề", xem hộp thoại in: có hình, công thức, chữ Hán, không có địa chỉ web và đáp án.

## 6. Số proxy trước API

**Trên Render, `Proxy__ForwardLimit` phải là `3`.** Mặc định trong code giữ là `1`. Đo từ máy thật ngày 24/12/2026:

| `Proxy__ForwardLimit` | Đăng nhập sai liên tục |
| --- | --- |
| `1` (không đặt) | 12 lần đều 401: không chặn được |
| `3` | Từ lần 11 trở đi 429; thêm `X-Forwarded-For` giả vẫn 429 |

**API chỉ an toàn khi chỉ truy cập được qua proxy.** Với `Proxy__ForwardLimit = N`, API lấy mục thứ N tính từ phải của `X-Forwarded-For` làm IP của client (N = 1 là mục ngoài cùng bên phải), vì N mục cuối do N proxy đứng trước API ghi. Header có ít hơn N mục thì lấy mục ngoài cùng bên trái. Nếu API lộ trực tiếp ra Internet, client tự ghi được header này, giả mạo IP và vượt qua rate limit. Đặt cao hơn số proxy thật cũng gây lỗi tương tự.

Render không công bố số proxy, nên con số 3 là kết quả đo và có thể đổi. **Đo lại** khi đổi nơi chạy API, hoặc khi thấy rate limit không còn chặn:
1. Đăng nhập sai 12 lần liền từ một máy: từ lần 11 phải nhận 429. **Không bao giờ thấy 429** là giá trị đang quá thấp: tăng thêm 1, deploy rồi thử lại.
2. Khi đang bị 429, gửi lại **từ chính máy đó** kèm header `X-Forwarded-For` giả, thẳng tới địa chỉ Render: phải vẫn 429. Ra 401 nghĩa là API đã tin IP giả, tức giá trị đang quá cao.

   ```powershell
   '{"email":"khong-co@example.com","password":"mat-khau-gia"}' | curl.exe -s -o NUL -w "%{http_code}\n" -H "Content-Type: application/json" -H "X-Forwarded-For: 203.0.113.7" --data-binary "@-" https://<tên-api>.onrender.com/api/auth/login
   ```

   Không thử bằng trình duyệt được: `X-Forwarded-For` không nằm trong các header CORS cho phép, nên trình duyệt chặn request trước khi gửi.
3. Khi máy đó đang bị 429, một máy ở mạng khác (vd 4G) phải vẫn đăng nhập được. **Bước này chưa thử trên web thật.**

## 7. Kết nối tới Neon

Neon free ngủ sau 5 phút không có truy vấn và cắt mọi kết nối đang mở. API tự thêm `Connection Idle Lifetime=60` vào chuỗi kết nối (nếu chuỗi chưa đặt) để pool bỏ kết nối rảnh trước lúc đó.

Đo ngày 23/12/2026 với image thật và Postgres 17 trên máy local (chưa đo với Neon):

| Trường hợp | Kết quả |
| --- | --- |
| Mặc định của API (60 giây), 10 lần đo | Kết nối rảnh cuối cùng bị bỏ sau 45 đến 92 giây |
| Đặt `Connection Idle Lifetime=300`, 1 lần đo | Bị bỏ sau 298 giây, sát lúc Neon ngủ |
| DB cắt kết nối sau khi pool đã trống | 3 request kế tiếp đều 200 |
| DB cắt kết nối khi pool còn kết nối rảnh, gửi lần lượt | Request đầu lỗi 500, các request sau 200 |
| Như trên, gửi 20 request cùng lúc | 12 request lỗi 500, 8 request 200, sau đó bình thường |

- Muốn đổi thì dùng chuỗi dạng key=value và tự đặt `Connection Idle Lifetime` (giây). Chuỗi `postgresql://` chỉ được đọc `sslmode` và `channel_binding`.
- **Không đặt `Minimum Pool Size` hay `Keepalive`**: cả hai giữ kết nối sống tới lúc Neon cắt.

## 8. Cập nhật bản mới

**PR có migration thì sao lưu Neon trước khi merge**, vì merge xong là API tự áp migration. Cách làm: phần "Tự sao lưu" ở [mục 10](#10-sao-lưu-và-lấy-lại-dữ-liệu). PR có file mới trong `backend/src/Infrastructure/Persistence/Migrations/` là có migration.

Merge vào `main` là hai bên tự deploy, **riêng rẽ và không cùng lúc**: Pages build ngay, còn Render đợi CI rồi mới build image. PR không đổi gì trong `backend/` thì chỉ có Pages deploy.

PR đổi hợp đồng API thì trong vài phút hai bên có thể lệch nhau (frontend mới gọi API cũ hoặc ngược lại). Đợi cả hai xong rồi F5 lại. Tab đang mở từ trước vẫn chạy bản cũ cho tới khi F5.

## 9. Quay lại bản trước

- **Frontend:** Pages → Deployments → chọn bản production cũ → Rollback.
- **API:** Render → Events hoặc Deploys → Rollback. Gói free chỉ quay lại được **2 bản gần nhất** (kiểm tra lại). Cũ hơn thì revert commit trên `main`.
- Rollback có thể tắt tự deploy (kiểm tra lại trong Settings), nên sửa xong nhớ bật lại.
- **DB không quay lại theo code.** Migration đã áp vẫn còn. Bản cũ chạy được hay không tùy migration: thêm bảng hoặc cột thường không sao, xóa hoặc đổi tên thì bản cũ sẽ lỗi. Khi đó sửa tiếp bằng migration mới, không sửa DB bằng tay.
- PR đổi hợp đồng API thì quay lại **cả hai** bên.

### Quay lại bản trước giai đoạn 10C2 (ghép đề, in đề)

Không có migration. Lùi một bên hay cả hai bên đều được: đề đã ghép là quiz bình thường. Giao diện mới gặp API cũ thì các nút ghép đề ẩn đi, in đề vẫn chạy (đã thử ngày 01/01/2027 với API của commit `4eee130`).

### Quay lại bản trước giai đoạn 10C1 (Sổ câu sai)

Có migration `AddMistakeAnswers`: **sao lưu Neon trước khi merge** (mục 8). Nó chỉ thêm một bảng `mistake_answers`. Lùi một bên hay cả hai bên đều được, không cần chuẩn bị. Đã chạy thử ngày 31/12/2026 với API của `main` (commit `51b6119`) trên schema mới: nộp quiz, xóa quiz và xóa tài khoản chạy bình thường.

- Trong lúc chạy bản cũ, Sổ câu sai ẩn đi, lượt làm lại đã lưu còn nguyên. Các câu làm sai trong lúc đó vẫn vào sổ khi lên lại bản mới, vì sổ tính từ lần làm quiz.
- API cũ không biết bảng mới, nên trang Hình ảnh của Admin có thể coi là thừa một hình chỉ còn trong lượt làm lại. **Đừng dọn hình khi đang chạy API cũ.**
- **Không chạy Down** của migration này: Down xóa mọi lượt làm lại.
- Giao diện mới gặp API cũ: mục "Câu sai" và dòng ở trang chủ ẩn đi, trang sổ báo "Máy chủ đang cập nhật".

### Quay lại bản trước giai đoạn 10H2 (hình ảnh)

Không có migration. Lùi một bên hay cả hai bên đều được, **không mất gì**: hình vẫn nằm trong KV, mã hình vẫn nằm trong chữ. Lên lại bản mới thì hiện lại. Đừng xóa namespace KV. Đo ngày 30/12/2026 với bản của `main` (commit `dad8300`):

| Trường hợp | Kết quả |
| --- | --- |
| Giao diện cũ, quiz có hình | Hiện nguyên mã `![mô tả](/images/...)`, vẫn trả lời được. Câu hỏi về hình thì người học không làm được |
| Giao diện cũ, bài giảng có hình | Hình không tải được, chỉ còn mô tả (lùi giao diện là lùi luôn Function) |
| API cũ, giao diện mới | Tải và xem hình bình thường. Trang Hình ảnh báo "Máy chủ đang cập nhật", không xóa được gì |

Tab mở từ trước khi lên bản mới cũng là giao diện cũ cho tới khi tải lại trang.

### Quay lại bản trước giai đoạn 10H1 (Toán)

Không có migration. **Lùi API khi đã có câu trả lời bằng số thì một số trang lỗi 500**, vì bản cũ không biết loại câu `NumberAnswer`. Đo ngày 30/12/2026 với API của `main` (commit `d516b43`), Postgres 17:

| Chỉ hỏng ở quiz hoặc bài về nhà **có câu số** (500) | Vẫn chạy |
| --- | --- |
| Mở và nộp quiz, mở, nộp và xem kết quả bài về nhà | Danh sách khóa, trang khóa, bài học, hồ sơ, danh sách bài về nhà, thẻ ôn |
| Trang soạn quiz, soạn đề bài về nhà, giao bài từ quiz đó | Khu Quản lý, danh sách học viên, một học viên, câu cả lớp còn yếu, danh sách bài tập |
| Thống kê một quiz, kết quả bài về nhà, một lần làm | Mọi quiz không có câu số; xóa khóa có câu số |

- Nên sửa tiếp trên bản mới thay vì lùi. Phải lùi API thì chuyển câu số thành câu gõ, bằng Neon SQL Editor, **sau khi sao lưu**. Lưu danh sách `id` trước, vì chuyển xong thì không còn biết câu nào là câu số:

  ```sql
  SELECT id FROM quiz_questions WHERE type = 'NumberAnswer';
  UPDATE quiz_questions SET type = 'TypedAnswer' WHERE type = 'NumberAnswer';
  ```

  Đã chạy thử trên database tạm: các trang ở cột trái mở lại được. Trong lúc đó `0,5` và `1/2` không còn được tính là như nhau. Lên lại bản mới thì chuyển các `id` đó về `NumberAnswer`.
- Khóa không gắn ngôn ngữ vẫn mở và học được. API cũ không cho lưu lại thông tin của khóa đó khi chưa chọn ngôn ngữ (400).
- **Không lùi riêng giao diện khi đã có câu số.** Phải chuyển câu số thành câu gõ trước, bằng câu SQL ở trên, như khi lùi API. Giao diện cũ (suy từ code của `main`, commit `d516b43`, chưa chạy thử):
  - Người học không gõ được gì vào câu số: ô luôn trống, và bài nộp lên để trống câu đó nên bị tính sai.
  - Trang soạn không hiện đáp án của câu số và không cho lưu quiz đó khi chưa sửa lại câu này. Sửa thì phải nhập lại đáp án từ đầu.
  - Công thức hiện nguyên mã `$...$`.
- **Tab mở từ trước khi lên bản mới cũng là giao diện cũ** cho tới khi tải lại trang. Vì vậy sau khi deploy, nhắc người học và người soạn tải lại trang trước khi dùng câu số đầu tiên.
- Giao diện mới gặp API cũ: lưu câu số, nhập chương có câu số và lưu khóa không gắn ngôn ngữ đều bị từ chối (400), không lưu gì.

### Quay lại bản trước giai đoạn 10E (bài về nhà)

Có migration `AddAssignments`: **sao lưu Neon trước khi merge** (mục 8). Lùi một bên hay cả hai bên đều được, không cần chuẩn bị. Đã chạy thử với API của `main` trước 10E (commit `efb50ba`) trên schema mới: làm, soạn, xóa quiz và các trang của lớp chạy bình thường, không đếm nhầm bài về nhà.

- Trong lúc chạy bản cũ, bài về nhà **ẩn đi nhưng dữ liệu còn nguyên**: đề, hạn, bài đã nộp. Lên lại bản mới thì hiện lại. Hạn nộp vẫn trôi, nên có thể phải gia hạn.
- Xóa khóa học bằng API cũ thì bài về nhà của khóa đó mất theo.
- API cũ không nhận ra lần nộp lặp, nên nộp lại sau khi mất phản hồi có thể ra hai lần làm như trước.
- **Không chạy Down** của migration này: Down xóa hết bài về nhà, gồm đề và bài đã nộp.
- Giao diện mới gặp API cũ: khung "Bài cần nộp", nhóm "Bài về nhà" và nút "Giao bài" ẩn đi, quiz trong chương vẫn nộp được.

### Quay lại bản trước giai đoạn 10D1 (đặt lại, đổi mật khẩu, xóa tài khoản)

Lùi một bên hay cả hai bên đều được, không cần chuẩn bị. Bản cũ đăng ký và đăng nhập được trên schema mới, kể cả bằng mật khẩu đã đổi (đã chạy thử với API của `main`). Khóa đã chuyển sang Admin vẫn là của Admin.

- **Lùi API thì token đã bị đăng xuất dùng lại được** cho tới khi hết hạn (7 ngày), vì bản cũ không xem số phiên. Ai được đặt lại mật khẩu vì bị lộ thì người đang giữ token cũ vào lại được. Muốn chặn chắc chắn thì đổi `Jwt__Secret` trên Render: **mọi người** phải đăng nhập lại.
- **Không chạy Down** của migration `AddUserSessionVersion`: Down xóa số phiên, lên lại bản mới thì ai cũng về 0. Token cũ khi đó dùng lại được, còn người đã đổi mật khẩu thì bị đăng xuất.
- Giao diện mới gặp API cũ: đổi, đặt lại mật khẩu và xóa tài khoản báo máy chủ đang cập nhật, không đổi gì.

### Quay lại bản trước giai đoạn 9B (nhập chương từ file)

Lùi một bên hay cả hai bên đều được, không có migration. Chương đã nhập là dữ liệu bình thường, bản cũ đọc và sửa được như chương soạn tay (cùng bảng, cùng cách lưu; suy từ code, chưa chạy thử chiều này). Giao diện mới gặp API cũ thì nút "Nhập từ file" báo máy chủ đang cập nhật và không lưu gì (đã chạy thử với API của `main`, commit `bc07aa2`).

### Quay lại bản trước giai đoạn 9A (bài đọc, thi tính giờ)

Lùi được một bên hay cả hai bên. Quiz thường không bị ảnh hưởng. Với quiz có bài đọc hoặc giới hạn thời gian, trong lúc chạy bản cũ:

- API cũ: người học **thấy câu hỏi mà không thấy bài đọc**, không có đồng hồ. Giao diện cũ còn hiện nguyên chữ `[u]`, `[b]`.
- **Không sửa các quiz đó.** API cũ không biết bài đọc nên có thể làm các câu cùng bài không còn đứng liền nhau. Chuyển khóa có đề thi về Nháp thì chắc hơn; khi đó người đã ghi danh cũng tạm không học được.

Chỉ lùi frontend, giữ API mới thì sửa quiz có bài đọc bị chặn (409), không mất gì.

**Không chạy Down** của migration `AddQuizPassages`: Down xóa mọi bài đọc và giới hạn thời gian. Bản cũ chạy được trên schema mới, lên lại bản mới thì bài đọc hiện lại.

Đo ngày 28/12/2026: API của `main` trước 9A (commit `6f850e0`), bản sao của database dev với schema mới:

| Việc trên bản cũ | Kết quả |
| --- | --- |
| Đăng nhập, mở bài, đọc và lưu quiz thường | Chạy bình thường |
| Làm quiz có bài đọc | Đủ câu, nộp và chấm được, không thấy bài đọc và đồng hồ |
| Đổi thứ tự hoặc xóa câu của quiz có bài đọc | Lưu được, câu cùng bài bị tách ra. Bản mới hiện bài đọc ở từng đoạn câu; mở trình soạn rồi lưu lại thì gom lại, bài đọc không còn câu bị xóa |
| Giao diện mới: trình soạn của quiz đã có | Ẩn bài đọc và giới hạn thời gian, lưu được phần còn lại |
| Giao diện mới: tạo quiz có giới hạn thời gian | Câu hỏi được lưu, báo lỗi đỏ là giới hạn chưa được lưu, trang soạn còn mở để lưu lại |

### Quay lại bản trước giai đoạn 8D (chọn dạng chữ)

Lùi một bên hay cả hai bên đều được, không cần chuẩn bị gì. (Chỉ lùi frontend, giữ API mới: suy từ code, chưa chạy thử.) Trong lúc chạy bản cũ, mọi người thấy cả hai dạng chữ và khung "Dạng chữ" trong hồ sơ biến mất. Lựa chọn đã lưu vẫn nằm trong DB, lên lại bản mới thì có tác dụng lại.

**Không chạy Down** của migration `AddWordForms`: Down xóa bảng `user_word_forms`, mất lựa chọn của mọi người. Bản cũ chạy được trên schema mới.

Đo ngày 26/12/2026: API của `main` trước 8D (commit `8b7c8e6`), bản sao của database dev với schema mới, một người đã chọn Phồn thể:

| Việc trên bản cũ | Kết quả |
| --- | --- |
| Khởi động, đăng nhập, hồ sơ, mở bài và quiz, lấy thẻ ôn, trang gia sư, lưu danh sách từ | Chạy bình thường |
| Lựa chọn và tên dạng chữ đã có trong DB | Giữ nguyên |
| Giao diện mới: hồ sơ, bảng từ, thẻ ôn | Khung "Dạng chữ" tự ẩn, hiện cả hai dạng, không lỗi console |
| Lưu lựa chọn từ một tab còn mở bản mới | 404, không lưu gì |

### Quay lại bản trước giai đoạn 8C (khóa Riêng tư)

> **API cũ không biết chế độ Riêng tư.** Lùi API mà chưa làm các bước dưới đây thì mọi khóa Riêng tư đang xuất bản **hiện ra cho tất cả mọi người**, và ai cũng ghi danh được mà không cần mã.

Làm **trước** khi lùi API, **khi giao diện mới còn chạy**: giao diện cũ không cho biết khóa nào là Riêng tư.

1. Đăng nhập bằng **Admin**, mở trang Quản lý (Admin thấy khóa của mọi Author). **Ghi lại** tên khóa và **tên tác giả** của các khóa có cả hai nhãn "Riêng tư" và "Đã xuất bản".
2. Bấm **Chuyển về Nháp** ở từng khóa đó. Khi khóa ở Nháp, **người đã ghi danh cũng không học được** và thẻ ôn của khóa tạm ẩn, nên báo trước cho lớp.
3. Mở trang Khóa học ở cửa sổ ẩn danh, và xem lại trang Quản lý: không còn khóa nào vừa "Riêng tư" vừa "Đã xuất bản".
4. Lùi API rồi lùi frontend, F5 các tab đang mở.

Chỉ lùi frontend, giữ API mới thì khóa Riêng tư vẫn được bảo vệ, không cần các bước trên.

**Trong lúc chạy bản cũ:** không xuất bản lại các khóa đó, và báo các Author khác cũng vậy. **Không chạy Down** của migration `AddCourseVisibility`: Down xóa hai cột, mất luôn thông tin khóa nào là Riêng tư và mã mời. Bản cũ chạy được trên schema mới.

**Lên lại bản mới:** xuất bản lại các khóa đã ghi ở bước 1. Nếu trước đó có khóa Riêng tư nào từng bị lộ, mở tab Học viên của khóa đó (khu Quản lý) và xóa người lạ: ai đã ghi danh lúc chạy bản cũ thì **vẫn còn trong lớp**.

**Dự phòng, chỉ khi không vào được giao diện:** chạy SQL thay cho bước 1 và 2. Kiểm tra **đúng database** trước (đúng project và nhánh trên Neon; câu đầu tiên phải ra tên database của web thật và số khóa đúng như trên web).

```sql
SELECT current_database(), count(*) FROM courses;
```

Lấy danh sách và **lưu lại trước**, vì sau câu `UPDATE` không còn biết khóa nào đang xuất bản:

```sql
SELECT c.id, c.slug, c.title, u.display_name AS author
FROM courses c JOIN users u ON u.id = c.owner_id
WHERE c.visibility = 'Private' AND c.status = 'Published'
ORDER BY c.slug;
```

```sql
UPDATE courses SET status = 'Draft' WHERE visibility = 'Private' AND status = 'Published';
```

Số dòng `UPDATE` báo phải bằng số dòng của danh sách vừa lưu.

Đo ngày 25/12/2026: API của `main` trước 8C (commit `57b1b23`), bản sao của database dev với schema mới, một khóa Riêng tư:

| Việc trên bản cũ | Kết quả |
| --- | --- |
| Khởi động, đăng nhập, danh sách, trang Quản lý | Chạy bình thường |
| Khách hoặc Author khác mở khóa Riêng tư đang xuất bản | **Lộ**: có trong danh sách, chi tiết trả 200 |
| Người lạ ghi danh khóa Riêng tư bằng slug, không có mã | **Vào được** (200), rồi mở được bài, quiz và thêm được thẻ ôn |
| Người đó sau khi lên lại bản mới | **Vẫn ở trong lớp**, phải xóa tay |
| Mã mời | Không lộ: API cũ không trả mã |
| Khóa Riêng tư đã về Nháp | Không lộ: không có trong danh sách, chi tiết, bài học và ghi danh đều 404, kể cả người đã ghi danh |
| Sửa khóa Riêng tư, xuất bản, chuyển về Nháp | Được. Trong DB vẫn là Riêng tư, mã giữ nguyên |
| Tạo khóa mới, chọn Riêng tư | Tạo được nhưng thành **Công khai**, không báo lỗi. Giao diện mới thì ẩn lựa chọn này hoặc báo lỗi đỏ sau khi lưu |
| `/join`, xem và đổi mã, xóa khỏi lớp | Không có (405, 404, 405). Giao diện mới ở `/join` báo máy chủ đang cập nhật |

### Quay lại bản trước giai đoạn 8B2 (thẻ ôn từ bài học)

**Lùi cả frontend lẫn API**, rồi F5 các tab đang mở. Chỉ lùi API mà giữ giao diện mới thì:
- Author lưu từ là mất thẻ của cả bài mà **không được hỏi trước**: giao diện mới tin rằng id được giữ, còn API cũ bỏ qua id.
- Người đang ôn từ của khóa bấm chấm thì gặp lỗi 500.
- Khung thêm từ, mục "Từ trong khóa học" và nút nghe biến mất, người học không biết vì sao.

Chỉ rollback code. **Không chạy Down** của migration `AddLessonWordReviewCards`: Down xóa mọi thẻ từ bài học cùng nhật ký ôn. Bản cũ chạy được trên schema mới.

**Trong lúc chạy bản cũ, Author không được lưu danh sách từ**, kể cả khi đã lùi cả hai bên: API cũ xóa hết từ rồi chèn lại, nên thẻ ôn của cả bài đó mất, kể cả khi không sửa gì. Vì vậy nên sửa tiếp bằng bản mới nếu được.

Đo ngày 24/12/2026: API của `main` trước 8B2, bản sao của database dev với schema mới, một người học có 6 thẻ từ bài học và 4 thẻ HSK:

| Việc trên bản cũ | Kết quả |
| --- | --- |
| Khởi động, `Database__AutoMigrate` tắt và bật | Chạy bình thường, không đụng tới migration mới |
| Danh sách bộ từ, lấy thẻ theo bộ từ, chấm thẻ HSK, thêm từ mới | Đúng. Thẻ từ bài học vẫn tính vào hạn mức 10 thẻ mới/ngày |
| Lấy thẻ đến hạn **không** lọc bộ từ | `total` là 10 nhưng chỉ trả 4 thẻ. Giao diện luôn lọc theo bộ từ nên không gặp |
| Chấm một thẻ từ bài học | Lỗi 500, không lưu gì. Chỉ gặp ở tab còn mở phiên ôn từ trước khi quay lại |
| Mở bài học, trang Ôn tập bằng giao diện mới | Khung thêm từ, mục "Từ trong khóa học" và nút nghe tự ẩn, không báo lỗi |
| Author lưu lại danh sách từ của một bài, không sửa gì | Thẻ của bài đó mất hết; thẻ HSK và thẻ của bài khác còn nguyên |

Lên lại bản mới thì các thẻ còn lại hiện ra như cũ.

## 10. Sao lưu và lấy lại dữ liệu

**Neon tự giữ:** gói free chỉ giữ lịch sử **6 giờ** (tối đa 1 GB thay đổi, kiểm tra lại). Lỡ xóa hay sửa nhầm thì làm ngay:
1. Dừng ghi thêm: Render → Suspend service.
2. Neon → Backup & Restore: tạo một **nhánh mới** từ thời điểm trước khi hỏng, mở xem dữ liệu có đúng không.
3. Đúng rồi mới khôi phục nhánh chính về thời điểm đó. Mọi thay đổi sau thời điểm này sẽ mất.
4. Bật lại API, kiểm tra `/health` và đăng nhập.

**Tự sao lưu:** 6 giờ là quá ngắn, nên sao lưu mỗi tuần và trước mỗi PR có migration. Cần `pg_dump` cùng phiên bản lớn với Neon hoặc mới hơn. Dùng chuỗi **kết nối thẳng**, host **không** có `-pooler` (cách lấy ở [mục 1](#1-neon-db)); `pg_restore` ở dưới cũng vậy. Nhập chuỗi khi được hỏi, không gõ thẳng vào lệnh, để nó không nằm trong lịch sử PowerShell. Lệnh dưới đây che chữ khi nhập, vì chuỗi có mật khẩu:

```powershell
$env:NEON_URL = [Net.NetworkCredential]::new('', (Read-Host "Chuoi ket noi Neon" -AsSecureString)).Password
```

```powershell
pg_dump $env:NEON_URL --format=custom --no-owner --file "llm-backup.dump"
```

File này chứa email và mật khẩu đã hash của mọi người: cất ngoài repo, không gửi cho ai.

Sao lưu xong thì xóa biến:

```powershell
Remove-Item Env:NEON_URL -ErrorAction SilentlyContinue
```

**Hình ảnh không nằm trong bản sao lưu này.** Database chỉ có đường dẫn, hình nằm ở Cloudflare KV và KV không có lịch sử để lấy lại. Vì vậy giữ file gốc: hình đã vẽ và file `.zip` của từng chương. Mất kho thì chèn hoặc nhập lại đúng file gốc: PNG nhỏ thì ra lại đúng đường dẫn cũ; hình phải nén lại thì trình duyệt khác có thể ra đường dẫn khác, khi đó phải sửa chữ. Khôi phục DB về bản cũ thì hình cũ vẫn hiện, trừ hình đã bị dọn sau lúc sao lưu.

**Khôi phục từ file**, đúng thứ tự này. Mọi thay đổi sau lúc sao lưu sẽ mất. Chỉ muốn thử file sao lưu thì làm bước 2 và 3.

1. Dừng ghi thêm: Render → Suspend service.
2. Khôi phục vào một database **trống và mới**, không phải bản đang chạy (nhập chuỗi kết nối thẳng của database trống đó):

   ```powershell
   $env:RESTORE_URL = [Net.NetworkCredential]::new('', (Read-Host "Chuoi ket noi cua database trong" -AsSecureString)).Password
   ```

   ```powershell
   pg_restore --no-owner --no-privileges --dbname $env:RESTORE_URL "llm-backup.dump"
   ```

3. Kiểm tra không có lỗi: không có dòng `pg_restore: error` hay `errors ignored on restore`, và lệnh dưới đây in ra `0`. Có lỗi thì dừng ở đây, tạo database trống khác rồi làm lại bước 2.

   ```powershell
   $LASTEXITCODE
   ```

   Rồi xóa biến:

   ```powershell
   Remove-Item Env:RESTORE_URL -ErrorAction SilentlyContinue
   ```

4. Đổi `ConnectionStrings__Default` trên Render sang chuỗi kết nối thẳng của database mới.
5. Bật lại API (Resume service). Render có cho đổi biến khi đang Suspend không thì **kiểm tra lại**; không được thì bật lại rồi đổi ngay, và đợi deploy xong.
6. Kiểm tra `/health` rồi **đăng nhập**. `/health` không đụng DB, nên chỉ đăng nhập được mới biết database mới dùng được.
7. Không cất file dump ở nơi an toàn thì xóa đi.

## 11. Sự cố thường gặp

| Hiện tượng | Nguyên nhân thường gặp |
| --- | --- |
| Mọi request báo "Không kết nối được máy chủ", mở `/health` vẫn được | `Cors__AllowedOrigins` thiếu hoặc không khớp địa chỉ đang mở |
| "Máy chủ trả dữ liệu không phải JSON" | `VITE_API_BASE_URL` trống hoặc sai lúc build |
| Đường dẫn API báo không tồn tại | `VITE_API_BASE_URL` có `/api` ở cuối |
| Render báo không thấy cổng | Thiếu `PORT=8080` |
| API dừng ngay khi khởi động | Đọc dòng `InvalidOperationException` đầu tiên trong log: có tên biến bị sai |
| Tải hình báo "Kho hình chưa được cài đặt" | Chưa gắn KV tên `IMAGES` cho Production, hoặc gắn rồi mà chưa deploy lại. Bản preview thì luôn vậy |
| Tải hình báo "Kho hình chưa biết địa chỉ máy chủ" | Thiếu `VITE_API_BASE_URL` ở Production |
| Mọi hình mất, `/images/...` ra trang web | Function không chạy: `_routes.json` bị đổi, hoặc hết 100.000 request trong ngày |
| Không có bộ từ HSK, không có Admin | Log có `Database has pending migrations`: chưa đặt `Database__AutoMigrate=true` |
