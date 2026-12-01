import { useEffect, useRef, useState } from 'react';
import Avatar from './Avatar';
import MessageItem from './MessageItem';
import EmojiPicker from './EmojiPicker';
import { getSocket } from '../socket';

const AI_COMMANDS = [
  ['@AI ', 'Hỏi đáp dựa trên tài liệu trường'],
  ['@AI /quiz ', 'Tạo bài trắc nghiệm theo chủ đề'],
  ['@AI /flashcard ', 'Tạo thẻ ghi nhớ theo chủ đề'],
  ['@AI /tomtat', 'Tóm tắt cuộc thảo luận'],
  ['@AI /tomtat-file', 'Tóm tắt file gần nhất'],
  ['@AI /goiy', 'Gợi ý câu trả lời nhanh'],
];

export default function ChatWindow({
  conversation, messages, hasMore, onLoadMore, onSend, onSendFile, online,
  typingNames, aiThinking, suggestions, clearSuggestions, onToggleRight,
}) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef(null);
  const fileRef = useRef(null);
  const inputRef = useRef(null);
  const typingTimer = useRef(null);
  const isAiRoom = conversation.type === 'ai';
  const lastId = messages[messages.length - 1]?.id;

  // Cuộn xuống cuối khi có tin nhắn mới
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [lastId, aiThinking]);

  // Chèn emoji vào đúng vị trí con trỏ trong ô nhập
  const insertEmoji = (emoji) => {
    const el = inputRef.current;
    const start = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? text.length;
    setText(text.slice(0, start) + emoji + text.slice(end));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  };

  const emitTyping = (isTyping) => {
    getSocket()?.emit('typing', { conversationId: conversation.id, isTyping });
  };
  const onChange = (e) => {
    setText(e.target.value);
    emitTyping(true);
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => emitTyping(false), 1500);
  };

  const submit = async () => {
    const content = text.trim();
    if (!content || sending) return;
    setSending(true);
    setError('');
    try {
      await onSend({ type: 'text', content });
      setText('');
      clearSuggestions();
      emitTyping(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  const partnerOnline = conversation.type === 'direct' && online.has(conversation.partner?.id);
  const subtitle = isAiRoom ? 'Trợ lý học tập · hỏi gì cũng được, không cần gõ @AI'
    : conversation.type === 'group' ? `${conversation.members.length} thành viên` : partnerOnline ? 'Đang hoạt động' : 'Ngoại tuyến';
  const showHints = text.startsWith('@') && !text.includes(' ', 4);

  return (
    <main className="flex min-w-0 flex-1 flex-col bg-slate-50">
      <header className="flex items-center gap-3 border-b border-slate-200 bg-white px-5 py-3">
        <Avatar name={conversation.name} url={conversation.partner?.avatar_url} ai={isAiRoom} online={partnerOnline} />
        <div className="flex-1">
          <p className="font-semibold">{conversation.name}</p>
          <p className="text-xs text-slate-500">{subtitle}</p>
        </div>
        <button onClick={onToggleRight} className="rounded-lg px-3 py-1.5 text-sm text-slate-500 hover:bg-slate-100">ⓘ</button>
      </header>

      <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
        {hasMore && (
          <div className="text-center">
            <button onClick={onLoadMore} className="text-sm text-indigo-600 hover:underline">Tải tin nhắn cũ hơn</button>
          </div>
        )}
        {messages.length === 0 && isAiRoom && (
          <div className="mx-auto max-w-md rounded-xl bg-white p-5 text-center text-sm text-slate-600 shadow-sm">
            ✨ Xin chào! Mình là Trợ lý học tập. Hãy hỏi mình về quy chế, sổ tay sinh viên hoặc nội dung bài giảng.
          </div>
        )}
        {messages.map((m, i) => (
          <MessageItem key={m.id} message={m} prev={messages[i - 1]} />
        ))}
        {aiThinking && (
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <Avatar ai name="AI" size={28} /> <span className="animate-pulse">Trợ lý AI đang soạn câu trả lời...</span>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <div className="border-t border-slate-200 bg-white px-5 py-3">
        {typingNames.length > 0 && <p className="mb-1 text-xs text-slate-500">{typingNames.join(', ')} đang nhập...</p>}
        {suggestions.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {suggestions.map((s, i) => (
              <button key={i} onClick={() => setText(s)} className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-sm text-indigo-700 hover:bg-indigo-100">{s}</button>
            ))}
            <button onClick={clearSuggestions} className="text-xs text-slate-400">✕</button>
          </div>
        )}
        {showHints && (
          <div className="mb-2 rounded-lg border border-slate-200 bg-white shadow-sm">
            {AI_COMMANDS.map(([cmd, desc]) => (
              <button key={cmd} onClick={() => setText(cmd)} className="flex w-full justify-between px-3 py-1.5 text-left text-sm hover:bg-slate-50">
                <code className="text-indigo-600">{cmd.trim()}</code><span className="text-slate-500">{desc}</span>
              </button>
            ))}
          </div>
        )}
        {error && <p className="mb-1 text-xs text-red-600">{error}</p>}
        <div className="flex items-end gap-2">
          <button onClick={() => fileRef.current.click()} className="rounded-lg p-2 text-xl text-slate-500 hover:bg-slate-100" title="Đính kèm tệp">📎</button>
          <input ref={fileRef} type="file" hidden onChange={(e) => { e.target.files[0] && onSendFile(e.target.files[0]); e.target.value = ''; }} />
          <EmojiPicker onPick={insertEmoji} />
          <textarea
            ref={inputRef}
            rows={1} value={text} onChange={onChange}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } }}
            placeholder={isAiRoom ? 'Hỏi Trợ lý AI...' : 'Nhập tin nhắn... (gõ @AI để gọi trợ lý)'}
            className="max-h-40 flex-1 resize-none rounded-xl border border-slate-300 px-4 py-2.5 outline-none focus:border-indigo-500"
          />
          <button onClick={submit} disabled={sending || !text.trim()}
            className="rounded-xl bg-indigo-600 px-5 py-2.5 font-medium text-white hover:bg-indigo-700 disabled:opacity-50">Gửi</button>
        </div>
      </div>
    </main>
  );
}
