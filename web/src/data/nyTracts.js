// TODO(agent-integration): Replace static MODALITIES/INITIAL_GRANTS/INITIAL_TRACTS
// with live data fetched from your ADK backend / BigQuery (`<project>.a4i_telehealth`).
// See `atmik/AGENT_INTEGRATION_GUIDE.md` for exact table and column mappings.
export const MODALITIES = {
  van: { label: 'Dispatch Weekly Mobile Health Van', short: 'Mobile Van', cost: 180000 },
  wireline: { label: 'Fund Wireline Broadband Subsidy', short: 'Wireline Subsidy', cost: 120000 },
  tablet: { label: 'Distribute Cellular Tablet Kits', short: 'Tablet Kits', cost: 35000 },
  kiosk: { label: 'Add Library Telehealth Kiosk', short: 'Library Kiosk', cost: 25000 },
};

export const INITIAL_GRANTS = [
  { name: 'NY FQHC Operating Base', amount: 1800000 },
];

// TODO(agent-integration): Static NY sample tracts for UI prototyping.
// Replace with BigQuery query joining:
// - `cdc_tract_health_utilization` (`diabetes_pct`, `checkup_gap_pct_pts`)
// - `acs_income_and_device_ownership` (`no_vehicle_share`, `no_internet_share`, `tract_geom`)
// - `fcc_broadband_coverage_by_tract` (`unserved_bsl_share`)
// - `active_health_facilities_registry` (`ST_DISTANCE` to `is_statutory_safety_net_clinic = TRUE`)
// - `historical_facility_closures_10yr` (`ST_DISTANCE` to `closure_geom`)
// - `ML.EXPLAIN_PREDICT` (`predicted_checkup_gap_pct_pts`, `top_feature_attributions`)
export const INITIAL_TRACTS = [
  {
    id: '36089-4912',
    hospitalName: 'Gouverneur Memorial (Closed) · St. Lawrence',
    name: 'Adirondack Foothills South',
    county: 'St. Lawrence',
    lat: 44.3365,
    lng: -75.4633,
    mapX: 540,
    mapY: 120,
    closureKm: 13,
    safetyKm: 36,
    noInternet: 34,
    noVehicle: 18,
    diabetes: 19,
    mlScore: '+6.1 pts',
    pop: 3100,
    virtualOk: false,
    tier: 'van',
    approved: true,
    library: 'Gouverneur Reading Room',
    plainWhy:
      'After the local hospital closed 13 km away, virtual care fails because 34% of homes lack broadband and 18% have no car to reach a clinic 36 km away. High diabetes (19%) requires hands-on A1c and foot exams.',
    drivers: [
      { pts: '+2.3', label: 'No car access (18%)' },
      { pts: '+2.0', label: 'Offline homes (34%)' },
      { pts: '+1.8', label: 'Closure 13 km away' },
    ],
  },
  {
    id: '36033-9507',
    hospitalName: 'Alice Hyde Rural Annex · Franklin',
    name: 'Malone Rural Corridor',
    county: 'Franklin',
    lat: 44.8484,
    lng: -74.2949,
    mapX: 660,
    mapY: 95,
    closureKm: 17,
    safetyKm: 31,
    noInternet: 31,
    noVehicle: 16,
    diabetes: 18,
    mlScore: '+5.5 pts',
    pop: 2950,
    virtualOk: false,
    tier: 'van',
    approved: false,
    library: 'Wead Library (Malone)',
    plainWhy:
      'Residents face a 31 km trip to the nearest open FQHC after a regional closure, and 18% adult diabetes prevalence creates urgent risk for missed chronic care.',
    drivers: [
      { pts: '+2.1', label: 'Nearest clinic 31 km' },
      { pts: '+1.8', label: 'Offline homes (31%)' },
      { pts: '+1.6', label: 'No car access (16%)' },
    ],
  },
  {
    id: '36025-9704',
    hospitalName: 'Delaware Valley Clinic (Closed) · Delaware',
    name: 'Western Catskills Hollow',
    county: 'Delaware',
    lat: 42.1695,
    lng: -75.1288,
    mapX: 605,
    mapY: 325,
    closureKm: 21,
    safetyKm: 25,
    noInternet: 29,
    noVehicle: 10,
    diabetes: 16,
    mlScore: '+4.7 pts',
    pop: 3400,
    virtualOk: false,
    tier: 'kiosk',
    approved: true,
    library: 'Ogden Free Library (Walton)',
    plainWhy:
      'Home internet is missing in 29% of valley homes, so home video visits fail—but 90% of households have a car and can drive to a private library kiosk with a connected blood-pressure cuff.',
    drivers: [
      { pts: '+2.0', label: 'Broadband gap (29%)' },
      { pts: '+1.5', label: 'Closure 21 km away' },
      { pts: '+1.2', label: 'Car mobility (90%)' },
    ],
  },
  {
    id: '36013-0365',
    hospitalName: 'Lakeshore Rural Health (Closed) · Chautauqua',
    name: 'Southern Tier Rural',
    county: 'Chautauqua',
    lat: 42.097,
    lng: -79.2353,
    mapX: 185,
    mapY: 355,
    closureKm: 23,
    safetyKm: 22,
    noInternet: 24,
    noVehicle: 9,
    diabetes: 15,
    mlScore: '+4.1 pts',
    pop: 3850,
    virtualOk: false,
    tier: 'kiosk',
    approved: false,
    library: 'Prendergast Library (Jamestown)',
    plainWhy:
      'Fixed wireline broadband lags behind, but local road access is strong—making a staffed library kiosk 7x less costly than routing a mobile van here.',
    drivers: [
      { pts: '+1.8', label: 'Broadband gap (24%)' },
      { pts: '+1.3', label: 'Nearest clinic 22 km' },
      { pts: '+1.0', label: 'Diabetes burden (15%)' },
    ],
  },
  {
    id: '36063-0241',
    hospitalName: 'Eastern Niagara Care Center · Niagara',
    name: 'Eastern Niagara Plains',
    county: 'Niagara',
    lat: 43.1706,
    lng: -78.6903,
    mapX: 230,
    mapY: 215,
    closureKm: 15,
    safetyKm: 14,
    noInternet: 12,
    noVehicle: 6,
    diabetes: 12,
    mlScore: '+3.3 pts',
    pop: 4600,
    virtualOk: true,
    tier: 'tablet',
    approved: false,
    library: 'Lockport Public Library',
    plainWhy:
      'LTE and cable infrastructure exist here—the main barrier is households lacking a device. Virtual care can safely absorb post-closure checkups.',
    drivers: [
      { pts: '+1.5', label: 'Missing home device' },
      { pts: '+1.1', label: 'Closure 15 km away' },
      { pts: '+0.7', label: 'Strong LTE coverage' },
    ],
  },
  {
    id: '36005-0210',
    hospitalName: 'Bronx FQHC Network (Active) · Bronx',
    name: 'Bronx Urban Comparator',
    county: 'Bronx',
    lat: 40.8448,
    lng: -73.8648,
    mapX: 745,
    mapY: 485,
    closureKm: 48,
    safetyKm: 2,
    noInternet: 8,
    noVehicle: 54,
    diabetes: 14,
    mlScore: '+2.1 pts',
    pop: 6200,
    virtualOk: true,
    tier: 'tablet',
    approved: false,
    library: 'Bronx Library Center',
    plainWhy:
      'Even though 54% lack cars, an open FQHC sits 2 km away with full subway/bus access—keeping rural mobile van funding focused upstate.',
    drivers: [
      { pts: '-1.9', label: 'Open FQHC 2 km away' },
      { pts: '+1.4', label: 'Device gap' },
      { pts: '+0.6', label: 'High transit access' },
    ],
  },
];

