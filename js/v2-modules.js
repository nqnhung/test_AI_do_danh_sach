let examQueues = [
  { id: "P1", name: "Phòng Lý thuyết 01 (Tối đa 23)", max: 23, list: [] },
  { id: "X1", name: "Xe Sa hình 01 - Hạng A (Tối đa 10)", max: 10, list: [] },
  { id: "X2", name: "Xe Sa hình 02 - Hạng A1 (Tối đa 10)", max: 10, list: [] }
];

function switchTab(t) {
  const ws = document.querySelector(".workspace");
  const tab2 = document.getElementById("viewTab2");
  const headingWrap = document.getElementById("tab2HeadingWrap");
  if (ws) ws.classList.toggle("hide", t !== 1);
  if (tab2) tab2.classList.toggle("hide", t !== 2);
  if (headingWrap) headingWrap.classList.toggle("hide", t === 1);
  const zaloQr = document.getElementById("zaloQrBox");
  if (zaloQr) zaloQr.classList.toggle("hide", t !== 3);
  const b1 = document.getElementById("tabBtn1");
  const b2 = document.getElementById("tabBtn2");
  const b3 = document.getElementById("tabBtn3");

  if (b1) b1.classList.toggle("active", t === 1);
  if (b2) b2.classList.toggle("active", t === 2);
  if (b3) b3.classList.toggle("active", t === 3);

  const titleEl = document.getElementById("pageMainTitle");
  if (titleEl) {
    titleEl.textContent = t === 2
      ? "Điều phối & Xếp lượt thi"
      : (t === 3 ? "Tool Kết File" : "Dò danh sách hồ sơ");
  }
  if (t === 2) renderQueueRooms();
}

function autoAssignQueue() {
  let pool = [];
  if (typeof foundRows !== "undefined" && typeof rows !== "undefined" && foundRows.size > 0) {
    const colSel = document.getElementById("col");
    const parsed = colSel ? parseInt(colSel.value, 10) : NaN;
    const cIdx = Number.isNaN(parsed) ? 0 : parsed;
    pool = [...foundRows]
      .map(rIdx => (rows[rIdx] && rows[rIdx][cIdx]) ? String(rows[rIdx][cIdx]).trim() : "")
      .filter(Boolean);
  }
  if (!pool.length) {
    alert("Chưa có thí sinh nào được 'Đã tô' ở Tab 1! Hệ thống dùng danh sách mẫu để bạn xem thử.");
    pool = ["TRẦN QUANG MINH", "TRẦN VĂN NHẪN", "ĐÀO HẢI QUÂN", "NGUYỄN THỊ KIỀU YẾN"];
  }
  examQueues.forEach(r => r.list = []);
  pool.forEach((name, idx) => {
    const room = examQueues[idx % examQueues.length];
    if (room.list.length < room.max) room.list.push({ name, status: idx < 3 ? "run" : "wait" });
  });
  renderQueueRooms();
}

function cycleStatus(rIdx, cIdx) {
  const order = ["wait", "run", "done"];
  const cur = examQueues[rIdx].list[cIdx].status;
  examQueues[rIdx].list[cIdx].status = order[(order.indexOf(cur) + 1) % 3];
  renderQueueRooms();
}

function resetQueue() { examQueues.forEach(r => r.list = []); renderQueueRooms(); }

function renderQueueRooms() {
  const labels = { wait: "Đang chờ", run: "Đang thi", done: "Hoàn thành" };
  const el = document.getElementById("queueRooms");
  if (!el) return;
  el.innerHTML = examQueues.map((r, rIdx) => `
    <div class="room-card">
      <div class="room-head"><strong>${r.name}</strong><span class="tag ok">${r.list.length}/${r.max}</span></div>
      ${r.list.length === 0 ? `<div class="mut">Chưa có thí sinh. Bấm <b>Xếp lượt tự động</b> để lấy danh sách đã tô từ Tab 1.</div>` :
      r.list.map((c, cIdx) => `
          <div class="q-item">
            <span><b>#${cIdx + 1}</b> ${c.name}</span>
            <span class="q-badge q-${c.status}" onclick="cycleStatus(${rIdx},${cIdx})" title="Bấm để đổi trạng thái">${labels[c.status]}</span>
          </div>`).join("")}
    </div>`).join("");
}

