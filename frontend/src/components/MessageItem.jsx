import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import api from '../api';
import { useAuth } from '../AuthContext';
import Avatar from './Avatar';
import QuizCard from './QuizCard';
import FlashcardDeck from './FlashcardDeck';
import { timeLabel } from './Sidebar';

function Sources({ sources }) {
  if (!sources?.length) return null;
  return (
    <div className="mt-2 border-t border-slate-200 pt-2">
      <p className="mb-1 text-xs font-medium text-slate-500">📚 Nguồn trích dẫn:</p>
      {sources.map((s) => (
        <p key={s.index} className="text-xs text-slate-600" title={s.snippet}>
          [{s.index}] {s.title}{s.page ? ` — trang ${s.page}` : ''}
        </p>
      ))}
    </div>
  );
}

function Rating({ messageId }) {
  const [rated, setRated] = useState(null);
  const rate = async (v) => {
    await api.post('/ai/rate', { messageId, rating: v });
    setRated(v);
  };
  return (
    <div className="mt-1 flex gap-2 text-xs text-slate-400">
      <button onClick={() => rate(1)} className={rated === 1 ? 'text-green-600' : 'hover:text-green-600'}>👍 Hữu ích</button>
      <button onClick={() => rate(-1)} className={rated === -1 ? 'text-red-600' : 'hover:text-red-600'}>👎 Chưa tốt</button>
    </div>
  );
}

export default function MessageItem({ message: m, prev }) {
  const { user } = useAuth();
  if (m.sender_type === 'system') {
    return <p className="text-center text-xs text-slate-400">{m.content}</p>;
  }
  const isAI = m.sender_type === 'ai';
  const mine = !isAI && m.sender_id === user.id;
  const grouped = prev && prev.sender_id === m.sender_id && prev.sender_type === m.sender_type;
  const meta = typeof m.metadata === 'string' ? JSON.parse(m.metadata) : m.metadata || {};

  let body;
  if (m.type === 'image') {
    body = <a href={m.file_url} target="_blank" rel="noreferrer"><img src={m.file_url} alt={m.file_name} className="max-h-64 rounded-lg" /></a>;
  } else if (m.type === 'file') {
    body = (
      <a href={m.file_url} target="_blank" rel="noreferrer" className="flex items-center gap-2 underline-offset-2 hover:underline">
        <span className="text-2xl">📄</span><span className="break-all">{m.file_name}</span>
      </a>
    );
  } else if (m.type === 'quiz') {
    body = <QuizCard data={meta} />;
  } else if (m.type === 'flashcard') {
    body = <FlashcardDeck data={meta} />;
  } else if (isAI) {
    body = (
      <>
        <div className="md"><ReactMarkdown>{m.content}</ReactMarkdown></div>
        {m.type === 'ai_answer' && <Sources sources={meta.sources} />}
      </>
    );
  } else {
    body = <p className="whitespace-pre-wrap break-words">{m.content}</p>;
  }

  const bubble = mine ? 'bg-indigo-600 text-white'
    : isAI ? 'bg-white border border-indigo-100 shadow-sm' : 'bg-white shadow-sm';
  const wide = ['quiz', 'flashcard', 'ai_answer', 'summary'].includes(m.type);

  return (
    <div className={`flex gap-2 ${mine ? 'flex-row-reverse' : ''}`}>
      {!mine && <div className="w-8">{!grouped && <Avatar name={isAI ? 'AI' : m.sender_name || '?'} url={m.sender_avatar} ai={isAI} size={32} />}</div>}
      <div className={`flex flex-col ${mine ? 'items-end' : 'items-start'} ${wide ? 'w-full max-w-2xl' : 'max-w-[70%]'}`}>
        {!mine && !grouped && <span className="mb-0.5 text-xs text-slate-500">{isAI ? 'Trợ lý AI ✨' : m.sender_name}</span>}
        <div className={`min-w-0 max-w-full break-words rounded-2xl px-4 py-2 ${bubble} ${wide ? 'w-full' : ''}`} style={{ overflowWrap: 'anywhere' }}>{body}</div>
        <span className="mt-0.5 text-[10px] text-slate-400">{timeLabel(m.created_at)}</span>
        {isAI && ['ai_answer', 'quiz', 'flashcard', 'summary'].includes(m.type) && <Rating messageId={m.id} />}
      </div>
    </div>
  );
}
