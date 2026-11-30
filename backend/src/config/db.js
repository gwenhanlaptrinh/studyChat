import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

// Connection pool: tái sử dụng kết nối thay vì mở mới cho mỗi truy vấn
export const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  charset: 'utf8mb4',
  dateStrings: false,
});

// Hàm tiện ích: query(sql, params) -> rows
export async function query(sql, params = []) {
  // pool.query (không phải execute) để LIMIT ? hoạt động đúng với tham số số
  const [rows] = await pool.query(sql, params);
  return rows;
}
