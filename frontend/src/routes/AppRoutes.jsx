import { Routes, Route, Navigate } from "react-router-dom";
import Dashboard from "../pages/Dashboard";
import CaptureTitle from "../pages/captureTitle";
import StandardAuthorisation from "../pages/standardAuthorisation";
import LinkDelink from "../pages/LinkDelink";
import ViewUnitEntitlement from "../pages/ViewUnitEntitlement";
import IncDecNotes from "../pages/IncDecNotes";
import TransportModification from "../pages/TransportModification";
import CopyWePe from "../pages/CopyWePe";
import TransportUeVetting from "../pages/TransportUeVetting";
import InLieuNotes from "../pages/InLieuNotes";
import Reports from "../pages/Reports";
import ReportsFFNFF from "../pages/ReportsFFNFF";
import ReportsUnitEntitlement from "../pages/ReportsUnitEntitlement";
import ReportsUnitEntitlementIncrDecr from "../pages/ReportsUnitEntitlementIncrDecr";
import ReportsAuthAVehicles from "../pages/ReportsAuthAVehicles";
import ReportsAuthAVehiclesNew from "../pages/ReportsAuthAVehiclesNew";
import CaptureSecondThirdLine from "../pages/CaptureSecondThirdLine";
import CustomQuery from "../pages/CustomQuery";
import UETptReport from "../pages/UETptReport";
import ReportsDashboard from "../pages/ReportsDashboard";
import ReportsAuthFFNFFAVeh from "../pages/ReportsAuthFFNFFAVeh";
import ReportsUnitEntitlementWithRsv from "../pages/ReportsUnitEntitlementWithRsv";
import ReportsDataVerification from "../pages/ReportsDataVerification";
import ReportsAuthAVehiclesCommandWise from "../pages/ReportsAuthAVehiclesCommandWise";





function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="/dashboard" element={<Dashboard />} />

      {/* Each of these 6 modules has its own Capture/Search (or
          Authorise/Search, or Link/De-Link/Search) tabs - previously just
          internal useState in the page component, so switching tabs never
          changed the URL and neither the browser back button nor a shared
          link could land you on a specific tab. The bare path now redirects
          to that module's default tab; the actual page renders off
          /:module/:tab, with the tab read via useParams inside each page
          component (see e.g. captureTitle.jsx). */}
      <Route path="/capture-title" element={<Navigate to="/capture-title/capture" replace />} />
      <Route path="/capture-title/:tab" element={<CaptureTitle />} />

      <Route path="/standard-authorisation" element={<Navigate to="/standard-authorisation/authorise" replace />} />
      <Route path="/standard-authorisation/:tab" element={<StandardAuthorisation />} />

      <Route path="/inc-dec-general-notes" element={<Navigate to="/inc-dec-general-notes/authorise" replace />} />
      <Route path="/inc-dec-general-notes/:tab" element={<IncDecNotes />} />

      <Route path="/transport-modification" element={<Navigate to="/transport-modification/authorise" replace />} />
      <Route path="/transport-modification/:tab" element={<TransportModification />} />

      <Route path="/in-lieu-notes" element={<Navigate to="/in-lieu-notes/authorise" replace />} />
      <Route path="/in-lieu-notes/:tab" element={<InLieuNotes />} />

      <Route path="/link-delink" element={<Navigate to="/link-delink/link" replace />} />
      <Route path="/link-delink/:tab" element={<LinkDelink />} />

      <Route path="/unit-entitlement" element={<ViewUnitEntitlement />} />
      <Route path="/copy-wepe" element={<CopyWePe />} />
      <Route path="/capture-second-third-line" element={<CaptureSecondThirdLine />} />
      <Route path="/ue-vetting" element={<TransportUeVetting />} />

      {/* Reports Central */}
      <Route path="/reports" element={<ReportsDashboard />} />
      <Route path="/reports-command-wise" element={<Reports />} />
      <Route path="/reports-ff-nff" element={<ReportsFFNFF />} />
      <Route path="/reports-ff-nff-a-veh" element={<ReportsAuthFFNFFAVeh />} />
      <Route path="/reports-ue-with-rsv" element={<ReportsUnitEntitlementWithRsv />} />
      <Route path="/reports-data-verification" element={<ReportsDataVerification />} />
      <Route path="/reports-ue" element={<ReportsUnitEntitlement />} />
      <Route path="/reports-ue-incr-decr" element={<ReportsUnitEntitlementIncrDecr />} />
      <Route path="/reports-auth-a-vehicles" element={<ReportsAuthAVehicles />} />
      <Route path="/reports-auth-a-vehicles-new" element={<ReportsAuthAVehiclesNew />} />
      <Route path="/reports-auth-a-vehicles-command-wise" element={<ReportsAuthAVehiclesCommandWise />} />
      <Route path="/custom-query" element={<CustomQuery />} />
      <Route path="/ue-tpt-report" element={<UETptReport />} />
    </Routes>
  );
}

export default AppRoutes;