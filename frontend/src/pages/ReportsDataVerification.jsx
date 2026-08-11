import ReportPage from "../components/ReportPage";

const COLUMNS = [
  { key: "armCode",      label: "ARM CODE" },
  { key: "armName",      label: "ARM NAME" },
  { key: "wepeNo",       label: "WE/PE NO" },
  { key: "unitType",     label: "UNIT TYPE" },
  { key: "forceType",    label: "FORCE TYPE" },
  { key: "modification", label: "MODIFICATION" },
  { key: "prf",          label: "PRF" },
  { key: "mct",          label: "MCT" },
  { key: "nomenclature", label: "NOMENCLATURE" },
  { key: "ue",           label: "UE" },
  { key: "noOfUnit",     label: "NO OF UNIT" },
  { key: "totalAuth",    label: "TOTAL AUTH" },
];

async function fetchData(fromDate, toDate) {
  await new Promise((r) => setTimeout(r, 700));
  return [];
}

export default function ReportsDataVerification() {
  return (
    <ReportPage
      title="DATA VERIFICATION REPORT"
      columns={COLUMNS}
      fetchData={fetchData}
    />
  );
}
