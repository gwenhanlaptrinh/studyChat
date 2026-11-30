import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import Avatar from './Avatar';
import NewChatModal from './NewChatModal';
import ProfileModal from './ProfileModal';

export function previewText(m) {
  if (!m) return 'Chưa có tin nhắn';
  const who = m.sender_type === 'ai' ? 'AI: ' : m.sender_name ? `${m.sender_name.split(' ').pop()}: ` : '';
  const map = { image: '🖼 Hình ảnh', file: `📎 ${m.file_name || 'Tệp'}`, quiz: '📝 Bài trắc nghiệm', flashcard: '🗂 Flashcard', summary: '📋 Bản tóm tắt' };
  return who + (map[m.type] || m.content || '');
}

export const timeLabel = (d) => {
  if (!d) return '';
  const date = new Date(d);
  const today = new Date().toDateString() === date.toDateString();
  return today ? date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : date.toLocaleDateString('vi-VN');
};

export default function Sidebar({ conversations, activeId, onSelect, online, unread, onCreated }) {
  const { user, logout } = useAuth();
  const [q, setQ] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const list = conversations.filter((c) => c.name?.toLowerCase().includes(q.toLowerCase()));

  return (
    <aside className="flex w-80 shrink-0 flex-col border-r border-slate-200 bg-white">
      <div className="flex items-center gap-3 border-b border-slate-200 p-4">
        <button onClick={() => setShowProfile(true)} title="Hồ sơ cá nhân"><Avatar name={user.full_name} url={user.avatar_url} /></button>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{user.full_name}</p>
          <p className="text-xs text-slate-500">@{user.username} · {user.role}</p>
        </div>
        {['admin', 'lecturer'].includes(user.role) && (
          <Link to="/admin" className="rounded-lg px-2 py-1 text-sm text-indigo-600 hover:bg-indigo-50" title="Trang quản trị">⚙️</Link>
        )}
        <button onClick={logout} className="rounded-lg px-2 py-1 text-sm text-slate-500 hover:bg-slate-100" title="Đăng xuất">⎋</button>
      </div>

      <div className="flex gap-2 p-3">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm cuộc trò chuyện..."
          className="flex-1 rounded-lg bg-slate-100 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-100" />
        <button onClick={() => setShowNew(true)} className="rounded-lg bg-indigo-600 px-3 text-sm font-medium text-white hover:bg-indigo-700">+ Mới</button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {list.map((c) => (
          <button key={c.id} onClick={() => onSelect(c.id)}
            className={`flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50 ${c.id === activeId ? 'bg-indigo-50' : ''}`}>
            <Avatar name={c.name} url={c.partner?.avatar_url} ai={c.type === 'ai'} online={c.type === 'direct' && online.has(c.partner?.id)} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate font-medium">{c.type === 'group' ? '👥 ' : ''}{c.name}</p>
                <span className="shrink-0 text-xs text-slate-400">{timeLabel(c.lastMessage?.created_at)}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-sm text-slate-500">{previewText(c.lastMessage)}</p>
                {unread[c.id] > 0 && <span className="rounded-full bg-red-500 px-1.5 text-xs text-white">{unread[c.id]}</span>}
              </div>
            </div>
          </button>
        ))}
      </div>

      {showNew && <NewChatModal onClose={() => setShowNew(false)} onCreated={(c) => { setShowNew(false); onCreated(c); }} />}
      {showProfile && <ProfileModal onClose={() => setShowProfile(false)} />}
    </aside>
  );
}
