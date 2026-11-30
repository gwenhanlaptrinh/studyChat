// Tạo tài khoản admin + 2 sinh viên mẫu. Chạy: npm run seed
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import { pool, query } from './config/db.js';
import { createAiRoom } from './routes/auth.js';
dotenv.config();

async function upsertUser({ username, email, password, fullName, role }) {
  const [exists] = await query('SELECT id FROM users WHERE email = ?', [email]);
  if (exists) return console.log(`- ${email} đã tồn tại, bỏ qua`);
  const r = await query(
    'INSERT INTO users (username, email, password_hash, full_name, role) VALUES (?, ?, ?, ?, ?)',
    [username, email, await bcrypt.hash(password, 10), fullName, role]
  );
  await createAiRoom(r.insertId);
  console.log(`+ Đã tạo ${role}: ${email} / ${password}`);
}

await upsertUser({
  username: 'admin', email: process.env.ADMIN_EMAIL || 'admin@vku.udn.vn',
  password: process.env.ADMIN_PASSWORD || 'admin123', fullName: 'Quản trị viên', role: 'admin',
});
await upsertUser({ username: 'sv1', email: 'sv1@vku.udn.vn', password: '123456', fullName: 'Sinh viên Một', role: 'student' });
await upsertUser({ username: 'sv2', email: 'sv2@vku.udn.vn', password: '123456', fullName: 'Sinh viên Hai', role: 'student' });
await pool.end();
