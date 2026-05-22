import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import fetch from "node-fetch";
import FormData from "form-data";

dotenv.config();

const app  = express();
const PORT = 3000;

app.use(cors());
app.use(express.json({ limit: "20mb" }));
app.use(express.static("."));

// ─────────────────────────────────────────────────────────
// 1단계: 이미지 업로드 → upload_file_id 반환
// 공식 문서 기준: multipart/form-data, file + user 필드
// ─────────────────────────────────────────────────────────
async function uploadImageToDify(base64, mime) {
  const buffer   = Buffer.from(base64, "base64");
  const ext      = mime.split("/")[1] || "png";   // "image/png" → "png"
  const filename = `upload.${ext}`;

  const form = new FormData();
  // 공식 문서: --form 'file=@localfile;type=image/[png|jpeg|jpg|webp|gif]'
  form.append("file", buffer, {
    filename,
    contentType: mime,   // image/png, image/jpeg 등
  });
  // 공식 문서: --form 'user=abc-123'
  form.append("user", "web-user");

  const res = await fetch("https://api.dify.ai/v1/files/upload", {
    method:  "POST",
    headers: {
      Authorization: `Bearer ${process.env.DIFY_API_KEY}`,
      ...form.getHeaders(),   // multipart/form-data boundary 자동 설정
    },
    body: form,
  });

  const data = await res.json();

  if (!res.ok) {
    throw new Error(`파일 업로드 실패 [${res.status}]: ${JSON.stringify(data)}`);
  }

  // 공식 문서 응답: { id, name, size, extension, mime_type, created_by, created_at }
  console.log("[파일 업로드 완료]", { id: data.id, name: data.name, size: data.size });
  return data.id;  // upload_file_id
}

// ─────────────────────────────────────────────────────────
// POST /ask
// body: { query: string, image_base64?: string, image_mime?: string }
// ─────────────────────────────────────────────────────────
app.post("/ask", async (req, res) => {
  const { query = "", image_base64, image_mime } = req.body;

  if (!query.trim() && !image_base64) {
    return res.status(400).json({ ok: false, error: "질문 또는 이미지를 입력하세요." });
  }

  try {
    // 1단계: 이미지가 있으면 먼저 업로드
    let uploadFileId = null;
    if (image_base64 && image_mime) {
      uploadFileId = await uploadImageToDify(image_base64, image_mime);
    }

    // 2단계: 채팅 메시지 전송
    const difyBody = {
      inputs: {},
      query:  query || "이미지를 분석해 주세요.",
      response_mode:   "blocking",
      conversation_id: "",
      user: "web-user",
    };

    // 업로드된 파일 ID를 local_file 방식으로 첨부
    if (uploadFileId) {
      difyBody.files = [
        {
          type:            "image",
          transfer_method: "local_file",
          upload_file_id:  uploadFileId,
        },
      ];
    }

    const difyRes = await fetch("https://api.dify.ai/v1/chat-messages", {
      method:  "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization:  `Bearer ${process.env.DIFY_API_KEY}`,
      },
      body: JSON.stringify(difyBody),
    });

    const data = await difyRes.json();

    if (!difyRes.ok) {
      console.error("[Dify 오류]", data);
      return res.status(500).json({ ok: false, error: JSON.stringify(data) });
    }

    console.log("[응답]", data.answer?.slice(0, 80));
    res.json({ ok: true, answer: data.answer });

  } catch (err) {
    console.error("[서버 오류]", err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`서버 실행 중 → http://localhost:${PORT}`);
});