export function getAssignedCost(t) {
  return typeof t.customCost === 'number' ? t.customCost : MODALITIES[t.tier].cost;
}

export function getStatusInfo(t) {
  if (t.approved) {
    return {
      key: 'approved',
      label: 'Approved',
      color: '#384959',
      pinText: '#FFFFFF',
      dotCls: 'bg-[#384959]',
      tagCls: 'bg-[#384959] text-white',
    };
  }
  if (!t.virtualOk) {
    return {
      key: 'fails',
      label: 'Virtual Fails',
      color: '#6A89A7',
      pinText: '#FFFFFF',
      dotCls: 'bg-[#6A89A7]',
      tagCls: 'bg-[#6A89A7]/15 text-[#384959] border border-[#6A89A7]/50',
    };
  }
  return {
    key: 'feasible',
    label: 'Virtual Feasible',
    color: '#88BDF2',
    pinText: '#384959',
    dotCls: 'bg-[#88BDF2]',
    tagCls: 'bg-[#BDDDFC]/60 text-[#384959] border border-[#88BDF2]',
  };
}

export function getGapBadge(t) {
  const gap = parseFloat(t.mlScore);
  const pop = t.pop || 3200;
  const missed = Math.round(pop * 0.78 * (gap / 100));
  let cls = 'bg-[#f2f7fc] text-[#6A89A7] border-[#BDDDFC]';
  if (gap >= 5.0) cls = 'bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]';
  else if (gap >= 3.5) cls = 'bg-[#fffbeb] text-[#b45309] border-[#fde68a]';
  return {
    gap,
    missed,
    label: `${gap.toFixed(1)}% below NY avg`,
    sub: `~${missed} missed checkups/yr`,
    cls,
  };
}

