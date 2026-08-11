import axios from "axios";

// API base URL is set via environment variable so that the same build can
// target local (http://localhost:8000) or staging (http://131.3.54.120)
// without any source-code changes.
//   Local  : set VITE_API_BASE_URL=http://localhost:8000 in .env.local
//   Staging: set VITE_API_BASE_URL=http://131.3.54.120   in .env.staging
const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "http://localhost:8000",
  headers: {
    "Content-Type": "application/json",
  },
});

export default api;