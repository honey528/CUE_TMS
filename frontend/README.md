# CUE TMS Frontend

React + Vite frontend for the CUE Transport Management System (TMS).

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | React 19 |
| Build Tool | Vite |
| Routing | React Router v7 |
| HTTP Client | Axios |
| Charts | Recharts |
| Icons | Lucide React |

---

## File Structure

```
cue-tms-frontend/
├── public/                  # Static assets served as-is
├── src/
│   ├── assets/              # Images, fonts, and other static assets
│   ├── components/          # Shared/reusable UI components
│   ├── hooks/               # Custom React hooks
│   ├── pages/               # Page-level components (one per module)
│   ├── routes/              # React Router route definitions
│   ├── services/            # API service layer (Axios calls per module)
│   │   ├── api.js           # Axios instance — reads VITE_API_BASE_URL
│   │   ├── captureTitleService.js
│   │   ├── standardAuthService.js
│   │   ├── incDecNotesService.js
│   │   ├── transportModificationService.js
│   │   ├── inlieuService.js
│   │   ├── copyWePeService.js
│   │   ├── vettingService.js
│   │   ├── linkDelinkService.js
│   │   └── dashboardService.js
│   ├── styles/              # Global and module-level CSS
│   ├── utils/               # Shared helper functions
│   ├── App.jsx              # Root component with routing
│   └── main.jsx             # Application entry point
├── .env.local               # Local environment variables (gitignored)
├── .env.staging             # Staging environment variables (gitignored)
├── index.html               # HTML entry point
├── vite.config.js           # Vite configuration
└── package.json             # Dependencies and scripts
```

---

## Environment Configuration

The API base URL is controlled by `VITE_API_BASE_URL`.

### `.env.local` (local development)
```env
VITE_API_BASE_URL=http://localhost:8000
```

### `.env.staging` (staging / production server)
```env
VITE_API_BASE_URL=http://131.3.54.120
```

> **Vite env file precedence:** `.env.local` is loaded automatically during `vite dev`.  
> For staging builds, use the `--mode` flag: `vite build --mode staging` (requires `.env.staging`).

| Variable | Local | Staging |
|----------|-------|---------|
| `VITE_API_BASE_URL` | `http://localhost:8000` | `http://131.3.54.120` |

---

## Setup & Run

### 1. Install dependencies

```bash
npm install
```

### 2. Start the local development server

Ensure the backend is running at `http://localhost:8000`, then:

```bash
npm run dev
```

The app will be available at [http://localhost:5173](http://localhost:5173).

### 3. Build for production (local)

```bash
npm run build
```

Output is placed in the `dist/` folder.

### 4. Build for staging / server deployment

```bash
npm run build -- --mode staging
```

This loads `.env.staging` so the built bundle points to `http://131.3.54.120/`.

### 5. Preview the production build locally

```bash
npm run preview
```

---

## Available Scripts

| Script | Description |
|--------|-------------|
| `npm run dev` | Start Vite dev server with HMR |
| `npm run build` | Build optimised production bundle (local env) |
| `npm run build -- --mode staging` | Build for staging environment |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Run ESLint |
