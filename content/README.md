# Quản lý nội dung (CMS) – Agasound Việt Nam

Thư mục `content/` là nguồn dữ liệu gốc duy nhất cho website **agasound.com.vn** (song ngữ VI + EN), mỗi mục là một tệp JSON riêng:

- `content/san-pham/<slug>.json` — Sản phẩm (kèm tổng quan, tính năng, thông số kỹ thuật, SEO, video YouTube)
- `content/danh-muc/<key>.json` — 22 trang danh mục sản phẩm (VI + EN)
- `content/du-an/<slug>.json` — Công trình / dự án thực tế
- `content/tin-tuc/<slug>.json` — Tin tức, sự kiện & ấn phẩm truyền thông
- `content/giai-phap/<slug>.json` — Giải pháp âm thanh
- `content/quy-trinh/<slug>.json` — Quy trình triển khai 5 bước
- `content/phan-mem/<slug>.json` — Phần mềm điều khiển tải về
- `content/banner/<id>.json` — Banner trang chủ & trang con
- `content/cai-dat/*.json` — Cấu hình toàn trang: thông tin công ty (`cong-ty.json`), menu (`menu.json`), chân trang (`footer.json`), nút và nhãn giao diện (`nut-va-nhan.json`)
- `content/trang/*.json` — Nội dung & SEO cho các trang chính: `trang-chu.json`, `gioi-thieu.json`, `lien-he.json`, `tai-ve.json`, `giai-phap.json`, `du-an.json`, `tin-tuc.json`, `san-pham.json`

## Quy tắc chỉnh sửa

1. **Chỉ chỉnh sửa trong `content/`** (trực tiếp hoặc qua giao diện CMS).
2. **Không sửa tay các tệp JSON tổng hợp** (`san-pham/san-pham.json`, `san-pham/noi-dung/*.json`, `du-an/du-an.json`, `tin-tuc/tin-tuc.json`, `en/*.json`, `banner/banner.json`, ...).
3. Mỗi khi có thay đổi trong `content/**` được đẩy lên nhánh `main`, GitHub Action (`.github/workflows/build-data.yml`) sẽ tự động chạy `node scripts/build-data.mjs` để sinh lại toàn bộ các tệp tổng hợp và kích hoạt build lại website.
4. Đặt `"published": false` để tạm ẩn một mục khỏi website mà không cần xóa tệp; đổi giá trị `"order"` để thay đổi thứ tự hiển thị.
5. **Không đổi tên hoặc di chuyển các tệp ảnh** đang lưu trong repo.
