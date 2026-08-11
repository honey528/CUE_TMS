import ReportPage from "../components/ReportPage";

const COLUMNS = [
  { key: "prf",          label: "PRF" },
  { key: "mct",          label: "MCT" },
  { key: "nomenclature", label: "NOMENCLATURE" },
  { key: "year2",        label: "2026" },
  { key: "year1",        label: "2025" },
  { key: "incrDecr",     label: "INCR/DECR" },
];

async function fetchData(fromDate, toDate) {
  await new Promise((r) => setTimeout(r, 700));
  return [];
}

export default function ReportsUnitEntitlementIncrDecr() {
  return (
    <ReportPage
      title="ALL INDIA UNIT ENTITLEMENT OF B VEH INCR/DECR"
      columns={COLUMNS}
      fetchData={fetchData}
    />
  );
}
