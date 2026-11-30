import { useEffect, useState } from 'react';
import api, { errMsg } from '../api';
import Avatar from './Avatar';
import Modal from './Modal';
import UserPicker from './UserPicker';

// Cột phải: thông tin cuộc trò chuyện, thành viên, công cụ AI, file đã chia sẻ
export default function RightPanel({ conversation: c, online, onSend, onUpdated, onLeft }) {
  const [files, setFiles] = useState([]);
  const [adding, setAdding] = useState(false);
  const [picked, setPicked] = useState([]);

  useEffect(() => {
    api.get(`/conversations/${c.id}/files`).then((r) => setFiles(r.data));
  }, [c.id, c.lastMessage?.id]);

  const run = (cmd, needTopic) => {
    let content = `@AI ${cmd}`;
    if (needTopic) {
      const topic = prompt('Nhập chủ đề (VD: điều kiện tốt nghiệp, cây nhị phân...)');
      if (!topic) return;
      content += ` ${topic}`;
    }
    onSend({ type: 'text', content }).catch((e) => alert(e.message));
  };

  const addMembers = async () => {
    try {
      const { data } = await api.post(`/conversations/${c.id}/members`, { userIds: picked.map((u) => u.id) });
      onUpdated(data.members);
      setAdding(false);
      setPicked([]);
    } catch (err) {
      alert(errMsg(err));
    }
  };
  const leave = async () => {
    if (!confirm('Rời khỏi nhóm này?')) return;
    await api.delete(`/conversations/${c.id}/leave`);
    onLeft();
  };

  const tools = [
    ['📝', 'Tạo Quiz', '/quiz', true],
    ['🗂', 'Tạo Flashcard', '/flashcard', true],
    ['📋', 'Tóm tắt thảo luận', '/tomtat', false],
    ['📄', 'Tóm tắt file gần nhất', '/tomtat-file', false],
    ['💡', 'Gợi ý trả lời', '/goiy', false],
  ];

  return (
    <aside className="hidden w-80 shrink-0 flex-col overflow-y-auto border-l border-slate-200 bg-white lg:flex">
      <div className="flex flex-col items-center border-b border-slate-200 p-5 text-center">
        <Avatar name={c.name} url={c.partner?.avatar_url} ai={c.type === 'ai'} size={72} />
        <p className="mt-2 font-semibold">{c.name}</p>
        <p className="text-xs text-slate-500">{{ ai: 'Trợ lý AI cá nhân', group: 'Nhóm học tập', direct: 'Tin nhắn riêng' }[c.type]}</p>
      </div>

      <Section title="✨ Công cụ AI">
        <div className="grid gap-1">
          {tools.map(([icon, label, cmd, needTopic]) => (
            <button key={cmd} onClick={() => run(cmd, needTopic)} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-indigo-50">
              <span>{icon}</span>{label}
            </button>
          ))}
        </div>
      </Section>

      {c.type === 'group' && (
        <Section title={`👥 Thành viên (${c.members.length})`}>
          {c.members.map((m) => (
            <div key={m.id} className="flex items-center gap-2 py-1">
              <Avatar name={m.full_name} url={m.avatar_url} size={28} online={online.has(m.id)} />
              <span className="flex-1 text-sm">{m.full_name}</span>
              {m.member_role === 'owner' && <span className="text-xs text-amber-600">Trưởng nhóm</span>}
            </div>
          ))}
          <div className="mt-2 flex gap-2">
            <button onClick={() => setAdding(true)} className="text-sm text-indigo-600 hover:underline">+ Thêm thành viên</button>
            <button onClick={leave} className="ml-auto text-sm text-red-500 hover:underline">Rời nhóm</button>
          </div>
        </Section>
      )}

      <Section title="📎 File đã chia sẻ">
        {files.length === 0 && <p className="text-sm text-slate-400">Chưa có file</p>}
        {files.map((f) => (
          <a key={f.id} href={f.file_url} target="_blank" rel="noreferrer" className="block truncate py-1 text-sm text-slate-600 hover:text-indigo-600">
            {f.type === 'image' ? '🖼' : '📄'} {f.file_name}
          </a>
        ))}
      </Section>

      {adding && (
        <Modal title="Thêm thành viên" onClose={() => setAdding(false)}>
          <UserPicker multi selected={picked} onChange={setPicked} />
          <button onClick={addMembers} disabled={!picked.length} className="mt-3 w-full rounded-lg bg-indigo-600 py-2 text-white disabled:opacity-50">Thêm</button>
        </Modal>
      )}
    </aside>
  );
}

function Section({ title, children }) {
  return (
    <div className="border-b border-slate-200 p-4">
      <p className="mb-2 text-sm font-semibold text-slate-700">{title}</p>
      {children}
    </div>
  );
}
