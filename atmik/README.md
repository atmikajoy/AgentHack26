# HERO — NY Rural Health Coordinator Workbench

React + Vite + Tailwind frontend for **Agents for Impact 2026**, built in the *Stormy Morning* palette (`#6A89A7`, `#BDDDFC`, `#88BDF2`, `#384959`) for New York rural health coordinators.

## Features
- **3 Views (`Cards`, `Rows`, `Map`)** under a minimal transparent header.
- **Overview Snapshot** (Cards & Rows) tracking Virtual Fails, Virtual Feasible, Approved Actions, and Remaining Grant Pool.
- **3D Flip Cards** revealing a plain-English driver bar graph, editable funding/plan/anchor fields, and **Approve & Generate Report**.
- **Full-Bleed Map View** with optional **Google Maps JS API** integration (`VITE_GOOGLE_MAPS_API_KEY`) and a 2-column **Hospital Workspace** overlay.
- **`+ Closed Hospital`** (name-only lookup) and **`+ Add Grant`** provisions.

## Run Locally
```bash
npm install
npm run dev
```

To enable live Google Maps in Map View, create `.env` with:
```env
VITE_GOOGLE_MAPS_API_KEY=your_google_maps_api_key
```
