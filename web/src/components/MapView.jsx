import React, { useEffect, useRef, useState } from 'react';
import {
  MODALITIES,
  getGapBadge,
  getDriverShare,
  generateContextualAnswer,
} from '../data/nyTracts';

const GOOGLE_COLORS = {
  blue: '#4285F4',
  blueDark: '#1A73E8',
  red: '#EA4335',
  redDark: '#B31412',
  yellow: '#FBBC05',
  green: '#34A853',
  ink: '#202124',
  muted: '#5F6368',
  border: '#DADCE0',
};

function getGoogleTractStyle(t) {
  if (t.approved) {
    return {
      color: GOOGLE_COLORS.blueDark,
      stroke: GOOGLE_COLORS.green,
      pinText: '#FFFFFF',
      label: 'Approved',
      tagCls: 'bg-[#E6F4EA] text-[#137333]',
    };
  }
  if (!t.virtualOk) {
    return {
      color: GOOGLE_COLORS.yellow,
      stroke: '#FFFFFF',
      pinText: '#202124',
      label: 'Virtual Fails',
      tagCls: 'bg-[#FEF7E0] text-[#B06000]',
    };
  }
  return {
    color: GOOGLE_COLORS.blue,
    stroke: '#FFFFFF',
    pinText: '#FFFFFF',
    label: 'Virtual Feasible',
    tagCls: 'bg-[#E8F0FE] text-[#1967D2]',
  };
}

