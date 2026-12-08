// TODO(real-data-required): Unit costs below are sample estimates.
// Back with your FQHC/HRSA grant unit-cost table or config from your backend.
export const MODALITIES = {
  van: { label: 'Dispatch Weekly Mobile Health Van', short: 'Mobile Van', cost: 220000 },
  kiosk: { label: 'Add Library Telehealth Kiosk', short: 'Library Kiosk', cost: 28000 },
  tablet: { label: 'Distribute Cellular Tablet Kits', short: 'Tablet Kits', cost: 60000 },
};

// TODO(real-data-required): Replace static grant pool with persisted grant records
// from Firestore, Cloud SQL, or BigQuery (`GET /api/grants`).
export const INITIAL_GRANTS = [
  { name: 'NY FQHC Operating Base', amount: 1800000 },
];

// TODO(real-data-required): ALL fields in `INITIAL_TRACTS` below are static demo data.
// Back 100% of these fields with live BigQuery queries against `qwiklabs-gcp-00-ccdff7b2d4b4.a4i_telehealth`:
// - Tract & socio-digital metrics: `v_tract_hrsa_enriched` + `acs_income_and_device_ownership`
// - Chronic burden (`diabetes_pct` * 100): `cdc_tract_health_utilization`
// - Closure shock (`nearest_closure_km`, `closures_within_25km`): `v_tract_spatial_access`
// - Nearest HRSA clinic (`hrsaSiteName`, `hrsaLat`, `hrsaLng`, `safetyKm`): `ny_tract_nearest_hrsa_site`
// - Nearest public library (`library`): `v_nys_public_libraries` (762 NY libraries)
// - SVI / Food access (`disability_pct`, `limited_english_pct`, `usda_food_access_flag`): `ny_svi_2022_raw`, `usda_sram_2025_raw`
// - Shortfall & drivers (`mlScore`, `drivers`): `ML.EXPLAIN_PREDICT` on `ny_model_linear_reg` (or winning BQML model)
// - `virtualOk` / `tier`: Derived deterministically from `unserved_bsl_share`, `no_internet_share`, `no_vehicle_share`, `nearest_safety_net_km`, `nearest_closure_km`, and `diabetes_pct`
// See `atmik/AGENT_IMPLEMENTATION.md` for the complete schema & SQL mapping.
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
    hrsaSiteName: 'Clifton-Fine Community Health Center',
    hrsaLat: 44.198,
    hrsaLng: -75.042,
    hrsaX: 582,
    hrsaY: 145,
    closureKm: 13,
    safetyKm: 36,
    noInternet: 34,
    noVehicle: 18,
    diabetes: 19,
    mlScore: '+6.1 pts',
    pop: 3100,
    virtualOk: false,
    tier: 'van',
    approved: false,
    library: 'Gouverneur Reading Room',
    plainWhy:
      'Hospital closed 13 km away. 34% of households lack broadband, 18% have no vehicle, and 19% of adults report diabetes. Nearest open clinic is 36 km away.',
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
    hrsaSiteName: 'North Country Family Health · Malone',
    hrsaLat: 44.851,
    hrsaLng: -74.289,
    hrsaX: 695,
    hrsaY: 118,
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
      'Regional closure 17 km away; nearest open FQHC is 31 km away. 31% of homes lack broadband, 16% have no vehicle, and 18% of adults report diabetes.',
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
    hrsaSiteName: 'Bassett Health Center · Walton',
    hrsaLat: 42.168,
    hrsaLng: -75.129,
    hrsaX: 642,
    hrsaY: 342,
    closureKm: 21,
    safetyKm: 25,
    noInternet: 29,
    noVehicle: 10,
    diabetes: 16,
    mlScore: '+4.7 pts',
    pop: 3400,
    virtualOk: false,
    tier: 'kiosk',
    approved: false,
    library: 'Ogden Free Library (Walton)',
    plainWhy:
      'Nearest closure is 21 km away and nearest open FQHC is 25 km away. 29% of valley homes lack broadband, 10% have no vehicle, and 16% of adults report diabetes.',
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
    hrsaSiteName: 'The Chautauqua Center · Jamestown',
    hrsaLat: 42.097,
    hrsaLng: -79.238,
    hrsaX: 222,
    hrsaY: 372,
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
      'Nearest closure is 23 km away and nearest open clinic is 22 km away. 24% of households lack broadband, 9% lack a vehicle, and 15% of adults report diabetes.',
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
    hrsaSiteName: 'Community Health Center of Niagara · Lockport',
    hrsaLat: 43.171,
    hrsaLng: -78.69,
    hrsaX: 266,
    hrsaY: 232,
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
      'Nearest closure is 15 km away and nearest open clinic is 14 km away. 12% of households lack broadband, 6% have no vehicle, and 12% of adults report diabetes.',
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
    hrsaSiteName: 'Morrisania Diagnostic & Treatment Center · Bronx',
    hrsaLat: 40.836,
    hrsaLng: -73.909,
    hrsaX: 775,
    hrsaY: 498,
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
      'Urban comparator tract. Active FQHC sits 2 km away with transit access; 8% lack broadband, 54% have no vehicle, and 14% of adults report diabetes.',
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

// TODO(real-data-required): Replace static rule-based Q&A with a live POST call
// to your deployed Python ADK agent (`POST ${VITE_ADK_API_URL}/api/agent/chat`)
// backed by BigQuery MCP, `ML.EXPLAIN_PREDICT`, and `v_lockport_planner_context`.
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
