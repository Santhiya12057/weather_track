# RouteWise — Intelligent Weather-Aware Truck Routing

RouteWise is a full-stack weather-aware truck routing platform built for the Spotter Full Stack Developer assessment. It generates up to three real-world truck route alternatives using OpenRouteService, interpolates mileage-based weather checkpoints along actual road geometries, matches Open-Meteo hourly forecasts to each checkpoint's estimated local arrival time, applies wind/rain/snow and gross truck load rules, and recommends the safest corridor using lexicographical safety priority.

---

## Features

- **Location Geocoding & Autocomplete**: Real-world origin/destination search and coordinate resolution powered by OpenStreetMap Nominatim.
- **Multi-Alternative Truck Routing**: Requests up to 3 genuine `driving-hgv` route alternatives from OpenRouteService (strictly deduplicated; never fabricates or duplicates missing routes).
- **Exact Geometry Checkpointing**: Interpolates geographic checkpoints at selectable `10`, `25`, or `50` mile intervals along the route polyline, always including origin and destination.
- **Arrival-Time Weather Matching**: Computes elapsed travel time to each checkpoint (using step durations when available, or distance-proportional interpolation), converts timezones accurately, and samples the nearest Open-Meteo hourly forecast. Missing forecast hours are marked explicitly and never silently zeroed.
- **Spotter Weather & Load Risk Engine**:
  - Classifies wind speed (mph), rainfall (in/hr), and snowfall (in/hr) without pre-rounding.
  - Enforces strict greater-than load escalation rules (`> 30,000 lb` at `45–54 mph`, `> 40,000 lb` at `35–44 mph`, and `≥ 55 mph` for all loads).
  - Aggregates non-overlapping segment miles per risk category and computes distance-weighted average risk.
- **Lexicographical Recommendation Engine**: Excludes `No Travel` routes when any safe alternative exists, then compares safe routes by:
  1. Fewest Severe-risk miles
  2. Fewest High-risk miles
  3. Lowest distance-weighted average risk score
  4. Shortest travel duration
- **Interactive Map & Weather Heatmap**: Leaflet map with OpenStreetMap tiles, route highlighting, risk-colored corridor heatmap segments, and detailed checkpoint popups.
- **Interactive 0–48 Hour Forecast Slider**: Recalculates checkpoint weather, load escalations, route comparisons, and recommendations in Django for departure offsets (`+0h` to `+48h`) or simultaneous corridor snapshots.
- **Analytics Dashboard**: Recharts visualizations for wind speed, rainfall, snowfall, checkpoint risk distribution, and risk-miles comparison.

---

## Technology Stack

