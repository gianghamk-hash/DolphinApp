# Bộ lọc ghi chú Danh sách khách

Danh sách khách chỉ đọc cột H **Thông tin kiêng chay** để tóm tắt yêu cầu ăn uống, vé Lounge và phòng Bungalow ngay trên thiết bị bằng `dolphin-guest-note-summary.js`, không gọi Gemini. Chỗ VPS và Bar View của tour tối dùng bộ nhận diện Show riêng. Quốc tịch dùng từ điển và kho cờ đi kèm ứng dụng. Google Sheets cung cấp dữ liệu booking và nhận thao tác lưu số bàn có xác minh.

Quy tắc bao gồm chay Việt, chay Âu, món Ấn, Veg, Non-veg, Jain, Halal, tôm hùm, Bungalow, Lounge và món đặt thêm. Những mẫu rõ nghĩa đã được lưu thành kiểm thử, ví dụ số phòng Bungalow đi cùng phụ thu, số lượng có dấu nhân, nhiều dịch vụ độc lập và một dịch vụ đã hủy. Số phòng, giá tiền và mã loại suất giữ ý nghĩa riêng.

Mỗi BKK hiện số vé hoặc phòng nhận diện được, trạng thái thanh toán nếu ghi rõ, và nhãn đã hủy hoặc chưa xác nhận khi phù hợp. Ghi chú về dị ứng, kiêng ăn và nội dung chưa nhận diện được hiện dưới dạng trích đoạn. Nhấn dòng tóm tắt để xem nguyên văn. Ghi chú có lựa chọn hoặc mâu thuẫn không tạo nút gửi booking sang app con. Xác nhận gửi vẫn cần thao tác của nhân viên.

Kiểm thử trình duyệt dùng booking mẫu để kiểm tra bộ lọc offline, mở lại danh sách khi mất kết nối, học bí danh cờ và ghi số bàn qua Google Sheets giả lập. Trường hợp mới có thể bổ sung vào bộ kiểm thử bằng câu mẫu đã bỏ thông tin cá nhân.

Bungalow, Lounge và Restaurant tiếp tục dùng callable `guestSummarizeNotes` với tác vụ `translate-requests` cho ghi chú order. Hướng dẫn riêng nằm trong [luồng dịch ghi chú](guest-request-translation.md).
