# Track 1 Exploratory Data Analysis & Visualization (EDAV) Report
## Impact of Rural Hospital & Facility Closures on Telehealth Absorption & Care Access in New York

**State Target:** New York (`NY` - State FIPS `36`)  
**Data Provenance:** CDC PLACES (2023 checkup & chronic disease surveillance), Census ACS (2018–2022 income, broadband, vehicle, and device ownership), FCC BDC (modeled BSL broadband coverage), CMS NPPES Type-2 Registry (active clinics), and UNC Sheps Center / NYSDOH rural closure logs.  
**Tract Scope:** 90 Census Tracts (**72 Rural** across Niagara, Chautauqua, St. Lawrence, Franklin, Delaware counties + **18 Urban Comparator** in the Bronx).

---

## Executive Summary & Track 1 Core Problem

Track 1 investigates **how historical healthcare facility closures alter community vulnerability and whether virtual care (telehealth) can realistically absorb displaced clinical volume**.

When a rural community hospital closes, conventional policy often assumes digital health and telehealth can step in to replace lost brick-and-mortar care. Our empirical spatial analysis of New York's 90 tracts reveals a **"Double-Jeopardy Desert" phenomenon**:
1. **Physical Facility Deficit:** In western NY counties (Niagara and Chautauqua), communities within the 25 km closure shock radius are simultaneously stranded far from active statutory safety-net clinics (averaging **43.8 km** in Niagara and **98.9 km** in Chautauqua).
2. **Digital Barrier Co-occurrence:** These same closure-impacted tracts suffer from severe unserved wireline broadband rates (**21% to 27% unserved BSLs**) and elevated vehicle poverty (**15% to 25% of households lack a vehicle**).
3. **Policy Implication:** Mailing tablet computers or relying on remote telehealth visits in these closure shock zones **will fail**. These communities lack the physical transport to reach distant regional hospitals and lack the high-speed wireline broadband to support video consultations, necessitating hybrid solutions (such as **Mobile Health Clinic Vans** and **Broadband Infrastructure Subsidies**).

---

## 1. Inventory of New York Facility Closures (Track 1 Triggers)

The `historical_facility_closures_10yr` dataset captures 3 documented inpatient/acute facility closures directly affecting New York populations:

| Event ID | Facility Name | County | City | Closure Year | Facility Type | Distance Impact / Context |
|---|---|---|---|:---:|---|---|
| **CLS-NY-01** | **Eastern Niagara Hospital Lockport** | Niagara County | Lockport | **2023** | General Acute Care Hospital | Primary acute closure in Western NY; creates an acute care vacuum for rural Niagara County. |
| **CLS-NY-02** | **TLC Lakeshore Hospital** | Chautauqua County | Irving | **2020** | Rural Community Hospital | Critical inpatient closure in rural Chautauqua; nearest safety-net clinics are >105 km away. |
| **NPI-DEACT-0471** | **The Winifred Masterson Burke Rehab** | Westchester County | White Plains | **2020** | Acute Rehabilitation | Urban periphery deactivation; proximal to Bronx comparator tracts. |

---

## 2. Spatial Shock Analysis: Geographic Proximity to Closures

Using geodesic distance calculations (`ST_DISTANCE(ST_CENTROID(tract_geom), closure_geom)`), we measured the proximity of every New York census tract to the nearest facility closure:

### Distance Distribution Across All 90 Tracts (km)
```
Min:       0.86 km   (Tract 36063023800, Lockport, Niagara County)
10th %ile: 19.18 km
25th %ile: 22.61 km  (Includes Lockport tracts & South Chautauqua)
Median:    48.67 km
Mean:     136.56 km
75th %ile: 306.38 km (North Country: St. Lawrence & Franklin)
Max:      396.81 km
```

### County-by-County Closure Proximity & Vulnerability Breakdown

