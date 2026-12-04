# Đóng góp

Người sử dụng có thể xem, tải ZIP hoặc clone mã nguồn công khai. Thành viên được mời có thể đóng góp theo quyền repository được cấp; người khác có thể đề xuất thay đổi qua fork và pull request nếu chủ repository cho phép. Quyền xem mã nguồn không đồng nghĩa với quyền ghi lên repository.

Tạo nhánh từ phiên bản đã được thống nhất, kiểm tra `git status` và đọc `AGENTS.md`. Chỉ sửa nguồn chính trong phạm vi yêu cầu. Tên thư mục dùng chữ thường, file tài liệu dùng kebab-case; giữ UTF-8 và tiếng Việt có dấu.

Chạy `node --test tests/unit/flow.test.js`; chạy `pio run -d firmware/esp32` nếu firmware hoặc cấu hình build thay đổi. Khi sửa flow, kiểm tra JSON, ID, wiring và hành vi liên quan. Không deploy vào instance Node-RED của người khác; kiểm thử MQTT bằng môi trường cô lập.

Rà `git diff`, `git diff --check` và file staged; không commit runtime, dependency, log, kết quả nghiệm thu hoặc bí mật. Dùng thông điệp Conventional Commits, ví dụ `fix: correct device state handling`. Ghi rõ kiểm thử đã chạy và giới hạn trong PR.
