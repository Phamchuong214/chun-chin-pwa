# PWA Chun Chin

Mở app là tự phát liên tục các video từ tìm kiếm YouTube "chun chin", toàn màn hình, không có nút điều khiển.

## Chạy trên Mac
Nhấp đúp `Chay app.command` (lần đầu: chuột phải > Open). KHÔNG mở trực tiếp file index.html, YouTube sẽ không phát. Trình duyệt mở http://localhost:8080.
Trong Chrome/Edge: bấm biểu tượng "Cài đặt" trên thanh địa chỉ để cài thành app, mở app sẽ toàn màn hình.

## Chạy trên iPhone (cùng Wi-Fi với Mac)
1. Nhấp đúp `Chay app.command` trên Mac, giữ cửa sổ Terminal mở. Nếu Mac hỏi "cho phép kết nối đến" thì bấm Cho phép.
2. Cửa sổ Terminal in ra địa chỉ dạng `http://192.168.x.x:8080`. Mở địa chỉ đó bằng Safari trên iPhone.
3. Bấm Chia sẻ > Thêm vào MH chính. Mở app từ biểu tượng trên màn hình chính: không còn thanh Safari.
4. Xoay ngang điện thoại. Chạm 1 lần để bật tiếng.

## Chạy trên điện thoại mà không cần Mac bật
PWA cần HTTPS: đưa cả thư mục lên GitHub Pages, Netlify hoặc Cloudflare Pages (kéo thả thư mục là xong),
rồi mở link > "Thêm vào Màn hình chính" (iPhone/iPad: Safari > Chia sẻ > Thêm vào MH chính).

## Các file
- `videos.json`: 99 video Chun Chin lấy từ trang tìm kiếm ngày 19/12/2026.
- `config.js`: đổi từ khoá, bộ lọc tiêu đề, trộn ngẫu nhiên, hoặc điền khoá YouTube Data API để tự cập nhật danh sách.

## Giới hạn của trình duyệt
- Trình duyệt chỉ cho tự phát khi TẮT TIẾNG. Chạm màn hình 1 lần để bật tiếng + toàn màn hình.
  Sau đó mọi chạm/phím đều bị bỏ qua (không dừng, tua hay chuyển video được).
- Phím Esc / cử chỉ hệ thống vẫn thoát được toàn màn hình (trình duyệt không cho chặn).
- Muốn khoá hẳn máy chỉ chạy app: iPhone/iPad dùng "Truy cập được hướng dẫn" (Guided Access),
  Android dùng "Ghim ứng dụng" (App pinning).
