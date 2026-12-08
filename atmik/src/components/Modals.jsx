import React, { useState } from 'react';
import { MODALITIES, getAssignedCost, getGapBadge } from '../data/nyTracts';
import DriverBars from './DriverBars';

export function AddClosedHospitalModal({ open, onClose, onAddHospital }) {
  const [name, setName] = useState('');
  if (!open) return null;

  function handleSubmit(e) {
    e.preventDefault();
    if (!name.trim()) return;
    onAddHospital(name.trim());
    setName('');
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 bg-[#384959]/40 backdrop-blur-xs flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-lg border border-[#BDDDFC] max-w-sm w-full p-5 space-y-3.5 shadow-xl fade-in text-xs"
      >
        <div className="flex items-center justify-between border-b border-[#e4effa] pb-2.5">
          <h3 className="text-sm font-semibold text-[#384959]">
            Report a Closed Hospital or Clinic
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-[#6A89A7] hover:text-[#384959] cursor-pointer"
          >
            ✕
          </button>
        </div>
        <div className="space-y-2">
          <label className="block text-[11px] font-medium text-[#6A89A7]">
            Hospital or Clinic Name (New York)
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Moses-Ludington Hospital, Ticonderoga"
            className="w-full px-3 py-2 rounded border border-[#BDDDFC] bg-white text-black text-xs"
          />
          <p className="text-[11px] text-[#6A89A7] leading-relaxed">
            Google Maps will locate this facility automatically and pull its surrounding census-tract broadband, vehicle, and chronic-care data.
          </p>
        </div>
        <div className="flex justify-end gap-2 pt-2 border-t border-[#e4effa]">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded border border-[#BDDDFC] bg-white text-[#384959] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-3.5 py-1.5 rounded bg-[#384959] hover:bg-[#6A89A7] text-white font-medium cursor-pointer"
          >
            Locate & Triage
          </button>
        </div>
      </form>
    </div>
  );
}

export function AddGrantModal({ open, onClose, grants, onAddGrant }) {
  const [name, setName] = useState('');
  const [amount, setAmount] = useState(250000);
  if (!open) return null;

  const total = grants.reduce((s, g) => s + g.amount, 0);

  function handleSubmit(e) {
    e.preventDefault();
    if (!name.trim() || amount <= 0) return;
    onAddGrant(name.trim(), Number(amount));
    setName('');
  }

  return (
    <div className="fixed inset-0 z-50 bg-[#384959]/40 backdrop-blur-xs flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-lg border border-[#BDDDFC] max-w-sm w-full p-5 space-y-3.5 shadow-xl fade-in text-xs"
      >
        <div className="flex items-center justify-between border-b border-[#e4effa] pb-2.5">
          <h3 className="text-sm font-semibold text-[#384959]">Add Grant / Funding Pool</h3>
          <button
            type="button"
            onClick={onClose}
            className="text-[#6A89A7] hover:text-[#384959] cursor-pointer"
          >
            ✕
          </button>
        </div>
        <div className="space-y-3">
          <div>
            <label className="block text-[11px] font-medium text-[#6A89A7] mb-1">
              Grant Source Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., HRSA Rural Outreach Supplement"
              className="w-full px-3 py-1.5 rounded border border-[#BDDDFC] bg-white text-black text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#6A89A7] mb-1">
              Amount ($ USD)
            </label>
            <input
              type="number"
              required
              min="10000"
              step="10000"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-3 py-1.5 rounded border border-[#BDDDFC] bg-white text-black text-xs"
            />
          </div>
          <div className="p-2.5 rounded bg-[#f6fafe] border border-[#e4effa] space-y-1 text-[11px] text-[#384959]">
            <div className="font-semibold mb-1">
              Active Funding Sources (${total.toLocaleString()} total):
            </div>
            {grants.map((g, i) => (
              <div key={i} className="flex justify-between">
                <span>{g.name}</span>
                <span className="font-mono">${g.amount.toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2 border-t border-[#e4effa]">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded border border-[#BDDDFC] bg-white text-[#384959] cursor-pointer"
          >
            Close
          </button>
          <button
            type="submit"
            className="px-3.5 py-1.5 rounded bg-[#384959] hover:bg-[#6A89A7] text-white font-medium cursor-pointer"
          >
            Add Funds
          </button>
        </div>
      </form>
    </div>
  );
}

// TODO(real-data-required): Persist approved plan (`POST /api/tracts/:id/approve`)
// and populate library/transit/outreach next steps from `v_lockport_planner_context`
// and `v_nys_public_libraries` rather than static bullet points.
export function ApprovedReportModal({ tract, grants, tracts, onClose }) {
  const [copied, setCopied] = useState(false);
  if (!tract) return null;

  const mod = MODALITIES[tract.tier];
  const cost = getAssignedCost(tract);
  const gb = getGapBadge(tract);
  const totalGrant = grants.reduce((s, g) => s + g.amount, 0);
  const spent = tracts
    .filter((x) => x.approved)
    .reduce((s, x) => s + getAssignedCost(x), 0);
  const rem = totalGrant - spent;

  function handleCopy() {
    const summary = `APPROVED OPERATIONAL REPORT — ${tract.county} County (${tract.name})
Action: ${mod.label}
Checkup Shortfall: ${gb.label} (${gb.sub})
Assigned Funding: $${cost.toLocaleString()} | Remaining Grant Pool: $${rem.toLocaleString()}
Anchor / Site: ${tract.library}
Justification: ${tract.plainWhy}`;
    navigator.clipboard?.writeText(summary);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  }

  return (
    <div className="fixed inset-0 z-50 bg-[#384959]/45 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-xl border border-[#BDDDFC] max-w-xl w-full max-h-[85vh] flex flex-col shadow-2xl fade-in text-xs">
        <div className="px-5 py-4 border-b border-[#e4effa] flex items-center justify-between">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6A89A7]">
              Approved Operational Report
            </div>
            <h3 className="text-base font-semibold text-[#384959] mt-0.5">
              {tract.county} County · {tract.name}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-2 py-1 rounded border border-[#BDDDFC] text-[#384959] hover:bg-[#f2f7fc] cursor-pointer"
          >
            ✕
          </button>
        </div>
        <div className="p-5 overflow-y-auto space-y-4 leading-relaxed text-[#384959]">
          <div className="p-3.5 rounded-lg bg-[#f6fafe] border border-[#BDDDFC] space-y-1">
            <div className="font-semibold text-[#384959]">Approved Action: {mod.label}</div>
            <div className="text-[#6A89A7]">
              Checkup Shortfall:{' '}
              <span className={`px-1.5 py-0.5 rounded border text-[11px] font-medium ${gb.cls}`}>
                {gb.label} ({gb.sub})
              </span>
            </div>
            <div className="text-[#6A89A7]">
              Assigned Funding:{' '}
              <strong className="font-mono text-[#384959]">${cost.toLocaleString()}</strong> ·
              Remaining Grant Pool:{' '}
              <strong className="font-mono text-[#384959]">${rem.toLocaleString()}</strong>
            </div>
            <div className="text-[#6A89A7]">
              Anchor / Site: <strong className="text-[#384959]">{tract.library}</strong>
            </div>
          </div>

          <div>
            <div className="font-semibold mb-1">Plain-English Justification</div>
            <p className="text-[#384959]/90">{tract.plainWhy}</p>
          </div>

          <div className="p-3.5 rounded-lg border border-[#e4effa] bg-white">
            <DriverBars tract={tract} />
          </div>

          <div>
            <div className="font-semibold mb-1">Coordinator Next Steps</div>
            <ul className="list-disc pl-4 space-y-1 text-[#384959]/85">
              <li>
                Confirm site readiness & schedule with <strong>{tract.library}</strong>.
              </li>
              <li>
                Lock <strong>${cost.toLocaleString()}</strong> against active NY FQHC grant ledger.
              </li>
              <li>Include {tract.county} County driver breakdown in HRSA filing.</li>
            </ul>
          </div>
        </div>
        <div className="px-5 py-3 border-t border-[#e4effa] bg-[#fafcfe] flex justify-end gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="px-3.5 py-1.5 rounded bg-[#384959] hover:bg-[#6A89A7] text-white font-medium cursor-pointer transition"
          >
            {copied ? 'Copied!' : 'Copy Report'}
          </button>
        </div>
      </div>
    </div>
  );
}
