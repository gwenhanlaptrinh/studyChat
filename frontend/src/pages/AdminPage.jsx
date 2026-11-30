import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errMsg } from '../api';
import { useAuth } from '../AuthContext';

const STATUS = {
  pending: ['Chờ xử lý', 'bg-slate-100 text-slate-600'],
  processing: ['Đang xử lý...', 'bg-amber-100 text-amber-700'],
  ready: ['Sẵn sàng', 'bg-green-100 text-green-700'],
  failed: ['Lỗi', 'bg-red-100 text-red-700'],
};

export default function AdminPage() {
  const { user } = useAuth();
  const tabs = [['docs', '📚 Tài liệu tri thức'], ['stats', '📊 Thống kê']];
  if (user.role === 'admin') tabs.splice(1, 0, ['users', '👤 Người dùng'], ['rooms', '💬 Phòng chat']);
  const [tab, setTab] = useState('docs');

  return (
    <div className="flex h-full">
      <nav className="w-60 shrink-0 bg-slate-900 p-4 text-slate-200">
        <p className="mb-6 text-lg font-bold text-white">⚙️ Quản trị</p>
        {tabs.map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)} className={`mb-1 block w-full rounded-lg px-3 py-2 text-left text-sm ${tab === k ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'}`}>{label}</button>
        ))}
        <Link to="/" className="mt-6 block px-3 text-sm text-slate-400 hover:text-white">← Về trang chat</Link>
      </nav>
      <div className="flex-1 overflow-y-auto p-8">
        {tab === 'docs' && <Documents />}
        {tab === 'users' && <Users />}
        {tab === 'rooms' && <Rooms />}
        {tab === 'stats' && <Stats />}
      </div>
    </div>
  );
}

const Card = ({ children, className = '' }) => <div className={`rounded-xl bg-white p-5 shadow-sm ${className}`}>{children}</div>;
const Th = ({ children }) => <th className="border-b px-3 py-2 text-left text-xs font-semibold uppercase text-slate-500">{children}</th>;
const Td = ({ children }) => <td className="border-b px-3 py-2 text-sm">{children}</td>;

