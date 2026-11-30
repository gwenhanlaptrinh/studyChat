import express from 'express';
import http from 'http';
import cors from 'cors';
import dotenv from 'dotenv';
import { pool } from './config/db.js';
import { initSocket } from './socket/index.js';
import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import conversationRoutes from './routes/conversations.js';
import uploadRoutes, { UPLOAD_DIR } from './routes/upload.js';
import aiRoutes from './routes/ai.js';
import adminRoutes from './routes/admin.js';

dotenv.config();

const app = express();
app.use(cors({ origin: process.env.CLIENT_URL, credentials: true }));
app.use(express.json({ limit: '1mb' }));

// File người dùng gửi trong chat (không public thư mục tài liệu admin)
app.use('/uploads', (req, res, next) => (req.path.startsWith('/docs') ? res.sendStatus(404) : next()), express.static(UPLOAD_DIR));

app.get('/api/health', (req, res) => res.json({ ok: true, time: new Date() }));
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/conversations', conversationRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/admin', adminRoutes);

// Xử lý lỗi chung
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 400).json({ message: err.message || 'Lỗi máy chủ' });
});

const server = http.createServer(app);
const io = initSocket(server);
app.set('io', io);

const PORT = process.env.PORT || 5000;
pool.query('SELECT 1')
  .then(() => {
    console.log('✅ Kết nối MySQL thành công');
    server.listen(PORT, () => console.log(`🚀 Backend chạy tại http://localhost:${PORT}`));
  })
  .catch((err) => {
    console.error('❌ Không kết nối được MySQL. Kiểm tra file .env và MySQL Workbench:', err.message);
    process.exit(1);
  });
