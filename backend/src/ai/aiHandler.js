// Xử lý lệnh @AI trong khung chat (chạy bất đồng bộ, không chặn việc gửi tin nhắn)
import path from 'path';
import { query } from '../config/db.js';
import { saveMessage } from '../services/messages.js';
import { askRag, makeQuiz, makeFlashcards, summarizeChat, summarizeText, suggestReplies } from './rag.js';
import { extractPages } from './ingest.js';
import { friendlyError } from './gemini.js';

export const HELP_TEXT = `Các lệnh của Trợ lý AI:
• @AI <câu hỏi> — hỏi đáp dựa trên tài liệu của trường (có trích dẫn)
• @AI /quiz <chủ đề> — tạo bài trắc nghiệm
• @AI /flashcard <chủ đề> — tạo thẻ ghi nhớ
• @AI /tomtat — tóm tắt cuộc thảo luận gần đây
• @AI /tomtat-file — tóm tắt file đính kèm gần nhất
• @AI /goiy — gợi ý câu trả lời nhanh (chỉ mình bạn thấy)
Trong phòng "Trợ lý AI" bạn không cần gõ @AI.`;

/** Tách lệnh: trả về {command, arg} */
export function parseCommand(text) {
  const t = text.trim();
  const m = t.match(/^\/(quiz|flashcard|tomtat-file|tomtat|goiy|help)\b\s*(.*)$/is);
  if (!m) return { command: 'ask', arg: t };
  const map = { quiz: 'quiz', flashcard: 'flashcard', 'tomtat-file': 'summary_file', tomtat: 'summary', goiy: 'suggest', help: 'help' };
  return { command: map[m[1].toLowerCase()], arg: m[2].trim() };
}

async function recentMessages(conversationId, limit) {
  const rows = await query(
    `SELECT m.content, m.sender_type, u.full_name FROM messages m LEFT JOIN users u ON u.id = m.sender_id
     WHERE m.conversation_id = ? AND m.type = 'text' ORDER BY m.id DESC LIMIT ?`,
    [conversationId, limit]
  );
  return rows.reverse().map((r) => ({ name: r.sender_type === 'ai' ? 'Trợ lý AI' : r.full_name, content: r.content }));
}

async function logQuery({ user, conversationId, messageId, command, question, answer, sources, started }) {
  await query(
    `INSERT INTO ai_queries (user_id, conversation_id, message_id, command, question, answer, sources, response_ms)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [user.id, conversationId, messageId, command, question, answer, JSON.stringify(sources || []), Date.now() - started]
  );
}

export async function handleAI({ io, socket, user, conversationId, text }) {
  const room = `conv:${conversationId}`;
  const { command, arg } = parseCommand(text);
  const started = Date.now();
  const post = (msg) => io.to(room).emit('message:new', msg);

  if (command === 'help') {
    post(await saveMessage({ conversationId, senderType: 'ai', type: 'text', content: HELP_TEXT }));
    return;
  }

  io.to(room).emit('ai:thinking', { conversationId, thinking: true });
  try {
    if (command === 'ask') {
      const { answer, sources } = await askRag(arg);
      const msg = await saveMessage({ conversationId, senderType: 'ai', type: 'ai_answer', content: answer, metadata: { sources } });
      await logQuery({ user, conversationId, messageId: msg.id, command, question: arg, answer, sources, started });
      post(msg);
    } else if (command === 'quiz' || command === 'flashcard') {
      if (!arg) throw new Error(`Hãy nhập chủ đề, ví dụ: @AI /${command} quy chế học vụ`);
      const { data, sources } = command === 'quiz' ? await makeQuiz(arg) : await makeFlashcards(arg);
      const msg = await saveMessage({
        conversationId, senderType: 'ai', type: command,
        content: data.title || arg, metadata: { ...data, sources },
      });
      await logQuery({ user, conversationId, messageId: msg.id, command, question: arg, answer: JSON.stringify(data), sources, started });
      post(msg);
    } else if (command === 'summary') {
      const msgs = (await recentMessages(conversationId, 60)).filter((m) => !/^@ai/i.test(m.content || ''));
      if (msgs.length < 3) throw new Error('Chưa đủ tin nhắn để tóm tắt');
      const summary = await summarizeChat(msgs);
      const msg = await saveMessage({ conversationId, senderType: 'ai', type: 'summary', content: summary });
      await logQuery({ user, conversationId, messageId: msg.id, command, question: '(tóm tắt chat)', answer: summary, started });
      post(msg);
    } else if (command === 'summary_file') {
      const [f] = await query(
        "SELECT file_url, file_name FROM messages WHERE conversation_id = ? AND type = 'file' ORDER BY id DESC LIMIT 1",
        [conversationId]
      );
      if (!f) throw new Error('Chưa có file nào trong cuộc trò chuyện');
      const filePath = path.join(process.cwd(), f.file_url); // file_url dạng uploads/xxx.pdf
      const pages = await extractPages(filePath);
      const summary = await summarizeText(f.file_name, pages.map((p) => p.text).join('\n'));
      const msg = await saveMessage({ conversationId, senderType: 'ai', type: 'summary', content: `📄 Tóm tắt "${f.file_name}":\n\n${summary}` });
      await logQuery({ user, conversationId, messageId: msg.id, command, question: f.file_name, answer: summary, started });
      post(msg);
    } else if (command === 'suggest') {
      const msgs = await recentMessages(conversationId, 10);
      const suggestions = await suggestReplies(msgs, user.full_name);
      socket.emit('ai:suggestions', { conversationId, suggestions }); // chỉ gửi cho người yêu cầu
      await logQuery({ user, conversationId, messageId: null, command, question: '(gợi ý)', answer: suggestions.join(' | '), started });
    }
  } catch (err) {
    console.error('[AI]', err);
    post(await saveMessage({
      conversationId, senderType: 'ai', type: 'text',
      content: `⚠️ ${friendlyError(err)}`,
    }));
  } finally {
    io.to(room).emit('ai:thinking', { conversationId, thinking: false });
  }
}
