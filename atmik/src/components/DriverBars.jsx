import React from 'react';
import { getDriverShare } from '../data/nyTracts';

export default function DriverBars({ tract }) {
  return (
    <div className="space-y-2">
      <div className="text-[11px] font-semibold text-[#384959]">
        What's Driving the Checkup Gap
      </div>
      {tract.drivers.map((d, idx) => {
        const info = getDriverShare(tract, d);
        return (
          <div key={idx} className="space-y-0.5">
            <div className="flex justify-between text-[11px] gap-2">
              <span className="text-[#384959] font-medium">{d.label}</span>
              <span className="text-[#6A89A7] shrink-0">{info.tag}</span>
            </div>
            <div className="w-full h-2 rounded-full bg-[#eaf3fc] overflow-hidden">
              <div
                className={`${info.bar} h-full rounded-full transition-all duration-300`}
                style={{ width: `${info.pct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
