# Quy tắc tự động hóa

Node-RED quyết định AUTO/MANUAL; ESP32 chỉ thực thi command. Trong AUTO:

- R1: PIR HIGH và LDR > 2000 yêu cầu bật đèn.
- R2: PIR LOW hoặc LDR ≤ 2000 yêu cầu tắt đèn.
- R3: PIR HIGH và nhiệt độ > 30°C yêu cầu bật máy lạnh.
- R4: nhiệt độ ≤ 26°C yêu cầu tắt máy lạnh.
- R5: PIR LOW yêu cầu tắt cả đèn và máy lạnh.

BR1 yêu cầu điều kiện đổi đèn ổn định 6 giây; nếu điều kiện thay đổi thì đếm lại. BR2 giới hạn đảo trạng thái máy lạnh trong 10 giây sau lần thay đổi. Trong khoảng 26°C < T ≤ 30°C, khi PIR HIGH, máy lạnh giữ trạng thái trước (hysteresis). Các yêu cầu trên vẫn chịu BR1/BR2 tương ứng.

MANUAL không chạy các rule AUTO. Khi trở lại AUTO, cần telemetry hợp lệ mới; không lấy dữ liệu cũ làm căn cứ điều khiển.
