// WebSocket server (Socket.IO): nhắn tin thời gian thực, trạng thái online, đang gõ...
import { Server } from 'socket.io';
import { query } from '../config/db.js';
import { getUserFromToken } from '../middleware/auth.js';
import { saveMessage, isMember, getConversation } from '../services/messages.js';
import { handleAI } from '../ai/aiHandler.js';

const online = new Map(); // userId -> số tab/socket đang mở

export function getOnlineUserIds() {
  return [...online.keys()];
}

export function initSocket(httpServer) {
  const io = new Server(httpServer, { cors: { origin: process.env.CLIENT_URL, credentials: true } });

  // Xác thực JWT ngay khi bắt tay kết nối
  io.use(async (socket, next) => {
    try {
      socket.user = await getUserFromToken(socket.handshake.auth?.token);
      next();
    } catch (err) {
      next(new Error('Unauthorized'));
    }
  });

  io.on('connection', async (socket) => {
    const user = socket.user;
    socket.join(`user:${user.id}`);

    // Tham gia tất cả phòng chat của user
    const convs = await query('SELECT conversation_id FROM conversation_members WHERE user_id = ?', [user.id]);
    convs.forEach((c) => socket.join(`conv:${c.conversation_id}`));

    // Trạng thái online
    online.set(user.id, (online.get(user.id) || 0) + 1);
    if (online.get(user.id) === 1) io.emit('presence', { userId: user.id, online: true });
    socket.emit('online_users', getOnlineUserIds());

    // Gửi tin nhắn. ack(callback) trả kết quả cho người gửi
    socket.on('message:send', async (payload, ack = () => {}) => {
      try {
        const { conversationId, content = '', type = 'text', fileUrl = null, fileName = null } = payload || {};
        if (!(await isMember(conversationId, user.id))) return ack({ ok: false, message: 'Không thuộc cuộc trò chuyện' });
        if (!['text', 'image', 'file'].includes(type)) return ack({ ok: false, message: 'Loại tin nhắn không hợp lệ' });
        if (type === 'text' && !content.trim()) return ack({ ok: false, message: 'Tin nhắn trống' });
        if (fileUrl && !/^\/uploads\/[\w.-]+$/.test(fileUrl)) return ack({ ok: false, message: 'File không hợp lệ' });

        const msg = await saveMessage({
          conversationId, senderId: user.id, type,
          content: content.slice(0, 5000), fileUrl, fileName,
        });
        io.to(`conv:${conversationId}`).emit('message:new', msg);
        ack({ ok: true, message: msg });

        // Kích hoạt AI: phòng "ai" (mọi tin nhắn) hoặc tin nhắn bắt đầu bằng @AI
        const conv = await getConversation(conversationId);
        const mention = content.match(/^@ai\b\s*(.*)$/is);
        if (type === 'text' && (conv.type === 'ai' || mention)) {
          const text = mention ? mention[1] : content;
          handleAI({ io, socket, user, conversationId, text: text || '/help' }); // không await -> không chặn
        }
      } catch (err) {
        console.error(err);
        ack({ ok: false, message: 'Lỗi máy chủ' });
      }
    });

    // Đang gõ...
    socket.on('typing', ({ conversationId, isTyping }) => {
      socket.to(`conv:${conversationId}`).emit('typing', {
        conversationId, userId: user.id, fullName: user.full_name, isTyping,
      });
    });

    socket.on('disconnect', async () => {
      const n = (online.get(user.id) || 1) - 1;
      if (n <= 0) {
        online.delete(user.id);
        io.emit('presence', { userId: user.id, online: false });
        await query('UPDATE users SET last_seen = NOW() WHERE id = ?', [user.id]).catch(() => {});
      } else online.set(user.id, n);
    });
  });

  return io;
}
