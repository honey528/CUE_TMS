import { useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import Sidebar from "./components/Sidebar";
import Header from "./components/Header";
import AppRoutes from "./routes/AppRoutes";
import ScrollToTop from "./components/ScrollToTop";
import ErrorBoundary from "./components/ErrorBoundary";
import Login from "./pages/Login";
import "./components/Sidebar.css";
import "./components/Header.css";
import bgImage from "./assets/bg-form-img.png";

const AUTH_STORAGE_KEY = "cue_tms_auth";

function App() {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(
    () => localStorage.getItem(AUTH_STORAGE_KEY) === "true"
  );
  const mainRef = useRef(null);

  const handleLoginSuccess = () => {
    localStorage.setItem(AUTH_STORAGE_KEY, "true");
    setIsAuthenticated(true);
    // Always land on the Dashboard right after signing in, regardless of
    // whatever URL happened to be in the address bar (e.g. a bookmarked
    // deep link to a specific module) - a fresh login should always start
    // from the overview, not wherever the browser tab was last pointed.
    navigate("/dashboard", { replace: true });
  };

  const handleLogout = () => {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    setIsAuthenticated(false);
  };

  if (!isAuthenticated) {
    return <Login onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    // Header spans the full browser width across the top; the sidebar
    // + main content row sits below it (sidebar no longer runs the full
    // viewport height beside the header - it starts after the header).
    <div style={{ display: "flex", flexDirection: "column", height: "100vh", overflow: "hidden" }}>
      <Header onLogout={handleLogout} />
      <div style={{ flex: 1, display: "flex", minHeight: 0 }}>
        <Sidebar isOpen={sidebarOpen} onToggle={() => setSidebarOpen((prev) => !prev)} />
        <main
          ref={mainRef}
          style={{
            flex: 1,
            backgroundImage: `url(${bgImage})`,
            backgroundSize: "cover",
            backgroundPosition: "center",
            backgroundAttachment: "fixed",
            padding: "12px 24px 24px 24px",
            overflowY: "auto",
            minWidth: 0,
          }}
        >
          <ScrollToTop scrollRef={mainRef} />
          <ErrorBoundary>
            <AppRoutes />
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}

export default App;