import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { query } from '../config/db.js';
import { signToken, requireAuth, wrap } from '../middleware/auth.js';

const router = Router();

const publicUser = (u) => ({
  id: u.id, username: u.username, email: u.email, full_name: u.full_name,
  avatar_url: u.avatar_url, role: u.role,
});

// Tạo phòng riêng với Trợ lý AI cho user mới
export async function createAiRoom(userId) {
  const r = await query("INSERT INTO conversations (name, type, created_by) VALUES ('Trợ lý AI', 'ai', ?)", [userId]);
  await query("INSERT INTO conversation_members (conversation_id, user_id, member_role) VALUES (?, ?, 'owner')", [r.insertId, userId]);
}

// POST /api/auth/register
router.post('/register', wrap(async (req, res) => {
  const { username, email, password, fullName } = req.body;
  if (!username || !email || !password || !fullName) return res.status(400).json({ message: 'Vui lòng nhập đủ thông tin' });
  if (password.length < 6) return res.status(400).json({ message: 'Mật khẩu tối thiểu 6 ký tự' });
  if (!/^[a-zA-Z0-9_.]{3,50}$/.test(username)) return res.status(400).json({ message: 'Username chỉ gồm chữ, số, _ và .' });

  const exists = await query('SELECT id FROM users WHERE username = ? OR email = ?', [username, email]);
  if (exists.length) return res.status(409).json({ message: 'Username hoặc email đã tồn tại' });

  const hash = await bcrypt.hash(password, 10);
  const r = await query(
    'INSERT INTO users (username, email, password_hash, full_name) VALUES (?, ?, ?, ?)',
    [username, email, hash, fullName]
  );
  await createAiRoom(r.insertId);
  const [user] = await query('SELECT * FROM users WHERE id = ?', [r.insertId]);
  res.status(201).json({ token: signToken(user), user: publicUser(user) });
}));

// POST /api/auth/login  (đăng nhập bằng email hoặc username)
router.post('/login', wrap(async (req, res) => {
  const { login, password } = req.body;
  const [user] = await query('SELECT * FROM users WHERE email = ? OR username = ?', [login, login]);
  if (!user || !(await bcrypt.compare(password || '', user.password_hash))) {
    return res.status(401).json({ message: 'Sai tài khoản hoặc mật khẩu' });
  }
  if (user.is_locked) return res.status(403).json({ message: 'Tài khoản đã bị khóa' });
  res.json({ token: signToken(user), user: publicUser(user) });
}));

// GET /api/auth/me
router.get('/me', requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));

export default router;
