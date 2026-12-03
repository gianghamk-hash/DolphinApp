# Bộ lọc ghi chú Danh sách khách

Danh sách khách đọc cột H ngay trên thiết bị bằng `dolphin-guest-note-summary.js` và danh mục món trong `dolphin-guest-special-rules.js`. Quốc tịch dùng từ điển và kho cờ đi kèm ứng dụng. Google Sheets cung cấp dữ liệu booking và nhận thao tác lưu số bàn có xác minh.

Quy tắc bao gồm chay Việt, chay Âu, món Ấn, Veg, Non-veg, Jain, Halal, tôm hùm, Bungalow, Lounge và món đặt thêm. Những mẫu rõ nghĩa đã được lưu thành kiểm thử, ví dụ số phòng Bungalow đi cùng phụ thu, số lượng có dấu nhân, nhiều dịch vụ độc lập và một dịch vụ đã hủy. Số phòng, giá tiền và mã loại suất giữ ý nghĩa riêng.

Ghi chú có lựa chọn, mâu thuẫn, kiêng hoặc dị ứng được đưa vào phần **Cần kiểm tra**. Một số thành phần quen thuộc có nhãn để nhân viên tìm nhanh trong nguyên văn. Xác nhận đặt thêm hoặc điều bàn vẫn cần thao tác của nhân viên.

Kiểm thử trình duyệt dùng booking mẫu để kiểm tra bộ lọc offline, mở lại danh sách khi mất kết nối, học bí danh cờ và ghi số bàn qua Google Sheets giả lập. Trường hợp mới có thể bổ sung vào bộ kiểm thử bằng câu mẫu đã bỏ thông tin cá nhân.

Bungalow, Lounge và Restaurant tiếp tục dùng callable `guestSummarizeNotes` với tác vụ `translate-requests` cho ghi chú order. Hướng dẫn riêng nằm trong [luồng dịch ghi chú](guest-request-translation.md).