| County Name | Context | Tracts | Min Dist to Closure (km) | Mean Dist to Closure (km) | Mean Unserved BSL Share | Mean No-Vehicle Share | Mean Dist to Safety-Net Clinic (km) |
|---|---|:---:|:---:|:---:|:---:|:---:|:---:|
| **Niagara County** | Rural | 18 | **0.86** | **19.92** | **24.21%** | **21.00%** | **43.83 km** |
| **Chautauqua County** | Rural | 18 | **17.91** | **39.07** | **23.60%** | **17.95%** | **98.92 km** |
| **Bronx County** | Urban Comparator | 18 | 18.77 | 22.35 | 10.84% | 68.91% | **1.12 km** |
| **Delaware County** | Rural (Catskills) | 9 | 147.61 | 163.95 | 23.04% | 7.82% | 34.58 km |
| **St. Lawrence County** | Rural (North Country) | 18 | 289.02 | 331.04 | 24.27% | 11.17% | 13.98 km |
| **Franklin County** | Rural (Adirondacks) | 9 | 354.89 | 376.86 | 23.28% | 9.06% | 61.09 km |

---

## 3. The "Double-Jeopardy Offline Desert" in the Closure Shock Zone

A critical requirement of Track 1 is identifying where **facility closure compounding** occurs. We define the **Closure Shock Zone** as any tract within **25 km** of an acute hospital closure.

### Key Finding: 31 Tracts in the Immediate Closure Shock Zone
- **Niagara County (Rural):** 9 tracts within 25 km of Eastern Niagara Hospital (0.86 km to 24.3 km).
- **Chautauqua County (Rural):** 6 tracts within 25 km of TLC Lakeshore Hospital (17.9 km to 22.4 km).
- **Bronx County (Urban Comparator):** 16 tracts within 25 km of the Westchester deactivation.

### Granular Inspection of Highest-Impact Rural Shock Tracts:

| Census Tract GEOID | County | Nearest Closed Facility | Dist to Closure | Unserved BSL Share | Households No Vehicle | Dist to Active Safety-Net | Checkup Gap (vs State Mean) | Poverty Rate |
|---|---|---|:---:|:---:|:---:|:---:|:---:|:---:|
| **36063023800** | Niagara | Eastern Niagara Lockport | **0.86 km** | 26.72% | 7.37% | 24.39 km | **+1.36 pts** | 16.81% |
| **36063023700** | Niagara | Eastern Niagara Lockport | **1.22 km** | 23.92% | **19.81%** | 25.67 km | **+1.46 pts** | **26.52%** |
| **36063023600** | Niagara | Eastern Niagara Lockport | **2.69 km** | 18.85% | 8.10% | 27.53 km | **+1.56 pts** | 19.75% |
| **36013035500** | Chautauqua | TLC Lakeshore Hospital | **17.91 km** | 21.27% | **23.99%** | **107.34 km** | **+0.46 pts** | **20.51%** |
| **36013035400** | Chautauqua | TLC Lakeshore Hospital | **18.07 km** | 23.88% | **22.19%** | **106.07 km** | **+1.56 pts** | **34.37%** |
| **36013035700** | Chautauqua | TLC Lakeshore Hospital | **19.56 km** | 18.72% | **13.34%** | **106.47 km** | **+0.56 pts** | **21.64%** |
| **36063023200** | Niagara | Eastern Niagara Lockport | **22.89 km** | 25.04% | **21.86%** | 45.29 km | **+0.26 pts** | 14.39% |

### Why Virtual Telehealth Alone Fails in These Tracts:
- **Broadband Barrier:** Between **18.7% and 26.7%** of serviceable locations lack standard 25/3 Mbps wireline broadband. High-definition interactive video telehealth cannot be delivered reliably over congested satellite or sub-broadband DSL.
- **Physical Isolation:** In Chautauqua tracts (36013035400, 36013035500), the nearest remaining statutory safety-net clinic is **over 106 km away**, while **over 22% of households have no vehicle**.
- **Result:** These tracts meet the strict clinical and geographic definition of **"Double-Jeopardy Offline Deserts"**.

---

## 4. Multi-Dimensional Correlation Matrix

Pearson correlations across health utilization, spatial isolation, and digital infrastructure:

