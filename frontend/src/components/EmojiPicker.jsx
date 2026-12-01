import { useEffect, useRef, useState } from 'react';

// Bảng chọn emoji đơn giản, không cần thư viện ngoài (emoji là ký tự Unicode, MySQL utf8mb4 lưu được)
const GROUPS = {
  'Mặt cười': ['😀', '😁', '😂', '🤣', '😊', '😍', '🥰', '😘', '😎', '🤩', '😇', '🙂', '😉', '😅', '😆', '🤗', '🤔', '😴', '😐', '🙄', '😏', '😢', '😭', '😡', '😱', '🥺', '😬', '🤯', '🥳', '😷'],
  'Cử chỉ': ['👍', '👎', '👌', '✌️', '🤞', '👏', '🙌', '🙏', '💪', '👋', '🤝', '✋', '👀', '🫡', '🤙'],
  'Học tập': ['📚', '📖', '✏️', '📝', '💻', '🧠', '🎓', '📌', '📎', '⏰', '✅', '❌', '❓', '❗', '💡'],
  'Biểu tượng': ['❤️', '🧡', '💛', '💚', '💙', '💜', '🔥', '⭐', '✨', '🎉', '💯', '🚀', '☕', '🍀', '🌈'],
};

export default function EmojiPicker({ onPick }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState('Mặt cười');
  const ref = useRef(null);

  // Bấm ra ngoài thì đóng bảng
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)}
        className="rounded-lg p-2 text-xl text-slate-500 hover:bg-slate-100" title="Chèn biểu tượng cảm xúc">😊</button>
      {open && (
        <div className="absolute bottom-12 left-0 z-20 w-72 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
          <div className="mb-2 flex gap-1 overflow-x-auto text-xs">
            {Object.keys(GROUPS).map((g) => (
              <button key={g} type="button" onClick={() => setTab(g)}
                className={`shrink-0 rounded-md px-2 py-1 ${tab === g ? 'bg-indigo-100 text-indigo-700' : 'text-slate-500 hover:bg-slate-100'}`}>{g}</button>
            ))}
          </div>
          <div className="grid grid-cols-8 gap-1">
            {GROUPS[tab].map((e) => (
              <button key={e} type="button" onClick={() => onPick(e)} className="rounded p-1 text-xl hover:bg-slate-100">{e}</button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
