# TÀI LIỆU YÊU CẦU NGHIỆP VỤ (BRD)
## Hệ Thống Dò Danh Sách & Điều Phối Sát Hạch (Bản Demo)

**Phiên bản:** 1.0  
**Ngày lập:** 03/12/2026  
**Trạng thái:** Bản hoàn chỉnh v1.0  
**Tài liệu liên quan:**
- Đặc tả yêu cầu phần mềm: [SRS_Do_Danh_Sach_Ho_So.md](file:///C:/Users/admn/.gemini/antigravity/brain/3ce1b372-8a1f-46b3-bd23-db01189913f4/SRS_Do_Danh_Sach_Ho_So.md)
- Kế hoạch kiểm thử: [Test_Plan_Do_Danh_Sach_Ho_So.md](file:///C:/Users/admn/.gemini/antigravity/brain/3ce1b372-8a1f-46b3-bd23-db01189913f4/Test_Plan_Do_Danh_Sach_Ho_So.md)

---

## 1. Tóm tắt điều hành (Executive Summary)

### 1.1. Bối cảnh & Vấn đề nghiệp vụ
Trong công tác tiếp nhận, rà soát và bàn giao hồ sơ thí sinh (ví dụ danh sách đăng ký dự thi / sát hạch lái xe gồm các trường `STT`, `Họ và tên`, `Ngày sinh`, `Số định danh`, `Nơi cư trú`, `Hạng GPLX đã có`), nhân viên điều phối phải cầm tập hồ sơ giấy đọc từng tên để kiểm tra xem thí sinh đã có mặt trong danh sách Excel hay chưa, đồng thời ghi nhận **người quản lý** phụ trách tương ứng cho từng bộ hồ sơ.

Khi thực hiện thủ công trực tiếp trên phần mềm Excel thông thường, đơn vị gặp 5 điểm nghẽn lớn:
1. **Tốn thời gian tìm kiếm & tô màu thủ công:** Phải nhấn `Ctrl + F`, gõ tên có dấu chính xác, tìm đúng dòng rồi tự tô màu vàng — dễ chậm nhịp khi có người đọc tên liên tục.
2. **Dễ sai sót khi nghe/đọc tên tiếng Việt:** Tên phát âm gần giống hoặc thiếu dấu dễ bị bỏ sót hoặc ghi nhận nhầm sang danh sách thiếu.
3. **Thiếu trực quan khi đối chiếu:** Không nhìn thấy toàn cảnh tiến độ tô màu trực tiếp ngay bên cạnh màn hình thao tác.
4. **Khó theo dõi phân công Người quản lý:** Nếu ghi chú rời rạc bên ngoài sẽ mất nhiều công tổng hợp lại số lượng hồ sơ của từng người quản lý và ghép vào file Excel gốc cuối buổi.
5. **Rủi ro lộ lọt thông tin cá nhân:** Danh sách hồ sơ chứa thông tin nhạy cảm (`Ngày sinh`, `Số định danh`, `Nơi cư trú`), không phù hợp để tải bừa bãi lên các dịch vụ trực tuyến bên thứ ba nếu chưa cần thiết.

### 1.2. Giải pháp đề xuất
Xây dựng công cụ web chạy trực tiếp trên trình duyệt cho phép **nhập file Excel sẵn có**, **đối chiếu tên bằng giọng nói hoặc gõ phím**, **hiển thị bảng Excel Live kế bên với thao tác tô màu trực quan theo thời gian thực**, **gán ngay tên Người quản lý vào cột kế bên**, và **xuất lại file Excel hoàn chỉnh** chỉ với một cú nhấp chuột.

---

## 2. Mục tiêu nghiệp vụ & Chỉ số đo lường (Business Objectives & KPIs)

| Mã mục tiêu | Mục tiêu nghiệp vụ | Chỉ số đo lường thành công (KPI / Target) |
|---|---|---|
| **BO-01** | Tăng tốc độ kiểm tra và đánh dấu hồ sơ thí sinh trong giờ cao điểm. | Giảm thời gian xử lý trung bình mỗi hồ sơ (tìm + tô + ghi quản lý) xuống mức vài giây, đặc biệt khi dùng chế độ đọc theo lô hoặc ghim quản lý. |
| **BO-02** | Giảm sai sót đánh dấu nhầm, bỏ sót hồ sơ có sẵn trong danh sách. | Tự động gợi ý các trường hợp phát âm/gõ gần giống để người vận hành xác nhận trước khi kết luận thiếu. |
| **BO-03** | Chuẩn hóa việc gắn trách nhiệm Người quản lý cho từng hồ sơ. | 100% hồ sơ đã đối chiếu có thể gán tên Người quản lý ngay tại chỗ và tổng hợp được số lượng theo từng người cuối buổi. |
| **BO-04** | Tự động hóa khâu tổng hợp báo cáo cuối phiên làm việc. | Xuất ngay 2 file kết quả (`Danh sách gốc đã tô vàng + cột Người quản lý` và `Danh sách tên bị thiếu`), không cần chỉnh sửa thủ công lại trên Excel. |
| **BO-05** | Bảo đảm an toàn dữ liệu cá nhân của thí sinh. | Toàn bộ dữ liệu danh sách hồ sơ được xử lý và lưu trữ cục bộ tại máy người vận hành, không đẩy dữ liệu nhạy cảm lên máy chủ ngoài. |

---

## 3. Các bên liên quan (Stakeholders)

| Bên liên quan | Vai trò & Mối quan tâm chính |
|---|---|
| **Chủ sản phẩm / Điều phối viên hồ sơ** | Quyết định quy trình nghiệp vụ, cấu trúc file Excel đầu vào/đầu ra và nghiệm thu tính tiện dụng thực tế. |
| **Nhân viên trực tiếp dò hồ sơ** | Người dùng cuối: cần thao tác nhanh, ít bấm chuột, nhìn rõ dòng nào vừa được tô trên màn hình, dễ sửa khi lỡ tay bấm nhầm. |
| **Người quản lý hồ sơ (Thầy/Cô/Cán bộ phụ trách)** | Cần được gán chính xác vào các hồ sơ mình phụ trách và nắm được tổng số lượng hồ sơ đã bàn giao. |
| **Kỹ thuật & Kiểm thử (Dev/QA)** | Tiếp nhận BRD làm căn cứ xây dựng SRS, Test Plan và kiểm chứng chất lượng sản phẩm trước khi đưa vào vận hành. |

---

## 4. Phạm vi nghiệp vụ (Business Scope)

### 4.1. Trong phạm vi (In-Scope)
- Hỗ trợ nhập danh sách thí sinh từ các file bảng tính phổ biến (`.xlsx`, `.xls`, `.csv`), tương thích tốt với mẫu bảng có cột STT ở A, Họ tên ở B và tiêu đề gộp 2 dòng đầu.
- Hỗ trợ dò tên theo cả 2 hình thức: **đọc qua micro** và **nhập bàn phím**.
- Hỗ trợ phản hồi bằng âm thanh tiếng Việt khi có kết quả hoặc khi chuyển sang bước hỏi tên Người quản lý.
- Hiển thị **bảng Excel Live** song song để người dùng nhìn thấy trực tiếp từng thao tác tô màu và điền người quản lý.
- Cung cấp đa dạng phương thức gán **Người quản lý**: hỏi 2 bước sau khi tô, ghim sẵn 1 người cho cả lô, nút chọn nhanh 1 chạm, nhập gộp 1 câu, và chỉnh sửa trực tiếp trên bảng.
- Quản lý danh sách tên bị thiếu, lịch sử đối chiếu, thống kê tổng quan và xuất file Excel đầu ra.

### 4.2. Ngoài phạm vi (Out-of-Scope — Giai đoạn v1.0)
- Tích hợp AI bên ngoài (Gemini API) hoặc nhận diện chữ viết tay từ ảnh chụp.
- Hệ thống tài khoản đăng nhập, phân quyền đa người dùng hoặc đồng bộ dữ liệu thời gian thực qua Internet giữa nhiều máy.
- Lưu trữ tập trung trên cơ sở dữ liệu máy chủ doanh nghiệp.
- Quản lý toàn bộ vòng đời hồ sơ sau khâu kiểm tra/điểm danh (lệ phí, lịch thi, cấp bằng).

---

## 5. Quy trình nghiệp vụ Hiện tại vs Đề xuất (As-Is vs To-Be)

```mermaid
flowchart TB
    subgraph ASIS["Quy trình Hiện tại (As-Is – Thủ công trên Excel)"]
        A1["Mở file Excel danh sách"] --> A2["Đọc tên trên hồ sơ giấy"]
        A2 --> A3["Nhấn Ctrl+F gõ đúng dấu"]
        A3 --> A4{"Tìm thấy?"}
        A4 -->|"Có"| A5["Tự chọn ô & bấm tô vàng"]
        A5 --> A6["Tự gõ tên Quản lý sang cột bên"]
        A4 -->|"Không"| A7["Tự ghi tay ra giấy/sheet khác"]
    end

    subgraph TOBE["Quy trình Đề xuất (To-Be – Web Dò Live & Quản lý)"]
        B1["Import file Excel (tự nhận Cột B & tiêu đề gộp)"] --> B2["Đọc hoặc gõ tên thí sinh"]
        B2 --> B3{"Hệ thống tự khớp không dấu / gần đúng"}
        B3 -->|"Khớp"| B4["Tự cuộn & tô vàng trực tiếp trên bảng Live"]
        B4 --> B5["Gán Người quản lý<br/>(2 bước / Ghim nhanh / 1 chạm / Nói gộp)"]
        B3 -->|"Không khớp"| B6["Tự động đưa vào Danh sách thiếu"]
        B5 --> B7["1 click xuất Excel hoàn chỉnh cuối buổi"]
        B6 --> B7
    end
```

---

## 6. Yêu cầu nghiệp vụ chi tiết (Business Requirements)

| Mã BR | Tên yêu cầu | Mô tả nghiệp vụ & Giá trị mang lại | Độ ưu tiên |
|---|---|---|---|
| **BR-01** | **Nạp danh sách linh hoạt theo đúng mẫu thực tế** | Hệ thống phải đọc được file Excel sẵn có của đơn vị, mặc định nhận diện cột tên thí sinh từ **Cột B** (tránh nhầm sang Cột A là STT) và bỏ qua đúng **1 hoặc 2 dòng tiêu đề gộp**, đồng thời cho phép chỉnh lại cột khi mẫu file thay đổi. | Bắt buộc (Must) |
| **BR-02** | **Đối chiếu tên thông minh không phụ thuộc dấu câu chính xác** | Người dùng chỉ cần đọc hoặc gõ không dấu/chữ thường, hệ thống vẫn tìm đúng thí sinh; trường hợp sai sót nhẹ do phát âm hoặc gõ nhầm, hệ thống phải đưa ra các gợi ý gần giống để con người xác nhận thay vì loại bỏ oan. | Bắt buộc (Must) |
| **BR-03** | **Hiển thị trực tiếp (Xem Live) song song với thao tác** | Mọi hành động tìm thấy và đánh dấu tên phải hiển thị tức thì trên bảng Excel thu nhỏ đặt ngay kế bên (tự cuộn đến đúng dòng, có hiệu ứng báo đang tô), giúp người dùng kiểm chứng bằng mắt ngay lập tức mà không cần mở file Excel song song. | Bắt buộc (Must) |
| **BR-04** | **Gán Người quản lý ngay sau khi tô tên thí sinh** | Mỗi dòng thí sinh được xem là 1 hồ sơ độc lập cần gắn tên Người quản lý vào một cột kế bên. Hệ thống phải hỗ trợ hỏi tiếp tên Người quản lý ngay sau khi tô xong tên thí sinh (kể cả tự bật lại micro nếu đang đọc bằng giọng nói). | Bắt buộc (Must) |
| **BR-05** | **Tối ưu tốc độ khi xử lý số lượng lớn** | Để tránh thao tác đọc lặp lại 2 lần cho hàng trăm hồ sơ, nghiệp vụ phải cho phép: (1) Ghim cố định 1 người quản lý cho cả lô hồ sơ, (2) Chọn nhanh 1 chạm từ danh sách quản lý hay dùng, và (3) Nhập/đọc gộp cả tên thí sinh lẫn quản lý trong 1 câu. | Cao (Should) |
| **BR-06** | **Ghi nhận & xử lý hồ sơ thiếu / nhầm lẫn** | Những tên đọc lên nhưng không có trong danh sách gốc phải được tập hợp tự động vào `Danh sách thiếu`. Người vận hành phải có quyền chỉnh sửa thủ công (bật/tắt tô, sửa tên quản lý trực tiếp trên bảng Live, xóa tên khỏi danh sách thiếu) khi có sai sót. | Bắt buộc (Must) |
| **BR-07** | **Xuất báo cáo Excel hoàn chỉnh cuối buổi** | Hệ thống xuất file Excel giữ nguyên bảng gốc kèm màu vàng nổi bật ở các thí sinh đã có và cột `Người quản lý` điền sẵn dữ liệu; đồng thời xuất được file riêng cho danh sách thiếu phục vụ đối chiếu bổ sung. | Bắt buộc (Must) |
| **BR-08** | **Duy trì trạng thái làm việc & Bảo mật tại chỗ** | Nếu người dùng lỡ tải lại trang giữa buổi dò, dữ liệu đang dò dở không bị mất. Thông tin thí sinh không được tự ý gửi lên máy chủ ngoài để bảo vệ dữ liệu cá nhân. | Bắt buộc (Must) |

---

## 7. Quy tắc nghiệp vụ (Business Rules)

| Mã quy tắc | Nội dung quy tắc nghiệp vụ |
|---|---|
| **BRL-01** | **Đơn vị hồ sơ:** Mỗi dòng dữ liệu hợp lệ (sau các dòng tiêu đề) tương ứng với **1 hồ sơ thí sinh duy nhất**, có trạng thái tô màu và thông tin Người quản lý độc lập. |
| **BRL-02** | **Xử lý trùng họ tên:** Khi nhiều dòng có cùng họ tên giống hệt nhau, lượt dò tự động ưu tiên đánh dấu dòng **chưa được tô** đầu tiên. |
| **BRL-03** | **Quyền ưu tiên gán Người quản lý:** Nếu người dùng nhập gộp quản lý trong câu → dùng tên đó; nếu không có mà đang bật Ghim → dùng tên đang ghim; nếu không ghim → chuyển sang bước chờ nhập/chọn quản lý (có quyền `Bỏ qua`). |
| **BRL-04** | **Tính nhất quán của Danh sách thiếu:** Một tên chỉ xuất hiện tối đa 1 lần trong danh sách thiếu; nếu tên đó sau này được xác nhận khớp trong danh sách gốc thì tự động được gỡ khỏi danh sách thiếu. |
| **BRL-05** | **Đồng bộ hiển thị và file xuất:** Mọi dòng được tô vàng và tên Người quản lý hiển thị trên màn hình Xem Live phải khớp 100% với nội dung trong file Excel xuất ra. |
| **BRL-06** | **Làm lại an toàn:** Thao tác xóa/làm lại trạng thái phiên dò bắt buộc phải có bước xác nhận từ người dùng và chỉ xóa kết quả đã dò, **không xóa bảng danh sách gốc** vừa import. |

---

## 8. Giả định, Ràng buộc & Phụ thuộc (Assumptions, Constraints & Dependencies)

### 8.1. Giả định (Assumptions)
- Người vận hành sử dụng trình duyệt hiện đại trên máy tính (Google Chrome hoặc Microsoft Edge) và có cấp quyền Micro nếu muốn dùng tính năng đọc tên bằng giọng nói.
- Dữ liệu danh sách thí sinh nằm ở sheet đầu tiên của file Excel/CSV và có ít nhất 1 cột chứa họ tên đầy đủ.

### 8.2. Ràng buộc (Constraints)
- **Kiến trúc không máy chủ:** Ứng dụng chạy hoàn toàn ở phía trình duyệt, do đó bị giới hạn bởi dung lượng bộ nhớ cục bộ trình duyệt (~5MB với `localStorage`) khi lưu cache cho file quá lớn.
- **Độ chính xác nhận dạng giọng nói:** Phụ thuộc vào bộ máy nhận dạng tiếng Việt của trình duyệt và chất lượng micro / độ ồn môi trường xung quanh (tên riêng hiếm hoặc phát âm địa phương có thể cần xác nhận lại hoặc chọn qua nút bấm nhanh).

### 8.3. Phụ thuộc (Dependencies)
- Phụ thuộc thư viện xử lý bảng tính (`xlsx-js-style`) để đọc và xuất file Excel có tô màu nền/chữ.
- Yêu cầu kết nối Internet ở lần mở trang (nếu thư viện tải qua CDN) và khi sử dụng giọng đọc dự phòng Google TTS.

---

## 9. Rủi ro nghiệp vụ & Kế hoạch chấp nhận sản phẩm (Risks & UAT Acceptance)

### 9.1. Rủi ro nghiệp vụ chính
| Rủi ro | Mức độ | Biện pháp giảm thiểu về mặt quy trình / sản phẩm |
|---|---|---|
| Trình duyệt nhận diện sai tên riêng người quản lý khi đọc bằng giọng nói. | Cao | Bố trí danh sách **nút chọn nhanh 1 chạm** các tên quản lý hay dùng và cho phép bấm sửa trực tiếp trên ô bảng Live. |
| Trùng hoàn toàn họ tên giữa 2 thí sinh khác ngày sinh/CCCD. | Trung bình | Cho phép người vận hành quan sát bảng Live kế bên để kiểm chứng ngay các cột Ngày sinh / Số định danh và bấm chọn thủ công đúng dòng nếu cần. |
| Mất điện / lỡ đóng tab giữa buổi kiểm tra. | Trung bình | Tự động lưu trạng thái phiên làm việc sau mỗi thao tác để mở lại tiếp tục ngay. |

### 9.2. Điều kiện nghiệm thu nghiệp vụ (Business Acceptance)
Sản phẩm v1.0 được nghiệm thu đưa vào sử dụng thực tế khi:
1. Nhân viên vận hành hoàn tất trơn tru 1 kịch bản dò thử trên file danh sách thật (như `testAI1.xlsx`), từ khâu import → đọc tên tô màu Live → gán quản lý → xử lý tên thiếu → xuất file Excel.
2. File Excel xuất ra mở được bằng Microsoft Excel, hiển thị đúng các ô được tô vàng và cột `Người quản lý` không bị lệch dòng.
3. Đáp ứng toàn bộ tiêu chí nghiệm thu `P0` trong [Test_Plan_Do_Danh_Sach_Ho_So.md](file:///C:/Users/admn/.gemini/antigravity/brain/3ce1b372-8a1f-46b3-bd23-db01189913f4/Test_Plan_Do_Danh_Sach_Ho_So.md).
