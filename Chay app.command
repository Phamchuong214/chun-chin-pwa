#!/bin/bash
# Nhấp đúp file này trên Mac để chạy app.
cd "$(dirname "$0")"
IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null)
echo "======================================================"
echo " Máy tính:  http://localhost:8080"
[ -n "$IP" ] && echo " iPhone (cùng mạng Wi-Fi), mở Safari vào:  http://$IP:8080"
echo " Giữ cửa sổ này mở trong lúc dùng. Đóng cửa sổ = tắt app."
echo "======================================================"
( sleep 1; open "http://localhost:8080" ) &
python3 -m http.server 8080 --bind 0.0.0.0
