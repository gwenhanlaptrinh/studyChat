import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import api, { errMsg } from '../api';
import { useAuth } from '../AuthContext';

export default function LoginPage() {
  const { user, saveSession } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ login: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to="/" replace />;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await api.post('/auth/login', form);
      saveSession(res.data);
      navigate('/');
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title="Đăng nhập">
      <form onSubmit={submit} className="space-y-4">
        <Input label="Email hoặc username" value={form.login} onChange={(v) => setForm({ ...form, login: v })} />
        <Input label="Mật khẩu" type="password" value={form.password} onChange={(v) => setForm({ ...form, password: v })} />
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button disabled={busy} className="w-full rounded-lg bg-indigo-600 py-2.5 font-medium text-white hover:bg-indigo-700 disabled:opacity-60">
          {busy ? 'Đang đăng nhập...' : 'Đăng nhập'}
        </button>
        <p className="text-center text-sm text-slate-500">
          Chưa có tài khoản? <Link to="/register" className="text-indigo-600 hover:underline">Đăng ký</Link>
        </p>
      </form>
    </AuthLayout>
  );
}

export function AuthLayout({ title, children }) {
  return (
    <div className="min-h-full grid place-items-center bg-gradient-to-br from-indigo-50 to-sky-100 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-xl">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-xl bg-indigo-600 text-2xl text-white">💬</div>
          <h1 className="text-xl font-bold">StudyChat AI</h1>
          <p className="text-sm text-slate-500">{title}</p>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Input({ label, value, onChange, type = 'text' }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-slate-600">{label}</span>
      <input
        type={type} value={value} required onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
      />
    </label>
  );
}
