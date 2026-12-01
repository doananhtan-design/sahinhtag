SA HINH AI V3.1 - FIX TIMER DOC LAP TAG KICH HOAT VA TAG XAC NHAN

QUY TAC DUNG CHUNG CHO THI CHINH THUC VA LUYEN TAP

BAI 01
- Khi lenh xuat phat duoc phat (sau thoi gian cho 20 giay), bat dau dem 30 giay.
- Timer khong phu thuoc TAG 01 con nam trong khung hinh.
- TAG 02 la TAG xac nhan vao bao ke: nhan TAG 02 thi ket thuc dem va hoan thanh BAI 01.
- Qua 30 giay chua thay TAG 02: phat qua30s.mp3 va ket thuc BAI 01.

BAI 03
- Khi detector nhan TAG 32 mot lan trong BAI 03, bat dau dem 30 giay ngay.
- Timer khong phu thuoc TAG 32 con nam trong khung hinh.
- TAG 04 la TAG xac nhan vao bao ke: nhan TAG 04 thi dung dem.
- Qua 30 giay chua thay TAG 04: phat qua30s.mp3 va ghi nhan timeout BAI 03.
- TAG 32 van co the duoc xu ly tiep cho phan kiem tra vi tri khi detector duy tri du do on dinh; timer da duoc chot rieng va khong bi reset.

PHAM VI
- Quy tac BAI 01/03 dung chung cho THI CHINH THUC va LUYEN TAP.
- Khong sua Code.gs va AdminKetQua.html.
- Khong thay doi cac bai khac va luong chot ket qua cua che do thi.

CAI DAT
1. Sao luu app.js dang chay.
2. Thay app.js bang app.js trong goi nay.
3. Khong thay Code.gs va AdminKetQua.html.
4. Tai lai PWA/xoa cache neu can.

KIEM TRA
- Node.js --check: dat.
- Chua chay integration test voi camera/TAG that.
- Kiem tra thuc te: BAI 01 TAG 01 roi khung sau lenh xuat phat; TAG 02 dung dem.
- Kiem tra thuc te: BAI 03 TAG 32 roi khung sau khi nhan; TAG 04 dung dem.
