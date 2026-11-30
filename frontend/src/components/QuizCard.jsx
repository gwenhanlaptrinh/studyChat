import { useState } from 'react';

// Bài trắc nghiệm tương tác ngay trong khung chat
export default function QuizCard({ data }) {
  const questions = data.questions || [];
  const [answers, setAnswers] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const score = questions.filter((q, i) => answers[i] === q.answer).length;

  return (
    <div>
      <p className="mb-3 font-semibold">📝 {data.title || 'Bài trắc nghiệm'}</p>
      {questions.map((q, i) => (
        <div key={i} className="mb-4">
          <p className="mb-1 font-medium">Câu {i + 1}. {q.question}</p>
          {q.options.map((opt, j) => {
            let cls = 'border-slate-200 hover:bg-slate-50';
            if (answers[i] === j) cls = 'border-indigo-500 bg-indigo-50';
            if (submitted && j === q.answer) cls = 'border-green-500 bg-green-50';
            else if (submitted && answers[i] === j) cls = 'border-red-500 bg-red-50';
            return (
              <button key={j} disabled={submitted} onClick={() => setAnswers({ ...answers, [i]: j })}
                className={`mb-1 block w-full rounded-lg border px-3 py-1.5 text-left text-sm ${cls}`}>
                {String.fromCharCode(65 + j)}. {opt.replace(/^[A-D][.)]\s*/, '')}
              </button>
            );
          })}
          {submitted && q.explanation && <p className="mt-1 text-xs text-slate-600">💡 {q.explanation}</p>}
        </div>
      ))}
      {!submitted ? (
        <button onClick={() => setSubmitted(true)} disabled={Object.keys(answers).length < questions.length}
          className="rounded-lg bg-indigo-600 px-4 py-1.5 text-sm text-white disabled:opacity-50">Nộp bài</button>
      ) : (
        <div className="flex items-center gap-3">
          <p className="font-semibold">Kết quả: {score}/{questions.length} câu đúng</p>
          <button onClick={() => { setAnswers({}); setSubmitted(false); }} className="text-sm text-indigo-600 hover:underline">Làm lại</button>
        </div>
      )}
    </div>
  );
}
