const messagesEl = document.getElementById("messages");
const inputBox    = document.getElementById("inputBox");
const sendBtn     = document.getElementById("sendBtn");
const imageInput  = document.getElementById("imageInput");
const previewWrap = document.getElementById("previewWrap");
const previewImg  = document.getElementById("previewImg");
const removeImg   = document.getElementById("removeImg");

let attachedBase64 = null;
let attachedMime   = null;
let attachedDataUrl = null;   // result.html 전달용 원본 dataURL

// ── Ctrl+V 클립보드 붙여넣기 ─────────────────────────────
document.addEventListener("paste", (e) => {
  const items = e.clipboardData?.items;
  if (!items) return;
  for (const item of items) {
    if (item.type.startsWith("image/")) {
      loadImageFile(item.getAsFile());
      break;
    }
  }
});

// ── 이미지 선택 (파일 버튼) ──────────────────────────────
imageInput.addEventListener("change", () => {
  const file = imageInput.files[0];
  if (!file) return;
  loadImageFile(file);
  imageInput.value = "";
});

// ── 공통 이미지 로드 ─────────────────────────────────────
function loadImageFile(file) {
  const reader = new FileReader();
  reader.onload = (e) => {
    const dataUrl    = e.target.result;
    attachedMime     = file.type;
    attachedBase64   = dataUrl.split(",")[1];
    attachedDataUrl  = dataUrl;          // 원본 dataURL 보존

    previewImg.src = dataUrl;
    previewWrap.style.display = "flex";
  };
  reader.readAsDataURL(file);
}

// ── 이미지 제거 ──────────────────────────────────────────
removeImg.addEventListener("click", clearImage);

function clearImage() {
  attachedBase64  = null;
  attachedMime    = null;
  attachedDataUrl = null;
  previewImg.src  = "";
  previewWrap.style.display = "none";
}

// ── 메시지 전송 ──────────────────────────────────────────
sendBtn.addEventListener("click", sendMessage);
inputBox.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); }
});

async function sendMessage() {
  const text = inputBox.value.trim();
  if (!text && !attachedBase64) return;

  // 채팅창에 사용자 버블 표시
  appendMsg("user", text, attachedDataUrl);
  inputBox.value = "";

  const base64ToSend  = attachedBase64;
  const mimeToSend    = attachedMime;
  const dataUrlToSend = attachedDataUrl;   // result.html 전달용
  clearImage();

  const loadingId = appendLoading();

  try {
    const body = { query: text };
    if (base64ToSend) {
      body.image_base64 = base64ToSend;
      body.image_mime   = mimeToSend;
    }

    const res  = await fetch("http://localhost:3000/ask", {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify(body),
    });
    const data = await res.json();

    removeLoading(loadingId);

    const answer = data.ok ? data.answer : `오류: ${data.error}`;
    appendMsg("bot", answer);

    // ── result.html 로 이동 (sessionStorage 경유) ────────
    if (data.ok) {
      sessionStorage.setItem("ict_result", JSON.stringify({
        query:    text,
        imageSrc: dataUrlToSend || null,   // 이미지 없으면 null
        answer:   answer,
      }));
      window.location.href = "result.html";
    }

  } catch (err) {
    removeLoading(loadingId);
    appendMsg("bot", `서버 연결 오류: ${err.message}`);
  }
}

// ── 버블 헬퍼 ────────────────────────────────────────────
function appendMsg(role, text, imgSrc = null) {
  const wrap = document.createElement("div");
  wrap.className = `msg ${role}`;

  if (imgSrc) {
    const imgEl = document.createElement("img");
    imgEl.src = imgSrc;
    imgEl.className = "msg-image";
    wrap.appendChild(imgEl);
  }

  if (text) {
    const bubble = document.createElement("div");
    bubble.className = "msg-bubble";
    bubble.textContent = text;
    wrap.appendChild(bubble);
  }

  messagesEl.appendChild(wrap);
  messagesEl.scrollTop = messagesEl.scrollHeight;
  return wrap;
}

function appendLoading() {
  const id   = "loading-" + Date.now();
  const wrap = document.createElement("div");
  wrap.className = "msg bot";
  wrap.id = id;
  wrap.innerHTML = `<div class="msg-bubble loading"><span></span><span></span><span></span></div>`;
  messagesEl.appendChild(wrap);
  messagesEl.scrollTop = messagesEl.scrollHeight;
  return id;
}

function removeLoading(id) {
  document.getElementById(id)?.remove();
}