import { io } from 'socket.io-client';

let socket = null;
let currentToken = null;

// Kết nối WebSocket kèm token (backend kiểm tra token khi bắt tay).
// Dùng lại kết nối cũ nếu token không đổi (React StrictMode gọi effect 2 lần ở chế độ dev).
export function connectSocket(token) {
  if (socket && currentToken === token) return socket;
  socket?.disconnect();
  currentToken = token;
  socket = io('/', { auth: { token }, transports: ['websocket'] });
  return socket;
}
export const getSocket = () => socket;
export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
  currentToken = null;
}
