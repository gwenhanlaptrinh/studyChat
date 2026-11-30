import { Router } from 'express';
import { query } from '../config/db.js';
import { requireAuth, wrap } from '../middleware/auth.js';
import { isMember } from '../services/messages.js';

const router = Router();
router.use(requireAuth);

// POST /api/ai/rate { messageId, rating: 1 | -1 } -> sinh viên đánh giá câu trả lời của AI
router.post('/rate', wrap(async (req, res) => {
  const { messageId, rating } = req.body;
  if (![1, -1].includes(Number(rating))) return res.status(400).json({ message: 'rating phải là 1 hoặc -1' });
  const [q] = await query('SELECT id, conversation_id FROM ai_queries WHERE message_id = ?', [messageId]);
  if (!q || !(await isMember(q.conversation_id, req.user.id))) return res.status(404).json({ message: 'Không tìm thấy' });
  await query('UPDATE ai_queries SET rating = ? WHERE id = ?', [Number(rating), q.id]);
  res.json({ ok: true });
}));

export default router;
