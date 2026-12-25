# SO-ARM101 Simulator

Mô phỏng 3D tay robot SO-101 Follower bằng Three.js. Bạn có thể nhập góc mô phỏng, xem vị trí thực qua Web Serial và điều khiển từng khớp từ trình duyệt sau khi mở khóa.

![Giao diện mô phỏng SO-101](preview.png)

## Khởi động

```sh
git clone https://github.com/lephuoctai/SO_ARM101_SIMULATOR.git
cd SO_ARM101_SIMULATOR
npm ci
npm start
```

Chạy Start.cmd trên Windows với Node.js 22 và npm. Nếu máy chủ đang chạy, mở http://127.0.0.1:8040 bằng Chrome hoặc Edge desktop. Nếu mở trang quá sớm, tải lại sau khi thấy URL trong cửa sổ lệnh. Đóng máy chủ bằng Ctrl+C. Lần cài lại cần mạng cho npm ci. Mô hình và Three.js được phục vụ tại máy.

## Dùng thử

1. Nhập độ rồi nhấn Enter hoặc kéo thanh trượt. Giới hạn lấy từ URDF. Chuột trái xoay, chuột phải dịch, cuộn để zoom. Về 0° chỉ đặt lại mô hình.
2. Đóng các chương trình đang giữ cổng COM. Chọn đúng cổng của bộ điều khiển STS3215 trong hộp thoại trình duyệt. Ứng dụng dùng 1 Mbps, kiểm tra model 777 trên ID 1–6 và bắt đầu ở chế độ chỉ đọc.
3. Khi đủ 6 ID, góc hiển thị theo thứ tự xoay đế, nâng vai, khuỷu, gập cổ tay, xoay cổ tay, kẹp. Đây là ánh xạ dự kiến. Xác nhận đúng thứ tự cơ khí của tay. Mở Hiệu chuẩn COM để xem tick và nhập mốc từng khớp. Chỉ lấy mẫu hiện tại làm 0° khi tư thế thực đã khớp hình 0° của URDF. Đảo riêng khớp hiển thị ngược. Mốc không lưu qua lần tải trang. Nếu báo chạm giới hạn, so lại offset, chiều và loại tay.
4. Ngắt COM để quay về nhập tay. Nếu mất phản hồi, kiểm tra trạng thái thực của tay, nguồn, cổng và ID trước khi chọn lại.

## Điều khiển tay thật

**Phần ghi mới được kiểm thử bằng COM giả lập. Khóa gửi lệnh và ngắt COM không dừng chuyển động đã gửi, không tắt torque và không thay thế dừng khẩn cấp.** Giữ vùng chuyển động trống, tránh điểm kẹp, chuẩn bị cách cắt nguồn và đỡ tải để tay không rơi khi mất lực giữ.

1. Kiểm tra đúng ID, chiều và mốc khi còn ở chế độ chỉ đọc. Chọn **Mở khóa điều khiển tay thật**, xác nhận và chọn ID. Hiệu chuẩn bị khóa trong lúc điều khiển.
2. Nếu khớp đang thả, đỡ và giữ yên khớp trước khi chọn **Bật giữ**. Ứng dụng đặt đích tại vị trí hiện tại, đọc lại đích và kiểm tra độ dịch chuyển trước khi bật torque.
3. Bấm **−2°** hoặc **+2°** một lần để gửi một bước 23 tick (khoảng 2,02°) theo chiều đã hiệu chuẩn. Chờ khớp tới đích rồi bấm tiếp. Mô hình hiển thị số đo phản hồi. Thông báo ghi đích chỉ xác nhận thanh ghi. Các thanh trượt và nút Về 0° chỉ dùng khi mô phỏng.
4. Đỡ tải trước khi chọn **Thả** nếu cần tắt torque của ID đang chọn. Bấm **Khóa gửi lệnh** để trở về chỉ đọc. Ẩn trang cũng khóa lệnh mới.

Mỗi lệnh kiểm tra model và chế độ vị trí. Bước dịch kiểm tra torque, vị trí, giới hạn servo và URDF. Lệnh vị trí dùng gia tốc 50, tốc độ 100 theo giá trị thanh ghi. Không tự thử lại nếu mất xác nhận ghi. Không có phát đồng thời sáu trục hay kiểm tra va chạm.

Mô phỏng động học, không có động lực học, va chạm hay lực kẹp. Chưa xác nhận tay thật, độ trễ, sai số, chiều và điểm 0. Gói cùng ID không có số thứ tự. Mỗi lần chỉ có một truy vấn, dừng phiên khi timeout. Các ID đọc lần lượt nên mẫu có độ lệch thời gian.

## Kiểm thử

Sau khi chạy `npm ci`, dùng `npm test` để kiểm tra giao thức và `npm run test:browser` để chạy Playwright với Google Chrome đã cài. Bài kiểm thử tự mở máy chủ tạm, dùng COM giả lập và lưu ảnh vào `test-results/preview.png`.

## Nguồn mô hình

Tệp `robot.urdf` (tên gốc `so101_new_calib.urdf`) và 13 tệp STL trong `assets/` lấy từ [TheRobotStudio/SO-ARM100](https://github.com/TheRobotStudio/SO-ARM100/tree/141aea7bcac2744d92998e30268c413202a56f96/Simulation/SO101). Xem [giấy phép Apache 2.0 của mô hình](LICENSE-SO101.txt). Phần hiển thị sử dụng [Three.js](https://github.com/mrdoob/three.js).