- **Frontend**: React 18, Vite, JavaScript, Tailwind CSS, React Router, Leaflet / React Leaflet, Recharts, Lucide React, Axios
- **Backend**: Python 3.12, Django, Django REST Framework, django-cors-headers, python-dotenv, Requests, Gunicorn, WhiteNoise
- **External APIs**:
  - [OpenRouteService](https://openrouteservice.org/) (Heavy Goods Vehicle Directions API v2)
  - [OpenStreetMap Nominatim](https://nominatim.openstreetmap.org/) (Geocoding & Autocomplete)
  - [Open-Meteo](https://open-meteo.com/) (Hourly Weather Forecast API)

---

## Folder Structure

```text
weather_track/
├── backend/
│   ├── config/
│   │   ├── settings.py
│   │   ├── urls.py
│   │   ├── wsgi.py
│   │   └── asgi.py
│   ├── routing/
│   │   ├── services/
│   │   │   ├── analysis_service.py
│   │   │   ├── checkpoint_service.py
│   │   │   ├── geocoding.py
│   │   │   ├── recommendation_service.py
│   │   │   ├── risk_service.py
│   │   │   ├── route_service.py
│   │   │   └── weather_service.py
│   │   ├── exceptions.py
│   │   ├── serializers.py
│   │   ├── tests.py
│   │   ├── urls.py
│   │   └── views.py
│   ├── .env.example
│   ├── manage.py
│   ├── Procfile
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── CheckpointPopup.jsx
│   │   │   ├── ErrorBoundary.jsx
│   │   │   ├── ErrorMessage.jsx
│   │   │   ├── ForecastSlider.jsx
│   │   │   ├── Header.jsx
│   │   │   ├── LoadingState.jsx
│   │   │   ├── RiskChart.jsx
│   │   │   ├── RouteCard.jsx
│   │   │   ├── RouteComparison.jsx
│   │   │   ├── RouteForm.jsx
│   │   │   ├── RouteMap.jsx
│   │   │   ├── Sidebar.jsx
│   │   │   └── WeatherHeatmap.jsx
│   │   ├── hooks/
│   │   │   └── useRouteAnalysis.js
│   │   ├── pages/
│   │   │   ├── About.jsx
│   │   │   ├── Dashboard.jsx
│   │   │   ├── RouteAnalysisPage.jsx
│   │   │   ├── RoutePlannerPage.jsx
│   │   │   └── WeatherForecastPage.jsx
│   │   ├── services/
│   │   │   └── api.js
│   │   ├── utils/
│   │   │   └── formatters.js
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── .env.example
│   ├── package.json
│   ├── tailwind.config.js
│   ├── vercel.json
│   └── vite.config.js
├── .gitignore
└── README.md
```

---

## API Key & Environment Variable Setup

### 1. Obtain an OpenRouteService API Key
1. Create a free developer account at [https://openrouteservice.org/dev/#/signup](https://openrouteservice.org/dev/#/signup).
2. Generate a standard token (`ORS_API_KEY`).
3. Nominatim and Open-Meteo do not require API keys (Nominatim requires a descriptive `User-Agent`, configured via `NOMINATIM_USER_AGENT`).

### 2. Backend Environment (`backend/.env`)
Copy `backend/.env.example` to `backend/.env`:

```env
DJANGO_SECRET_KEY=replace-with-a-secure-random-secret-key
DJANGO_DEBUG=True
DJANGO_ALLOWED_HOSTS=localhost,127.0.0.1
CORS_ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
ORS_API_KEY=your_openrouteservice_api_key_here
ORS_BASE_URL=https://api.heigit.org/openrouteservice
NOMINATIM_BASE_URL=https://nominatim.openstreetmap.org
NOMINATIM_USER_AGENT=RouteWise/1.0 (contact@routewise.example)
OPEN_METEO_BASE_URL=https://api.open-meteo.com
REQUEST_TIMEOUT_SECONDS=20
```

### 3. Frontend Environment (`frontend/.env`)
Copy `frontend/.env.example` to `frontend/.env`:

```env
VITE_API_BASE_URL=http://localhost:8000/api
```

---

## Local Installation & Running the App

### Backend (Django)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
# Edit backend\.env to set ORS_API_KEY
python manage.py migrate
python manage.py runserver 8000
```

### Frontend (React + Vite)
```powershell
cd frontend
npm install
copy .env.example .env
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health/` | Service health check and `ors_configured` boolean status |
| `GET` | `/api/config/` | Public configuration (intervals, forecast horizon, risk scale, units) |
| `GET` | `/api/geocode/?q=...` | Location autocomplete proxy via OpenStreetMap Nominatim |
| `GET` | `/api/forecast/?lat=...&lon=...&hours=48` | 48-hour converted Open-Meteo hourly forecast for a coordinate |
| `POST` | `/api/routes/analyze/` | Geocode endpoints, generate routes, sample weather, compute risks & recommendation |
| `POST` | `/api/routes/forecast-slice/` | Recalculate checkpoint risks and recommendation for a `0–48h` slider offset |

---

## Risk Calculation Methodology

Open-Meteo units are converted prior to classification (`mph = km/h * 0.621371`, `rain_in = mm / 25.4`, `snow_in = cm / 2.54`) without pre-rounding.

| Risk Level (Score) | Wind Speed | Rainfall | Snowfall |
| :--- | :--- | :--- | :--- |
| **Low (1)** | `< 25 mph` | `< 0.10 in/hr` | `< 0.5 in/hr` |
| **Moderate (2)** | `25 to < 35 mph` | `0.10 to < 0.25 in/hr` | `0.5 to < 1.0 in/hr` |
| **High (3)** | `35 to < 45 mph` | `0.25 to < 0.50 in/hr` | `1.0 to < 2.0 in/hr` |
| **Severe (4)** | `45 to < 55 mph` | `0.50 to 1.00 in/hr` | `2.0 to 3.0 in/hr` |
| **No Travel (5)** | `>= 55 mph` | `> 1.00 in/hr` | `> 3.0 in/hr` |

### Load-Based Wind Escalation Rules
- `wind >= 55 mph` → **No Travel** for every load.
- `45 <= wind < 55 mph` AND `load_weight > 30,000 lb` → **No Travel**.
- `35 <= wind < 45 mph` AND `load_weight > 40,000 lb` → **Severe**.

The final checkpoint risk is `max(wind_risk, rain_risk, snow_risk, load_risk)`. Each checkpoint `i` maps its risk to the segment `[d_i, d_{i+1}]` so risk miles sum cleanly to total route distance without double counting, and average risk is distance-weighted.

---

## Testing

Run the Django unit and API integration tests:

```powershell
cd backend
.\.venv\Scripts\python.exe manage.py test routing -v 2
```

Verify the frontend production build:

```powershell
cd frontend
npm run build
```

---

## Deployment Notes (Render + Vercel)

- **Backend on Render**:
  - Root Directory: `backend`
  - Build Command: `pip install -r requirements.txt && python manage.py collectstatic --noinput && python manage.py migrate`
  - Start Command: `gunicorn config.wsgi:application --bind 0.0.0.0:$PORT`
  - Environment Variables: `DJANGO_SECRET_KEY`, `DJANGO_DEBUG=False`, `DJANGO_ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`, `ORS_API_KEY`
- **Frontend on Vercel**:
  - Root Directory: `frontend`
  - Build Command: `npm run build`
  - Output Directory: `dist`
  - Environment Variable: `VITE_API_BASE_URL=https://<your-render-backend>.onrender.com/api`

---

## Known Limitations

- Public OpenRouteService enforces distance caps (~100 km) on its native `alternative_routes` parameter; for longer corridors, RouteWise falls back to distinct ORS route preferences (`recommended`, `shortest`, and toll/highway avoidance) and strictly deduplicates results rather than fabricating duplicates.
- Open-Meteo provides hourly forecast coverage up to 16 days ahead; departure dates beyond that horizon report explicit forecast unavailability rather than zeroed weather values.
- Nominatim public endpoints enforce a 1-request-per-second usage policy; RouteWise caches autocomplete and geocoding responses to minimize requests.
