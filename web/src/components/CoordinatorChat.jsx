import React, { useState, useRef, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

const SpeechRecognitionApi =
  typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;

function cleanMarkdown(text = '') {
  return String(text)
    .replace(/<br\s*\/?>/gi, '; ')
    .replace(/\$\s*R\^2\s*\$/g, 'R²')
    .replace(/\$?\\approx\$?/g, '≈');
}

function forSpeech(text = '') {
  return cleanMarkdown(text).replace(/[#*_`>|]/g, ' ').replace(/\s+/g, ' ').trim();
}

const md = {
  h1: ({ node, ...p }) => <h3 className="font-semibold text-[13px] mt-2 mb-1" {...p} />,
  h2: ({ node, ...p }) => <h3 className="font-semibold text-[13px] mt-2 mb-1" {...p} />,
  h3: ({ node, ...p }) => <h3 className="font-semibold text-[12px] mt-2 mb-1" {...p} />,
  p: ({ node, ...p }) => <p className="mb-2 last:mb-0" {...p} />,
  ul: ({ node, ...p }) => <ul className="list-disc pl-4 mb-2 space-y-0.5" {...p} />,
  ol: ({ node, ...p }) => <ol className="list-decimal pl-4 mb-2 space-y-0.5" {...p} />,
  table: ({ node, ...p }) => (
    <div className="overflow-x-auto mb-2">
      <table className="min-w-full border-collapse text-[11px]" {...p} />
    </div>
  ),
  th: ({ node, ...p }) => <th className="border border-[#e4effa] bg-[#f2f7fc] px-2 py-1 text-left" {...p} />,
  td: ({ node, ...p }) => <td className="border border-[#e4effa] px-2 py-1 align-top" {...p} />,
  code: ({ node, ...p }) => <code className="px-1 rounded bg-[#f2f7fc] text-[11px]" {...p} />,
  a: ({ node, ...p }) => <a className="underline text-[#2563eb]" target="_blank" rel="noopener noreferrer" {...p} />,
  blockquote: ({ node, ...p }) => <blockquote className="italic text-[#6A89A7] border-l-2 border-[#BDDDFC] pl-2" {...p} />,
};

function isPending(m) {
  return m.role === 'assistant' && !m.answer && /(\.\.\.|…)$/.test(m.text || '');
}

function AnswerCard({ m, onListen }) {
  const [open, setOpen] = useState(false);
  const a = m.answer;

  if (isPending(m)) {
    return (
      <div className="mr-4 p-3 rounded bg-white border border-[#e4effa] text-[#6A89A7] flex items-center gap-2 fade-in">
        <span className="h-3 w-3 rounded-full border-2 border-[#BDDDFC] border-t-[#384959] animate-spin" />
        {m.text}
      </div>
    );
  }

  const summary = a ? a.summary : m.text;
  return (
    <div className="mr-4 p-3 rounded bg-white border border-[#e4effa] text-[#384959] leading-relaxed fade-in">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={md}>{cleanMarkdown(summary)}</ReactMarkdown>
      {a?.key_points?.length > 0 && (
        <ul className="list-disc pl-4 mt-1 space-y-0.5">
          {a.key_points.map((pt, i) => (
            <li key={i}>{cleanMarkdown(pt).replace(/\*\*/g, '')}</li>
          ))}
        </ul>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
        {a?.details && a.details !== a.summary && (
          <button type="button" onClick={() => setOpen(!open)} className="text-[#2563eb] hover:underline cursor-pointer">
            {open ? 'Hide full analysis' : 'Show full analysis'}
          </button>
        )}
        {a?.links?.map((l) => (
          <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className="text-[#2563eb] hover:underline">
            {l.label}
          </a>
        ))}
        {canSpeak && (
          <button type="button" onClick={() => onListen(summary)} className="text-[#6A89A7] hover:text-[#384959] cursor-pointer">
            Listen
          </button>
        )}
      </div>
      {open && a?.details && (
        <div className="mt-2 pt-2 border-t border-[#e4effa] max-h-80 overflow-y-auto">
          <ReactMarkdown remarkPlugins={[remarkGfm]} components={md}>{cleanMarkdown(a.details)}</ReactMarkdown>
        </div>
      )}
    </div>
  );
}

export default function CoordinatorChat({ messages, onSendQuery }) {
  const [input, setInput] = useState('');
  const [listening, setListening] = useState(false);
  const [voiceReplies, setVoiceReplies] = useState(false);
  const feedRef = useRef(null);
  const recRef = useRef(null);
  const spokenRef = useRef(null);

  useEffect(() => {
    if (feedRef.current) feedRef.current.scrollTop = feedRef.current.scrollHeight;
  }, [messages]);

  function speak(text) {
    if (!canSpeak || !text) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(forSpeech(text));
    u.lang = 'en-US';
    u.rate = 1.05;
    window.speechSynthesis.speak(u);
  }

  useEffect(() => {
    if (!voiceReplies) return;
    const last = messages[messages.length - 1];
    if (last && last.role === 'assistant' && last.answer && last.id !== spokenRef.current) {
      spokenRef.current = last.id;
      speak(last.answer.summary);
    }
  }, [messages, voiceReplies]);

  useEffect(() => () => {
    recRef.current?.abort?.();
    if (canSpeak) window.speechSynthesis.cancel();
  }, []);

  function toggleMic() {
    if (!SpeechRecognitionApi) return;
    if (listening) {
      recRef.current?.stop();
      return;
    }
    if (canSpeak) window.speechSynthesis.cancel();
    const rec = new SpeechRecognitionApi();
    rec.lang = 'en-US';
    rec.interimResults = true;
    let finalText = '';
    rec.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalText += t;
        else interim += t;
      }
      setInput((finalText + interim).trim());
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => {
      setListening(false);
      const q = finalText.trim();
      if (q) {
        setVoiceReplies(true);
        onSendQuery(q);
        setInput('');
      }
    };
    recRef.current = rec;
    setListening(true);
    rec.start();
  }

  function handleSubmit(e) {
    e.preventDefault();
    if (!input.trim()) return;
    onSendQuery(input.trim());
    setInput('');
  }

  const chips = [
    { label: 'Model accuracy', q: 'Evaluate our New York checkup gap prediction model.' },
    { label: 'Lockport 15 km', q: 'Which tracts within 15 km of the Lockport closure should we review for outreach?' },
    { label: 'Expand to 25 km', q: 'Keep the same closure, but expand to 25 km. What changed?' },
    { label: '$1.8M plan + memo', q: 'Allocate $1.8M to the top 10 NY tracts, run an equity audit, and draft a grant memo.' },
  ];

  return (
    <aside className="lg:col-span-5">
      <div
        className="sticky top-20 bg-white rounded-lg border border-[#BDDDFC] flex flex-col overflow-hidden"
        style={{ maxHeight: 'calc(100vh - 6rem)' }}
      >
        <div className="px-4 py-3 border-b border-[#e4effa] flex items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#384959]">Coordinator Notes & Q&A</h2>
            <p className="text-[11px] text-[#6A89A7]">
              BigQuery ML linear model · R² 0.39 · MAE 1.06 pts · straight-line distances · costs are planning estimates
            </p>
          </div>
          {canSpeak && (
            <button
              type="button"
              onClick={() => {
                if (voiceReplies) window.speechSynthesis.cancel();
                setVoiceReplies(!voiceReplies);
              }}
              className={`shrink-0 px-2 py-1 rounded border text-[11px] cursor-pointer ${
                voiceReplies ? 'bg-[#384959] text-white border-[#384959]' : 'bg-white text-[#384959] border-[#BDDDFC]'
              }`}
            >
              Voice replies {voiceReplies ? 'on' : 'off'}
            </button>
          )}
        </div>

        <div className="px-4 py-2 border-b border-[#e4effa] flex gap-1.5 overflow-x-auto bg-[#fafcfe]">
          {chips.map((c) => (
            <button
              key={c.label}
              type="button"
              onClick={() => onSendQuery(c.q)}
              className="shrink-0 px-2.5 py-1 rounded border border-[#BDDDFC] bg-white hover:bg-[#f2f7fc] text-[11px] text-[#384959] cursor-pointer"
            >
              {c.label}
            </button>
          ))}
        </div>

        <div ref={feedRef} className="flex-1 overflow-y-auto p-4 space-y-3 text-xs bg-[#fafcfe]">
          {messages.map((m, idx) => {
            if (m.role === 'user') {
              return (
                <div key={m.id || idx} className="ml-8 p-2.5 rounded bg-[#384959] text-white fade-in">
                  {m.text}
                </div>
              );
            }
            if (m.role === 'system') {
              return (
                <div key={m.id || idx} className="px-3 py-1.5 rounded bg-[#f2f7fc] text-[#6A89A7] text-[11px] text-center fade-in">
                  {m.text}
                </div>
              );
            }
            return <AnswerCard key={m.id || idx} m={m} onListen={speak} />;
          })}
        </div>

        <form onSubmit={handleSubmit} className="p-3 border-t border-[#e4effa] bg-white flex gap-2">
          {SpeechRecognitionApi && (
            <button
              type="button"
              onClick={toggleMic}
              title={listening ? 'Stop listening' : 'Ask by voice'}
              className={`px-2.5 rounded border cursor-pointer ${
                listening ? 'bg-red-600 border-red-600 text-white animate-pulse' : 'bg-white border-[#BDDDFC] text-[#384959]'
              }`}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="9" y="2" width="6" height="12" rx="3" />
                <path d="M5 10a7 7 0 0 0 14 0M12 17v5" />
              </svg>
            </button>
          )}
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={listening ? 'Listening…' : 'Ask a question about a county or number...'}
            className="flex-1 px-3 py-1.5 rounded border border-[#BDDDFC] bg-white text-xs text-black placeholder-[#6A89A7] focus:outline-none focus:border-[#6A89A7]"
          />
          <button
            type="submit"
            className="px-3.5 py-1.5 rounded bg-[#384959] hover:bg-[#6A89A7] text-white text-xs font-medium cursor-pointer transition"
          >
            Ask
          </button>
        </form>
      </div>
    </aside>
  );
}
