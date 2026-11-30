import { useState } from 'react';
import api, { errMsg } from '../api';
import { useAuth } from '../AuthContext';
import Modal from './Modal';
import Avatar from './Avatar';

export default function ProfileModal({ onClose }) {
  const { user, setUser } = useAuth();
  const [form, setForm] = useState({ fullName: user.full_name, avatarUrl: user.avatar_url || '', currentPassword: '', newPassword: '' });
  const [msg, setMsg] = useState('');
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  // Chọn ảnh đại diện: upload rồi lấy đường dẫn
  const pickAvatar = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    const { data } = await api.post('/upload', fd);
    setForm((f) => ({ ...f, avatarUrl: data.url }));
  };

  const save = async () => {
    try {
      const { data } = await api.put('/users/me', form);
      setUser(data.user);
      setMsg('✅ Đã lưu');
      setForm((f) => ({ ...f, currentPassword: '', newPassword: '' }));
    } catch (err) {
      setMsg('❌ ' + errMsg(err));
    }
  };

  const cls = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500';
  return (
    <Modal title="Hồ sơ cá nhân" onClose={onClose}>
      <div className="space-y-3">
        <div className="flex items-center gap-4">
          <Avatar name={form.fullName} url={form.avatarUrl} size={64} />
          <label className="cursor-pointer text-sm text-indigo-600 hover:underline">
            Đổi ảnh đại diện <input type="file" accept="image/*" hidden onChange={pickAvatar} />
          </label>
        </div>
        <p className="text-sm text-slate-500">{user.email} · @{user.username}</p>
        <input className={cls} value={form.fullName} onChange={set('fullName')} placeholder="Họ và tên" />
        <p className="pt-2 text-sm font-medium">Đổi mật khẩu (bỏ trống nếu không đổi)</p>
        <input className={cls} type="password" value={form.currentPassword} onChange={set('currentPassword')} placeholder="Mật khẩu hiện tại" />
        <input className={cls} type="password" value={form.newPassword} onChange={set('newPassword')} placeholder="Mật khẩu mới" />
        {msg && <p className="text-sm">{msg}</p>}
        <button onClick={save} className="w-full rounded-lg bg-indigo-600 py-2 font-medium text-white hover:bg-indigo-700">Lưu thay đổi</button>
      </div>
    </Modal>
  );
}
