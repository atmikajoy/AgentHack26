import React, { useState } from 'react';
import {
  MODALITIES,
  getAssignedCost,
  getStatusInfo,
  getGapBadge,
  getDriverShare,
} from '../data/nyTracts';
import DriverBars from './DriverBars';

export default function CardsView({
  tracts,
  onUpdateTract,
  onApproveAndReport,
  onAskTract,
}) {
  const [flippedId, setFlippedId] = useState(null);

  return (
    <div className="space-y-3">
      {tracts.map((t) => {
        const mod = MODALITIES[t.tier];
        const st = getStatusInfo(t);
        const gb = getGapBadge(t);
        const cost = getAssignedCost(t);
        const isFlipped = flippedId === t.id;
        const mismatchWarn = t.tier === 'tablet' && !t.virtualOk;

        return (
          <div key={t.id} className="flip-scene fade-in">
            <div
              className={`flip-card ${isFlipped ? 'is-flipped' : ''}`}
              style={{ minHeight: isFlipped ? '415px' : '215px' }}
            >
              {/* FRONT FACE */}
              <article
                onClick={() => setFlippedId(t.id)}
                className={`flip-face ${
                  isFlipped ? 'pointer-events-none' : ''
                } bg-white rounded-lg border ${
                  t.approved ? 'border-[#384959]' : 'border-[#BDDDFC]'
                } p-4 space-y-2.5 cursor-pointer hover:border-[#6A89A7] transition`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`w-2 h-2 rounded-full ${st.dotCls}`} />
                      <h3 className="text-sm font-semibold text-[#384959]">{t.name}</h3>
                      <span className="text-xs text-[#6A89A7]">{t.county} County</span>
                      {t.approved && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#384959] text-white font-medium">
                          Approved
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-xs font-medium text-[#384959]">
                      {mod.label}{' '}
                      <span className="text-[#6A89A7] font-normal">
                        · ${cost.toLocaleString()}
                      </span>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span
                      className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold ${gb.cls}`}
                    >
                      {gb.label}
                    </span>
                    <div className="text-[10px] text-[#6A89A7] mt-0.5">{gb.sub}</div>
                  </div>
                </div>

                {mismatchWarn && (
                  <div className="px-3 py-1.5 rounded bg-[#6A89A7]/10 border border-[#6A89A7]/40 text-[#384959] text-xs">
                    Note: {t.noInternet}% of homes here are offline—tablets alone may leave residents unserved.
                  </div>
                )}

                <p className="text-xs text-[#384959]/85 leading-relaxed">{t.plainWhy}</p>

                <div className="pt-2 border-t border-[#eef4fb] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6A89A7]">
                  <span>
                    Top factor:{' '}
                    <strong className="text-[#384959]">{t.drivers[0].label}</strong> (
                    {getDriverShare(t, t.drivers[0]).tag})
                  </span>
                  <div className="flex items-center gap-2.5 ml-auto" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => onApproveAndReport(t)}
                      className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer transition ${
                        t.approved
                          ? 'bg-[#BDDDFC]/60 text-[#384959]'
                          : 'bg-[#384959] text-white hover:bg-[#6A89A7]'
                      }`}
                    >
                      {t.approved ? '✓ Approved · Report' : 'Approve'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setFlippedId(t.id)}
                      className="font-medium text-[#384959] hover:underline cursor-pointer"
                    >
                      Inspect & edit →
                    </button>
                  </div>
                </div>
              </article>

              {/* BACK FACE */}
              <article
                onClick={(e) => {
                  if (e.target.closest('input, select, button, label, a')) return;
                  setFlippedId(null);
                }}
                className={`flip-face flip-face-back absolute inset-0 bg-white rounded-lg border border-[#384959] p-4 flex flex-col justify-between overflow-y-auto shadow-md cursor-pointer ${
                  isFlipped ? '' : 'pointer-events-none'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#e4effa]">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider font-semibold text-[#6A89A7]">
                        Detailed Plan · {t.county} County
                      </span>
                      <h3 className="text-sm font-semibold text-[#384959]">{t.name}</h3>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setFlippedId(null);
                      }}
                      className="px-2.5 py-1 rounded border border-[#BDDDFC] text-[11px] text-[#384959] hover:bg-[#f2f7fc] cursor-pointer"
                    >
                      ← Flip back
                    </button>
                  </div>

                  <div className="p-3 rounded bg-[#f6fafe] border border-[#e4effa]">
                    <DriverBars tract={t} />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                    <div>
                      <label className="block text-[10px] font-medium text-[#6A89A7] mb-1">
                        Support Plan
                      </label>
                      <select
                        value={t.tier}
                        onChange={(e) =>
                          onUpdateTract(t.id, { tier: e.target.value, customCost: undefined })
                        }
                        className="w-full px-2 py-1.5 rounded border border-[#BDDDFC] bg-white text-black text-xs cursor-pointer"
                      >
                        <option value="van">Mobile Van</option>
                        <option value="kiosk">Library Kiosk</option>
                        <option value="tablet">Tablet Kits</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-medium text-[#6A89A7] mb-1">
                        Money Assigned ($)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="1000"
                        value={cost}
                        onChange={(e) =>
                          onUpdateTract(t.id, {
                            customCost: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-full px-2.5 py-1.5 rounded border border-[#BDDDFC] bg-white text-black font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-medium text-[#6A89A7] mb-1">
                        Anchor / Site
                      </label>
                      <input
                        type="text"
                        value={t.library}
                        onChange={(e) =>
                          onUpdateTract(t.id, { library: e.target.value })
                        }
                        className="w-full px-2.5 py-1.5 rounded border border-[#BDDDFC] bg-white text-black text-xs"
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-3 mt-2 border-t border-[#e4effa] flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onAskTract(t)}
                    className="text-xs text-[#6A89A7] hover:text-[#384959] underline underline-offset-2 cursor-pointer"
                  >
                    Ask about this tract
                  </button>
                  <button
                    type="button"
                    onClick={() => onApproveAndReport(t)}
                    className="px-3.5 py-1.5 rounded bg-[#384959] hover:bg-[#6A89A7] text-white text-xs font-medium cursor-pointer transition"
                  >
                    {t.approved ? 'Update & View Report' : 'Approve & Generate Report'}
                  </button>
                </div>
              </article>
            </div>
          </div>
        );
      })}
    </div>
  );
}