function toggleChat() {
  const box = document.getElementById("aiChatBox");
  if (box) box.classList.toggle("hide");
}
function askAI(q) {
  const inp = document.getElementById("aiInput");
  if (!inp) return;
  inp.value = q;
  sendAI();
}
function sendAI() {
  const inp = document.getElementById("aiInput");
  const box = document.getElementById("aiMsgs");
  if (!inp || !box) return;
  const q = inp.value.trim();
  if (!q) return;

  const userDiv = document.createElement("div");
  userDiv.className = "msg usr";
  userDiv.textContent = q;
  box.appendChild(userDiv);
  inp.value = "";
  box.scrollTop = box.scrollHeight;

  const ql = q.toLowerCase();
  const rules = [
    {
      keys: ["giá", "học phí", "a1", "hạng a"],
      ans: `<b>Học phí trọn gói:</b><br>
• Hạng A1: <b style="color:#d93025">750.000đ</b><br>
• Hạng B1 (Tự động): <b style="color:#d93025">18.500.000đ</b><br>
• Hạng B2 (Số sàn): <b style="color:#d93025">17.900.000đ</b><br>
• Hạng C: <b style="color:#d93025">21.000.000đ</b><br>
<i>(Gồm lệ phí thi & xe cảm ứng)</i>`
    },
    {
      keys: ["hồ sơ", "thủ tục"],
      ans: `<b>Hồ sơ gồm:</b><br>
1. <b style="color:#0056b3">Bản sao CCCD</b> (không cần công chứng)<br>
2. <b style="color:#0056b3">Giấy khám sức khỏe</b> lái xe<br>
3. <b style="color:#0056b3">06 ảnh 3x4</b> nền xanh <i style="color:#188038">(chụp miễn phí tại trung tâm)</i>`
    },
    {
      keys: ["lịch"],
      ans: `<b>Lịch học & thi:</b><br>
• Khai giảng: <b style="color:#0056b3">Thứ 2 hàng tuần</b><br>
• Sát hạch: Dự kiến ngày <b style="color:#d93025">15 hàng tháng</b>`
    },
    {
      keys: ["sử dụng"],
      ans: `<b>Hướng dẫn dùng AI Website:</b><br>
1. <b>Tra cứu:</b> <b style="color:#0056b3">Nhập Excel</b> ➔ Bấm <b style="color:#0056b3">Micro</b> đọc tên hoặc <b style="color:#0056b3">Nhập</b> để tra hồ sơ ➔ Chọn <b style="color:#0056b3">Xuất Excel</b><br>
2. <b>Xếp lượt thi</b> cho danh sách đã tô<br>
3. <b>Tool Kết file</b> ➔ Nạp danh sách điểm sát hạch ➔ <b style="color:#0056b3">Xuất file XML/Excel</b><br>
4. <b>Dò hồ sơ đơn vị/đầu mối: </b>Nhập Excel</b> ➔ Thêm tên đơn vị/đầu mối ➔ Chọn tên ➔ Tích Chế Độ Nhanh ➔ Bấm <b style="color:#0056b3">Micro</b> đọc tên hoặc <b style="color:#0056b3">Nhập</b> để tra hồ sơ ➔ Chọn <b style="color:#0056b3">Xuất Excel</b><br>
5. <b>Zalo hỗ trợ:</b> <a href="https://zalo.me" target="_blank" style="color:#d93025; font-weight:bold; text-decoration:none">058.34.888.79</a>`
    }
  ]


  const matched = rules.find(r => r.keys.some(k => ql.includes(k)));
  let ans = matched
    ? matched.ans
    : "Vui lòng để lại <b>Họ tên + SĐT</b>, chuyên viên sẽ liên hệ tư vấn ngay ạ!";

  setTimeout(() => {
    const botDiv = document.createElement("div");
    botDiv.className = "msg bot";
    botDiv.innerHTML = ans;
    box.appendChild(botDiv);
    box.scrollTop = box.scrollHeight;
  }, 250);
}
