import { Link, useLocation } from "react-router-dom";
import { Menu, X } from "lucide-react";
import { menuItems } from "../utils/navigation";

function Sidebar({ isOpen, onToggle }) {
  const location = useLocation();

  return (
    <aside className={"sidebar" + (isOpen ? "" : " sidebar-collapsed")}>
      <div className="sidebar-header">
        <div className="sidebar-header-top">
          {isOpen && (
            <div>
            
              <h1 className="sidebar-title">CUE-TMS</h1>
            </div>
          )}
          <button
            className="hamburger-btn"
            onClick={onToggle}
            aria-label={isOpen ? "Collapse sidebar" : "Expand sidebar"}
          >
            {isOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      <nav className="sidebar-nav">
        {menuItems.map((item) => {
          const Icon = item.icon;
          // Several modules now live under /module/:tab (Capture/Search,
          // Authorise/Search, etc. - see AppRoutes.jsx) instead of a single
          // bare path, so an exact match would drop the highlight as soon
          // as the user switched tabs. Prefix match keeps it lit for any
          // sub-path of that module.
          const isActive =
            location.pathname === item.path || location.pathname.startsWith(item.path + "/");
          return (
            <Link
              key={item.path}
              to={item.path}
              className={"sidebar-nav-item" + (isActive ? " active" : "")}
              title={!isOpen ? item.label : undefined}
            >
              <Icon size={18} />
              {isOpen && <span>{item.label}</span>}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}

export default Sidebar;