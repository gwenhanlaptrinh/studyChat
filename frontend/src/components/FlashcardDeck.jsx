import { useState } from 'react';

// Bộ thẻ ghi nhớ: bấm để lật, mũi tên để chuyển thẻ
export default function FlashcardDeck({ data }) {
  const cards = data.cards || [];
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  if (!cards.length) return <p>Không có thẻ nào.</p>;
  const go = (d) => { setFlipped(false); setI((i + d + cards.length) % cards.length); };

  return (
    <div>
      <p className="mb-3 font-semibold">🗂 {data.title || 'Flashcard'}</p>
      <div className={`flip cursor-pointer ${flipped ? 'flipped' : ''}`} onClick={() => setFlipped(!flipped)}>
        <div className="flip-inner h-44">
          <div className="flip-face grid place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-500 p-4 text-center text-lg font-medium text-white">
            {cards[i].front}
          </div>
          <div className="flip-face flip-back grid place-items-center overflow-y-auto rounded-xl bg-amber-50 p-4 text-center text-sm text-slate-700">
            {cards[i].back}
          </div>
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between text-sm">
        <button onClick={() => go(-1)} className="rounded px-3 py-1 hover:bg-slate-100">← Trước</button>
        <span className="text-slate-500">{i + 1}/{cards.length} · bấm thẻ để lật</span>
        <button onClick={() => go(1)} className="rounded px-3 py-1 hover:bg-slate-100">Sau →</button>
      </div>
    </div>
  );
}
