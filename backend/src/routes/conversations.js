import { Router } from 'express';
import { query } from '../config/db.js';
import { requireAuth, wrap } from '../middleware/auth.js';
import { listMessages, isMember, saveMessage } from '../services/messages.js';

const router = Router();
router.use(requireAuth);

async function getMembers(conversationId) {
  return query(
    `SELECT u.id, u.username, u.full_name, u.avatar_url, cm.member_role
     FROM conversation_members cm JOIN users u ON u.id = cm.user_id
     WHERE cm.conversation_id = ? ORDER BY cm.member_role DESC, u.full_name`,
    [conversationId]
  );
}

// Chuẩn hóa dữ liệu 1 cuộc trò chuyện gửi về client
async function buildConversation(conv, meId) {
  const members = await getMembers(conv.id);
  const [last] = await query(
    `SELECT m.id, m.type, m.content, m.file_name, m.sender_type, m.created_at, u.full_name AS sender_name
     FROM messages m LEFT JOIN users u ON u.id = m.sender_id
     WHERE m.conversation_id = ? ORDER BY m.id DESC LIMIT 1`,
    [conv.id]
  );
  let name = conv.name;
  let partner = null;
  if (conv.type === 'direct') {
    partner = members.find((m) => m.id !== meId) || null;
    name = partner?.full_name || 'Cuộc trò chuyện';
  }
  return { id: conv.id, type: conv.type, name, partner, members, created_by: conv.created_by, lastMessage: last || null, created_at: conv.created_at };
}

// Báo cho các thành viên (đang online) biết có cuộc trò chuyện mới và cho socket của họ vào phòng
async function notifyNewConversation(req, conv, memberIds) {
  const io = req.app.get('io');
  for (const uid of memberIds) {
    io.in(`user:${uid}`).socketsJoin(`conv:${conv.id}`);
    io.to(`user:${uid}`).emit('conversation:new', await buildConversation(conv, uid));
  }
}

// GET /api/conversations -> danh sách, sắp xếp theo tin nhắn mới nhất
router.get('/', wrap(async (req, res) => {
  const convs = await query(
    `SELECT c.*, (SELECT MAX(id) FROM messages WHERE conversation_id = c.id) AS last_id
     FROM conversations c JOIN conversation_members cm ON cm.conversation_id = c.id
     WHERE cm.user_id = ? ORDER BY (c.type = 'ai') DESC, last_id DESC, c.id DESC`,
    [req.user.id]
  );
  res.json(await Promise.all(convs.map((c) => buildConversation(c, req.user.id))));
}));

// POST /api/conversations/direct  { userId } -> mở (hoặc tạo) chat 1-1
router.post('/direct', wrap(async (req, res) => {
  const otherId = Number(req.body.userId);
  if (!otherId || otherId === req.user.id) return res.status(400).json({ message: 'Người dùng không hợp lệ' });
  const [existing] = await query(
    `SELECT c.* FROM conversations c
     JOIN conversation_members a ON a.conversation_id = c.id AND a.user_id = ?
     JOIN conversation_members b ON b.conversation_id = c.id AND b.user_id = ?
     WHERE c.type = 'direct' LIMIT 1`,
    [req.user.id, otherId]
  );
  if (existing) return res.json(await buildConversation(existing, req.user.id));

  const r = await query("INSERT INTO conversations (type, created_by) VALUES ('direct', ?)", [req.user.id]);
  await query('INSERT INTO conversation_members (conversation_id, user_id) VALUES (?, ?), (?, ?)', [r.insertId, req.user.id, r.insertId, otherId]);
  const [conv] = await query('SELECT * FROM conversations WHERE id = ?', [r.insertId]);
  await notifyNewConversation(req, conv, [req.user.id, otherId]);
  res.status(201).json(await buildConversation(conv, req.user.id));
}));

