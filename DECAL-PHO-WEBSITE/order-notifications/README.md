# Nhận đơn qua Telegram và Gmail

Luồng đang hoạt động tiếp tục dùng máy chủ Telegram hiện tại cho tới khi bạn lưu một URL Apps Script trong trang quản lý. Dùng bot riêng cho dự án này để việc lấy chat ID không ảnh hưởng đến bot đang dùng.

1. Trong Telegram, mở [@BotFather](https://t.me/BotFather), gửi `/newbot` và tạo bot. Mở bot mới bằng tài khoản nhận đơn, sau đó nhắn `/start`.
2. Mở [Google Apps Script](https://script.google.com/), tạo dự án mới và dán nội dung [Code.gs](Code.gs) vào trình chỉnh sửa.
3. Vào **Project Settings → Script properties → Add script property**. Thêm `TELEGRAM_BOT_TOKEN` với token BotFather cấp. Mã này chỉ nhập trong Apps Script.
4. Trong trình chỉnh sửa, chọn hàm **showTelegramChatIds**, bấm **Run**, cấp quyền cho dự án nếu Google yêu cầu rồi xem **Execution log**. Sao chép chat ID của cuộc trò chuyện bạn muốn dùng.
5. Thêm `TELEGRAM_CHAT_ID` và `ORDER_EMAIL` vào **Script properties**. `ORDER_EMAIL` là địa chỉ Gmail nhận đơn. Chạy hàm **testNotifications** và kiểm tra hai tin nhắn thử.
6. Chọn **Deploy → New deployment → Web app**. Ở **Execute as**, chọn **Me**. Ở **Who has access**, chọn **Anyone** để khách có thể gửi yêu cầu. Bấm **Deploy** và sao chép URL kết thúc bằng `/exec`.
7. Mở [trang quản lý Triển Chiêu DECAL](https://phodecal.github.io/shop/DECAL-PHO-WEBSITE/admin.html), vào **Đơn hàng**, dán URL vào **URL nhận đơn** và bấm **Xuất bản**. Khi GitHub Pages cập nhật xong, gửi một yêu cầu thử qua cửa hàng để kiểm tra cả hai kênh.

Địa chỉ **Email liên hệ** trong trang quản lý hiển thị công khai cho khách và có thể khác với `ORDER_EMAIL`. Nếu cần quay về máy chủ Telegram cũ, xóa URL nhận đơn trong trang quản lý và xuất bản lại.

Khi khách gửi lại cùng yêu cầu trong phiên mở trang, máy chủ cố gắng giữ nguyên mã yêu cầu và tránh gửi lại kênh đã thành công. Apps Script lưu trạng thái gửi trong bộ nhớ đệm tối đa sáu giờ. Hạn mức gửi email phụ thuộc vào tài khoản Google triển khai.

Nút **Kiểm tra kết nối** xác nhận URL phản hồi đúng. Với bản Apps Script mới, nút cũng phát hiện cấu hình chưa đủ. Để kiểm tra thông báo thực tế, hãy gửi đơn thử theo bước 7 và kiểm tra cả hai nơi nhận.
