import React, { useState } from 'react';
import {
  MODALITIES,
  getAssignedCost,
  getStatusInfo,
  getGapBadge,
} from '../data/nyTracts';
import DriverBars from './DriverBars';

export default function RowsView({
  tracts,
  onUpdateTract,
  onApproveAndReport,
  onAskTract,
}) {
  const [expandedId, setExpandedId] = useState(null);

  return (
    <div className="bg-white rounded-lg border border-[#BDDDFC] divide-y divide-[#e4effa] overflow-hidden">
      <div className="hidden sm:grid sm:grid-cols-12 gap-3 px-4 py-2 bg-[#f8fbfe] text-[11px] font-semibold text-[#6A89A7] uppercase tracking-wider">
        <div className="col-span-4">Area & Status</div>
        <div className="col-span-3">Recommended Action</div>
        <div className="col-span-3 text-right">Checkup Shortfall</div>
        <div className="col-span-2 text-right">Decision</div>
      </div>

      {tracts.map((t) => {
        const mod = MODALITIES[t.tier];
        const st = getStatusInfo(t);
        const gb = getGapBadge(t);
        const cost = getAssignedCost(t);
        const isOpen = expandedId === t.id;

        return (
          <div key={t.id} className="fade-in">
            <div
              onClick={() => setExpandedId(isOpen ? null : t.id)}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-3 px-4 py-3 items-center hover:bg-[#f8fbfe] cursor-pointer transition"
            >
              <div className="sm:col-span-4 flex items-center gap-2.5 min-w-0">
                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${st.dotCls}`} title={st.label} />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#384959] truncate">
                    {t.county} · {t.name}
                  </div>
                  <div className="text-[11px] text-[#6A89A7]">
                    {st.label} · {t.drivers[0].label}
                  </div>
                </div>
              </div>

              <div className="sm:col-span-3 text-xs text-[#384959]">
                <span className="font-medium">{mod.short}</span>{' '}
                <span className="text-[#6A89A7]">· ${cost.toLocaleString()}</span>
              </div>

              <div className="sm:col-span-3 sm:text-right">
                <span
                  className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold ${gb.cls}`}
                >
                  {gb.label}
                </span>
              </div>

              <div
                className="sm:col-span-2 flex sm:justify-end gap-2"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => onApproveAndReport(t)}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer transition ${
                    t.approved
                      ? 'bg-[#BDDDFC]/60 text-[#384959]'
                      : 'bg-[#384959] text-white hover:bg-[#6A89A7]'
                  }`}
                >
                  {t.approved ? 'Report' : 'Approve'}
                </button>
              </div>
            </div>

            {isOpen && (
              <div className="px-4 pb-4 pt-3 bg-[#fafcfe] border-t border-[#eef4fb] text-xs space-y-3 fade-in">
                <p className="text-[#384959]/90 leading-relaxed">{t.plainWhy}</p>
                <div className="p-3 rounded bg-white border border-[#e4effa]">
                  <DriverBars tract={t} />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] font-medium text-[#6A89A7] mb-1">
                      Support Plan
                    </label>
                    <select
                      value={t.tier}
                      onChange={(e) =>
                        onUpdateTract(t.id, { tier: e.target.value, customCost: undefined })
                      }
                      className="w-full px-2 py-1 rounded border border-[#BDDDFC] bg-white text-black text-[11px] cursor-pointer"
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
                      className="w-full px-2 py-1 rounded border border-[#BDDDFC] bg-white text-black font-mono text-[11px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-[#6A89A7] mb-1">
                      Anchor / Site
                    </label>
                    <input
                      type="text"
                      value={t.library}
                      onChange={(e) => onUpdateTract(t.id, { library: e.target.value })}
                      className="w-full px-2 py-1 rounded border border-[#BDDDFC] bg-white text-black text-[11px]"
                    />
                  </div>
                </div>
                <div className="flex justify-between items-center pt-1">
                  <button
                    type="button"
                    onClick={() => onAskTract(t)}
                    className="text-[11px] text-[#6A89A7] hover:text-[#384959] underline underline-offset-2 cursor-pointer"
                  >
                    Ask about this tract
                  </button>
                  <button
                    type="button"
                    onClick={() => onApproveAndReport(t)}
                    className="px-3 py-1.5 rounded bg-[#384959] hover:bg-[#6A89A7] text-white text-[11px] font-medium cursor-pointer"
                  >
                    Approve & Generate Report
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
