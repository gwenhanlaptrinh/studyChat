import jwt from 'jsonwebtoken';
import { query } from '../config/db.js';

export function signToken(user) {
  return jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

// Giải mã token và lấy user hiện tại từ DB (để biết tài khoản có bị khóa không)
export async function getUserFromToken(token) {
  const payload = jwt.verify(token, process.env.JWT_SECRET);
  const rows = await query(
    'SELECT id, username, email, full_name, avatar_url, role, is_locked FROM users WHERE id = ?',
    [payload.id]
  );
  const user = rows[0];
  if (!user) throw new Error('User không tồn tại');
  if (user.is_locked) throw new Error('Tài khoản đã bị khóa');
  return user;
}

// Middleware bảo vệ API: yêu cầu header  Authorization: Bearer <token>
export async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ message: 'Chưa đăng nhập' });
    req.user = await getUserFromToken(token);
    next();
  } catch (err) {
    res.status(401).json({ message: err.message || 'Token không hợp lệ' });
  }
}

// Phân quyền: requireRole('admin') hoặc requireRole('admin','lecturer')
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) return res.status(403).json({ message: 'Không có quyền truy cập' });
    next();
  };
}

// Bọc route async để lỗi được chuyển về error handler chung
export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
