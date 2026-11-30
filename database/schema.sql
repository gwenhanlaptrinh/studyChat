-- =============================================================
--  StudyChat AI - Cơ sở dữ liệu MySQL
--  Chạy file này trong MySQL Workbench: File > Open SQL Script
--  rồi bấm biểu tượng tia sét (Execute) để tạo toàn bộ CSDL.
-- =============================================================

DROP DATABASE IF EXISTS studychat;
CREATE DATABASE studychat CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE studychat;

-- 1. Người dùng
CREATE TABLE users (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  username      VARCHAR(50)  NOT NULL UNIQUE,
  email         VARCHAR(100) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  full_name     VARCHAR(100) NOT NULL,
  avatar_url    VARCHAR(255) NULL,
  role          ENUM('student','lecturer','admin') NOT NULL DEFAULT 'student',
  is_locked     TINYINT(1) NOT NULL DEFAULT 0,
  last_seen     DATETIME NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 2. Cuộc trò chuyện (1-1, nhóm, hoặc phòng riêng với Trợ lý AI)
CREATE TABLE conversations (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(100) NULL,
  type        ENUM('direct','group','ai') NOT NULL,
  created_by  INT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_conv_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 3. Thành viên của cuộc trò chuyện (quan hệ N-N giữa users và conversations)
CREATE TABLE conversation_members (
  conversation_id INT NOT NULL,
  user_id         INT NOT NULL,
  member_role     ENUM('owner','member') NOT NULL DEFAULT 'member',
  joined_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (conversation_id, user_id),
  CONSTRAINT fk_cm_conv FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
  CONSTRAINT fk_cm_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 4. Tin nhắn. sender_id = NULL khi người gửi là AI hoặc hệ thống.
--    metadata (JSON): nguồn trích dẫn của AI, dữ liệu quiz/flashcard...
CREATE TABLE messages (
  id              BIGINT AUTO_INCREMENT PRIMARY KEY,
  conversation_id INT NOT NULL,
  sender_id       INT NULL,
  sender_type     ENUM('user','ai','system') NOT NULL DEFAULT 'user',
  type            ENUM('text','image','file','ai_answer','quiz','flashcard','summary') NOT NULL DEFAULT 'text',
  content         MEDIUMTEXT NULL,
  file_url        VARCHAR(255) NULL,
  file_name       VARCHAR(255) NULL,
  metadata        JSON NULL,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_msg_conv   FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
  CONSTRAINT fk_msg_sender FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_msg_conv_time (conversation_id, id)
) ENGINE=InnoDB;

-- 5. Tài liệu tri thức (Sổ tay SV, Quy chế, Slide, Giáo trình) do Admin/GV tải lên.
--    Nội dung đã cắt nhỏ + vector được lưu trong ChromaDB, bảng này chỉ lưu thông tin quản lý.
CREATE TABLE documents (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  title         VARCHAR(255) NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  file_path     VARCHAR(255) NOT NULL,
  mime_type     VARCHAR(100) NULL,
  category      VARCHAR(50)  NULL,
  uploaded_by   INT NULL,
  status        ENUM('pending','processing','ready','failed') NOT NULL DEFAULT 'pending',
  chunk_count   INT NOT NULL DEFAULT 0,
  error_message TEXT NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_doc_user FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 6. Nhật ký truy vấn AI - phục vụ thống kê & đánh giá chất lượng phản hồi
CREATE TABLE ai_queries (
  id              BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id         INT NULL,
  conversation_id INT NULL,
  message_id      BIGINT NULL,
  command         ENUM('ask','quiz','flashcard','summary','summary_file','suggest') NOT NULL,
  question        TEXT NULL,
  answer          MEDIUMTEXT NULL,
  sources         JSON NULL,
  response_ms     INT NULL,
  rating          TINYINT NULL COMMENT '1 = hữu ích, -1 = chưa tốt',
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_aq_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_aq_conv FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE SET NULL,
  CONSTRAINT fk_aq_msg  FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE SET NULL,
  INDEX idx_aq_time (created_at)
) ENGINE=InnoDB;

-- Tài khoản admin KHÔNG tạo ở đây (vì mật khẩu phải được băm bcrypt).
-- Sau khi chạy file này, vào thư mục backend và chạy:  npm run seed
