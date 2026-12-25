# SO-ARM101 Simulator

Mô phỏng 3D tay robot SO-101 Follower bằng Three.js. Bạn có thể nhập góc mô phỏng, xem vị trí thực qua Web Serial và điều khiển từng khớp từ trình duyệt sau khi mở khóa.

## Demo 1 · Tay thật → mô hình 3D

[▶ Xem video chạy thực tế trên Google Photos](https://photos.app.goo.gl/auuuoScgRqLRcsBw6)

Khi người dùng di chuyển cánh tay SO-101 bằng tay, mô hình 3D trên trình duyệt thay đổi tư thế theo chuyển động của robot. Ở chế độ **Thủ công**, ứng dụng đọc vị trí của 6 servo qua cổng COM để cập nhật mô hình.

![Giao diện mô phỏng SO-101](preview.png)

## Khởi động

```sh
git clone https://github.com/lephuoctai/SO_ARM101_SIMULATOR.git
cd SO_ARM101_SIMULATOR
npm ci
npm start
```

Chạy Start.cmd trên Windows với Node.js 22 và npm. Nếu máy chủ đang chạy, mở http://127.0.0.1:8040 bằng Chrome hoặc Edge desktop. Nếu mở trang quá sớm, tải lại sau khi thấy URL trong cửa sổ lệnh. Đóng máy chủ bằng Ctrl+C. Lần cài lại cần mạng cho npm ci. Mô hình và Three.js được phục vụ tại máy.

## Chọn chế độ

- **Mô phỏng** khi chưa có COM. Kéo thanh trượt, nhập góc, xoay hoặc thu phóng mô hình. Về 0° chỉ dùng ở chế độ này.
- **Chỉ đọc** ngay sau khi chọn cổng COM. Đóng ứng dụng khác đang giữ cổng. Trình duyệt đọc STS3215, model 777, ID 1–6 ở 1 Mbps. Kết nối không tự thay đổi torque.
- **Thủ công · Thả 6** tắt torque lần lượt trên cả sáu ID sau khi xác nhận. Đỡ tay và tải trước khi chuyển để tránh rơi. Mô hình bám theo số đo thực.
- **Điều khiển · Giữ 6** đặt đích tại vị trí đang đo và bật giữ sáu khớp sau khi xác nhận. Ứng dụng đọc lại torque từng ID trước khi mở các ô điều khiển. Không tự chạy tới mốc hiệu chuẩn.

**Đã thử bằng COM giả lập, chưa nghiệm thu trên tay thật.** Giữ vùng chuyển động trống, tránh điểm kẹp và chuẩn bị cách ngắt nguồn. Không có tính toán va chạm hay lực kẹp. Thay đổi torque tuần tự có thể dừng giữa chừng nếu lỗi. Hãy kiểm tra từng khớp khi có cảnh báo hoặc mất kết nối.

## Đồng bộ theo cực đại

1. Vào Thủ công và đỡ tay. Trong mục Đồng bộ, đưa từng khớp tới mốc tương ứng rồi nhấn **Lấy** ở dòng đó. Có thể đưa khớp về lại tư thế thuận tiện trước khi lấy mốc kế tiếp. Chỉ dùng **Lấy cả 6 mốc hiện tại** nếu các mốc cùng đạt được mà không vướng. Không ép vào chặn cơ khí.
2. Kiểm tra góc đo khi di chuyển từng khớp khỏi mốc. Nếu chiều sai, chọn **Đảo** tại ID đó. Xác nhận đúng khớp, chiều và khoảng trống trước khi vào Điều khiển. Mốc chỉ lưu trong phiên COM. Trước khi lấy mốc, 2048 tick là giá trị tạm cho 0°.
3. Hệ số quy đổi giả định một vòng là 4096 tick. Một mốc xác định offset, không tự đo tỷ số truyền, chiều motor hay hành trình an toàn. Phạm vi điều khiển còn bị giới hạn bởi thanh ghi servo và miền 0–4095, không quấn qua điểm 0.

| ID | Tư thế lấy mốc | Góc URDF xấp xỉ |
|---|---|---:|
| 1 | Xoay đế hết chiều kim đồng hồ, nhìn từ trên | +110° |
| 2 | Gập vai xuống tối đa | +100° |
| 3 | Gập khuỷu tối đa | +96,8° |
| 4 | Ngửa cổ tay lên tối đa | −95° |
| 5 | Xoay cổ tay hết chiều kim đồng hồ, nhìn từ kẹp về cánh tay | +162,8° |
| 6 | Mở kẹp tối đa | +100° |

## Điều khiển liên tục

Kéo thanh trượt để thay đổi đích trong lúc kéo. Nhập số sẽ gửi sau 400 ms ngừng gõ hoặc ngay khi nhấn Enter hay rời ô. Mô hình hiển thị góc yêu cầu, số màu xanh là góc đo. Mỗi khớp chỉ giữ đích mới nhất. Các khớp được phục vụ luân phiên, không phát đồng thời.

Vòng đọc có chu kỳ tối thiểu khoảng 40 ms. Mỗi lần ghi giới hạn đích cách số đo tối đa 48 tick, tốc độ thanh ghi 300. Khi đích xa, ứng dụng tiếp tục cập nhật tới khi sai số không quá 2 tick. Độ trễ thực phụ thuộc thiết bị. Nếu không tiến gần đích trong 1,2 giây, ứng dụng dừng gửi. Không tự thử lại khi mất xác nhận ghi.

**Dừng gửi đích mới**, ẩn trang hoặc ngắt COM không hủy đích đã ghi, không thả torque và không thay thế dừng khẩn cấp. Để thả, đỡ tay rồi chọn Thủ công khi còn kết nối.

## Kiểm thử

Sau khi chạy `npm ci`, dùng `npm test` để kiểm tra giao thức và `npm run test:browser` để chạy Playwright với Google Chrome đã cài. Bài kiểm thử tự mở máy chủ tạm, dùng COM giả lập và lưu ảnh vào `test-results/preview.png`.

## Nguồn mô hình

Tệp `robot.urdf` (tên gốc `so101_new_calib.urdf`) và 13 tệp STL trong `assets/` lấy từ [TheRobotStudio/SO-ARM100](https://github.com/TheRobotStudio/SO-ARM100/tree/141aea7bcac2744d92998e30268c413202a56f96/Simulation/SO101). Xem [giấy phép Apache 2.0 của mô hình](LICENSE-SO101.txt). Phần hiển thị sử dụng [Three.js](https://github.com/mrdoob/three.js).
