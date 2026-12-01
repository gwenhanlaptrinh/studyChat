import { useCallback, useEffect, useRef, useState } from 'react';
import api, { errMsg } from '../api';
import { getSocket } from '../socket';
import { useAuth } from '../AuthContext';
import Sidebar from '../components/Sidebar';
import ChatWindow from '../components/ChatWindow';
import RightPanel from '../components/RightPanel';

// Trang chính: bố cục Workspace 3 cột (Danh sách chat | Khung chat | Thông tin & công cụ AI)
export default function ChatPage() {
  const { logout } = useAuth();
  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [messages, setMessages] = useState({}); // { [convId]: Message[] }
  const [hasMore, setHasMore] = useState({}); // { [convId]: boolean }
  const [online, setOnline] = useState(new Set());
  const [typing, setTyping] = useState({}); // { [convId]: { [userId]: name } }
  const [aiThinking, setAiThinking] = useState({});
  const [suggestions, setSuggestions] = useState({});
  const [unread, setUnread] = useState({});
  const [showRight, setShowRight] = useState(true);
  const activeRef = useRef(null);
  activeRef.current = activeId;

  // 1) Tải danh sách cuộc trò chuyện
  useEffect(() => {
    api.get('/conversations').then((res) => {
      setConversations(res.data);
      if (res.data[0]) setActiveId(res.data[0].id);
    });
  }, []);

  // 2) Lắng nghe sự kiện WebSocket
  useEffect(() => {
    const s = getSocket();
    if (!s) return;

    const onNew = (msg) => {
      const cid = msg.conversation_id;
      setMessages((prev) => {
        if (!prev[cid] || prev[cid].some((m) => m.id === msg.id)) return prev;
        return { ...prev, [cid]: [...prev[cid], msg] };
      });
      setConversations((prev) => {
        const conv = prev.find((c) => c.id === cid);
        if (!conv) return prev;
        return [{ ...conv, lastMessage: msg }, ...prev.filter((c) => c.id !== cid)];
      });
      if (cid !== activeRef.current) setUnread((u) => ({ ...u, [cid]: (u[cid] || 0) + 1 }));
    };
    const onConvNew = (conv) => setConversations((prev) => (prev.some((c) => c.id === conv.id) ? prev : [conv, ...prev]));
    const onConvDeleted = ({ conversationId }) => {
      setConversations((prev) => prev.filter((c) => c.id !== conversationId));
      if (activeRef.current === conversationId) setActiveId(null);
    };
    const onMembers = ({ conversationId, members }) =>
      setConversations((prev) => prev.map((c) => (c.id === conversationId ? { ...c, members } : c)));
    const onPresence = ({ userId, online: on }) =>
      setOnline((prev) => {
        const next = new Set(prev);
        on ? next.add(userId) : next.delete(userId);
        return next;
      });
    const onTyping = ({ conversationId, userId, fullName, isTyping }) =>
      setTyping((prev) => {
        const cur = { ...(prev[conversationId] || {}) };
        isTyping ? (cur[userId] = fullName) : delete cur[userId];
        return { ...prev, [conversationId]: cur };
      });
    const onThinking = ({ conversationId, thinking }) => setAiThinking((p) => ({ ...p, [conversationId]: thinking }));
    const onSuggest = ({ conversationId, suggestions: list }) => setSuggestions((p) => ({ ...p, [conversationId]: list }));
    const onError = (err) => err.message === 'Unauthorized' && logout();
    // Server chủ động ngắt (VD: admin khóa tài khoản) -> đăng xuất
    const onDisconnect = (reason) => reason === 'io server disconnect' && logout();

    s.on('message:new', onNew);
    s.on('conversation:new', onConvNew);
    s.on('conversation:deleted', onConvDeleted);
    s.on('conversation:members', onMembers);
    s.on('online_users', (ids) => setOnline(new Set(ids)));
    s.on('presence', onPresence);
    s.on('typing', onTyping);
    s.on('ai:thinking', onThinking);
    s.on('ai:suggestions', onSuggest);
    s.on('connect_error', onError);
    s.on('disconnect', onDisconnect);
    return () => {
      s.off('message:new', onNew);
      s.off('conversation:new', onConvNew);
      s.off('conversation:deleted', onConvDeleted);
      s.off('conversation:members', onMembers);
      s.off('online_users');
      s.off('presence', onPresence);
      s.off('typing', onTyping);
      s.off('ai:thinking', onThinking);
      s.off('ai:suggestions', onSuggest);
      s.off('connect_error', onError);
      s.off('disconnect', onDisconnect);
    };
  }, [logout]);

  // 3) Mở cuộc trò chuyện -> tải 50 tin gần nhất (nếu chưa có)
  useEffect(() => {
    if (!activeId) return;
    setUnread((u) => ({ ...u, [activeId]: 0 }));
    if (messages[activeId]) return;
    api.get(`/conversations/${activeId}/messages?limit=50`).then((res) => {
      setMessages((p) => ({ ...p, [activeId]: res.data }));
      setHasMore((p) => ({ ...p, [activeId]: res.data.length === 50 }));
    });
  }, [activeId]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadMore = async () => {
    const list = messages[activeId] || [];
    if (!list.length) return;
    const res = await api.get(`/conversations/${activeId}/messages?limit=50&before=${list[0].id}`);
    setMessages((p) => ({ ...p, [activeId]: [...res.data, ...p[activeId]] }));
    setHasMore((p) => ({ ...p, [activeId]: res.data.length === 50 }));
  };

  // Gửi tin nhắn qua WebSocket, chờ server xác nhận (ack)
  const send = useCallback((payload) => new Promise((resolve, reject) => {
    const s = getSocket();
    if (!s?.connected) return reject(new Error('Mất kết nối máy chủ'));
    s.emit('message:send', { conversationId: activeRef.current, ...payload }, (res) =>
      res?.ok ? resolve(res.message) : reject(new Error(res?.message || 'Gửi thất bại'))
    );
  }), []);

  const sendFile = async (file) => {
    const fd = new FormData();
    fd.append('file', file);
    try {
      const { data } = await api.post('/upload', fd);
      await send({ type: data.isImage ? 'image' : 'file', fileUrl: data.url, fileName: data.name, content: '' });
    } catch (err) {
      alert(errMsg(err));
    }
  };

  const active = conversations.find((c) => c.id === activeId);

  return (
    <div className="flex h-full overflow-hidden">
      <Sidebar
        conversations={conversations} activeId={activeId} onSelect={setActiveId}
        online={online} unread={unread}
        onCreated={(conv) => {
          setConversations((p) => (p.some((c) => c.id === conv.id) ? p : [conv, ...p]));
          setActiveId(conv.id);
        }}
      />
      {active ? (
        <ChatWindow
          key={active.id}
          conversation={active}
          messages={messages[active.id] || []}
          hasMore={hasMore[active.id]}
          onLoadMore={loadMore}
          onSend={send}
          onSendFile={sendFile}
          online={online}
          typingNames={Object.values(typing[active.id] || {})}
          aiThinking={!!aiThinking[active.id]}
          suggestions={suggestions[active.id] || []}
          clearSuggestions={() => setSuggestions((p) => ({ ...p, [active.id]: [] }))}
          onToggleRight={() => setShowRight((v) => !v)}
        />
      ) : (
        <div className="flex-1 grid place-items-center text-slate-400">Chọn một cuộc trò chuyện để bắt đầu</div>
      )}
      {active && showRight && (
        <RightPanel
          conversation={active} online={online} onSend={send}
          onUpdated={(members) => setConversations((p) => p.map((c) => (c.id === active.id ? { ...c, members } : c)))}
          onLeft={() => {
            setConversations((p) => p.filter((c) => c.id !== active.id));
            setActiveId(null);
          }}
        />
      )}
    </div>
  );
}
