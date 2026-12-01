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
