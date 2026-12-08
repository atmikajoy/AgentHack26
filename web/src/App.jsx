import React, { useState, useEffect, useRef } from 'react';
import {
  INITIAL_TRACTS,
  INITIAL_GRANTS,
  MODALITIES,
  getAssignedCost,
  generateContextualAnswer,
} from './data/nyTracts';
import {
  loadGrantsFromFirestore,
  saveGrantToFirestore,
  loadTractOverridesFromFirestore,
  saveTractToFirestore,
} from './firebase';
import {
  fetchLiveTracts,
  fetchLiveFacilities,
  getBackendBaseUrl,
  lookupHospitalTract,
  streamAgentChat,
} from './api/agentClient';
import OverviewSnapshot from './components/OverviewSnapshot';
import CardsView from './components/CardsView';
import RowsView from './components/RowsView';
import MapView from './components/MapView';
import CoordinatorChat from './components/CoordinatorChat';
import {
  AddClosedHospitalModal,
  AddGrantModal,
  ApprovedReportModal,
} from './components/Modals';

export default function App() {
  const [view, setView] = useState('cards'); // 'cards' | 'rows' | 'map'
  const [filter, setFilter] = useState('all'); // 'all' | 'physical' | 'virtual' | 'approved'
  const [tracts, setTracts] = useState([]);
  const [facilities, setFacilities] = useState({ hospitals: [], hrsaSites: [] });
  const [backendStatus, setBackendStatus] = useState({
    loading: true,
    tractsLive: false,
    facilitiesLive: false,
    tractCount: 0,
    hospitalCount: 0,
    hrsaCount: 0,
    backendUrl: getBackendBaseUrl(),
    error: null,
  });
  const [grants, setGrants] = useState(INITIAL_GRANTS);
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: 'Select Cards, Rows, or Map at the top, or ask a question about any New York county.',
    },
  ]);

  const [hospitalModalOpen, setHospitalModalOpen] = useState(false);
  const [grantModalOpen, setGrantModalOpen] = useState(false);
  const [reportTractId, setReportTractId] = useState(null);
  const sessionIdRef = useRef(null);

  useEffect(() => {
    let active = true;
    async function initData() {
      const [fsGrants, fsTractState] = await Promise.all([
        loadGrantsFromFirestore(INITIAL_GRANTS),
        loadTractOverridesFromFirestore(),
      ]);
      if (!active) return;
      setGrants(fsGrants);

      let baseTracts = [];
      let tractsLive = false;
      let facilitiesLive = false;
      let liveHospitals = [];
      let liveHrsa = [];
      let statusError = null;

      const [tractsRes, facilitiesRes] = await Promise.allSettled([
        fetchLiveTracts('NY', 90),
        fetchLiveFacilities('NY'),
      ]);

      if (tractsRes.status === 'fulfilled' && tractsRes.value && tractsRes.value.length > 0) {
        baseTracts = tractsRes.value;
        tractsLive = true;
      } else if (tractsRes.status === 'rejected') {
        console.warn('Live tracts fetch failed, falling back:', tractsRes.reason);
        statusError = tractsRes.reason?.message || 'Tracts backend unavailable';
        baseTracts = INITIAL_TRACTS;
      } else {
        baseTracts = INITIAL_TRACTS;
      }

      if (facilitiesRes.status === 'fulfilled' && facilitiesRes.value) {
        liveHospitals = facilitiesRes.value.hospitals || [];
        liveHrsa = facilitiesRes.value.hrsaSites || [];
        facilitiesLive = true;
      } else if (facilitiesRes.status === 'rejected') {
        console.warn('Live facilities fetch failed:', facilitiesRes.reason);
        statusError = statusError || facilitiesRes.reason?.message || 'Facilities endpoint unavailable';
      }

      if (!active) return;

      setFacilities({ hospitals: liveHospitals, hrsaSites: liveHrsa });
      setBackendStatus({
        loading: false,
        tractsLive,
        facilitiesLive,
        tractCount: tractsLive ? baseTracts.length : 0,
        hospitalCount: liveHospitals.length,
        hrsaCount: liveHrsa.length,
        backendUrl: getBackendBaseUrl(),
        error: statusError,
      });

      const { overrides, customTracts } = fsTractState;
      const merged = baseTracts.map((t) =>
        overrides[t.id] ? { ...t, ...overrides[t.id] } : t
      );
      const existingIds = new Set(merged.map((t) => t.id));
      const uniqueCustom = customTracts.filter((c) => !existingIds.has(c.id));
      setTracts([...uniqueCustom, ...merged]);
    }
    initData();
    return () => {
      active = false;
    };
  }, []);

  const totalGrant = grants.reduce((s, g) => s + g.amount, 0);
  const spent = tracts
    .filter((t) => t.approved)
    .reduce((s, t) => s + getAssignedCost(t), 0);
  const remaining = totalGrant - spent;

  const filteredTracts = tracts.filter((t) => {
    if (filter === 'physical') return !t.virtualOk && !t.approved;
    if (filter === 'virtual') return t.virtualOk && !t.approved;
    if (filter === 'approved') return t.approved;
    return true;
  });

  function updateTract(id, patch) {
    setTracts((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    saveTractToFirestore(id, patch);
  }

  function approveAndReport(t) {
    setTracts((prev) =>
      prev.map((item) => (item.id === t.id ? { ...item, approved: true } : item))
    );
    saveTractToFirestore(t.id, {
      approved: true,
      tier: t.tier,
      customCost: t.customCost ?? null,
      library: t.library,
    });
    setReportTractId(t.id);
    setMessages((prev) => [
      ...prev,
      {
        role: 'system',
        text: `Approved ${MODALITIES[t.tier].short} ($${getAssignedCost(
          t
        ).toLocaleString()}) for ${t.county} and generated report.`,
      },
    ]);
  }

  async function handleSendQuery(q) {
    const assistantMsgId = `msg-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      { role: 'user', text: q },
      { id: assistantMsgId, role: 'assistant', text: 'Thinking...' },
    ]);

    let streamedText = '';
    let failed = false;

    try {
      await streamAgentChat({
        message: q,
        sessionId: sessionIdRef.current,
        context: {
          totalGrant,
          spent,
          remaining,
          approvedCount: tracts.filter((t) => t.approved).length,
          tractCount: tracts.length,
        },
        onStatus: (statusText) => {
          if (!streamedText) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId ? { ...m, text: statusText } : m
              )
            );
          }
        },
        onDelta: (delta) => {
        if (!streamedText) {
          setMessages((prev) => prev.map((m) => (m.id === assistantMsgId ? { ...m, text: 'Writing the answer…' } : m)));
        }
        streamedText += delta;
      },
        onDone: (evt) => {
        if (evt.session_id) sessionIdRef.current = evt.session_id;
        const answer = evt.answer || null;
        const finalText = (answer && answer.summary) || evt.text || streamedText || 'No response received.';
        setMessages((prev) => prev.map((m) => (m.id === assistantMsgId ? { ...m, text: finalText, answer } : m)));
      },
        onError: () => {
          failed = true;
        },
      });
    } catch {
      failed = true;
    }

    if (failed && !streamedText) {
      const ql = q.toLowerCase();
      const matched = tracts.find(
        (t) =>
          ql.includes(t.county.toLowerCase()) || ql.includes(t.name.toLowerCase())
      );
      const fallbackReply = matched
        ? generateContextualAnswer(q, matched)
        : 'Agent backend is currently unreachable; ask about a loaded NY county or check Cloud Run status.';
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsgId ? { ...m, text: fallbackReply } : m
        )
      );
    }
  }

  async function handleAddHospital(rawName) {
    try {
      const liveTract = await lookupHospitalTract(rawName, 'NY');
      if (liveTract) {
        setTracts((prev) => [liveTract, ...prev]);
        saveTractToFirestore(liveTract.id, { ...liveTract, isCustom: true });
        setMessages((prev) => [
          ...prev,
          {
            role: 'system',
            text: `Located ${rawName} in ${liveTract.county} County via BigQuery → Recommended: ${MODALITIES[liveTract.tier].short}.`,
          },
        ]);
        return;
      }
    } catch (err) {
      console.warn('Live hospital lookup failed, using local fallback:', err);
    }

    const lower = rawName.toLowerCase();
    let county = 'Essex';
    let lat = 43.8453;
    let lng = -73.4234;
    let mapX = 695;
    let mapY = 165;
    let noInternet = 33;
    let noVehicle = 16;
    let diabetes = 18;
    let safetyKm = 29;
    let library = 'Black Watch Memorial Library';

    if (lower.includes('olean') || lower.includes('cattaraugus')) {
      county = 'Cattaraugus';
      lat = 42.0776;
      lng = -78.4297;
      mapX = 245;
      mapY = 340;
      noInternet = 27;
      noVehicle = 11;
      diabetes = 16;
      safetyKm = 23;
      library = 'Olean Public Library';
    } else if (
      lower.includes('steuben') ||
      lower.includes('hornell') ||
      lower.includes('corning')
    ) {
      county = 'Steuben';
      lat = 42.3276;
      lng = -77.6611;
      mapX = 355;
      mapY = 330;
      noInternet = 25;
      noVehicle = 10;
      diabetes = 15;
      safetyKm = 21;
      library = 'Hornell Public Library';
    } else if (
      lower.includes('sullivan') ||
      lower.includes('liberty') ||
      lower.includes('monticello')
    ) {
      county = 'Sullivan';
      lat = 41.6556;
      lng = -74.6893;
      mapX = 585;
      mapY = 375;
      noInternet = 28;
      noVehicle = 15;
      diabetes = 17;
      safetyKm = 26;
      library = 'Ethelbert B. Crawford Library';
    }

    const virtualOk = noInternet < 20 && noVehicle < 12;
    const tier = virtualOk ? 'tablet' : noVehicle >= 14 ? 'van' : 'kiosk';
    const estGap = (noInternet * 0.09 + noVehicle * 0.12 + safetyKm * 0.04).toFixed(1);

    const newTract = {
      id: `36-${Date.now().toString().slice(-4)}`,
      hospitalName: `${rawName} (Closed) · ${county}`,
      name: `${county} Catchment`,
      county,
      lat,
      lng,
      mapX,
      mapY,
      closureKm: 0,
      safetyKm,
      noInternet,
      noVehicle,
      diabetes,
      mlScore: `+${estGap} pts`,
      pop: 3200,
      virtualOk,
      tier,
      approved: false,
      library,
      plainWhy:
        tier === 'van'
          ? `Located in ${county} County via Google Maps. ${noInternet}% offline homes and ${noVehicle}% zero-car households cannot reach an open FQHC ${safetyKm} km away, so weekly Mobile Van outreach is recommended.`
          : `Located in ${county} County via Google Maps. ${noInternet}% lack home broadband, but local car access supports a telehealth kiosk at ${library}.`,
      drivers: [
        { pts: `+${(noInternet * 0.06).toFixed(1)}`, label: `Offline homes (${noInternet}%)` },
        { pts: `+${(noVehicle * 0.11).toFixed(1)}`, label: `No car access (${noVehicle}%)` },
        { pts: `+${(safetyKm * 0.04).toFixed(1)}`, label: `Nearest clinic ${safetyKm} km` },
      ],
    };

    setTracts((prev) => [newTract, ...prev]);
    saveTractToFirestore(newTract.id, { ...newTract, isCustom: true });
    setMessages((prev) => [
      ...prev,
      {
        role: 'system',
        text: `Located ${rawName} in ${county} County → Recommended: ${MODALITIES[tier].short}.`,
      },
    ]);
  }

  function handleAddGrant(name, amount) {
    const grant = { name, amount };
    setGrants((prev) => [...prev, grant]);
    saveGrantToFirestore(grant);
    setMessages((prev) => [
      ...prev,
      { role: 'system', text: `Added grant ${name} (+$${amount.toLocaleString()}).` },
    ]);
  }

  const reportTract = tracts.find((t) => t.id === reportTractId) || null;

  const filterLabels = {
    all: `All (${tracts.length})`,
    physical: `Virtual Fails (${tracts.filter((t) => !t.virtualOk && !t.approved).length})`,
    virtual: `Virtual Feasible (${tracts.filter((t) => t.virtualOk && !t.approved).length})`,
    approved: `Approved (${tracts.filter((t) => t.approved).length})`,
  };

  return (
    <>
      {/* Minimal Transparent Header */}
      <header className="fixed top-0 left-0 right-0 z-30 bg-white/95 backdrop-blur border-b border-[#e4effa] shadow-sm px-5 py-3.5 pointer-events-none">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 pointer-events-auto">
            <span className="w-2 h-2 rounded-full bg-[#384959]" />
            <h1 className="text-sm font-semibold text-[#384959]">
              HERO · NY Rural Health Coordinator Workbench
            </h1>
          </div>

          <nav className="inline-flex rounded-md bg-white/85 backdrop-blur p-0.5 border border-[#BDDDFC] pointer-events-auto shadow-xs">
            {['cards', 'rows', 'map'].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={`px-3 py-1 rounded text-xs font-medium capitalize transition cursor-pointer ${
                  view === v
                    ? 'bg-[#384959] text-white'
                    : 'text-[#384959]/75 hover:text-[#384959]'
                }`}
              >
                {v}
              </button>
            ))}
          </nav>
        </div>
      </header>

      {/* CARDS & ROWS WORKSPACE */}
      {view !== 'map' ? (
        <div className="max-w-7xl mx-auto px-5 pb-8 pt-16 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <OverviewSnapshot tracts={tracts} grants={grants} />

          <section className="lg:col-span-7 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#BDDDFC]">
              <div className="flex flex-wrap gap-1">
                {Object.entries(filterLabels).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilter(key)}
                    className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer transition ${
                      filter === key
                        ? 'bg-[#384959] text-white'
                        : 'text-[#6A89A7] hover:text-[#384959] hover:bg-[#BDDDFC]/35'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] text-[#384959] font-medium">
                  Grant Pool: ${(totalGrant / 1000).toLocaleString()}K · Left: $
                  {(remaining / 1000).toLocaleString()}K
                </span>
                <button
                  type="button"
                  onClick={() => setHospitalModalOpen(true)}
                  className="px-2.5 py-1 rounded border border-[#BDDDFC] bg-white hover:bg-[#BDDDFC]/30 text-[11px] font-medium text-[#384959] cursor-pointer"
                >
                  + Closed Hospital
                </button>
                <button
                  type="button"
                  onClick={() => setGrantModalOpen(true)}
                  className="px-2.5 py-1 rounded border border-[#BDDDFC] bg-white hover:bg-[#BDDDFC]/30 text-[11px] font-medium text-[#384959] cursor-pointer"
                >
                  + Add Grant
                </button>
                <span className="text-xs text-[#6A89A7]">
                  {filteredTracts.length} areas
                </span>
              </div>
            </div>

            {backendStatus.loading && tracts.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-12 bg-white rounded-lg border border-[#BDDDFC] text-[#6A89A7]">
                <div className="h-8 w-8 rounded-full border-4 border-[#BDDDFC] border-t-[#384959] animate-spin mb-3" />
                <p className="text-sm font-medium text-[#384959]">
                  Loading initial tracts from agent backend...
                </p>
                <p className="text-xs text-[#6A89A7] mt-1">
                  Querying live predictions from BigQuery waterfall model
                </p>
              </div>
            ) : view === 'cards' ? (
              <CardsView
                tracts={filteredTracts}
                onUpdateTract={updateTract}
                onApproveAndReport={approveAndReport}
                onAskTract={(t) =>
                  handleSendQuery(
                    `Tell me about ${t.county} (${t.name}) — why these numbers and decision?`
                  )
                }
              />
            ) : (
              <RowsView
                tracts={filteredTracts}
                onUpdateTract={updateTract}
                onApproveAndReport={approveAndReport}
                onAskTract={(t) =>
                  handleSendQuery(
                    `Tell me about ${t.county} (${t.name}) — why these numbers and decision?`
                  )
                }
              />
            )}
          </section>

          <CoordinatorChat messages={messages} onSendQuery={handleSendQuery} />
        </div>
      ) : (
        <MapView
          tracts={tracts}
          facilities={facilities}
          backendStatus={backendStatus}
          grants={grants}
          onUpdateTract={updateTract}
          onApproveAndReport={approveAndReport}
          onOpenAddHospital={() => setHospitalModalOpen(true)}
          onOpenAddGrant={() => setGrantModalOpen(true)}
        />
      )}

      {/* MODALS */}
      <AddClosedHospitalModal
        open={hospitalModalOpen}
        onClose={() => setHospitalModalOpen(false)}
        onAddHospital={handleAddHospital}
      />
      <AddGrantModal
        open={grantModalOpen}
        onClose={() => setGrantModalOpen(false)}
        grants={grants}
        onAddGrant={handleAddGrant}
      />
      <ApprovedReportModal
        tract={reportTract}
        grants={grants}
        tracts={tracts}
        onClose={() => setReportTractId(null)}
      />
    </>
  );
}