export function getDriverShare(t, d) {
  const val = parseFloat(d.pts);
  if (val < 0) return { pct: 35, tag: 'Protective factor', bar: 'bg-[#88BDF2]' };
  const posTotal = Math.max(
    0.1,
    t.drivers.reduce((s, x) => s + Math.max(0, parseFloat(x.pts)), 0)
  );
  const share = Math.round((val / posTotal) * 100);
  const isPrimary = share >= 36;
  return {
    pct: share,
    tag: isPrimary ? `Primary driver · ${share}% of gap` : `${share}% of gap`,
    bar: isPrimary ? 'bg-[#dc2626]' : 'bg-[#6A89A7]',
  };
}

// TODO(agent-integration): Replace local rule-based Q&A with a live POST call
// to your deployed ADK agent endpoint (Cloud Run / Agent Runtime) backed by
// BigQuery MCP + ML.EXPLAIN_PREDICT.
export function generateContextualAnswer(q, t) {
  const ql = q.toLowerCase();
  const gb = getGapBadge(t);
  const top = getDriverShare(t, t.drivers[0]);
  if (
    ql.includes('why') ||
    ql.includes('virtual') ||
    ql.includes('tablet') ||
    ql.includes('van') ||
    ql.includes('kiosk')
  ) {
    return `${t.county}: ${t.plainWhy} Primary barrier: ${t.drivers[0].label} (${top.tag}).`;
  }
  if (
    ql.includes('number') ||
    ql.includes('pts') ||
    ql.includes('evidence') ||
    ql.includes('driver')
  ) {
    return `${t.county} is ${gb.label} (${gb.sub}). ${t.drivers[0].label} is the ${top.tag}.`;
  }
  if (
    ql.includes('cost') ||
    ql.includes('budget') ||
    ql.includes('money') ||
    ql.includes('grant')
  ) {
    return `The proposed ${MODALITIES[t.tier].short} is budgeted at $${getAssignedCost(
      t
    ).toLocaleString()}. A library kiosk at ${t.library} costs $28,000 when residents have cars.`;
  }
  return `For ${t.hospitalName}: ${t.noInternet}% of homes lack broadband, ${t.noVehicle}% have no car, and ${t.diabetes}% of adults have diabetes—with the nearest open FQHC ${t.safetyKm} km away.`;
}
