SA HINH AI V3.2 - FIX PHAT AM THANH LOI TRU 5 DIEM

NGUYEN NHAN:
- Nhanh loi loai truc tiep da co xu ly thong bao am thanh va phat thitruot.mp3.
- Nhanh loi tru 5 diem truoc day chi cap nhat diem/trang thai, chua goi ham phat thong bao.

DA SUA TRONG app.js:
- Khi loi duoc ADMIN bat cau hinh tru 5 diem phat sinh trong thi chinh thuc, he thong cap nhat diem va doc thong bao tieng Viet: "Loi tru 5 diem. Bai ... . ...".
- Uu tien phat entry.faultAudio neu su kien co khai bao; neu khong thi dung SpeechSynthesis tieng Viet (vi-VN).
- Moi nhom loi/bai chi doc mot lan trong mot luot thi, tranh lap am thanh do su kien lap.
- Khong phat thitruot.mp3, khong khoa luot thi va khong chuyen loi tru 5 diem thanh loi loai truc tiep.
- Khong thay doi cach xu ly loi loai truc tiep.
- Khong thay doi Code.gs, AdminKetQua.html va cac quy tac diem.

KIEM TRA:
- node --check app.js: PASS.
- Chua the kiem tra am thanh thuc te tren camera/loa trinh duyet. Can thu tren may thi, dam bao trinh duyet da cho phep am thanh.
