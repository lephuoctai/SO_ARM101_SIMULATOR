# SO-ARM101 Simulator

Mô phỏng 3D tay robot SO-101 Follower bằng Three.js. Bạn có thể thử sáu khớp bằng tay hoặc xem tư thế robot qua Web Serial ở chế độ chỉ đọc.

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
2. Đóng các chương trình đang giữ cổng COM. Chọn đúng cổng của bộ điều khiển STS3215 trong hộp thoại trình duyệt. Ứng dụng dùng 1 Mbps, kiểm tra model 777 trên ID 1–6 và chỉ gửi truy vấn READ. Ứng dụng không ghi thanh ghi, bật torque hay gửi lệnh di chuyển.
3. Khi đủ 6 ID, góc hiển thị theo thứ tự xoay đế, nâng vai, khuỷu, gập cổ tay, xoay cổ tay, kẹp. Đây là ánh xạ dự kiến. Xác nhận đúng thứ tự cơ khí của tay. Mở Hiệu chuẩn COM để xem tick và nhập mốc từng khớp. Chỉ lấy mẫu hiện tại làm 0° khi tư thế thực đã khớp hình 0° của URDF. Đảo riêng khớp hiển thị ngược. Mốc không lưu qua lần tải trang. Nếu báo chạm giới hạn, so lại offset, chiều và loại tay.
4. Ngắt COM để quay về nhập tay. Nếu mất phản hồi, kiểm tra cổng, nguồn và ID trước khi chọn lại. Không dùng hình mô phỏng để xác nhận an toàn chuyển động.

Mô phỏng động học, không có động lực học, va chạm hay lực kẹp. Chưa xác nhận tay thật, độ trễ, sai số, chiều và điểm 0. Gói cùng ID không có số thứ tự. Mỗi lần chỉ có một truy vấn, dừng phiên khi timeout. Các ID đọc lần lượt nên mẫu có độ lệch thời gian.

## Kiểm thử

Sau khi chạy `npm ci`, dùng `npm test` để kiểm tra giao thức và `npm run test:browser` để chạy Playwright với Google Chrome đã cài. Bài kiểm thử tự mở máy chủ tạm, dùng COM giả lập và lưu ảnh vào `test-results/preview.png`.

## Nguồn mô hình

Tệp `robot.urdf` (tên gốc `so101_new_calib.urdf`) và 13 tệp STL trong `assets/` lấy từ [TheRobotStudio/SO-ARM100](https://github.com/TheRobotStudio/SO-ARM100/tree/141aea7bcac2744d92998e30268c413202a56f96/Simulation/SO101). Xem [giấy phép Apache 2.0 của mô hình](LICENSE-SO101.txt). Phần hiển thị sử dụng [Three.js](https://github.com/mrdoob/three.js).
