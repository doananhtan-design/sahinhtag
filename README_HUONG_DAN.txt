SA HINH AI V3.2 - ADMIN GRID 14 BAI + CHOT KET QUA BANG TAG 141

CAC THAY DOI
1. Bang ADMIN hien thi du 14 cot theo trinh tu: BAI 01 den BAI 13 va BAI 14 (KT).
2. Cac bai nga tu duoc tach rieng dung vi tri: BAI 05, BAI 07, BAI 09 va BAI 13.
3. Thu gon bang theo chieu ngang de hien thi tren mot man hinh desktop; tren dien thoai van co the cuon ngang.
4. Giu cot SBD, ho ten, diem va cac nut IN / XEM / SUA / THI LAI.
5. Trong MODE THI CHINH THUC, TAG 141 chi hop le khi da vao dung BAI 14 (KT). Sau 3 giay, he thong chup diem va danh sach su kien, gui len may chu de chot ket qua, khoa luot thi va dung camera; KHONG tu dong reset ve BAI 01.
6. Trong MODE LUYEN TAP, co che tu reset sau TAG 141 duoc giu nguyen nhu truoc.
7. Bao toan Code.gs, phat thanh MP3 va co che dong bo hien co.

TRIEN KHAI
- Cap nhat app.js len PWA / may thi.
- Cap nhat AdminKetQua.html va Code.gs tren Apps Script, sau do Deploy > Manage deployments > Edit > New version > Deploy.
- Tai lai PWA (neu co service worker, dam bao cache phuc vu app.js moi).
- Kiem tra tren moi truong thu: thi du 13 bai + 4 bai nga tu + KT; quet TAG 141 va doi xac nhan ket qua tren Admin.

LUU Y KIEM THU
Da kiem tra cu phap JavaScript va cac thay doi tinh luong bang static. Chua ket noi Google Apps Script / Google Sheets / camera / TAG that de chay integration test.

KIEM TRA VA SUA LOI CHAM DIEM 5 DIEM (MODE THI)
1. Cau hinh ADMIN trong sheet CAU_HINH_TRU_DIEM_THI la nguon chinh. Khi bat dau moi luot thi, may thi tai cau hinh tu server va server chup lai cau hinh vao luot thi do.
2. Neu ADMIN tat mot loi, loi van duoc ghi nhan va hien thi / phat am thanh, nhung diem tru = 0. Neu bat, moi nhom loi hop le tru 5 diem (khong dem lap lai cung mot nhom bai + loai loi).
3. BAI 02: QUA_VI_TRI va CHUA_DEN la hai quy tac 5 diem doc lap.
4. BAI 03: CHUA_DEN la quy tac 5 diem. QUA_VI_TRI van giu quy tac LOAI TRUC TIEP cua code hien tai (khong doi thanh -5 diem).
5. BAI 10: QUA_VI_TRI va CHUA_DEN la hai quy tac 5 diem doc lap.
6. Diem tren may thi va diem chot tren server deu dung cung cau hinh ADMIN. Server tu tinh lai diem tu danh sach su kien khi ghi su kien, dong bo 4 giay va chot ket qua; khong tin diem gui len tu trinh duyet.
7. Cau hinh duoc chup tai thoi diem bat dau luot thi. Thay doi cong tac ADMIN giua mot luot thi khong lam thay doi hoi to diem cua luot dang chay; ap dung tu luot thi tiep theo.
8. Neu may thi khong tai duoc cau hinh tu server, MODE THI se khong bat dau de tranh cham diem theo cau hinh cu / sai.

KIEM THU TINH DIEM DA CHAY (UNIT TEST)
- B02 qua vi tri: bat = 95; tat = 100.
- B03 chua den vi tri: bat = 95; tat = 100.
- B10 chua den vi tri: bat = 95; tat = 100.
- B02 co ca hai loi bat: 90 (moi loai loi tinh mot lan).
- B03 qua vi tri: 0 diem / loai truc tiep theo quy tac hien tai.
- Da chay node --check cho app.js va Code.gs; chua chay integration test voi Google Apps Script / Google Sheets / camera that.


PATCH TẠM THEO KẾT QUẢ KIỂM TRA THỰC TẾ (01/12/2026)
1. BÀI 01: Đã loại bỏ TAG 201 khỏi cấu hình dự phòng. Sau lệnh xuất phát, bộ đếm 30 giây chờ TAG 02; nhận TAG 02 thì kết thúc Bài 01. Quá 30 giây không thấy TAG 02 thì phát qua30s.mp3 và ghi nhận lỗi timeout.
2. BÀI 03: Sau khi xác nhận DỪNG XE tại TAG 32, bộ đếm 30 giây tiếp tục chạy cho đến khi phát hiện TAG 04. Nhận TAG 04 thì dừng bộ đếm. Quá 30 giây chưa thấy TAG 04 thì phát qua30s.mp3 và ghi nhận timeout.
3. Chỉ sửa app.js; giữ nguyên Code.gs và AdminKetQua.html. Không sửa luồng MODE LUYỆN TẬP.
4. Đã kiểm tra cú pháp JavaScript bằng Node.js. Chưa chạy thử camera/TAG thật hoặc kết nối Apps Script/Google Sheets.
