import React, { useState, useRef, useEffect } from 'react';

export default function CoordinatorChat({ messages, onSendQuery }) {
  const [input, setInput] = useState('');
  const feedRef = useRef(null);

  useEffect(() => {
    if (feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight;
    }
  }, [messages]);

  function handleSubmit(e) {
    e.preventDefault();
    if (!input.trim()) return;
    onSendQuery(input.trim());
    setInput('');
  }

  const chips = [
    { label: 'Why St. Lawrence gets a van?', q: 'Explain why St. Lawrence gets a mobile van instead of tablets' },
    { label: 'How shortfall is measured', q: 'What do the shortfall numbers mean?' },
    { label: 'Why not Bronx?', q: "Why isn't the Bronx getting a mobile van?" },
    { label: 'Equity check', q: 'Run Equity Audit on my approved plan' },
  ];

  return (
    <aside className="lg:col-span-5">
      <div
        className="sticky top-16 bg-white rounded-lg border border-[#BDDDFC] flex flex-col overflow-hidden"
        style={{ maxHeight: 'calc(100vh - 5.5rem)' }}
      >
        <div className="px-4 py-3 border-b border-[#e4effa]">
          <h2 className="text-sm font-semibold text-[#384959]">Coordinator Notes & Q&A</h2>
          <p className="text-[11px] text-[#6A89A7]">
            Ask about any number, county, or recommendation.
          </p>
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
                <div key={idx} className="ml-8 p-2.5 rounded bg-[#384959] text-white fade-in">
                  {m.text}
                </div>
              );
            }
            if (m.role === 'system') {
              return (
                <div
                  key={idx}
                  className="px-3 py-1.5 rounded bg-[#f2f7fc] text-[#6A89A7] text-[11px] text-center fade-in"
                >
                  {m.text}
                </div>
              );
            }
            return (
              <div
                key={idx}
                className="mr-4 p-3 rounded bg-white border border-[#e4effa] text-[#384959] leading-relaxed fade-in"
              >
                {m.text}
              </div>
            );
          })}
        </div>

        <form onSubmit={handleSubmit} className="p-3 border-t border-[#e4effa] bg-white flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask a question about a county or number..."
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
