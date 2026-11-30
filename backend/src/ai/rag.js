// Các chức năng AI: Hỏi đáp RAG, Quiz, Flashcard, Tóm tắt, Gợi ý trả lời
import { PromptTemplate } from '@langchain/core/prompts';
import { embedQuery, generate } from './gemini.js';
import { search } from './vectorStore.js';

const SYSTEM = `Bạn là "Trợ lý học tập VKU", hỗ trợ sinh viên. Luôn trả lời bằng tiếng Việt, rõ ràng, ngắn gọn.`;

/** Bước Retrieval: tìm các đoạn tài liệu liên quan và đánh số [1], [2]... */
async function retrieve(question, k = 5) {
  const vector = await embedQuery(question);
  const hits = await search(vector, k);
  const context = hits
    .map((h, i) => {
      const page = h.metadata.page ? `, trang ${h.metadata.page}` : '';
      return `[${i + 1}] (Nguồn: ${h.metadata.title}${page})\n${h.text}`;
    })
    .join('\n\n');
  const sources = hits.map((h, i) => ({
    index: i + 1,
    documentId: h.metadata.document_id,
    title: h.metadata.title,
    page: h.metadata.page || null,
    snippet: h.text.slice(0, 200),
  }));
  return { context, sources };
}

const askPrompt = PromptTemplate.fromTemplate(`Dựa CHỈ vào NGỮ CẢNH bên dưới để trả lời CÂU HỎI.
Quy tắc:
- Nếu ngữ cảnh không có thông tin, trả lời: "Mình chưa tìm thấy thông tin này trong tài liệu của trường." Không tự bịa.
- Sau mỗi ý lấy từ tài liệu, ghi số nguồn dạng [1], [2] tương ứng.
- Có thể dùng gạch đầu dòng cho dễ đọc.

NGỮ CẢNH:
{context}

CÂU HỎI: {question}`);

/** Hỏi đáp RAG có trích dẫn nguồn */
export async function askRag(question) {
  const { context, sources } = await retrieve(question);
  if (!context) {
    return { answer: 'Kho tài liệu hiện đang trống. Admin cần tải tài liệu lên trước.', sources: [] };
  }
  const prompt = await askPrompt.format({ context, question });
  const answer = await generate(prompt, { system: SYSTEM, temperature: 0.2 });
  // Chỉ giữ những nguồn thật sự được nhắc tới trong câu trả lời
  const used = sources.filter((s) => answer.includes(`[${s.index}]`));
  return { answer, sources: used.length ? used : [] };
}

const quizPrompt = PromptTemplate.fromTemplate(`Dựa vào NGỮ CẢNH, tạo {n} câu hỏi trắc nghiệm về chủ đề "{topic}".
Trả về JSON đúng dạng:
{{"title": "...", "questions": [{{"question": "...", "options": ["A...", "B...", "C...", "D..."], "answer": 0, "explanation": "..."}}]}}
Trong đó "answer" là chỉ số (0-3) của đáp án đúng. Chỉ dùng kiến thức có trong ngữ cảnh.

NGỮ CẢNH:
{context}`);

export async function makeQuiz(topic, n = 5) {
  const { context, sources } = await retrieve(topic, 6);
  if (!context) throw new Error('Kho tài liệu đang trống');
  const data = await generate(await quizPrompt.format({ context, topic, n }), { system: SYSTEM, json: true, temperature: 0.5 });
  return { data, sources };
}

const flashPrompt = PromptTemplate.fromTemplate(`Dựa vào NGỮ CẢNH, tạo {n} thẻ ghi nhớ (flashcard) về chủ đề "{topic}".
Trả về JSON đúng dạng: {{"title": "...", "cards": [{{"front": "khái niệm/câu hỏi ngắn", "back": "giải thích ngắn gọn"}}]}}

NGỮ CẢNH:
{context}`);

export async function makeFlashcards(topic, n = 8) {
  const { context, sources } = await retrieve(topic, 6);
  if (!context) throw new Error('Kho tài liệu đang trống');
  const data = await generate(await flashPrompt.format({ context, topic, n }), { system: SYSTEM, json: true, temperature: 0.5 });
  return { data, sources };
}

/** Tóm tắt cuộc thảo luận. messages: [{name, content}] */
export async function summarizeChat(messages) {
  const transcript = messages.map((m) => `${m.name}: ${m.content}`).join('\n');
  const prompt = `Tóm tắt cuộc thảo luận nhóm sau thành:
1. Các chủ đề chính
2. Kết luận / quyết định đã thống nhất
3. Việc cần làm (ai làm gì, nếu có)
4. Câu hỏi còn bỏ ngỏ

CUỘC THẢO LUẬN:
${transcript}`;
  return generate(prompt, { system: SYSTEM });
}

export async function summarizeText(fileName, text) {
  const prompt = `Tóm tắt nội dung tài liệu "${fileName}" thành các ý chính (tối đa 10 gạch đầu dòng), kèm 1 câu kết luận.

NỘI DUNG:
${text.slice(0, 30000)}`;
  return generate(prompt, { system: SYSTEM });
}

/** Gợi ý 3 câu trả lời nhanh dựa trên vài tin nhắn gần nhất */
export async function suggestReplies(messages, myName) {
  const transcript = messages.map((m) => `${m.name}: ${m.content}`).join('\n');
  const prompt = `Đây là đoạn chat gần nhất. Hãy gợi ý 3 câu trả lời ngắn (dưới 20 từ) mà "${myName}" có thể gửi tiếp theo.
Trả về JSON: {"suggestions": ["...", "...", "..."]}

${transcript}`;
  const data = await generate(prompt, { system: SYSTEM, json: true, temperature: 0.7 });
  return data.suggestions || [];
}
