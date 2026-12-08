import React, { useEffect, useRef, useState } from 'react';
import {
  MODALITIES,
  getStatusInfo,
  getGapBadge,
  getDriverShare,
  generateContextualAnswer,
} from '../data/nyTracts';

export default function MapView({
  tracts,
  grants,
  onUpdateTract,
  onApproveAndReport,
  onOpenAddHospital,
  onOpenAddGrant,
}) {
  const [selectedId, setSelectedId] = useState(null);
  const [mapChats, setMapChats] = useState({});
  const [chatInput, setChatInput] = useState('');
  const [googleMapReady, setGoogleMapReady] = useState(false);

  const gmapContainerRef = useRef(null);
  const gmapInstanceRef = useRef(null);
  const gmapMarkersRef = useRef([]);
  const gmapHrsaMarkersRef = useRef([]);
  const chatFeedRef = useRef(null);

  // TODO(agent-integration): Live Google Maps JS API activates automatically when
  // `VITE_GOOGLE_MAPS_API_KEY` is set in `atmik/.env`.
  // Also consider wiring Google Maps Routes API on the backend for real drive-time
  // minutes instead of straight-line `ST_DISTANCE`.
  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  const selectedTract = tracts.find((t) => t.id === selectedId) || null;

  const totalGrant = grants.reduce((s, g) => s + g.amount, 0);
  const spent = tracts
    .filter((t) => t.approved)
    .reduce((s, t) => s + (typeof t.customCost === 'number' ? t.customCost : MODALITIES[t.tier].cost), 0);
  const remaining = totalGrant - spent;

  // Optional live Google Maps JS API integration when VITE_GOOGLE_MAPS_API_KEY is set
  useEffect(() => {
    if (!mapsApiKey || !gmapContainerRef.current) return;

    function initMap() {
      if (!window.google?.maps || gmapInstanceRef.current) return;
      gmapInstanceRef.current = new window.google.maps.Map(gmapContainerRef.current, {
        center: { lat: 42.9, lng: -75.6 },
        zoom: 7,
        disableDefaultUI: true,
        zoomControl: true,
      });
      setGoogleMapReady(true);
    }

    if (window.google?.maps) {
      initMap();
      return;
    }

    const scriptId = 'google-maps-sdk';
    if (!document.getElementById(scriptId)) {
      const script = document.createElement('script');
      script.id = scriptId;
      script.src = `https://maps.googleapis.com/maps/api/js?key=${mapsApiKey}`;
      script.async = true;
      script.onload = initMap;
      document.head.appendChild(script);
    }
  }, [mapsApiKey]);

  useEffect(() => {
    if (!googleMapReady || !gmapInstanceRef.current || !window.google?.maps) return;
    gmapMarkersRef.current.forEach((m) => m.setMap(null));
    gmapHrsaMarkersRef.current.forEach((m) => m.setMap(null));

    gmapMarkersRef.current = tracts.map((t) => {
      const st = getStatusInfo(t);
      const marker = new window.google.maps.Marker({
        position: { lat: t.lat, lng: t.lng },
        map: gmapInstanceRef.current,
        title: t.hospitalName,
        icon: {
          path: window.google.maps.SymbolPath.CIRCLE,
          scale: selectedId === t.id ? 13 : 10,
          fillColor: st.color,
          fillOpacity: 1,
          strokeColor: '#FFFFFF',
          strokeWeight: 2.5,
        },
      });
      marker.addListener('click', () => setSelectedId(t.id));
      return marker;
    });

    gmapHrsaMarkersRef.current = tracts
      .filter((t) => t.hrsaLat && t.hrsaLng)
      .map((t) => {
        const marker = new window.google.maps.Marker({
          position: { lat: t.hrsaLat, lng: t.hrsaLng },
          map: gmapInstanceRef.current,
          title: `HRSA Nearby Clinic: ${t.hrsaSiteName || 'FQHC Site'}`,
          icon: {
            path: window.google.maps.SymbolPath.CIRCLE,
            scale: 6.5,
            fillColor: '#0d9488',
            fillOpacity: 1,
            strokeColor: '#FFFFFF',
            strokeWeight: 2,
          },
        });
        marker.addListener('click', () => setSelectedId(t.id));
        return marker;
      });
  }, [googleMapReady, tracts, selectedId]);

  useEffect(() => {
    if (chatFeedRef.current) {
      chatFeedRef.current.scrollTop = chatFeedRef.current.scrollHeight;
    }
  }, [mapChats, selectedId]);

  // TODO(agent-integration): Replace local `generateContextualAnswer` with a live
  // ADK agent call scoped to `selectedTract.id`.
  function sendHospitalChat(q) {
    if (!selectedTract || !q.trim()) return;
    const reply = generateContextualAnswer(q, selectedTract);
    setMapChats((prev) => {
      const existing = prev[selectedTract.id] || [];
      return {
        ...prev,
        [selectedTract.id]: [
          ...existing,
          { role: 'user', text: q },
          { role: 'assistant', text: reply },
        ],
      };
    });
  }

  const activeMessages = selectedTract
    ? mapChats[selectedTract.id] || [
        {
          role: 'assistant',
          text: `Ask about ${selectedTract.county} County's access barriers, proposed support, costs, or evidence to check.`,
        },
      ]
    : [];

  return (
    <div className="relative w-full h-screen overflow-hidden bg-[#eaf3fc]">
      {/* Live Google Maps if VITE_GOOGLE_MAPS_API_KEY is configured, otherwise Stormy Morning NY Map */}
      {mapsApiKey ? (
        <div ref={gmapContainerRef} className="w-full h-full" />
      ) : (
        <svg
          viewBox="0 0 960 560"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full block select-none"
        >
          <defs>
            <pattern id="map-grid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path
                d="M 40 0 L 0 0 0 40"
                fill="none"
                stroke="#88BDF2"
                strokeWidth="0.5"
                strokeOpacity="0.3"
              />
            </pattern>
          </defs>
          <rect width="960" height="560" fill="#eaf3fc" />
          <rect width="960" height="560" fill="url(#map-grid)" />

          <path
            d="M 140 365 L 120 290 L 195 190 L 330 185 L 430 130 L 525 55 L 710 48 L 740 160 L 725 305 L 700 400 L 785 505 L 730 525 L 655 450 L 580 395 L 330 390 L 170 395 Z"
            fill="#ffffff"
            stroke="#88BDF2"
            strokeWidth="2"
            strokeLinejoin="round"
          />

          <path
            d="M 185 355 Q 350 280 540 120 T 660 95"
            fill="none"
            stroke="#BDDDFC"
            strokeWidth="2"
            strokeDasharray="5 4"
          />
          <path
            d="M 605 325 Q 675 405 745 485"
            fill="none"
            stroke="#BDDDFC"
            strokeWidth="2"
            strokeDasharray="5 4"
          />

          <text x="580" y="175" fill="#6A89A7" fontSize="12" fontWeight="600" opacity="0.45" letterSpacing="1.5">
            NORTH COUNTRY
          </text>
          <text x="530" y="365" fill="#6A89A7" fontSize="12" fontWeight="600" opacity="0.45" letterSpacing="1.5">
            CATSKILLS
          </text>
          <text x="235" y="295" fill="#6A89A7" fontSize="12" fontWeight="600" opacity="0.45" letterSpacing="1.5">
            WESTERN NY
          </text>
          <text x="775" y="455" fill="#6A89A7" fontSize="11" fontWeight="600" opacity="0.45" letterSpacing="1.5">
            NYC
          </text>

          {tracts.map((t) => {
            const st = getStatusInfo(t);
            const isSelected = t.id === selectedId;
            return (
              <g key={t.id}>
                {/* HRSA Nearby Clinic Connector & Distinct Dot */}
                {t.hrsaX && t.hrsaY && (
                  <g
                    onClick={() => setSelectedId(t.id)}
                    className="pin-hover cursor-pointer"
                  >
                    <line
                      x1={t.mapX}
                      y1={t.mapY}
                      x2={t.hrsaX}
                      y2={t.hrsaY}
                      stroke="#0d9488"
                      strokeWidth="1.2"
                      strokeDasharray="3 3"
                      opacity="0.7"
                    />
                    <circle
                      cx={t.hrsaX}
                      cy={t.hrsaY}
                      r="6"
                      fill="#0d9488"
                      stroke="#ffffff"
                      strokeWidth="2"
                    >
                      <title>{`HRSA Clinic: ${t.hrsaSiteName}`}</title>
                    </circle>
                  </g>
                )}

                {/* Hospital / Catchment Pin */}
                <g
                  onClick={() => setSelectedId(t.id)}
                  className="pin-hover cursor-pointer"
                  transform={`translate(${t.mapX}, ${t.mapY})`}
                >
                  <circle
                    r={isSelected ? 36 : 26}
                    fill={st.color}
                    fillOpacity={isSelected ? 0.28 : 0.16}
                    stroke={st.color}
                    strokeWidth={isSelected ? 2 : 1.2}
                    strokeDasharray={t.approved ? 'none' : '4 3'}
                  />
                  <circle r="12" fill={st.color} stroke="#ffffff" strokeWidth="2.5" />
                  <text y="4" textAnchor="middle" fill={st.pinText} fontSize="10.5" fontWeight="bold">
                    H
                  </text>
                  <rect
                    x="-50"
                    y="17"
                    width="100"
                    height="19"
                    rx="4"
                    fill="#ffffff"
                    fillOpacity="0.96"
                    stroke={isSelected ? st.color : '#BDDDFC'}
                    strokeWidth={isSelected ? 1.5 : 1}
                  />
                  <text y="30" textAnchor="middle" fill="#384959" fontSize="10.5" fontWeight="600">
                    {t.county}
                  </text>
                </g>
              </g>
            );
          })}
        </svg>
      )}

      {/* Floating Legend & Quick Actions */}
      <div className="absolute top-14 left-5 z-10 flex flex-wrap items-center gap-2.5 bg-white/95 backdrop-blur px-3.5 py-2 rounded-md border border-[#BDDDFC] shadow-sm text-[11px] font-medium">
        <span className="text-[#6A89A7]">Hospitals:</span>
        <span className="inline-flex items-center gap-1.5 text-[#384959]">
          <span className="w-2.5 h-2.5 rounded-full bg-[#6A89A7]" /> Virtual Fails
        </span>
        <span className="inline-flex items-center gap-1.5 text-[#384959]">
          <span className="w-2.5 h-2.5 rounded-full bg-[#88BDF2]" /> Virtual Feasible
        </span>
        <span className="inline-flex items-center gap-1.5 text-[#384959]">
          <span className="w-2.5 h-2.5 rounded-full bg-[#384959]" /> Approved
        </span>
        <span className="inline-flex items-center gap-1.5 text-[#384959]">
          <span className="w-2.5 h-2.5 rounded-full bg-[#0d9488]" /> HRSA Clinic
        </span>
        <span className="text-[#BDDDFC]">|</span>
        <span className="text-[#384959]">
          Grant Pool: ${(totalGrant / 1000).toLocaleString()}K · Left: ${(remaining / 1000).toLocaleString()}K
        </span>
        <button
          type="button"
          onClick={onOpenAddHospital}
          className="px-2 py-0.5 rounded border border-[#BDDDFC] bg-white hover:bg-[#BDDDFC]/35 text-[#384959] cursor-pointer"
        >
          + Closed Hospital
        </button>
        <button
          type="button"
          onClick={onOpenAddGrant}
          className="px-2 py-0.5 rounded border border-[#BDDDFC] bg-white hover:bg-[#BDDDFC]/35 text-[#384959] cursor-pointer"
        >
          + Add Grant
        </button>
      </div>

      {/* Floating 2-Column Hospital Workspace Overlay */}
      {selectedTract && (() => {
        const st = getStatusInfo(selectedTract);
        const gb = getGapBadge(selectedTract);
        const options = [
          {
            key: 'van',
            title: 'Weekly mobile clinic',
            desc: 'Bring in-person services & A1c/foot exams closer to residents.',
            cost: '$220,000',
          },
          {
            key: 'kiosk',
            title: 'Library telehealth station',
            desc: `Connected, private booth at ${selectedTract.library}.`,
            cost: '$28,000',
          },
          {
            key: 'tablet',
            title: 'Cellular tablet kits',
            desc: 'Devices and LTE connectivity for home video visits.',
            cost: '$60,000',
          },
        ];

        return (
          <aside className="absolute top-14 right-5 bottom-5 left-5 sm:left-auto z-20 sm:w-[760px] max-w-[calc(100vw-2.5rem)] bg-white rounded-xl border border-[#BDDDFC] shadow-2xl flex flex-col overflow-hidden fade-in">
            {/* Top Bar */}
            <div className="px-6 py-4 border-b border-[#e4effa] flex items-center justify-between gap-4 bg-white">
              <div className="min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#6A89A7]">
                    Hospital Workspace
                  </span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-medium ${st.tagCls}`}>
                    {st.label}
                  </span>
                  <span className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${gb.cls}`}>
                    {gb.label}
                  </span>
                </div>
                <h3 className="text-base font-semibold text-[#384959] truncate mt-0.5">
                  {selectedTract.hospitalName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="p-1.5 rounded-md text-[#6A89A7] hover:text-[#384959] hover:bg-[#f2f7fc] text-sm cursor-pointer transition"
              >
                ✕
              </button>
            </div>

            {/* 2-Column Body */}
            <div className="flex-1 grid grid-cols-1 md:grid-cols-12 min-h-0 overflow-hidden">
              {/* Left Proposal */}
              <div className="md:col-span-7 p-6 overflow-y-auto space-y-6 bg-white">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6A89A7]">
                    Review Proposal
                  </div>
                  <h4 className="text-lg font-semibold text-[#384959] mt-0.5">
                    {selectedTract.county} County
                  </h4>
                </div>

                <div className="space-y-3">
                  <div className="text-xs font-semibold text-[#384959]">
                    1. Understand the access barriers
                  </div>
                  <div className="grid grid-cols-2 gap-y-4 gap-x-6 pt-1">
                    <div>
                      <div className="text-xl font-semibold text-[#384959] font-mono">
                        {selectedTract.safetyKm} km
                      </div>
                      <div className="text-[11px] text-[#6A89A7]">to nearest open clinic</div>
                    </div>
                    <div>
                      <div className="text-xl font-semibold text-[#384959] font-mono">
                        {selectedTract.noVehicle}%
                      </div>
                      <div className="text-[11px] text-[#6A89A7]">households without a vehicle</div>
                    </div>
                    <div>
                      <div className="text-xl font-semibold text-[#384959] font-mono">
                        {selectedTract.noInternet}%
                      </div>
                      <div className="text-[11px] text-[#6A89A7]">households without broadband</div>
                    </div>
                    <div>
                      <div className="text-xl font-semibold text-[#384959] font-mono">
                        {selectedTract.diabetes}%
                      </div>
                      <div className="text-[11px] text-[#6A89A7]">adults with diabetes</div>
                    </div>
                  </div>
                  <p className="text-xs text-[#6A89A7] leading-relaxed pt-1">
                    {selectedTract.plainWhy}
                  </p>
                  <div className="text-[11px] text-[#6A89A7]">
                    <span className="font-medium text-[#384959]">Primary barrier:</span>{' '}
                    {selectedTract.drivers[0].label} (
                    {getDriverShare(selectedTract, selectedTract.drivers[0]).tag})
                  </div>
                  {selectedTract.hrsaSiteName && (
                    <div className="text-[11px] text-[#0d9488] font-medium">
                      Nearest HRSA Clinic: {selectedTract.hrsaSiteName} ({selectedTract.safetyKm} km)
                    </div>
                  )}
                </div>

                <div className="space-y-2.5 pt-2 border-t border-[#eef4fb]">
                  <div className="text-xs font-semibold text-[#384959]">
                    2. Compare proposed support
                  </div>
                  <div className="space-y-1.5">
                    {options.map((opt) => {
                      const selected = selectedTract.tier === opt.key;
                      return (
                        <label
                          key={opt.key}
                          className={`flex items-start justify-between gap-3 p-2.5 rounded-lg border cursor-pointer transition ${
                            selected
                              ? 'border-[#384959] bg-[#f6fafe]'
                              : 'border-transparent hover:bg-[#fafcfe]'
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <input
                              type="radio"
                              name="map-support-tier"
                              value={opt.key}
                              checked={selected}
                              onChange={() =>
                                onUpdateTract(selectedTract.id, {
                                  tier: opt.key,
                                  customCost: undefined,
                                })
                              }
                              className="mt-0.5 accent-[#384959] cursor-pointer"
                            />
                            <div>
                              <div className="text-xs font-medium text-[#384959]">{opt.title}</div>
                              <div className="text-[11px] text-[#6A89A7]">{opt.desc}</div>
                            </div>
                          </div>
                          <span className="text-xs font-mono font-medium text-[#384959] shrink-0">
                            {opt.cost}
                          </span>
                        </label>
                      );
                    })}
                  </div>

                  <div className="pt-2 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onApproveAndReport(selectedTract)}
                      className={`px-4 py-2 rounded-md text-xs font-medium cursor-pointer transition ${
                        selectedTract.approved
                          ? 'bg-[#BDDDFC]/60 text-[#384959]'
                          : 'bg-[#384959] text-white hover:bg-[#6A89A7]'
                      }`}
                    >
                      {selectedTract.approved ? '✓ Approved · View Report' : 'Approve & Generate Report'}
                    </button>
                    <span className="text-[11px] text-[#6A89A7]">
                      {selectedTract.approved ? 'Pin updated to Approved' : 'Updates map & grant pool'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Right Chat */}
              <div className="md:col-span-5 border-t md:border-t-0 md:border-l border-[#e4effa] bg-[#fafcfe] flex flex-col min-h-[280px]">
                <div className="px-5 py-4 border-b border-[#e4effa] bg-white">
                  <div className="text-sm font-semibold text-[#384959]">Hospital chat</div>
                  <div className="text-[11px] text-[#6A89A7]">
                    Plain-English Q&A for {selectedTract.county} County
                  </div>
                </div>

                <div ref={chatFeedRef} className="flex-1 overflow-y-auto p-4 space-y-2.5 text-xs">
                  {activeMessages.map((m, i) =>
                    m.role === 'user' ? (
                      <div key={i} className="ml-6 p-2.5 rounded-lg bg-[#384959] text-white">
                        {m.text}
                      </div>
                    ) : (
                      <div
                        key={i}
                        className="mr-2 p-2.5 rounded-lg bg-white border border-[#e4effa] text-[#384959] leading-relaxed"
                      >
                        {m.text}
                      </div>
                    )
                  )}
                </div>

                <div className="px-4 pt-2 pb-3 border-t border-[#e4effa] bg-white space-y-2">
                  <div className="flex flex-wrap gap-3 text-[11px] text-[#6A89A7]">
                    {['Why this support?', 'What does it cost?', 'Evidence to check'].map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => sendHospitalChat(q)}
                        className="hover:text-[#384959] underline underline-offset-2 cursor-pointer"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      sendHospitalChat(chatInput);
                      setChatInput('');
                    }}
                    className="flex gap-2"
                  >
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Ask about this hospital..."
                      className="flex-1 px-3 py-2 rounded-md border border-[#BDDDFC] bg-white text-xs text-black placeholder-[#6A89A7] focus:outline-none focus:border-[#6A89A7]"
                    />
                    <button
                      type="submit"
                      className="px-3.5 py-2 rounded-md bg-[#384959] hover:bg-[#6A89A7] text-white text-xs font-medium cursor-pointer transition"
                    >
                      Send
                    </button>
                  </form>
                </div>
              </div>
            </div>
          </aside>
        );
      })()}
    </div>
  );
}
