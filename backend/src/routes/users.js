import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { query } from '../config/db.js';
import { requireAuth, wrap } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

// GET /api/users/search?q=abc  -> tìm người để nhắn tin / thêm vào nhóm
router.get('/search', wrap(async (req, res) => {
  const q = `%${(req.query.q || '').trim()}%`;
  const rows = await query(
    `SELECT id, username, full_name, avatar_url FROM users
     WHERE id <> ? AND is_locked = 0 AND (username LIKE ? OR full_name LIKE ? OR email LIKE ?)
     ORDER BY full_name LIMIT 20`,
    [req.user.id, q, q, q]
  );
  res.json(rows);
}));

// PUT /api/users/me  -> cập nhật thông tin cá nhân / đổi mật khẩu
router.put('/me', wrap(async (req, res) => {
  const { fullName, avatarUrl, currentPassword, newPassword } = req.body;
  if (fullName !== undefined) {
    if (!fullName.trim()) return res.status(400).json({ message: 'Họ tên không được trống' });
    await query('UPDATE users SET full_name = ? WHERE id = ?', [fullName.trim(), req.user.id]);
  }
  if (avatarUrl !== undefined) await query('UPDATE users SET avatar_url = ? WHERE id = ?', [avatarUrl || null, req.user.id]);
  if (newPassword) {
    const [u] = await query('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
    if (!(await bcrypt.compare(currentPassword || '', u.password_hash))) {
      return res.status(400).json({ message: 'Mật khẩu hiện tại không đúng' });
    }
    if (newPassword.length < 6) return res.status(400).json({ message: 'Mật khẩu mới tối thiểu 6 ký tự' });
    await query('UPDATE users SET password_hash = ? WHERE id = ?', [await bcrypt.hash(newPassword, 10), req.user.id]);
  }
  const [user] = await query('SELECT id, username, email, full_name, avatar_url, role FROM users WHERE id = ?', [req.user.id]);
  res.json({ user });
}));

export default router;
