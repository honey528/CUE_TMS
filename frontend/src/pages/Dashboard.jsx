import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { Link } from "react-router-dom";
import {
  FileText,
  Clock,
  CheckCircle2,
  XCircle,
  ClipboardCheck,
  RefreshCw,
  ArrowUpRight,
  Link2,
  ShieldCheck,
  ClipboardList,
  Truck,
  FileStack,
  Sparkles,
} from "lucide-react";
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { getDashboardSummary } from "../services/dashboardService";
import { menuItems } from "../utils/navigation";
import { useCountUp } from "../hooks/useCountUp";
import { usePrefersReducedMotion } from "../hooks/usePrefersReducedMotion";
import { formatDate as formatDDMMYY, formatTime } from "../utils/dateFormat";
import Toast from "../components/Toast";
import "./CaptureTitle.css";
import "./Dashboard.css";

const DOC_TYPE_COLORS = {
  WE: "#14568c",
  PE: "#2ea8d5",
  FE: "#6d5bd0",
  GSL: "#d98a2b",
};

// Each module gets its own icon + accent colour so the status breakdown
// reads as a set of distinct "departments" rather than one flat list -
// same six modules as MODULE_PATHS, just with a bit more visual identity.
// (Kept from the recharts redesign along with the chart itself below -
// `short` is only used by that chart's X axis labels.)
const MODULE_META = {
  capture_title: { path: "/capture-title", icon: FileText, color: "#4f6bfb", short: "Capture Title" },
  standard_auth: { path: "/standard-authorisation", icon: ShieldCheck, color: "#1ec8c8", short: "Standard Auth" },
  transport_modification: { path: "/transport-modification", icon: Truck, color: "#8b5cf6", short: "Modification" },
  inc_dec_notes: { path: "/inc-dec-general-notes", icon: ClipboardList, color: "#f59e0b", short: "Inc/Dec Notes" },
  in_lieu: { path: "/in-lieu-notes", icon: FileStack, color: "#7b8cfd", short: "In Lieu" },
  link_delink: { path: "/link-delink", icon: Link2, color: "#22c55e", short: "Link/De-Link" },
};

// Colours belong only to the Module Status Breakdown chart below - kept
// as their own local constants (rather than a page-wide theme object)
// since everything else on this page reverted back to the app's normal
// azure/saffron palette.
const CHART_TOTAL_COLOR = "#4f6bfb";
const CHART_APPROVED_COLOR = "#22c55e";

function useLiveClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    // 30s cadence - a live-feeling clock without re-rendering every second
    const id = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(id);
  }, []);
  return now;
}

