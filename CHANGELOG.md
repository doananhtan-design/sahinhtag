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


## V3.2.4 – Khóa đúng thứ tự bài thi chính thức và chốt bằng TAG 141
- Thi chính thức bắt buộc đi đúng thứ tự B01 → B13 → KT (bài 14); TAG báo bài đầu tiên phải là B01.
- Bỏ qua bài, quay lại bài trước hoặc nhận TAG báo bài sai thứ tự đều ghi nhận `OFFICIAL_WRONG_SEQUENCE`, loại trực tiếp và gửi MP3 `audio/THKC/saiquytrinh.mp3`.
- TAG 141 xuất hiện trước khi vào đúng KT/bài 14 là lỗi loại trực tiếp; TAG 141 hợp lệ mới chốt vòng thi.
- Hết 18 phút không tự chốt kết quả ở luồng đồng bộ; tiếp tục cảnh báo và chờ TAG 141 theo bộ đếm tổng của ExamEngine.
- Giữ ngưỡng máy chủ hiện có: điểm còn lại >= 80/100 phát `thidat.mp3`; dưới 80 phát `thitruot.mp3`; lỗi loại trực tiếp phát MP3 quy trình.
- Admin kiểm tra bắt buộc có `audio/THKC/saiquytrinh.mp3` trước khi bật phát thanh.
- Chỉ thay đổi luồng thi chính thức trong `app.js`, nhãn phiên bản/cache PWA và kiểm tra file audio bắt buộc trong `GAS_BACKEND/AdminKetQua.html`; không sửa TAG/bài của chế độ luyện tập, không sửa luật trừ điểm và không thay đổi Code.gs.
- Đã kiểm tra cú pháp JavaScript và mô phỏng thứ tự TAG: B01 đầu tiên hợp lệ; B02 đầu tiên, nhảy B01→B03 và quay ngược B02→B01 đều bị loại; chế độ luyện tập giữ hành vi cũ. Chưa kiểm thử thiết bị thật/Google Apps Script.
