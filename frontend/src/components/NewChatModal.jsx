import { useState } from 'react';
import api, { errMsg } from '../api';
import Modal from './Modal';
import UserPicker from './UserPicker';

export default function NewChatModal({ onClose, onCreated }) {
  const [tab, setTab] = useState('direct');
  const [name, setName] = useState('');
  const [selected, setSelected] = useState([]);
  const [error, setError] = useState('');

  const openDirect = async (u) => {
    try {
      const { data } = await api.post('/conversations/direct', { userId: u.id });
      onCreated(data);
    } catch (err) {
      setError(errMsg(err));
    }
  };
  const createGroup = async () => {
    try {
      const { data } = await api.post('/conversations/group', { name, memberIds: selected.map((u) => u.id) });
      onCreated(data);
    } catch (err) {
      setError(errMsg(err));
    }
  };

  return (
    <Modal title="Cuộc trò chuyện mới" onClose={onClose}>
      <div className="mb-4 flex rounded-lg bg-slate-100 p-1 text-sm">
        {[['direct', 'Nhắn tin 1-1'], ['group', 'Tạo nhóm học tập']].map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)} className={`flex-1 rounded-md py-1.5 ${tab === k ? 'bg-white shadow font-medium' : ''}`}>{label}</button>
        ))}
      </div>
      {tab === 'direct' ? (
        <UserPicker onPick={openDirect} />
      ) : (
        <div className="space-y-3">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Tên nhóm, VD: Nhóm ôn thi CTDL"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500" />
          <UserPicker multi selected={selected} onChange={setSelected} />
          <button onClick={createGroup} disabled={!name.trim() || !selected.length}
            className="w-full rounded-lg bg-indigo-600 py-2 font-medium text-white disabled:opacity-50">Tạo nhóm ({selected.length + 1} người)</button>
        </div>
      )}
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </Modal>
  );
}