export default function MapView({
  tracts,
  facilities = { hospitals: [], hrsaSites: [] },
  backendStatus,
  grants,
  onUpdateTract,
  onApproveAndReport,
  onOpenAddHospital,
  onOpenAddGrant,
}) {
  const [selectedId, setSelectedId] = useState(null);
  const [selectedFacility, setSelectedFacility] = useState(null);
  const [showTracts, setShowTracts] = useState(true);
  const [showHospitals, setShowHospitals] = useState(true);
  const [showHrsa, setShowHrsa] = useState(true);
  const [mapChats, setMapChats] = useState({});
  const [chatInput, setChatInput] = useState('');
  const [googleMapReady, setGoogleMapReady] = useState(false);

  const hospitals = facilities?.hospitals || [];
  const hrsaSites = facilities?.hrsaSites || [];

  const gmapContainerRef = useRef(null);
  const gmapInstanceRef = useRef(null);
  const gmapMarkersRef = useRef([]);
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

  // Initialize the real Google Map when the SDK is ready.
  useEffect(() => {
    if (!mapsApiKey || !gmapContainerRef.current) return;

    let cancelled = false;

    function initMap() {
      if (cancelled || !window.google?.maps || gmapInstanceRef.current) return;

      gmapInstanceRef.current = new window.google.maps.Map(
        gmapContainerRef.current,
        {
          center: { lat: 42.9, lng: -75.6 },
          zoom: 7,
          disableDefaultUI: true,
          zoomControl: true,
        }
      );

      setGoogleMapReady(true);
    }

    if (window.google?.maps) {
      initMap();
    } else {
      const scriptId = 'google-maps-sdk';
      let script = document.getElementById(scriptId);

      if (!script) {
        script = document.createElement('script');
        script.id = scriptId;
        script.src = `https://maps.googleapis.com/maps/api/js?key=${mapsApiKey}`;
        script.async = true;
        document.head.appendChild(script);
      }

      script.addEventListener('load', initMap);
    }

    return () => {
      cancelled = true;
      document.getElementById('google-maps-sdk')
        ?.removeEventListener('load', initMap);
    };
  }, [mapsApiKey]);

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
    const nextMarkers = [];

    if (showTracts) {
      tracts.forEach((t) => {
        const st = getGoogleTractStyle(t);
        const isSelected = selectedId === t.id;
        const marker = new window.google.maps.Marker({
          position: { lat: t.lat, lng: t.lng },
          map: gmapInstanceRef.current,
          title: `${t.county} (${st.label})`,
          zIndex: isSelected ? 30 : 10,
          icon: {
            path: window.google.maps.SymbolPath.CIRCLE,
            scale: isSelected ? 13 : 10,
            fillColor: st.color,
            fillOpacity: 0.95,
            strokeColor: st.stroke,
            strokeWeight: t.approved ? 3 : 2.5,
          },
        });
        marker.addListener('click', () => {
          setSelectedFacility(null);
          setSelectedId(t.id);
        });
        nextMarkers.push(marker);
      });
    }

    if (showHospitals) {
      hospitals.forEach((h) => {
        const isClosed = h.status === 'closed';
        const isSelected = selectedFacility?.id === h.id && selectedFacility?.kind === 'hospital';
        const marker = new window.google.maps.Marker({
          position: { lat: h.lat, lng: h.lng },
          map: gmapInstanceRef.current,
          title: `${h.name} (${isClosed ? 'Closed Hospital' : h.facilityType})`,
          zIndex: isSelected ? 40 : isClosed ? 25 : 15,
          icon: {
            path: 'M -7 -7 H 7 V 7 H -7 Z',
            scale: isSelected ? 1.35 : isClosed ? 1.2 : 1.0,
            fillColor: isClosed ? GOOGLE_COLORS.redDark : GOOGLE_COLORS.red,
            fillOpacity: 0.95,
            strokeColor: isClosed ? GOOGLE_COLORS.yellow : '#FFFFFF',
            strokeWeight: isClosed ? 2.5 : 2,
          },
        });
        marker.addListener('click', () => {
          setSelectedId(null);
          setSelectedFacility(h);
        });
        nextMarkers.push(marker);
      });
    }

    if (showHrsa) {
      hrsaSites.forEach((site) => {
        const isSelected = selectedFacility?.id === site.id && selectedFacility?.kind === 'hrsa';
        const marker = new window.google.maps.Marker({
          position: { lat: site.lat, lng: site.lng },
          map: gmapInstanceRef.current,
          title: `${site.name} (HRSA Site)`,
          zIndex: isSelected ? 40 : 18,
          icon: {
            path: 'M 0 -8 L 8 0 L 0 8 L -8 0 Z',
            scale: isSelected ? 1.35 : 1.05,
            fillColor: GOOGLE_COLORS.green,
            fillOpacity: 0.95,
            strokeColor: '#FFFFFF',
            strokeWeight: 2,
          },
        });
        marker.addListener('click', () => {
          setSelectedId(null);
          setSelectedFacility(site);
        });
        nextMarkers.push(marker);
      });
    }

    gmapMarkersRef.current = nextMarkers;
  }, [googleMapReady, tracts, hospitals, hrsaSites, showTracts, showHospitals, showHrsa, selectedId, selectedFacility]);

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

          {showTracts &&
            tracts.map((t) => {
              const st = getGoogleTractStyle(t);
              const isSelected = t.id === selectedId;
              return (
                <g
                  key={t.id}
                  onClick={() => {
                    setSelectedFacility(null);
                    setSelectedId(t.id);
                  }}
                  className="pin-hover cursor-pointer"
                  transform={`translate(${t.mapX}, ${t.mapY})`}
                >
                  <circle
                    r={isSelected ? 34 : 24}
                    fill={st.color}
                    fillOpacity={isSelected ? 0.25 : 0.14}
                    stroke={st.color}
                    strokeWidth={isSelected ? 2 : 1.2}
                    strokeDasharray={t.approved ? 'none' : '4 3'}
                  />
                  <circle r="11" fill={st.color} stroke={st.stroke} strokeWidth="2.5" />
                  <text y="3.5" textAnchor="middle" fill={st.pinText} fontSize="10" fontWeight="bold">
                    T
                  </text>
                  <rect
                    x="-48"
                    y="15"
                    width="96"
                    height="18"
                    rx="4"
                    fill="#ffffff"
                    fillOpacity="0.96"
                    stroke={isSelected ? st.color : GOOGLE_COLORS.border}
                    strokeWidth={isSelected ? 1.5 : 1}
                  />
                  <text y="27" textAnchor="middle" fill={GOOGLE_COLORS.ink} fontSize="10" fontWeight="600">
                    {t.county}
                  </text>
                </g>
              );
            })}

          {showHospitals &&
            hospitals.map((h) => {
              const isClosed = h.status === 'closed';
              const isSelected = selectedFacility?.id === h.id && selectedFacility?.kind === 'hospital';
              const fill = isClosed ? GOOGLE_COLORS.redDark : GOOGLE_COLORS.red;
              return (
                <g
                  key={`hosp-${h.id}`}
                  onClick={() => {
                    setSelectedId(null);
                    setSelectedFacility(h);
                  }}
                  className="pin-hover cursor-pointer"
                  transform={`translate(${h.mapX}, ${h.mapY})`}
                >
                  <rect
                    x={isSelected ? -11 : -8}
                    y={isSelected ? -11 : -8}
                    width={isSelected ? 22 : 16}
                    height={isSelected ? 22 : 16}
                    rx="3"
                    fill={fill}
                    stroke={isClosed ? GOOGLE_COLORS.yellow : '#ffffff'}
                    strokeWidth={isClosed ? 2.5 : 2}
                  />
                  <text y="3.5" textAnchor="middle" fill="#ffffff" fontSize="9.5" fontWeight="bold">
                    {isClosed ? '✕' : 'H'}
                  </text>
                </g>
              );
            })}

          {showHrsa &&
            hrsaSites.map((site) => {
              const isSelected = selectedFacility?.id === site.id && selectedFacility?.kind === 'hrsa';
              const s = isSelected ? 12 : 9;
              return (
                <g
                  key={`hrsa-${site.id}`}
                  onClick={() => {
                    setSelectedId(null);
                    setSelectedFacility(site);
                  }}
                  className="pin-hover cursor-pointer"
                  transform={`translate(${site.mapX}, ${site.mapY})`}
                >
                  <polygon
                    points={`0,${-s} ${s},0 0,${s} ${-s},0`}
                    fill={GOOGLE_COLORS.green}
                    stroke="#ffffff"
                    strokeWidth="2"
                  />
                  <text y="3.5" textAnchor="middle" fill="#ffffff" fontSize="10" fontWeight="bold">
                    +
                  </text>
                </g>
              );
            })}
        </svg>
      )}

      {/* Floating Legend, Backend Confirmation & Layer Toggles */}
      <div className="absolute top-14 left-5 z-10 flex flex-wrap items-center gap-2 bg-white/95 backdrop-blur px-3.5 py-2 rounded-lg border border-[#DADCE0] shadow-sm text-[11px] font-medium max-w-[calc(100vw-2.5rem)]">
        {/* Backend Data Confirmation Pill */}
        <span
          title={backendStatus?.backendUrl ? `Backend: ${backendStatus.backendUrl}` : 'No backend URL'}
          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[10.5px] font-semibold ${
            backendStatus?.loading
              ? 'bg-[#E8F0FE] text-[#1967D2] border-[#D2E3FC]'
              : backendStatus?.tractsLive && backendStatus?.facilitiesLive
              ? 'bg-[#E6F4EA] text-[#137333] border-[#CEEAD6]'
              : 'bg-[#FEF7E0] text-[#B06000] border-[#FEEFC3]'
          }`}
        >
          <span
            className="w-2 h-2 rounded-full"
            style={{
              backgroundColor: backendStatus?.loading
                ? GOOGLE_COLORS.blue
                : backendStatus?.tractsLive && backendStatus?.facilitiesLive
                ? GOOGLE_COLORS.green
                : GOOGLE_COLORS.yellow,
            }}
          />
          {backendStatus?.loading
            ? 'Syncing BigQuery...'
            : backendStatus?.tractsLive && backendStatus?.facilitiesLive
            ? `Live BigQuery · ${backendStatus.tractCount} Tracts · ${backendStatus.hospitalCount} Hospitals · ${backendStatus.hrsaCount} HRSA`
            : backendStatus?.tractsLive
            ? `Tracts Live (${backendStatus.tractCount}) · Facilities pending`
            : 'Fallback Data'}
        </span>

        <span className="text-[#DADCE0]">|</span>

        {/* Layer Toggles with Google Colors & Distinct Shapes */}
        <button
          type="button"
          onClick={() => setShowTracts((v) => !v)}
          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border cursor-pointer transition ${
            showTracts
              ? 'bg-[#E8F0FE] border-[#4285F4]/40 text-[#202124]'
              : 'bg-white border-[#DADCE0] text-[#5F6368] opacity-60'
          }`}
        >
          <span className="w-2.5 h-2.5 rounded-full bg-[#4285F4]" />
          <span className="w-2.5 h-2.5 rounded-full bg-[#FBBC05]" />
          Tracts ({tracts.length})
        </button>

        <button
          type="button"
          onClick={() => setShowHospitals((v) => !v)}
          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border cursor-pointer transition ${
            showHospitals
              ? 'bg-[#FCE8E6] border-[#EA4335]/40 text-[#202124]'
              : 'bg-white border-[#DADCE0] text-[#5F6368] opacity-60'
          }`}
        >
          <span className="w-2.5 h-2.5 rounded-[2px] bg-[#EA4335]" />
          Hospitals ({hospitals.length})
        </button>

        <button
          type="button"
          onClick={() => setShowHrsa((v) => !v)}
          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border cursor-pointer transition ${
            showHrsa
              ? 'bg-[#E6F4EA] border-[#34A853]/40 text-[#202124]'
              : 'bg-white border-[#DADCE0] text-[#5F6368] opacity-60'
          }`}
        >
          <span className="w-2.5 h-2.5 rotate-45 bg-[#34A853]" />
          HRSA ({hrsaSites.length})
        </button>

        <span className="text-[#DADCE0]">|</span>
        <span className="text-[#202124]">
          Grant Pool: ${(totalGrant / 1000).toLocaleString()}K · Left: ${(remaining / 1000).toLocaleString()}K
        </span>
        <button
          type="button"
          onClick={onOpenAddHospital}
          className="px-2 py-0.5 rounded border border-[#DADCE0] bg-white hover:bg-[#F1F3F4] text-[#202124] cursor-pointer"
        >
          + Closed Hospital
        </button>
        <button
          type="button"
          onClick={onOpenAddGrant}
          className="px-2 py-0.5 rounded border border-[#DADCE0] bg-white hover:bg-[#F1F3F4] text-[#202124] cursor-pointer"
        >
          + Add Grant
        </button>
      </div>

      {/* Floating Hospital / HRSA Detail Card */}
      {selectedFacility && (
        <aside className="absolute top-28 right-5 z-20 w-[380px] max-w-[calc(100vw-2.5rem)] bg-white rounded-xl border border-[#DADCE0] shadow-2xl overflow-hidden fade-in">
          <div className="px-5 py-3.5 border-b border-[#F1F3F4] flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                {selectedFacility.kind === 'hrsa' ? (
                  <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#E6F4EA] text-[#137333]">
                    HRSA Site · {selectedFacility.status}
                  </span>
                ) : selectedFacility.status === 'closed' ? (
                  <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#FCE8E6] text-[#B31412] border border-[#FBBC05]">
                    Closed Hospital · {selectedFacility.closureYear}
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#FCE8E6] text-[#C5221F]">
                    Active Hospital / Clinic
                  </span>
                )}
                {selectedFacility.isSafetyNet && (
                  <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-[#E8F0FE] text-[#1967D2]">
                    Safety-Net
                  </span>
                )}
              </div>
              <h3 className="text-sm font-semibold text-[#202124] mt-1 leading-snug">
                {selectedFacility.name}
              </h3>
              <p className="text-[11px] text-[#5F6368] mt-0.5">
                {selectedFacility.kind === 'hrsa'
                  ? selectedFacility.organization || selectedFacility.siteType
                  : selectedFacility.facilityType}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedFacility(null)}
              className="p-1 rounded-md text-[#5F6368] hover:text-[#202124] hover:bg-[#F1F3F4] text-sm cursor-pointer"
            >
              ✕
            </button>
          </div>

          <div className="p-5 space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-[#5F6368]">Location</div>
                <div className="font-medium text-[#202124] mt-0.5">
                  {[selectedFacility.city, selectedFacility.county].filter(Boolean).join(', ') || 'New York'}
                </div>
                {selectedFacility.address && (
                  <div className="text-[11px] text-[#5F6368]">{selectedFacility.address}</div>
                )}
              </div>

              {selectedFacility.kind === 'hrsa' ? (
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-[#5F6368]">Weekly Hours</div>
                  <div className="font-mono font-semibold text-[#202124] mt-0.5">
                    {selectedFacility.weeklyHours != null ? `${selectedFacility.weeklyHours} hrs/wk` : 'N/A'}
                  </div>
                  <div className="text-[11px] text-[#5F6368]">{selectedFacility.locationSetting}</div>
                </div>
              ) : selectedFacility.status === 'closed' ? (
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-[#5F6368]">Closure Status</div>
                  <div className="font-medium text-[#B31412] mt-0.5">
                    {selectedFacility.closureReason || 'Closed'}
                  </div>
                </div>
              ) : (
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-[#5F6368]">HPSA Score</div>
                  <div className="font-mono font-semibold text-[#202124] mt-0.5">
                    {selectedFacility.hpsaScore != null ? selectedFacility.hpsaScore : 'N/A'}
                  </div>
                  <div className="text-[11px] text-[#5F6368]">Primary Care Shortage</div>
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-[#F1F3F4] flex items-center justify-between text-[11px] text-[#5F6368]">
              <span>ID: {selectedFacility.id}</span>
              <span className="font-mono">
                {selectedFacility.lat?.toFixed(4)}, {selectedFacility.lng?.toFixed(4)}
              </span>
            </div>
            <div className="text-[10.5px] text-[#5F6368] bg-[#F8F9FA] px-2.5 py-1.5 rounded border border-[#DADCE0]">
              Source: {selectedFacility.provenance}
            </div>
          </div>
        </aside>
      )}

      {/* Floating 2-Column Hospital Workspace Overlay */}
      {selectedTract && (() => {
        const st = getGoogleTractStyle(selectedTract);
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
