# CHANGELOG SA HINH AI

## V3.2.1
- Hien thi phien ban tren giao dien app va AdminKetQua.
- Mo san cong cu quan ly phat thanh sau khi ADMIN dang nhap, co chi bao ✓ cong cu dang mo.
- Bien ban in uu tien ten hoc vien tu ho so theo SBD; tieu de lenh in gom ho ten va SBD.
- Giu nguyen logic TAG, timer, cham diem, XML, anh chan dung va che do luyen tap.

# SA HÌNH AI – Lịch sử phiên bản

## V3.2.0 – Bản nền chuẩn (01/12/2026)
- Tiếp nhận từ gói `SA_HINH_AI_V3.2_FIX_PHAT_AM_LOI_5D_SBD(1).zip`.
- Chuẩn hóa mã phiên bản triển khai trong `app.js` thành `V3.2.0`.
- Giữ nguyên các chức năng và logic còn lại của gói nguồn.
- Các nội dung được gói nguồn mô tả gồm: bảng ADMIN 14 bài; chốt kết quả bằng TAG 141; cấu hình trừ điểm 5 điểm theo ADMIN; phát âm lỗi trừ 5 điểm; đọc SBD; quy tắc TAG/timer Bài 01 và Bài 03.

## Quy ước các bản tiếp theo
- `V3.2.1`: thay đổi kế tiếp.
- `V3.2.2`, `V3.2.3`...: các lần sửa tiếp theo.
- Mỗi lần sửa cần ghi rõ file thay đổi, phạm vi, kiểm thử và nội dung không được tác động.

## Lưu ý kiểm thử
- Cần kiểm thử tích hợp trên máy thi với camera/TAG, loa trình duyệt và Google Apps Script/Google Sheets.
- Không coi kiểm tra cú pháp tĩnh là xác nhận hệ thống đã chạy thực tế.


## V3.2.2 – Hiển thị LOẠI-KT, Trừ 5đ và phát thanh MP3 trung tâm
- Lỗi loại trực tiếp: hiển thị nhãn LOẠI-KT nền đỏ đậm; chốt lượt thi, dừng camera và trả màn hình thi về trạng thái chờ học viên tiếp theo sau khi máy chủ xác nhận lưu kết quả.
- Lỗi trừ 5 điểm: hiển thị nhãn Trừ 5đ nền đỏ tươi; không tự kết thúc lượt thi.
- Máy thi không đọc nội dung lỗi bằng TTS; sự kiện lỗi được gửi tới hàng đợi phát thanh MP3 của ADMIN.
- Bổ sung ánh xạ MP3 lỗi theo bài, fallback MP3 báo lỗi chung; sửa xử lý SBD rỗng để không chặn phát MP3 lỗi.
- Chuyển việc xếp hàng thông báo LOẠI-KT sang bước completeexam để tránh race giữa log sự kiện và chốt kết quả; không phát lặp thông báo THI_TRUOT cho cùng lỗi loại trực tiếp.
- Sửa biến điểm trong examLogEvent_ và nội dung thông báo lỗi trừ 5 điểm.
- Chỉ sửa app.js, AdminKetQua.html, GAS_BACKEND/AdminKetQua.html, Code.gs, GAS_BACKEND/Code.gs, VERSION.txt và CHANGELOG.md; giữ nguyên các tài nguyên TAG/audio và chế độ luyện tập.
- Kiểm tra cú pháp tĩnh; cần kiểm thử tích hợp thực tế với Apps Script/Sheets, trình duyệt Admin, loa MP3 và máy thi.


## V3.2.3 – Chốt điểm và phát thanh kết quả ĐẠT/TRƯỢT
- Khi học viên bị lỗi loại trực tiếp: máy chủ xác nhận loại trực tiếp, chốt 0/100, xếp hàng phát thanh báo lỗi trước rồi phát thông báo THI TRƯỢT.
- Khi học viên hoàn thành bài thi (TAG 141): máy chủ tính điểm từ toàn bộ sự kiện và cấu hình trừ điểm; từ 80 điểm trở lên lưu ĐẠT và phát `thidat.mp3`, dưới 80 lưu KHÔNG ĐẠT và phát `thitruot.mp3`.
- Bổ sung hàm kiểm tra EVENT_ID của hàng đợi phát thanh để tránh lỗi hàm chưa định nghĩa và hạn chế phát trùng.
- Đồng bộ mã lỗi B01_TAG_02_TIMEOUT giữa PWA và bộ máy tính điểm phía máy chủ.
- Đồng bộ phiên bản PWA và đổi cache Service Worker sang V3.2.3.
- Không sửa logic chế độ luyện tập, luật TAG, cấu hình điểm trừ, hoặc tài nguyên âm thanh.
- Đã kiểm tra cú pháp tĩnh; cần kiểm thử tích hợp thực tế với Apps Script/Sheets, loa ADMIN và máy thi trước khi sử dụng chính thức.


## V3.2.5 – Sửa luồng kết thúc bài thi chính thức
- Đồng bộ danh sách lỗi LOẠI-KT giữa PWA và backend, bổ sung nhận diện `B01_TAG_111_TIMEOUT`.
- Khi chốt lượt, nhận diện LOẠI-KT từ cả cờ `directFail` và mã kết quả; không để lỗi bị lưu như hoàn thành thông thường.
- Gửi lại yêu cầu chốt kết quả tối đa 3 lần khi mất phản hồi mạng, dùng cùng `examId` để backend xử lý idempotent, tránh tạo kết quả/phát thanh trùng.
- Backend tiếp tục là nguồn chốt điểm cuối cùng: LOẠI-KT = 0 điểm; hoàn thành TAG 141 thì tính điểm theo cấu hình ADMIN, từ 80 điểm là ĐẠT.
- Giữ nguyên in biên bản A4 dọc; không thay đổi `AdminKetQua.html`, XML, ảnh học viên, luật TAG hoặc chế độ luyện tập.
- Kiểm tra cú pháp tĩnh; chưa triển khai Apps Script và chưa kiểm thử thiết bị thực tế.
