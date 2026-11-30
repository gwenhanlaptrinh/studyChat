import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { requireAuth } from '../middleware/auth.js';

export const UPLOAD_DIR = path.join(process.cwd(), 'uploads');
fs.mkdirSync(path.join(UPLOAD_DIR, 'docs'), { recursive: true });

// multer đọc tên file theo latin1 -> chuyển lại UTF-8 để giữ tiếng Việt
export const fixName = (name) => Buffer.from(name, 'latin1').toString('utf8');

export function makeUploader(subdir = '', allowedExt = null) {
  return multer({
    storage: multer.diskStorage({
      destination: path.join(UPLOAD_DIR, subdir),
      filename: (req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase().replace(/[^.\w]/g, '');
        cb(null, `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`);
      },
    }),
    limits: { fileSize: 20 * 1024 * 1024 }, // 20MB
    fileFilter: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      if (allowedExt && !allowedExt.includes(ext)) return cb(new Error(`Chỉ chấp nhận: ${allowedExt.join(', ')}`));
      cb(null, true);
    },
  });
}

const router = Router();
const upload = makeUploader('');

// POST /api/upload  (form-data, field "file") -> trả về đường dẫn để gửi kèm tin nhắn
router.post('/', requireAuth, upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'Không có file' });
  res.json({
    url: `/uploads/${req.file.filename}`,
    name: fixName(req.file.originalname),
    isImage: req.file.mimetype.startsWith('image/'),
    size: req.file.size,
  });
});

export default router;