// POST /api/conversations/group  { name, memberIds: [] }
router.post('/group', wrap(async (req, res) => {
  const { name, memberIds = [] } = req.body;
  if (!name?.trim()) return res.status(400).json({ message: 'Nhập tên nhóm' });
  const ids = [...new Set(memberIds.map(Number).filter((id) => id && id !== req.user.id))];
  if (ids.length < 1) return res.status(400).json({ message: 'Nhóm cần ít nhất 2 thành viên' });

  const r = await query("INSERT INTO conversations (name, type, created_by) VALUES (?, 'group', ?)", [name.trim(), req.user.id]);
  await query("INSERT INTO conversation_members (conversation_id, user_id, member_role) VALUES (?, ?, 'owner')", [r.insertId, req.user.id]);
  for (const id of ids) await query('INSERT INTO conversation_members (conversation_id, user_id) VALUES (?, ?)', [r.insertId, id]);
  await saveMessage({ conversationId: r.insertId, senderType: 'system', content: `${req.user.full_name} đã tạo nhóm "${name.trim()}"` });
  const [conv] = await query('SELECT * FROM conversations WHERE id = ?', [r.insertId]);
  await notifyNewConversation(req, conv, [req.user.id, ...ids]);
  res.status(201).json(await buildConversation(conv, req.user.id));
}));

// GET /api/conversations/:id/messages?before=<id>&limit=50  (tải lịch sử, phân trang)
router.get('/:id/messages', wrap(async (req, res) => {
  const id = Number(req.params.id);
  if (!(await isMember(id, req.user.id))) return res.status(403).json({ message: 'Không có quyền' });
  res.json(await listMessages(id, { before: req.query.before, limit: Math.min(Number(req.query.limit) || 50, 100) }));
}));

// GET /api/conversations/:id/files -> danh sách file/ảnh đã gửi (cột phải)
router.get('/:id/files', wrap(async (req, res) => {
  const id = Number(req.params.id);
  if (!(await isMember(id, req.user.id))) return res.status(403).json({ message: 'Không có quyền' });
  res.json(await query(
    "SELECT id, type, file_url, file_name, created_at FROM messages WHERE conversation_id = ? AND type IN ('file','image') ORDER BY id DESC LIMIT 50",
    [id]
  ));
}));

/* ================= QUẢN LÝ THÀNH VIÊN NHÓM =================
   Vai trò: người tạo nhóm (conversations.created_by) = Trưởng nhóm
            member_role = 'owner'  = Quản trị viên nhóm (có thể nhiều người)
            member_role = 'member' = Thành viên
   - Mọi thành viên được thêm người mới.
   - Quản trị viên được xóa thành viên thường và đặt người khác làm quản trị viên.
   - Chỉ Trưởng nhóm được gỡ quyền / xóa một quản trị viên. Không ai xóa được Trưởng nhóm. */

async function getGroup(id) {
  const [conv] = await query("SELECT * FROM conversations WHERE id = ? AND type = 'group'", [id]);
  return conv;
}
async function getMemberRole(id, userId) {
  const [row] = await query('SELECT member_role FROM conversation_members WHERE conversation_id = ? AND user_id = ?', [id, userId]);
  return row?.member_role || null;
}
// Gửi danh sách thành viên mới cho cả phòng + 1 tin nhắn hệ thống
async function broadcastMembers(req, id, text) {
  const io = req.app.get('io');
  const members = await getMembers(id);
  io.to(`conv:${id}`).emit('conversation:members', { conversationId: id, members });
  if (text) io.to(`conv:${id}`).emit('message:new', await saveMessage({ conversationId: id, senderType: 'system', content: text }));
  return members;
}

// POST /api/conversations/:id/members { userIds: [] } -> thêm thành viên (bỏ qua người đã ở trong nhóm)
router.post('/:id/members', wrap(async (req, res) => {
  const id = Number(req.params.id);
  const conv = await getGroup(id);
  if (!conv || !(await getMemberRole(id, req.user.id))) return res.status(403).json({ message: 'Không có quyền' });
  const existing = new Set((await getMembers(id)).map((m) => m.id));
  const ids = [...new Set((req.body.userIds || []).map(Number))].filter((uid) => uid && !existing.has(uid));
  if (!ids.length) return res.status(400).json({ message: 'Những người này đã ở trong nhóm' });
  for (const uid of ids) await query('INSERT INTO conversation_members (conversation_id, user_id) VALUES (?, ?)', [id, uid]);
  const added = await query('SELECT full_name FROM users WHERE id IN (?)', [ids]);
  await notifyNewConversation(req, conv, ids);
  const members = await broadcastMembers(req, id, `${req.user.full_name} đã thêm ${added.map((u) => u.full_name).join(', ')} vào nhóm`);
  res.json({ members });
}));

