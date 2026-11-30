import { Router } from 'express';
import fs from 'fs/promises';
import { query } from '../config/db.js';
import { requireAuth, requireRole, wrap } from '../middleware/auth.js';
import { makeUploader, fixName } from './upload.js';
import { ingestDocument } from '../ai/ingest.js';
import { deleteByDocument, countChunks } from '../ai/vectorStore.js';

const router = Router();
router.use(requireAuth);

/* ============ QUẢN LÝ TÀI LIỆU (Admin + Giảng viên) ============ */
const docUpload = makeUploader('docs', ['.pdf', '.docx', '.txt', '.md']);

router.get('/documents', requireRole('admin', 'lecturer'), wrap(async (req, res) => {
  res.json(await query(
    `SELECT d.*, u.full_name AS uploader FROM documents d LEFT JOIN users u ON u.id = d.uploaded_by ORDER BY d.id DESC`
  ));
}));

// Tải lên -> lưu DB (pending) -> xử lý vector ở nền
router.post('/documents', requireRole('admin', 'lecturer'), docUpload.single('file'), wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'Chưa chọn file' });
  const original = fixName(req.file.originalname);
  const title = (req.body.title || original.replace(/\.[^.]+$/, '')).trim();
  const r = await query(
    'INSERT INTO documents (title, original_name, file_path, mime_type, category, uploaded_by) VALUES (?, ?, ?, ?, ?, ?)',
    [title, original, req.file.path, req.file.mimetype, req.body.category || null, req.user.id]
  );
  ingestDocument(r.insertId); // không await: client theo dõi trạng thái bằng cách tải lại danh sách
  res.status(201).json({ id: r.insertId });
}));

// Cập nhật thông tin / xử lý lại
router.put('/documents/:id', requireRole('admin', 'lecturer'), wrap(async (req, res) => {
  const { title, category } = req.body;
  await query('UPDATE documents SET title = COALESCE(?, title), category = COALESCE(?, category) WHERE id = ?', [title || null, category || null, req.params.id]);
  ingestDocument(Number(req.params.id)); // xử lý lại để cập nhật tiêu đề trong metadata trích dẫn
  res.json({ ok: true });
}));

router.post('/documents/:id/reprocess', requireRole('admin', 'lecturer'), wrap(async (req, res) => {
  ingestDocument(Number(req.params.id));
  res.json({ ok: true });
}));

router.delete('/documents/:id', requireRole('admin', 'lecturer'), wrap(async (req, res) => {
  const [doc] = await query('SELECT * FROM documents WHERE id = ?', [req.params.id]);
  if (!doc) return res.status(404).json({ message: 'Không tìm thấy' });
  await deleteByDocument(doc.id).catch((e) => console.error(e));
  await fs.unlink(doc.file_path).catch(() => {});
  await query('DELETE FROM documents WHERE id = ?', [doc.id]);
  res.json({ ok: true });
}));

/* ============ QUẢN LÝ NGƯỜI DÙNG (chỉ Admin) ============ */
router.get('/users', requireRole('admin'), wrap(async (req, res) => {
  res.json(await query(
    `SELECT u.id, u.username, u.email, u.full_name, u.role, u.is_locked, u.last_seen, u.created_at,
       (SELECT COUNT(*) FROM messages m WHERE m.sender_id = u.id) AS message_count
     FROM users u ORDER BY u.id DESC`
  ));
}));

router.patch('/users/:id', requireRole('admin'), wrap(async (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) return res.status(400).json({ message: 'Không thể tự sửa quyền của mình' });
  const { role, is_locked } = req.body;
  if (role && !['student', 'lecturer', 'admin'].includes(role)) return res.status(400).json({ message: 'Role không hợp lệ' });
  if (role) await query('UPDATE users SET role = ? WHERE id = ?', [role, id]);
  if (is_locked !== undefined) {
    await query('UPDATE users SET is_locked = ? WHERE id = ?', [is_locked ? 1 : 0, id]);
    if (is_locked) req.app.get('io').in(`user:${id}`).disconnectSockets(true); // đá ra ngay
  }
  res.json({ ok: true });
}));

/* ============ QUẢN LÝ PHÒNG CHAT (chỉ Admin) ============ */
router.get('/conversations', requireRole('admin'), wrap(async (req, res) => {
  res.json(await query(
    `SELECT c.id, c.name, c.type, c.created_at, u.full_name AS creator,
       (SELECT COUNT(*) FROM conversation_members cm WHERE cm.conversation_id = c.id) AS member_count,
       (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id) AS message_count
     FROM conversations c LEFT JOIN users u ON u.id = c.created_by
     WHERE c.type = 'group' ORDER BY c.id DESC`
  ));
}));

router.delete('/conversations/:id', requireRole('admin'), wrap(async (req, res) => {
  const id = Number(req.params.id);
  await query("DELETE FROM conversations WHERE id = ? AND type = 'group'", [id]);
  req.app.get('io').to(`conv:${id}`).emit('conversation:deleted', { conversationId: id });
  res.json({ ok: true });
}));

/* ============ THỐNG KÊ (Admin + Giảng viên) ============ */
router.get('/stats', requireRole('admin', 'lecturer'), wrap(async (req, res) => {
  const [totals] = await query(`SELECT
      (SELECT COUNT(*) FROM users) AS users,
      (SELECT COUNT(*) FROM conversations WHERE type = 'group') AS groups_count,
      (SELECT COUNT(*) FROM messages WHERE sender_type = 'user') AS messages,
      (SELECT COUNT(*) FROM documents WHERE status = 'ready') AS documents,
      (SELECT COUNT(*) FROM ai_queries) AS ai_queries,
      (SELECT ROUND(AVG(response_ms)) FROM ai_queries) AS avg_response_ms,
      (SELECT COUNT(*) FROM ai_queries WHERE rating = 1) AS rating_up,
      (SELECT COUNT(*) FROM ai_queries WHERE rating = -1) AS rating_down`);

  const byDay = await query(
    `SELECT DATE_FORMAT(created_at, '%Y-%m-%d') AS day, COUNT(*) AS total
     FROM ai_queries WHERE created_at >= CURDATE() - INTERVAL 13 DAY GROUP BY day ORDER BY day`
  );
  const byCommand = await query('SELECT command, COUNT(*) AS total FROM ai_queries GROUP BY command ORDER BY total DESC');

  // "Chủ đề được quan tâm": tài liệu được AI trích dẫn nhiều nhất
  const recent = await query("SELECT sources FROM ai_queries WHERE command IN ('ask','quiz','flashcard') ORDER BY id DESC LIMIT 1000");
  const docCount = {};
  for (const r of recent) {
    const src = typeof r.sources === 'string' ? JSON.parse(r.sources || '[]') : r.sources || [];
    for (const title of new Set(src.map((s) => s.title))) docCount[title] = (docCount[title] || 0) + 1;
  }
  const topDocuments = Object.entries(docCount).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([title, total]) => ({ title, total }));

  const recentQuestions = await query(
    `SELECT q.id, q.command, q.question, q.rating, q.response_ms, q.created_at, u.full_name
     FROM ai_queries q LEFT JOIN users u ON u.id = q.user_id ORDER BY q.id DESC LIMIT 20`
  );
  res.json({ totals: { ...totals, vector_chunks: await countChunks() }, byDay, byCommand, topDocuments, recentQuestions });
}));

export default router;
