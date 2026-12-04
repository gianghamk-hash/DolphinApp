# Dịch ghi chú order sang tiếng Việt

Dolphin Staff và Dolphin Manager trên Android dùng Google ML Kit để dịch ngay trên thiết bị ở Bungalow, Lounge và Restaurant. Luồng nhận order, nguyên văn ghi chú và dữ liệu của khách dùng các nguồn hiện có. ML Kit chỉ xử lý phần dịch ghi chú đã mở.

## Chuẩn bị trên Android

1. Cập nhật APK Staff hoặc Manager có cầu nối ML Kit.
2. Mở **Hồ sơ → Dịch ghi chú order offline → Tải 7 gói ngôn ngữ qua Wi-Fi**. Bảy ngôn ngữ nguồn là Anh, Hàn, Hindi, Nhật, Tây Ban Nha, Pháp và Trung. Tiếng Anh tích hợp sẵn trong ML Kit. Thiết bị tải sáu gói nguồn còn lại cùng gói tiếng Việt, khoảng 210 MB tổng cộng.
3. Sau khi Hồ sơ báo sẵn sàng, mở ghi chú order ở một trong ba khu vực và kiểm tra nhãn **Dịch offline** cùng nguyên văn.

Thiết bị tự nhận diện ngôn ngữ từ ghi chú. Khi thiếu gói hoặc chưa nhận diện được ngôn ngữ, app vẫn hiện nguyên văn. Nhân viên có thể tải gói qua Wi-Fi hoặc chủ động chọn **Dịch online bằng Gemini**. Android có ML Kit chỉ gửi ghi chú lên Gemini khi nhân viên chọn mục dịch online. Trình duyệt và APK chưa hỗ trợ cầu nối vẫn dùng đường dịch Gemini hiện có.

Các cặp không có tiếng Anh dùng tiếng Anh làm bước trung gian của ML Kit. Đối chiếu nguyên văn và xác nhận với khách khi ghi chú có dị ứng, kiêng ăn, số lượng hoặc phủ định. Tính năng không thay đổi ghi chú của order.

## Kiểm tra

- Bộ kiểm thử phía web kiểm tra đường dịch Android giả lập, trạng thái thiếu gói, thao tác dịch online theo yêu cầu và việc giữ nguyên văn. Chạy `node --test functions/guest-request-translation.test.cjs`.
- GitHub Actions xây dựng cả hai biến thể APK. Trên thiết bị Android, tải các gói, mở một ghi chú đã nhận, rồi tắt mạng và kiểm tra dịch từ văn bản còn trên màn hình. Nhận order mới và đồng bộ trạng thái order vẫn cần kết nối.
- [Tài liệu ML Kit Android](https://developers.google.com/ml-kit/language/translation/android) và [yêu cầu ghi nhận nguồn](https://developers.google.com/ml-kit/language/translation/translation-terms). Huy hiệu cạnh bản dịch lấy nguyên bản `png/color-regular.png` trong [bộ huy hiệu Google Translate](https://docs.cloud.google.cn/static/translate/images/google-translate-attribution.zip).