/* ---------------- Tài liệu ---------------- */
function Documents() {
  const [docs, setDocs] = useState([]);
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Quy chế');
  const [busy, setBusy] = useState(false);

  const load = () => api.get('/admin/documents').then((r) => setDocs(r.data));
  useEffect(() => { load(); }, []);
  // Tự làm mới khi còn tài liệu đang xử lý
  useEffect(() => {
    if (!docs.some((d) => ['pending', 'processing'].includes(d.status))) return;
    const t = setTimeout(load, 3000);
    return () => clearTimeout(t);
  }, [docs]);

  const upload = async (e) => {
    e.preventDefault();
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    fd.append('title', title);
    fd.append('category', category);
    setBusy(true);
    try {
      await api.post('/admin/documents', fd);
      setFile(null);
      setTitle('');
      e.target.reset();
      load();
    } catch (err) {
      alert(errMsg(err));
    } finally {
      setBusy(false);
    }
  };
  const remove = async (d) => {
    if (!confirm(`Xóa "${d.title}" khỏi kho tri thức?`)) return;
    await api.delete(`/admin/documents/${d.id}`);
    load();
  };
  const rename = async (d) => {
    const t = prompt('Tên hiển thị mới (dùng khi AI trích dẫn):', d.title);
    if (!t) return;
    await api.put(`/admin/documents/${d.id}`, { title: t });
    load();
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Quản lý tài liệu tri thức</h1>
      <Card>
        <form onSubmit={upload} className="flex flex-wrap items-end gap-3">
          <label className="text-sm">File (PDF, DOCX, TXT)<br />
            <input type="file" accept=".pdf,.docx,.txt,.md" onChange={(e) => setFile(e.target.files[0])} className="mt-1 text-sm" required />
          </label>
          <label className="text-sm">Tên hiển thị<br />
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="VD: Sổ tay sinh viên 2026" className="mt-1 rounded-lg border px-3 py-1.5" />
          </label>
          <label className="text-sm">Loại<br />
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="mt-1 rounded-lg border px-3 py-1.5">
              {['Quy chế', 'Sổ tay sinh viên', 'Slide bài giảng', 'Giáo trình', 'Khác'].map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <button disabled={busy} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">{busy ? 'Đang tải lên...' : 'Tải lên & xử lý'}</button>
        </form>
      </Card>
      <Card>
        <table className="w-full">
          <thead><tr><Th>#</Th><Th>Tên</Th><Th>Loại</Th><Th>Trạng thái</Th><Th>Số chunk</Th><Th>Người tải</Th><Th></Th></tr></thead>
          <tbody>
            {docs.map((d) => (
              <tr key={d.id}>
                <Td>{d.id}</Td>
                <Td><p className="font-medium">{d.title}</p><p className="text-xs text-slate-400">{d.original_name}</p></Td>
                <Td>{d.category}</Td>
                <Td>
                  <span className={`rounded-full px-2 py-0.5 text-xs ${STATUS[d.status][1]}`}>{STATUS[d.status][0]}</span>
                  {d.error_message && <p className="mt-1 max-w-xs text-xs text-red-500">{d.error_message}</p>}
                </Td>
                <Td>{d.chunk_count}</Td>
                <Td>{d.uploader}</Td>
                <Td>
                  <div className="flex gap-2 text-sm">
                    <button onClick={() => rename(d)} className="text-indigo-600 hover:underline">Sửa</button>
                    <button onClick={() => api.post(`/admin/documents/${d.id}/reprocess`).then(load)} className="text-amber-600 hover:underline">Xử lý lại</button>
                    <button onClick={() => remove(d)} className="text-red-600 hover:underline">Xóa</button>
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </table>
        {docs.length === 0 && <p className="py-6 text-center text-slate-400">Chưa có tài liệu. Hãy tải lên Sổ tay sinh viên / Quy chế đào tạo.</p>}
      </Card>
    </div>
  );
}

/* ---------------- Người dùng ---------------- */
function Users() {
  const [users, setUsers] = useState([]);
  const load = () => api.get('/admin/users').then((r) => setUsers(r.data));
  useEffect(() => { load(); }, []);
  const patch = async (id, body) => {
    try {
      await api.patch(`/admin/users/${id}`, body);
      load();
    } catch (err) {
      alert(errMsg(err));
    }
  };
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Quản lý người dùng</h1>
      <Card>
        <table className="w-full">
          <thead><tr><Th>#</Th><Th>Họ tên</Th><Th>Email</Th><Th>Vai trò</Th><Th>Tin nhắn</Th><Th>Trạng thái</Th></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <Td>{u.id}</Td>
                <Td><p className="font-medium">{u.full_name}</p><p className="text-xs text-slate-400">@{u.username}</p></Td>
                <Td>{u.email}</Td>
                <Td>
                  <select value={u.role} onChange={(e) => patch(u.id, { role: e.target.value })} className="rounded border px-2 py-1 text-sm">
                    <option value="student">Sinh viên</option><option value="lecturer">Giảng viên</option><option value="admin">Admin</option>
                  </select>
                </Td>
                <Td>{u.message_count}</Td>
                <Td>
                  <button onClick={() => patch(u.id, { is_locked: !u.is_locked })}
                    className={`rounded-full px-3 py-0.5 text-xs ${u.is_locked ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>
                    {u.is_locked ? '🔒 Đã khóa' : 'Hoạt động'}
                  </button>
                </Td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

/* ---------------- Phòng chat ---------------- */
function Rooms() {
  const [rooms, setRooms] = useState([]);
  const load = () => api.get('/admin/conversations').then((r) => setRooms(r.data));
  useEffect(() => { load(); }, []);
  const remove = async (r) => {
    if (!confirm(`Xóa nhóm "${r.name}" và toàn bộ tin nhắn?`)) return;
    await api.delete(`/admin/conversations/${r.id}`);
    load();
  };
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Quản lý nhóm học tập</h1>
      <Card>
        <table className="w-full">
          <thead><tr><Th>#</Th><Th>Tên nhóm</Th><Th>Người tạo</Th><Th>Thành viên</Th><Th>Tin nhắn</Th><Th>Ngày tạo</Th><Th></Th></tr></thead>
          <tbody>
            {rooms.map((r) => (
              <tr key={r.id}>
                <Td>{r.id}</Td><Td>{r.name}</Td><Td>{r.creator}</Td><Td>{r.member_count}</Td><Td>{r.message_count}</Td>
                <Td>{new Date(r.created_at).toLocaleDateString('vi-VN')}</Td>
                <Td><button onClick={() => remove(r)} className="text-sm text-red-600 hover:underline">Xóa</button></Td>
              </tr>
            ))}
          </tbody>
        </table>
        {rooms.length === 0 && <p className="py-6 text-center text-slate-400">Chưa có nhóm nào</p>}
      </Card>
    </div>
  );
}

/* ---------------- Thống kê ---------------- */
const CMD = { ask: 'Hỏi đáp', quiz: 'Quiz', flashcard: 'Flashcard', summary: 'Tóm tắt chat', summary_file: 'Tóm tắt file', suggest: 'Gợi ý' };

function Bars({ data, label, value }) {
  const max = Math.max(1, ...data.map(value));
  return (
    <div className="space-y-2">
      {data.map((d, i) => (
        <div key={i} className="flex items-center gap-2 text-sm">
          <span className="w-40 shrink-0 truncate text-slate-600" title={label(d)}>{label(d)}</span>
          <div className="h-5 flex-1 rounded bg-slate-100">
            <div className="h-5 rounded bg-indigo-500" style={{ width: `${(value(d) / max) * 100}%` }} />
          </div>
          <span className="w-8 text-right font-medium">{value(d)}</span>
        </div>
      ))}
      {data.length === 0 && <p className="text-sm text-slate-400">Chưa có dữ liệu</p>}
    </div>
  );
}

function Stats() {
  const [s, setS] = useState(null);
  useEffect(() => { api.get('/admin/stats').then((r) => setS(r.data)); }, []);
  if (!s) return <p>Đang tải...</p>;
  const t = s.totals;
  const rated = Number(t.rating_up) + Number(t.rating_down);
  const kpis = [
    ['Người dùng', t.users], ['Nhóm học tập', t.groups_count], ['Tin nhắn', t.messages],
    ['Tài liệu sẵn sàng', t.documents], ['Chunk trong Vector DB', t.vector_chunks ?? '—'], ['Lượt hỏi AI', t.ai_queries],
    ['Thời gian phản hồi TB', t.avg_response_ms ? `${(t.avg_response_ms / 1000).toFixed(1)}s` : '—'],
    ['Đánh giá hữu ích', rated ? `${Math.round((t.rating_up / rated) * 100)}% (${rated} lượt)` : '—'],
  ];
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Thống kê & phân tích</h1>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {kpis.map(([k, v]) => (
          <Card key={k}><p className="text-xs text-slate-500">{k}</p><p className="mt-1 text-2xl font-bold">{v}</p></Card>
        ))}
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        <Card><p className="mb-3 font-semibold">Lượt hỏi AI 14 ngày gần đây</p><Bars data={s.byDay} label={(d) => d.day} value={(d) => Number(d.total)} /></Card>
        <Card><p className="mb-3 font-semibold">Theo loại chức năng</p><Bars data={s.byCommand} label={(d) => CMD[d.command] || d.command} value={(d) => Number(d.total)} /></Card>
        <Card className="md:col-span-2"><p className="mb-3 font-semibold">Chủ đề / tài liệu được quan tâm nhất (số lần AI trích dẫn)</p><Bars data={s.topDocuments} label={(d) => d.title} value={(d) => d.total} /></Card>
      </div>
      <Card>
        <p className="mb-3 font-semibold">Câu hỏi gần đây</p>
        <table className="w-full">
          <thead><tr><Th>Người hỏi</Th><Th>Loại</Th><Th>Nội dung</Th><Th>Thời gian xử lý</Th><Th>Đánh giá</Th></tr></thead>
          <tbody>
            {s.recentQuestions.map((q) => (
              <tr key={q.id}>
                <Td>{q.full_name}</Td><Td>{CMD[q.command]}</Td><Td>{q.question}</Td>
                <Td>{q.response_ms ? `${(q.response_ms / 1000).toFixed(1)}s` : ''}</Td>
                <Td>{q.rating === 1 ? '👍' : q.rating === -1 ? '👎' : ''}</Td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
