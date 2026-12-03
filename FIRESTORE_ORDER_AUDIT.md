# Giảm chi phí Google Cloud cho DolphinApp

## Thay đổi trong mã nguồn

- Bungalow, Lounge, Restaurant và Show dùng chung cửa sổ lịch sử gồm hôm nay và bốn ngày trước theo giờ Việt Nam. Ngày ghi khi đóng ca quyết định thời điểm hết hạn. Ví dụ, ca ngày 01/12 hết hạn lúc 00:00 ngày 06/12. Dashboard tra cứu cùng cửa sổ. TTL chỉ áp dụng cho lịch sử đã đóng ca.
- Trang chủ dùng ba luồng đơn chờ để báo đơn mới, đếm đơn chờ và cảnh báo quá 5 phút. Ba luồng gọi phục vụ và thông báo đẩy vẫn hoạt động. Đã bỏ ba listener đọc toàn bộ đơn và ba listener theo dõi đơn riêng trùng lặp.
- Đã bỏ game, nhạc nền, nhiệm vụ hằng ngày, bảng theo dõi ai đang online và iframe xếp hạng chạy ngầm. Hồ sơ vẫn giữ XP đã ghi nhận. Các thao tác nghiệp vụ vẫn nhận XP công việc và doanh thu qua cơ chế hiện có. Xếp hạng doanh thu và công việc chỉ tải khi mở bảng xếp hạng, với phần lịch sử tối đa 5 ngày. Điểm xếp hạng theo tuần vì vậy có thể thiếu các ca nằm ngoài cửa sổ lưu trữ.
- Mã nguồn game cũ gồm job Tactics chạy mỗi phút. Nếu job vẫn hoạt động cả tháng 11 thì lịch tương ứng khoảng 43.200 lượt chạy trong 30 ngày. Xóa game và nhạc cũng bỏ khoảng 72 MB tệp khỏi cây mã nguồn. Dung lượng đó là kích thước tệp tĩnh, còn phí thực tế phụ thuộc dịch vụ phân phối và lượt tải.

## Triển khai

1. Chạy `node scripts/check-service-pages.cjs` và `node --test scripts/order-history.test.cjs scripts/order-alerts.test.cjs scripts/show-package.test.cjs`. Ở staging, dùng hai thiết bị kiểm thử đặt đơn, gọi phục vụ, nhận đơn, hoàn thành, mất mạng và kết nối lại cho ba khu vực ăn uống. Với Show, kiểm thử lưu khách và bàn, bán combo, cập nhật dịch vụ, đóng ca và tra cứu. Kiểm tra thông báo FCM trên APK thật.
2. Cập nhật site cùng Cloud Functions giữ nghiệp vụ. Các workflow deploy chọn từng hàm hiện có thể bỏ qua hàm đã xóa trong repo. Đối chiếu `firebase functions:list --project dolphin-f6d67` với danh sách dưới đây và xóa các hàm đã triển khai tương ứng ở `asia-southeast1`. Kiểm tra Cloud Scheduler để xác nhận job `tacticsRoomSweep` đã biến mất. Triển khai Firestore Rules mới để các bản app cũ dừng đọc và ghi collections game hoặc trạng thái online. Giữ riêng các hàm `push_*`, `pushRetryDeliveries`, Staff ID và nghiệp vụ order.
3. Xuất lịch sử phục vụ kế toán và đối soát XP đang chờ trước khi bật xóa. Kiểm tra các thiết bị đóng ca đã tải phiên bản mới. Nếu bản cũ còn ghi hạn 90 ngày thì cần cập nhật thiết bị rồi chạy lại migration.
4. Với Application Default Credentials của quản trị viên, chạy bản xem trước. Bản xem trước hiển thị số tài liệu sẽ đổi hạn cho từng collection. Giá trị `skipped` lớn hơn 0 nghĩa là có bản ghi thiếu cả ngày hợp lệ lẫn thời điểm đóng ca, cần kiểm tra trước khi bật TTL.

   ```bash
   npm install --prefix functions
   node scripts/migrate-order-history.cjs --project dolphin-f6d67
   ```

5. Sau khi đã sao lưu và duyệt kết quả, chạy migration và bật TTL đúng bốn collection. Nếu TTL đã bật, bước `--apply` khiến các bản ghi quá hạn đủ điều kiện xóa ngay. Migration có thể chạy lại và chỉ cập nhật các bản ghi có hạn sai hoặc chưa có hạn. Các lệnh này tác động lên Firebase production.

   ```bash
   node scripts/migrate-order-history.cjs --project dolphin-f6d67 --apply

   for archive in bun_history lounge_history_sessions res_history show_history; do
     gcloud firestore fields ttls update expireAt \
       --collection-group="$archive" --database='(default)' \
       --project=dolphin-f6d67 --enable-ttl
   done
   ```

   Màn hình tra cứu áp dụng mốc 5 ngày ngay. Firestore thường xóa vật lý trong vòng 24 giờ sau mốc hết hạn và tính phí theo lượt xóa. [Tài liệu TTL](https://firebase.google.com/docs/firestore/ttl)

Các Cloud Functions đã bỏ gồm `tacticsCreateRoom`, `tacticsJoinRoom`, `tacticsLeaveRoom`, `tacticsStartRoom`, `tacticsAction`, `tacticsAdvanceRoom`, `tacticsRoomSweep`, `tacticsSubmitVerifiedResult`, `tacticsLeaderboard`, `tacticsGetRoom`, `staffCheckInDaily`, `staffStartArcadeMission` và `staffFinishArcadeMission`. Nếu cần thu hồi dung lượng game cũ, kiểm kê Firestore và Realtime Database riêng trước khi xóa. Nhánh RTDB `tacticsRate` vẫn dùng để giới hạn số lần thử mã liên kết Staff ID.

## Đối chiếu 742.000 ₫ tháng 11/2026

- Audit trước đây ghi nhận khoảng 55.000 Firestore reads mỗi ngày so với mức miễn phí 50.000 trên database đủ điều kiện. Đây là số liệu trong repo, chưa đối chiếu với hóa đơn tháng 11. Firestore tính lượt đọc khi listener nhận bản ghi thêm hoặc cập nhật, và kết nối lại có thể đọc lại cả kết quả truy vấn. [Cách Firestore tính phí](https://firebase.google.com/docs/firestore/pricing)
- Trong Cloud Billing, lọc theo dự án và kỳ hóa đơn tháng 11/2026, rồi nhóm theo **SKU**. Đối chiếu riêng Firestore reads/writes/deletes/storage, Cloud Run hoặc Functions, Cloud Scheduler, Realtime Database và Vertex AI nếu xuất hiện. So sánh với ít nhất một tuần sau khi triển khai, cùng số thiết bị và khối lượng đơn tương đương. [Cloud Billing Reports](https://cloud.google.com/billing/docs/how-to/reports)

## Giới hạn vận hành sẵn có

Các trang Bungalow, Lounge và Restaurant vẫn dùng truy vấn live tối đa 180 đơn trong 14 ngày và tối đa 80 lượt gọi chờ như phiên bản trước. Đợt này giữ mốc đó để tránh hạ ngưỡng xử lý giờ cao điểm. Cần kiểm thử bằng khối lượng đơn thực tế trước khi thay đổi giới hạn. Show dùng dữ liệu bàn và combo hiện hành để xử lý đặt chỗ.