// PATCH /api/conversations/:id/members/:userId { role: 'owner' | 'member' } -> đặt / gỡ quản trị viên
router.patch('/:id/members/:userId', wrap(async (req, res) => {
  const id = Number(req.params.id);
  const target = Number(req.params.userId);
  const role = req.body.role;
  const conv = await getGroup(id);
  if (!conv || !['owner', 'member'].includes(role)) return res.status(400).json({ message: 'Yêu cầu không hợp lệ' });
  const myRole = await getMemberRole(id, req.user.id);
  const targetRole = await getMemberRole(id, target);
  const isCreator = conv.created_by === req.user.id;
  if (myRole !== 'owner') return res.status(403).json({ message: 'Chỉ quản trị viên nhóm mới làm được' });
  if (!targetRole) return res.status(404).json({ message: 'Người này không ở trong nhóm' });
  if (target === conv.created_by) return res.status(403).json({ message: 'Không thể đổi quyền của Trưởng nhóm' });
  if (role === 'member' && !isCreator) return res.status(403).json({ message: 'Chỉ Trưởng nhóm mới gỡ được quyền quản trị viên' });
  await query('UPDATE conversation_members SET member_role = ? WHERE conversation_id = ? AND user_id = ?', [role, id, target]);
  const [u] = await query('SELECT full_name FROM users WHERE id = ?', [target]);
  const text = role === 'owner'
    ? `${req.user.full_name} đã đặt ${u.full_name} làm quản trị viên nhóm`
    : `${req.user.full_name} đã gỡ quyền quản trị viên của ${u.full_name}`;
  res.json({ members: await broadcastMembers(req, id, text) });
}));

// DELETE /api/conversations/:id/members/:userId -> xóa (kick) thành viên khỏi nhóm
router.delete('/:id/members/:userId', wrap(async (req, res) => {
  const id = Number(req.params.id);
  const target = Number(req.params.userId);
  const conv = await getGroup(id);
  if (!conv) return res.status(404).json({ message: 'Không tìm thấy nhóm' });
  const myRole = await getMemberRole(id, req.user.id);
  const targetRole = await getMemberRole(id, target);
  if (myRole !== 'owner') return res.status(403).json({ message: 'Chỉ quản trị viên nhóm mới xóa được thành viên' });
  if (!targetRole) return res.status(404).json({ message: 'Người này không ở trong nhóm' });
  if (target === req.user.id) return res.status(400).json({ message: 'Dùng nút "Rời nhóm" để tự rời' });
  if (target === conv.created_by) return res.status(403).json({ message: 'Không thể xóa Trưởng nhóm' });
  if (targetRole === 'owner' && conv.created_by !== req.user.id) {
    return res.status(403).json({ message: 'Chỉ Trưởng nhóm mới xóa được quản trị viên' });
  }
  await query('DELETE FROM conversation_members WHERE conversation_id = ? AND user_id = ?', [id, target]);
  const io = req.app.get('io');
  io.in(`user:${target}`).socketsLeave(`conv:${id}`);
  io.to(`user:${target}`).emit('conversation:deleted', { conversationId: id }); // nhóm biến mất phía người bị xóa
  const [u] = await query('SELECT full_name FROM users WHERE id = ?', [target]);
  res.json({ members: await broadcastMembers(req, id, `${req.user.full_name} đã xóa ${u.full_name} khỏi nhóm`) });
}));

// DELETE /api/conversations/:id/leave -> rời nhóm
router.delete('/:id/leave', wrap(async (req, res) => {
  const id = Number(req.params.id);
  if (!(await getGroup(id))) return res.status(404).json({ message: 'Không tìm thấy nhóm' });
  await query('DELETE FROM conversation_members WHERE conversation_id = ? AND user_id = ?', [id, req.user.id]);
  req.app.get('io').in(`user:${req.user.id}`).socketsLeave(`conv:${id}`);
  // Nếu nhóm không còn quản trị viên nào -> tự chuyển quyền cho người tham gia sớm nhất
  const [admin] = await query("SELECT 1 FROM conversation_members WHERE conversation_id = ? AND member_role = 'owner' LIMIT 1", [id]);
  if (!admin) {
    await query("UPDATE conversation_members SET member_role = 'owner' WHERE conversation_id = ? ORDER BY joined_at, user_id LIMIT 1", [id]);
  }
  await broadcastMembers(req, id, `${req.user.full_name} đã rời nhóm`);
  res.json({ ok: true });
}));

export default router;
