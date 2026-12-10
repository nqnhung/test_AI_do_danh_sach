# Candidate List Checker (AI-Assisted Excel Screening Tool)

Ứng dụng web hỗ trợ tiếp nhận, dò tìm và quản lý danh sách hồ sơ thí sinh từ file Excel bằng giọng nói (Speech-to-Text) kết hợp phản hồi âm thanh (Text-to-Speech) và đối chiếu dữ liệu trực tiếp theo thời gian thực.

## 🔗 Truy cập nhanh
* 🌐 **Dùng thử trực tiếp (Live Demo):** [Mở ứng dụng Web](https://nqnhung.github.io/test_AI_do_danh_sach)
* 📄 **Tài liệu đặc tả yêu cầu (SRS v1.0):** [Xem chi tiết SRS_Do_Danh_Sach_Ho_So.md](./docs/SRS_Do_Danh_Sach_Ho_So.md) | [Bản PDF](./srs_dodanhsachAI.pdf)
* 📐 **File nguồn sơ đồ quy trình:** [quytrinh_dodanhsachAI.drawio](./quytrinh_dodanhsachAI.drawio)

---

## ✨ Tính năng chính (v1.0)
* **Import & Nhận diện cột thông minh:** Hỗ trợ file `.xlsx`, `.xls`, `.csv`; tự động nhận diện cột Họ tên, cột Người quản lý và số dòng tiêu đề.
* **Dò tên bằng giọng nói & Tìm kiếm gần đúng:** Tích hợp Web Speech API và thuật toán Levenshtein giúp nhận diện tên tiếng Việt chính xác ngay cả khi phát âm gần đúng.
* **Gán Người quản lý & Chế độ nhanh:** Cho phép ghim sẵn tên Người quản lý để tự động điền vào hồ sơ ngay khi khớp tên thí sinh.
* **Xem Live & Xuất báo cáo:** Hiển thị bảng đối chiếu trực quan theo thời gian thực, thống kê tiến độ và xuất file Excel giữ nguyên định dạng tô vàng cùng danh sách hồ sơ thiếu.

---

## 📊 Luồng nghiệp vụ tổng quát
![Luồng nghiệp vụ tổng quát](./images/business-flow_DoDanhSachAI_ver2.0.drawio.svg)

---

## 🛠️ Công nghệ & Phương pháp
* **Frontend:** HTML5, CSS3, Vanilla JavaScript (Client-side processing, không cần server trung gian)
* **Libraries & APIs:** SheetJS (`xlsx`), Web Speech API (STT/TTS), Levenshtein Distance Algorithm
* **Documentation & BA Artifacts:** SRS (IEEE 830), Business Process Flowchart (Draw.io), Data Dictionary
