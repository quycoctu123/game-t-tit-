# 🌳 Gia Phả Dòng Tộc — Phần mềm quản lý gia phả

Ứng dụng quản lý gia phả dòng họ Việt Nam, chạy **hoàn toàn trong trình duyệt**,
không cần máy chủ, không cần Internet sau khi tải. Toàn bộ dữ liệu lưu ngay trên
máy người dùng (localStorage) — riêng tư và luôn sẵn sàng.

👉 Mở **`index.html`** để dùng phần mềm. Mở **`database-sample.html`** để xem và
nạp bộ dữ liệu mẫu (dòng họ Nguyễn Văn — 5 đời, 46 thành viên).

## Tính năng chính

| Nhóm | Chi tiết |
|------|----------|
| **Sơ đồ cây** | Bố cục *tidy-tree* tự động, không chồng lấn; nối vợ chồng (♥), cha–con; thu/phóng bằng lăn chuột, kéo thả, chụm hai ngón; thu gọn/bung từng nhánh; "xem nhánh" của một người (tổ tiên / con cháu). |
| **Quản lý thành viên** | Thêm/sửa/xoá; ảnh đại diện (tự thu nhỏ); nhiều vợ/chồng kèm trạng thái (kết hôn / ly hôn); nghề nghiệp, chức danh, nguyên quán, thẻ… Thêm nhanh "con" / "vợ chồng" tự điền sẵn quan hệ. |
| **Xưng hô họ hàng** | Tự tính cách gọi theo quan hệ Việt Nam (ông/bà, cô/dì/chú/bác/cậu, anh/chị/em họ, cháu nội/ngoại, kỵ, thông gia…) và vẽ đường quan hệ giữa hai người. |
| **Ngày giỗ âm lịch** | Quy đổi Dương ↔ Âm lịch (thuật toán Hồ Ngọc Đức, múi giờ +7); nhắc ngày giỗ sắp tới, tính giỗ lần thứ mấy và năm can chi. |
| **Thống kê** | Số đời, giới tính, số cặp, tuổi thọ trung bình, phân bố theo đời, người nhiều con nhất… |
| **Kiểm tra dữ liệu** | Phát hiện lỗi (tham chiếu chết, hôn nhân một chiều, ngày mất trước ngày sinh, vòng lặp quan hệ…) và cảnh báo (tuổi cha mẹ bất thường, lệch đời…). |
| **Nhập / xuất** | Nhập & **gộp** tệp JSON; xuất JSON (sao lưu) và CSV (mở bằng Excel, có BOM cho tiếng Việt); in / lưu PDF. |
| **Khác** | Hoàn tác / làm lại (Ctrl+Z / Ctrl+Y), tìm kiếm nhanh không dấu (Ctrl+K), giao diện sáng/tối, phím tắt, hỗ trợ điện thoại. |

## Phím tắt

`Ctrl+K` tìm kiếm · `N` thêm người · `Ctrl+Z/Y` hoàn tác/làm lại ·
`Ctrl+S` xuất sao lưu · `1…6` chuyển tab · `F` thu cây vừa khung · `Esc` đóng hộp thoại.

## Cấu trúc mã nguồn

```
index.html              — Giao diện phần mềm quản lý
database-sample.html    — Trang xem & nạp dữ liệu mẫu
assets/
  css/app.css           — Toàn bộ giao diện (2 chế độ sáng/tối)
  js/
    utils.js            — Tiện ích: ngày tháng, escape HTML, tìm kiếm không dấu, file…
    lunar.js            — Chuyển đổi Dương ↔ Âm lịch Việt Nam, can chi, ngày giỗ
    store.js            — Tầng dữ liệu: chuẩn hoá, chỉ mục quan hệ, kiểm tra, hoàn tác, lưu trữ
    kinship.js          — Bộ tính xưng hô họ hàng
    tree.js             — Thuật toán bố cục cây + vẽ + thu phóng
    views.js            — Dựng HTML cho bảng, thẻ, thống kê, ngày giỗ, kiểm tra, chi tiết
    sample-data.js      — Dữ liệu mẫu (nguồn dùng chung cho cả hai trang)
    app.js              — Bộ điều khiển chính, sự kiện, phím tắt
```

Mã viết bằng JavaScript thuần (không framework, không bước build). Mỗi tệp là một
module gắn vào `window`, nên mở trực tiếp bằng `file://` cũng chạy được.

## Định dạng dữ liệu

Mỗi thành viên là một đối tượng JSON. Bản cũ dùng `spouse` (chuỗi id) vẫn nhập
được — `store.js` tự nâng cấp sang `spouses` (mảng, kèm trạng thái).

```jsonc
{
  "id": "5",
  "name": "Nguyễn Văn Đức",
  "gender": "male",            // male | female | other
  "generation": 2,
  "birth": "1925-06-12",       // YYYY-MM-DD
  "death": "2005-03-28",       // rỗng nếu còn sống
  "father": "1",
  "mother": "2",
  "spouses": [{ "id": "6", "status": "married" }],
  "title": "Đại tá",
  "occupation": "Quân đội",
  "homeTown": "…", "address": "…", "phone": "…", "email": "…",
  "burial": "…",
  "tags": ["Trưởng chi"],
  "photo": "data:image/jpeg;base64,…",
  "note": "…"
}
```

## Ghi chú kỹ thuật

- **Riêng tư:** dữ liệu chỉ nằm trong trình duyệt của bạn; nên định kỳ **Xuất JSON**
  để sao lưu, vì xoá dữ liệu duyệt web sẽ mất.
- **Âm lịch** tính theo múi giờ +7. Ngày giỗ rơi vào tháng thiếu (29 ngày) sẽ lùi
  ngày 30 về 29 theo tập quán.
- **Bảo mật:** mọi dữ liệu người dùng đều được escape trước khi hiển thị (chống XSS).