function getGreeting(hour) {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

/* Recharts replays a chart's entrance animation on every re-render unless
   told otherwise - and hovering the chart to show its tooltip IS a
   re-render. This flips from true -> false right after the first paint
   and never back, so the draw-in animation plays exactly once per load. */
function useAnimateOnce() {
  const firstRenderRef = useRef(true);
  const shouldAnimate = firstRenderRef.current;
  useEffect(() => {
    firstRenderRef.current = false;
  }, []);
  return shouldAnimate;
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null;
  // The chart's X axis ticks show an abbreviated module name (fits
  // without overlapping); the tooltip should still show the full name,
  // which rides along on each data row as `label`.
  const fullLabel = payload[0]?.payload?.label || label;
  // "total" is drawn twice - once as the gradient Area fill, once as
  // its own point marker - so the same value could show up twice here.
  // Keep only the first entry per dataKey.
  const seenKeys = new Set();
  const uniquePayload = payload.filter((p) => {
    const k = p.dataKey || p.name;
    if (seenKeys.has(k)) return false;
    seenKeys.add(k);
    return true;
  });
  return (
    <div className="dash-tooltip">
      {fullLabel && <p className="dash-tooltip__label">{fullLabel}</p>}
      {uniquePayload.map((p) => (
        <div key={p.dataKey || p.name} className="dash-tooltip__row">
          <span className="dash-tooltip__dot" style={{ backgroundColor: p.payload?.color || p.color }} />
          <span className="dash-tooltip__key">{p.name}</span>
          <span className="dash-tooltip__value">{p.value}</span>
        </div>
      ))}
    </div>
  );
}

/* Smooth two-series gradient area/line chart - "Total" as a filled wave,
   "Approved" as a dashed comparison line riding underneath it. */
function ModuleStatusBarChart({ modules }) {
  const reduced = usePrefersReducedMotion();
  const animateOnce = useAnimateOnce();
  const playAnimation = animateOnce && !reduced;
  // Memoised so this stays the same array reference across re-renders
  // that don't actually change `modules` (e.g. a hover-driven re-render
  // elsewhere on the page) - Recharts otherwise treats a new array as
  // "the data changed" and redraws from scratch.
  const data = useMemo(
    () =>
      modules.map((m) => {
        const meta = MODULE_META[m.key] || {};
        return {
          label: m.label,
          shortLabel: meta.short || m.label,
          key: m.key,
          Pending: m.pending || 0,
          Approved: m.approved || 0,
          Rejected: m.rejected || 0,
          total: m.total || 0,
        };
      }),
    [modules]
  );

  return (
    <div className="dash-barchart">
      <div className="dash-barchart__legend">
        <span className="dash-barchart__legend-item">
          <span className="dash-barchart__dash" aria-hidden="true" />
          Total records
        </span>
        <span className="dash-barchart__legend-item">
          <span className="dash-barchart__dot" style={{ backgroundColor: CHART_APPROVED_COLOR }} />
          Approved
        </span>
      </div>

      <ResponsiveContainer width="100%" height={300}>
        <ComposedChart data={data} margin={{ top: 18, right: 16, bottom: 58, left: 4 }}>
          <defs>
            <linearGradient id="dashGradTotalArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={CHART_TOTAL_COLOR} stopOpacity={0.32} />
              <stop offset="100%" stopColor={CHART_TOTAL_COLOR} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--line-soft, #dfe9f4)" />
          <XAxis
            dataKey="shortLabel"
            interval={0}
            angle={-30}
            textAnchor="end"
            height={68}
            tick={{ fontSize: 11, fill: "var(--ink-soft, #54606c)", fontWeight: 600 }}
            axisLine={{ stroke: "var(--line, #cddcec)" }}
            tickLine={false}
          />
          <YAxis
            allowDecimals={false}
            width={28}
            tick={{ fontSize: 11, fill: "var(--ink-faint, #616d79)" }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip content={<ChartTooltip />} cursor={{ stroke: "var(--line, #cddcec)", strokeWidth: 1 }} />
          <Area
            type="monotone"
            dataKey="total"
            name="Total"
            stroke={CHART_TOTAL_COLOR}
            strokeWidth={3}
            fill="url(#dashGradTotalArea)"
            dot={{ r: 4, fill: CHART_TOTAL_COLOR, strokeWidth: 2, stroke: "#ffffff" }}
            activeDot={{ r: 6 }}
            isAnimationActive={playAnimation}
            animationDuration={900}
          />
          <Line
            type="monotone"
            dataKey="Approved"
            name="Approved"
            stroke={CHART_APPROVED_COLOR}
            strokeWidth={2}
            strokeDasharray="5 4"
            dot={false}
            activeDot={{ r: 5 }}
            isAnimationActive={playAnimation}
            animationDuration={900}
            animationBegin={150}
          />
        </ComposedChart>
      </ResponsiveContainer>

      <div className="dash-module-chips">
        {modules.map((module, i) => {
          const meta = MODULE_META[module.key] || {};
          const Icon = meta.icon || FileText;
          return (
            <Link to={meta.path || "#"} key={module.key} className="dash-module-chip" style={{ "--i": i }}>
              <span className="dash-module-chip__icon" style={{ background: meta.color || CHART_TOTAL_COLOR }}>
                <Icon size={13} />
              </span>
              <span className="dash-module-chip__label">{module.label}</span>
              <ArrowUpRight size={12} className="dash-module-chip__arrow" />
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function Donut({ segments, size = 240, stroke = 32 }) {
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  let cumulative = 0;

  return (
    <div className="dash-donut rise-in">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {total === 0 ? (
          <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--line-soft, #dfe9f4)" strokeWidth={stroke} />
        ) : (
          segments.map((seg) => {
            if (seg.value === 0) return null;
            const fraction = seg.value / total;
            const arcLength = fraction * circumference;
            const offset = -cumulative;
            cumulative += arcLength;
            return (
              <circle
                key={seg.label}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth={stroke}
                strokeDasharray={`${arcLength} ${circumference - arcLength}`}
                strokeDashoffset={offset}
                strokeLinecap="butt"
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
                className="dash-donut__seg"
              />
            );
          })
        )}
      </svg>
      <div className="dash-donut__center">
        <span className="dash-donut__center-value">{total}</span>
        <span className="dash-donut__center-label">Titles</span>
      </div>
    </div>
  );
}

/* ---------------------------- Stat cards ---------------------------- */

function StatCard({ icon: Icon, label, value, tone, delay }) {
  const animated = useCountUp(value, 900);
  return (
    <div className={"dash-stat dash-stat--" + tone + " rise-in"} style={{ animationDelay: delay }}>
      <div className="dash-stat__glow" aria-hidden="true" />
      <div className="dash-stat__top">
        <div className="dash-stat__icon">
          <Icon size={19} />
        </div>
      </div>
      <span className="dash-stat__value">{animated.toLocaleString()}</span>
      <span className="dash-stat__label">{label}</span>
    </div>
  );
}

/* --------------------------- Loading state --------------------------- */

function DashboardSkeleton() {
  return (
    <div className="capture-title-page dash-page">
      <div className="dash-skeleton dash-skeleton--hero" />
      <div className="dash-stat-row">
        {[0, 1, 2, 3, 4].map((i) => (
          <div className="dash-skeleton dash-skeleton--stat" key={i} />
        ))}
      </div>
      <div className="dash-grid-2">
        <div className="dash-skeleton dash-skeleton--panel" />
        <div className="dash-skeleton dash-skeleton--panel" />
      </div>
    </div>
  );
}

/* ------------------------------ Helpers ------------------------------ */

function formatDate(iso) {
  if (!iso) return "-";
  return `${formatDDMMYY(iso)} ${formatTime(iso)}`;
}

function formatUpdatedAt(date) {
  return formatTime(date);
}

/* ------------------------------ Main page ----------------------------- */

function Dashboard() {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const [toastVisible, setToastVisible] = useState(false);
  const clock = useLiveClock();

  const showToast = (message) => {
    setToastMessage(message);
    setToastVisible(true);
    setTimeout(() => setToastVisible(false), 3000);
  };

  const load = useCallback(async (isRefresh) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    // A manual refresh only clears the blocking full-page error state if
    // there's no data on screen yet - once the dashboard has successfully
    // loaded once, a refresh that fails shouldn't tear down everything
    // that's already showing (that was the actual bug: any refresh
    // failure replaced the whole dashboard with a bare "could not load"
    // screen, discarding perfectly good data still sitting in `summary`).
    if (!isRefresh) setError("");
    try {
      const data = await getDashboardSummary();
      setSummary(data);
      setLastUpdated(new Date());
      setHasLoadedOnce(true);
      setError("");
      if (isRefresh) showToast("Dashboard refreshed");
    } catch (err) {
      console.error("Failed to load dashboard summary:", err);
      if (isRefresh) {
        showToast("Failed to refresh dashboard. Please try again.");
      } else {
        setError("Could not load dashboard data. Please check the backend connection and try again.");
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    // setState can't be called synchronously at the top of an effect body
    // (react-hooks/set-state-in-effect) - deferring via a 0ms timer, same
    // workaround used elsewhere in this app (see InLieuNotes.jsx).
    const timer = setTimeout(() => load(false), 0);
    return () => clearTimeout(timer);
  }, [load]);

  if (loading && !hasLoadedOnce) {
    return <DashboardSkeleton />;
  }

  if (error) {
    return (
      <div className="capture-title-page dash-page">
        <h2 className="page-title">Dashboard</h2>
        <p className="page-subtitle">Overview</p>
        <div className="capture-form-card">
          <p className="results-placeholder">{error}</p>
          <div className="form-actions">
            <button className="btn btn-primary" onClick={() => load(false)}>
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  const { headline, modules, type_of_doc_breakdown, vetting, recent_titles, recent_links } = summary;
  const donutSegments = type_of_doc_breakdown.map((d) => ({
    label: d.type_of_doc,
    value: d.count,
    color: DOC_TYPE_COLORS[d.type_of_doc] || "#14568c",
  }));

  return (
    <div className="capture-title-page dash-page">
      <Toast message={toastMessage} visible={toastVisible} />

      <div className="dash-hero">
        <div className="dash-hero__orb dash-hero__orb--1" aria-hidden="true" />
        <div className="dash-hero__orb dash-hero__orb--2" aria-hidden="true" />
        <div className="dash-hero__grid" aria-hidden="true" />

        <div className="dash-hero__row">
          <div className="dash-hero__text">
            <span className="dash-hero__eyebrow">
              <Sparkles size={13} /> {getGreeting(clock.getHours())}
            </span>
            <h1 className="dash-hero__title">Dashboard</h1>
            <p className="dash-hero__subtitle">Live overview across every CUE-TMS module</p>
          </div>

          <div className="dash-hero__right">
            {lastUpdated && (
              <span className="dash-hero__updated">Updated {formatUpdatedAt(lastUpdated)}</span>
            )}
            <button className="dash-hero__refresh" onClick={() => load(true)} disabled={refreshing}>
              <RefreshCw size={15} className={refreshing ? "dash-spin" : ""} />
              {refreshing ? "Refreshing..." : "Refresh"}
            </button>
          </div>
        </div>
      </div>

      <div className="dash-stat-row">
        <StatCard icon={FileText} label="WE/PE Titles Captured" value={headline.total_titles} tone="accent" delay="0ms" />
        <StatCard icon={Clock} label="Pending Across All Modules" value={headline.total_pending} tone="warning" delay="60ms" />
        <StatCard icon={CheckCircle2} label="Approved Across All Modules" value={headline.total_approved} tone="success" delay="120ms" />
        <StatCard icon={XCircle} label="Rejected Across All Modules" value={headline.total_rejected} tone="danger" delay="180ms" />
        <StatCard icon={ClipboardCheck} label="Titles Vetted" value={headline.titles_vetted} tone="violet" delay="240ms" />
      </div>

      <div className="dash-grid-2">
        <div className="dash-panel-card dash-panel rise-in">
          <div className="dash-panel__head">
            <div>
              <h3 className="dash-panel__title">Module Status Breakdown</h3>
              <p className="dash-panel__desc">Total records and approved trend across every module</p>
            </div>
          </div>
          <ModuleStatusBarChart modules={modules} />
        </div>

        <div className="dash-side-col">
          <div className="dash-panel-card dash-panel rise-in">
            <div className="dash-panel__head">
              <div>
                <h3 className="dash-panel__title">Titles by Type of Document</h3>
              </div>
            </div>
            <div className="dash-doctype-row-wrap">
              <Donut segments={donutSegments} />
              <div className="dash-doctype-legend">
                {type_of_doc_breakdown.map((d) => (
                  <div className="dash-doctype-legend__item" key={d.type_of_doc}>
                    <span
                      className="dash-barchart__dot"
                      style={{ backgroundColor: DOC_TYPE_COLORS[d.type_of_doc] || "#14568c" }}
                    />
                    <span className="dash-doctype-legend__label">{d.type_of_doc}</span>
                    <span className="dash-doctype-legend__count">{d.count}</span>
                  </div>
                ))}
                {type_of_doc_breakdown.length === 0 && (
                  <p className="entitlement-empty">No WE/PE Titles captured yet.</p>
                )}
              </div>
            </div>
            <p className="dash-panel__footnote">
              {vetting.total_vetting_actions} total vetting action{vetting.total_vetting_actions === 1 ? "" : "s"} recorded.
            </p>
          </div>
        </div>
      </div>

      <div className="dash-grid-2">
        <div className="dash-panel-card dash-panel rise-in">
          <div className="dash-panel__head">
            <div>
              <h3 className="dash-panel__title">Recently Added WE/PE Titles</h3>
            </div>
          </div>
          {recent_titles.length === 0 ? (
            <p className="entitlement-empty">No records yet.</p>
          ) : (
            <ul className="dash-timeline">
              {recent_titles.slice(0, 4).map((t) => (
                <li key={t.id} className="dash-timeline__item">
                  <span className="dash-timeline__icon">
                    <FileText size={14} />
                  </span>
                  <div className="dash-timeline__content">
                    <span className="dash-recent-list__title">{t.we_pe_title || t.miso_we_pe_no || "NA"}</span>
                    <span className="dash-recent-list__meta">
                      {t.type_of_doc} &middot; {t.miso_we_pe_no || "NA"}
                    </span>
                  </div>
                  <span className={"status-badge status-" + t.status.toLowerCase()}>{t.status}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="dash-panel-card dash-panel rise-in">
          <div className="dash-panel__head">
            <div>
              <h3 className="dash-panel__title">
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <Link2 size={14} /> Recently Linked SUS
                </span>
              </h3>
            </div>
          </div>
          {recent_links.length === 0 ? (
            <p className="entitlement-empty">No links yet.</p>
          ) : (
            <ul className="dash-timeline">
              {recent_links.slice(0, 4).map((l) => (
                <li key={l.id} className="dash-timeline__item">
                  <span className="dash-timeline__icon">
                    <Link2 size={14} />
                  </span>
                  <div className="dash-timeline__content">
                    <span className="dash-recent-list__title">{l.sus_no}</span>
                    <span className="dash-recent-list__meta">
                      {l.miso_we_pe_no || "NA"} &middot; {formatDate(l.created_at)}
                    </span>
                  </div>
                  <span className={"status-badge status-" + l.status.toLowerCase()}>{l.status}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

export default Dashboard;
