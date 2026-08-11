import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Bell, LogOut, User } from "lucide-react";
import ArmyEmblem from "./ArmyEmblem";
import { formatDateTime } from "../utils/dateFormat";

// No real notification feed exists yet, so this stays honest: 0 by
// default renders as a plain bell with no badge at all, rather than a
// fabricated unread count. Pass a real number in once notifications are
// wired up to an actual backend source.
function Header({ notificationCount = 0, onLogout }) {
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const handleLogout = () => {
    if (onLogout) onLogout();
  };

  return (
    <header className="app-header">
      <Link to="/dashboard" className="app-header-brand" title="Go to Dashboard">
        <span className="app-header-emblem">
          <ArmyEmblem size={24} />
        </span>
        <div className="app-header-brand__text">
          <span className="app-header-brand__title">CUE-TMS</span>
          <span className="app-header-brand__sub">Transport Management System</span>
        </div>
        <span className="app-header-version" title="Design system version">MISO 5.0</span>
      </Link>

      {/* Fixed banner text - deliberately does NOT change when navigating
          between modules (unlike a per-page breadcrumb/title would). */}
      <h2 className="app-header-heading">Management Information System Organisation MISO 5.0</h2>

      <div className="app-header-right">
        <span className="header-datetime">{formatDateTime(now)}</span>

        <button className="header-icon-btn" aria-label="Notifications" title="Notifications">
          <Bell size={17} />
          {notificationCount > 0 && <span className="header-icon-btn__dot" />}
        </button>

        <span className="header-avatar" title="Signed in">
          <User size={16} />
        </span>

        <button className="logout-button" onClick={handleLogout}>
          <span>Logout</span>
          <LogOut size={15} />
        </button>
      </div>
    </header>
  );
}

export default Header;
