import { useEffect, useState } from 'react';
import api from '../api';
import Avatar from './Avatar';

// Ô tìm kiếm người dùng; multi=true cho phép chọn nhiều người
export default function UserPicker({ multi, selected = [], onChange, onPick, excludeIds = [] }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);

  useEffect(() => {
    const t = setTimeout(() => api.get(`/users/search?q=${encodeURIComponent(q)}`).then((r) => setResults(r.data.filter((u) => !excludeIds.includes(u.id)))), 300);
    return () => clearTimeout(t);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const isSel = (u) => selected.some((s) => s.id === u.id);
  const toggle = (u) => onChange(isSel(u) ? selected.filter((s) => s.id !== u.id) : [...selected, u]);

  return (
    <div>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm theo tên, username, email..."
        className="mb-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500" />
      {multi && selected.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1">
          {selected.map((u) => (
            <span key={u.id} className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs text-indigo-700">
              {u.full_name} <button onClick={() => toggle(u)}>✕</button>
            </span>
          ))}
        </div>
      )}
      <div className="max-h-64 overflow-y-auto">
        {results.map((u) => (
          <button key={u.id} onClick={() => (multi ? toggle(u) : onPick(u))}
            className={`flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-slate-50 ${isSel(u) ? 'bg-indigo-50' : ''}`}>
            <Avatar name={u.full_name} url={u.avatar_url} size={32} />
            <div className="flex-1">
              <p className="text-sm font-medium">{u.full_name}</p>
              <p className="text-xs text-slate-500">@{u.username}</p>
            </div>
            {multi && <input type="checkbox" readOnly checked={isSel(u)} />}
          </button>
        ))}
        {results.length === 0 && <p className="py-4 text-center text-sm text-slate-400">{excludeIds.length ? 'Không còn ai để thêm (mọi người đã ở trong nhóm)' : 'Không tìm thấy'}</p>}
      </div>
    </div>
  );
}
