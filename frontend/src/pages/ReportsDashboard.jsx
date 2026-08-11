import { Link } from "react-router-dom";
import { 
  BarChart4, 
  FileSearch, 
  CarFront, 
  Truck, 
  FileBarChart,
  Target,
  Database,
  ClipboardList,
  FileText
} from "lucide-react";
import "./ReportsDashboard.css";

const REPORTS = [
  {
    title: "All India Authorisation of B Vehicle - Command Wise",
    path: "/reports-command-wise",
    desc: "Generate command-wise authorization reports for B Vehicles.",
    icon: BarChart4
  },
  {
    title: "All India Authorisation FF NFF B Veh",
    path: "/reports-ff-nff",
    desc: "View field and non-field formation breakdown of B Vehicles.",
    icon: Target
  },
  {
    title: "All India Authorisation FF NFF A Veh",
    path: "/reports-ff-nff-a-veh",
    desc: "View field and non-field formation breakdown of A Vehicles.",
    icon: Target
  },
  {
    title: "All India Unit Entitlement of B Veh With Rsv FF NFF",
    path: "/reports-ue-with-rsv",
    desc: "Analyze unit entitlements including reserves and field formations.",
    icon: Truck
  },
  {
    title: "Data Verification Report",
    path: "/reports-data-verification",
    desc: "Verify data integrity across various unit types and forces.",
    icon: ClipboardList
  },
  {
    title: "All India Unit Entitlement of B Veh W/O Reserve",
    path: "/reports-ue",
    desc: "Analyze unit entitlements excluding reserves for B Vehicles.",
    icon: Truck
  },
  {
    title: "All India Unit Entitlement of B Veh Incr/Decr",
    path: "/reports-ue-incr-decr",
    desc: "Track increases and decreases in B Vehicle unit entitlements.",
    icon: FileBarChart
  },
  {
    title: "All India Auth of A Vehicle",
    path: "/reports-auth-a-vehicles",
    desc: "Generate authorization reports for A Vehicles.",
    icon: CarFront
  },
  {
    title: "All India Authorisation of A Vehicles - Command Wise",
    path: "/reports-auth-a-vehicles-command-wise",
    desc: "Generate command-wise authorization reports for A Vehicles.",
    icon: CarFront
  },
  {
    title: "UE TPT Report",
    path: "/ue-tpt-report",
    desc: "Comprehensive UE Transport detailed reporting.",
    icon: Database
  },
  {
    title: "Custom Query",
    path: "/custom-query",
    desc: "Build custom parameterized queries across vehicle datasets.",
    icon: FileSearch
  },
  {
    title: "Capture Second/Third Line TPT",
    path: "/capture-second-third-line",
    desc: "Capture and manage second and third line transport entitlement data.",
    icon: FileText
  },
  {
    title: "All India Auth A Vehicle (Command Layout)",
    path: "/reports-auth-a-vehicles-new",
    desc: "View authorization of A vehicles with detailed command breakdown.",
    icon: CarFront
  }
];

export default function ReportsDashboard() {
  return (
    <div className="reports-dashboard rise-in">
      
      <div className="reports-dashboard-header">
        <h1>Reports Central</h1>
        <p>Select a report module below to begin data analysis and extraction.</p>
      </div>

      <div className="reports-grid">
        {REPORTS.map((report) => (
          <Link key={report.path} to={report.path} className="report-card">
            <div className="report-card-icon">
              <report.icon size={24} strokeWidth={2.5} />
            </div>
            <h3 className="report-card-title">{report.title}</h3>
            <p className="report-card-desc">{report.desc}</p>
          </Link>
        ))}
      </div>

    </div>
  );
}
