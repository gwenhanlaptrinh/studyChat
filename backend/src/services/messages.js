import { query } from '../config/db.js';

const SELECT_MSG = `
  SELECT m.*, u.full_name AS sender_name, u.avatar_url AS sender_avatar
  FROM messages m LEFT JOIN users u ON u.id = m.sender_id`;

export async function getMessage(id) {
  const [row] = await query(`${SELECT_MSG} WHERE m.id = ?`, [id]);
  return row;
}

export async function saveMessage({
  conversationId, senderId = null, senderType = 'user', type = 'text',
  content = null, fileUrl = null, fileName = null, metadata = null,
}) {
  const r = await query(
    `INSERT INTO messages (conversation_id, sender_id, sender_type, type, content, file_url, file_name, metadata)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [conversationId, senderId, senderType, type, content, fileUrl, fileName, metadata ? JSON.stringify(metadata) : null]
  );
  return getMessage(r.insertId);
}

export async function listMessages(conversationId, { before, limit = 50 } = {}) {
  const params = [conversationId];
  let where = 'm.conversation_id = ?';
  if (before) {
    where += ' AND m.id < ?';
    params.push(Number(before));
  }
  params.push(Number(limit));
  const rows = await query(`${SELECT_MSG} WHERE ${where} ORDER BY m.id DESC LIMIT ?`, params);
  return rows.reverse();
}

export async function isMember(conversationId, userId) {
  const rows = await query(
    'SELECT 1 FROM conversation_members WHERE conversation_id = ? AND user_id = ?',
    [conversationId, userId]
  );
  return rows.length > 0;
}

export async function getConversation(id) {
  const [row] = await query('SELECT * FROM conversations WHERE id = ?', [id]);
  return row;
}