```
                         Dist to Closure    Checkup Gap    Diabetes %    Unserved BSL    No Vehicle    Safety-Net Dist
Dist to Closure (km)              1.000          0.131        -0.378           0.354        -0.484             -0.170
Checkup Gap (pts)                 0.131          1.000        -0.081          -0.138         0.120              0.032
Diabetes %                       -0.378         -0.081         1.000          -0.313         0.728             -0.167
Unserved BSL Share                0.354         -0.138        -0.313           1.000        -0.724              0.462
No Vehicle Share                 -0.484          0.120         0.728          -0.724         1.000             -0.401
Nearest Safety-Net (km)          -0.170          0.032        -0.167           0.462        -0.401              1.000
```

### Statistical Insights:
1. **Unserved BSL vs. Safety-Net Distance (\(r = +0.462\)):** Rural tracts with low broadband infrastructure also face greater travel distances to safety-net healthcare providers.
2. **Vehicle Scarcity vs. Chronic Illness (\(r = +0.728\)):** Communities with high vehicle poverty experience drastically elevated diabetes and chronic disease burdens, making access to routine checkups an acute necessity.
3. **Distance to Closure vs. Unserved Broadband (\(r = +0.354\)):** Both closed facilities and active clinics cluster in more populated corridors; remote rural areas face severe broadband voids while remaining hours away from regional care hubs.

---

## 5. Distance Buffering: Health & Infrastructure Trends

Grouping tracts into distance tiers from the nearest hospital closure:

```
Closure Buffer Tier              Tracts   Mean Checkup Gap   Unserved BSL   No Vehicle   Safety-Net Dist
------------------------------------------------------------------------------------------------------
0 - 15 km (Direct Shock)              6         +0.09 pts         23.2%        10.4%           25.58 km
15 - 30 km (Periphery Shock)         31         +0.13 pts         16.1%        46.6%           32.75 km
30 - 60 km (Regional Reach)          17         -0.27 pts         24.6%        25.5%           83.58 km
60 - 200 km (Catskills Distant)       9         -1.41 pts         23.0%         7.8%           34.58 km
200 km+ (Adirondacks/North)          27         +0.48 pts         23.9%        10.5%           29.68 km
```

*Note on Periphery Shock (15–30 km):* Contains the 16 Bronx comparator tracts where vehicle poverty is high (69%) but active clinic proximity is immediate (1.1 km), highlighting the sharp contrast between rural transit deserts and dense urban transit corridors.

---

## 6. Actionable Policy Recommendations for Track 1

Based on the empirical findings, state broadband and rural health capital should be allocated according to a four-tier decision framework:

1. **For Closure Shock Zone + Double-Jeopardy Tracts (e.g., Chautauqua 36013035400, Niagara 36063023700):**
   - **Intervention:** **Mobile Health Clinic Vans** paired with high-gain satellite uplinks (Starlink/LEO).
   - **Rationale:** Virtual care fails because households have neither wireline internet nor vehicles to travel the 100+ km to remaining clinics. Physical mobile care directly restores primary care delivery.
2. **For High-Unserved Broadband Rural Tracts with Vehicle Ownership (e.g., Delaware & Franklin Counties):**
   - **Intervention:** **Wireline Broadband Subsidies / BEAD Fiber Expansion**.
   - **Rationale:** Households have private transportation but lack home wireline broadband. Investing in fiber enables chronic care telemedicine in the home.
3. **For High Cellular Coverage / Device-Constrained Tracts:**
   - **Intervention:** **Cellular Tablet Lending Kits**.
   - **Rationale:** Existing mobile tower coverage is strong, but low household incomes prevent tablet ownership. Lending pre-configured medical tablets unlocks immediate telehealth visits.
4. **For Closure-Adjacent Communities with Anchor Institutions:**
   - **Intervention:** **Community Telehealth Kiosks** stationed in public libraries, municipal centers, or surviving outpatient clinics.
   - **Rationale:** Provides high-speed private clinical videoconferencing in the immediate town center without requiring in-home fiber infrastructure.
