// Kết nối Google Gemini: sinh văn bản (LLM) và tạo vector embedding
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
dotenv.config();

// timeout 90 giây cho mỗi lần gọi (mặc định của Node là 5 phút -> người dùng chờ quá lâu)
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY, httpOptions: { timeout: 90000 } });

// GEMINI_MODEL có thể ghi nhiều model, cách nhau dấu phẩy: model đầu là chính, các model sau là dự phòng
const CHAT_MODELS = (process.env.GEMINI_MODEL || 'gemini-3.8-flash').split(',').map((s) => s.trim()).filter(Boolean);
const EMBED_MODEL = process.env.GEMINI_EMBED_MODEL || 'gemini-embedding-001';
const RPM = Number(process.env.GEMINI_RPM || 5); // giới hạn số lần gọi/phút của gói miễn phí
export const EMBED_DIM = 768; // giảm số chiều cho nhẹ (mặc định 3072)

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Chuẩn hóa vector về độ dài 1 -> khoảng cách L2 trong Chroma tương đương cosine
function normalize(v) {
  const n = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
  return v.map((x) => x / n);
}

/* ---------- Hàng đợi giới hạn tốc độ: không bao giờ vượt RPM lần gọi chat trong 60 giây ---------- */
const callTimes = [];
let queue = Promise.resolve();
function rateLimited(fn) {
  const run = queue.then(async () => {
    for (;;) {
      const now = Date.now();
      while (callTimes.length && now - callTimes[0] > 60000) callTimes.shift();
      if (callTimes.length < RPM) break;
      await sleep(60000 - (now - callTimes[0]) + 200);
    }
    callTimes.push(Date.now());
  });
  queue = run.catch(() => {});
  return run.then(fn);
}

/* ---------- Phân loại lỗi ---------- */
const errText = (err) => String(err?.message || err);
const isQuota = (err) => /429|RESOURCE_EXHAUSTED/i.test(errText(err));
const isOverload = (err) => /503|UNAVAILABLE|overloaded|high demand/i.test(errText(err));
const isTimeout = (err) => /fetch failed|timeout|ETIMEDOUT|ECONNRESET|aborted/i.test(errText(err) + errText(err?.cause));
const isRetryable = (err) => isQuota(err) || isOverload(err) || isTimeout(err);

// Google gửi kèm "Please retry in 35.8s" -> chờ đúng khoảng đó
function retryDelayMs(err, attempt) {
  const m = errText(err).match(/retry in ([\d.]+)s|"retryDelay":"(\d+)s"/i);
  if (m) return Math.min(60000, Math.ceil(parseFloat(m[1] || m[2]) * 1000) + 500);
  return 2000 * (attempt + 1) * (attempt + 1);
}

/** Câu báo lỗi dễ hiểu cho sinh viên (thay cho JSON lỗi thô) */
export function friendlyError(err) {
  if (isQuota(err)) return 'Trợ lý AI đã dùng hết lượt miễn phí trong phút này. Bạn đợi khoảng 1 phút rồi hỏi lại nhé.';
  if (isOverload(err)) return 'Máy chủ Gemini đang quá tải tạm thời. Bạn thử lại sau ít phút nhé.';
  if (isTimeout(err)) return 'Trợ lý AI phản hồi quá lâu (hết thời gian chờ). Bạn thử lại nhé.';
  if (/API key|PERMISSION_DENIED|401|403/i.test(errText(err))) return 'Cấu hình API key của Trợ lý AI chưa đúng. Hãy báo quản trị viên.';
  return errText(err).startsWith('{') ? 'Trợ lý AI đang gặp sự cố, vui lòng thử lại.' : errText(err);
}

/**
 * Tạo embedding cho danh sách đoạn văn.
 * taskType: 'RETRIEVAL_DOCUMENT' khi lưu tài liệu, 'RETRIEVAL_QUERY' khi tìm kiếm câu hỏi.
 */
export async function embedTexts(texts, taskType = 'RETRIEVAL_DOCUMENT') {
  const out = [];
  const BATCH = 50;
  for (let i = 0; i < texts.length; i += BATCH) {
    const batch = texts.slice(i, i + BATCH);
    let res;
    for (let attempt = 0; ; attempt++) {
      try {
        res = await ai.models.embedContent({
          model: EMBED_MODEL,
          contents: batch,
          config: { taskType, outputDimensionality: EMBED_DIM },
        });
        break;
      } catch (err) {
        if (!isRetryable(err) || attempt >= 3) throw err;
        await sleep(retryDelayMs(err, attempt));
      }
    }
    for (const e of res.embeddings) out.push(normalize(e.values));
    if (i + BATCH < texts.length) await sleep(800);
  }
  return out;
}

export async function embedQuery(text) {
  const [v] = await embedTexts([text], 'RETRIEVAL_QUERY');
  return v;
}

/**
 * Sinh văn bản. json=true -> yêu cầu Gemini trả về JSON hợp lệ.
 * Thử model chính; nếu quá tải/hết lượt thì thử lại hoặc chuyển sang model dự phòng.
 */
export async function generate(prompt, { system, json = false, temperature = 0.3 } = {}) {
  let lastErr;
  for (const [idx, model] of CHAT_MODELS.entries()) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await rateLimited(() =>
          ai.models.generateContent({
            model,
            contents: prompt,
            config: {
              systemInstruction: system,
              temperature,
              ...(json ? { responseMimeType: 'application/json' } : {}),
            },
          })
        );
        const text = res.text || '';
        if (!json) return text.trim();
        try {
          return JSON.parse(text.replace(/^```json\s*|```$/g, '').trim());
        } catch {
          throw new Error('AI trả về JSON không hợp lệ, vui lòng thử lại');
        }
      } catch (err) {
        lastErr = err;
        console.warn(`[Gemini] ${model} lần ${attempt + 1}: ${errText(err).slice(0, 120)}`);
        // Model không tồn tại / không dùng được với key này -> thử model kế tiếp
        if (/404|NOT_FOUND/i.test(errText(err)) && idx < CHAT_MODELS.length - 1) break;
        if (!isRetryable(err)) throw err;
        // Còn model dự phòng -> chuyển sang model đó luôn (mỗi model có hạn mức riêng), không chờ
        if (idx < CHAT_MODELS.length - 1) break;
        if (attempt < 2) await sleep(retryDelayMs(err, attempt));
      }
    }
  }
  throw lastErr;
}
