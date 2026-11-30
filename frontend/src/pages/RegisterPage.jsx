import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import api, { errMsg } from '../api';
import { useAuth } from '../AuthContext';
import { AuthLayout, Input } from './LoginPage';

export default function RegisterPage() {
  const { user, saveSession } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ fullName: '', username: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to="/" replace />;
  const set = (k) => (v) => setForm({ ...form, [k]: v });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await api.post('/auth/register', form);
      saveSession(res.data);
      navigate('/');
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title="Tạo tài khoản sinh viên">
      <form onSubmit={submit} className="space-y-4">
        <Input label="Họ và tên" value={form.fullName} onChange={set('fullName')} />
        <Input label="Username" value={form.username} onChange={set('username')} />
        <Input label="Email" type="email" value={form.email} onChange={set('email')} />
        <Input label="Mật khẩu (≥ 6 ký tự)" type="password" value={form.password} onChange={set('password')} />
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button disabled={busy} className="w-full rounded-lg bg-indigo-600 py-2.5 font-medium text-white hover:bg-indigo-700 disabled:opacity-60">
          {busy ? 'Đang tạo...' : 'Đăng ký'}
        </button>
        <p className="text-center text-sm text-slate-500">
          Đã có tài khoản? <Link to="/login" className="text-indigo-600 hover:underline">Đăng nhập</Link>
        </p>
      </form>
    </AuthLayout>
  );
}
