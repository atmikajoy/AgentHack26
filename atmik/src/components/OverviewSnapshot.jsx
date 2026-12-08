import React from 'react';
import { getAssignedCost } from '../data/nyTracts';

export default function OverviewSnapshot({ tracts, grants }) {
  const totalGrant = grants.reduce((s, g) => s + g.amount, 0);
  const spent = tracts
    .filter((t) => t.approved)
    .reduce((s, t) => s + getAssignedCost(t), 0);
  const remaining = totalGrant - spent;

  const total = Math.max(1, tracts.length);
  const appCount = tracts.filter((t) => t.approved).length;
  const failsPending = tracts.filter((t) => !t.approved && !t.virtualOk).length;
  const feasPending = tracts.filter((t) => !t.approved && t.virtualOk).length;

  return (
    <section className="lg:col-span-12 bg-white rounded-lg border border-[#BDDDFC] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#6A89A7]">
            New York Overview Snapshot
          </h2>
          <p className="text-xs text-[#384959] mt-0.5">
            {tracts.length} monitored NY hospital catchments · {failsPending} pending offline areas need physical outreach.
          </p>
        </div>
        <span className="text-xs font-mono font-semibold text-[#384959]">
          Committed: ${spent.toLocaleString()} of ${totalGrant.toLocaleString()}
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-2.5 rounded bg-[#f6fafe] border border-[#e4effa]">
          <div className="text-[11px] text-[#6A89A7]">Virtual Fails</div>
          <div className="text-lg font-bold font-mono text-[#384959]">{failsPending}</div>
        </div>
        <div className="p-2.5 rounded bg-[#f6fafe] border border-[#e4effa]">
          <div className="text-[11px] text-[#6A89A7]">Virtual Feasible</div>
          <div className="text-lg font-bold font-mono text-[#384959]">{feasPending}</div>
        </div>
        <div className="p-2.5 rounded bg-[#f6fafe] border border-[#e4effa]">
          <div className="text-[11px] text-[#6A89A7]">Approved Actions</div>
          <div className="text-lg font-bold font-mono text-[#384959]">{appCount}</div>
        </div>
        <div className="p-2.5 rounded bg-[#f6fafe] border border-[#e4effa]">
          <div className="text-[11px] text-[#6A89A7]">Remaining Grant Pool</div>
          <div className="text-lg font-bold font-mono text-[#384959]">
            ${remaining.toLocaleString()}
          </div>
        </div>
      </div>

      <div className="space-y-1">
        <div className="w-full h-2 rounded-full bg-[#eaf3fc] overflow-hidden flex">
          <div
            className="bg-[#384959] h-full transition-all duration-300"
            style={{ width: `${Math.round((appCount / total) * 100)}%` }}
          />
          <div
            className="bg-[#6A89A7] h-full transition-all duration-300"
            style={{ width: `${Math.round((failsPending / total) * 100)}%` }}
          />
          <div
            className="bg-[#88BDF2] h-full transition-all duration-300"
            style={{ width: `${Math.round((feasPending / total) * 100)}%` }}
          />
        </div>
        <div className="flex flex-wrap gap-4 text-[11px] text-[#6A89A7]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#384959]" /> Approved
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#6A89A7]" /> Pending · Virtual Fails
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#88BDF2]" /> Pending · Virtual Feasible
          </span>
        </div>
      </div>
    </section>
  );
}
