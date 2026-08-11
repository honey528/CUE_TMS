import ReportPage from "../components/ReportPage";

const COLUMNS = [
  { key: "prf",        label: "PRF" },
  { key: "prfName",    label: "PRF NAME" },
  { key: "mct",        label: "MCT" },
  { key: "ff",         label: "FF" },
  { key: "nff",        label: "NFF" },
  { key: "total",      label: "TOTAL" },
  { key: "reservePct", label: "RESERVE (%)" },
  { key: "grandTotal", label: "GRAND TOTAL" },
];

async function fetchData(fromDate, toDate) {
  await new Promise((r) => setTimeout(r, 700));
  return [];
}

export default function ReportsUnitEntitlementWithRsv() {
  return (
    <ReportPage
      title="ALL INDIA UNIT ENTITLEMENT OF B VEH WITH RSV FF NFF"
      columns={COLUMNS}
      fetchData={fetchData}
    />
  );
}
