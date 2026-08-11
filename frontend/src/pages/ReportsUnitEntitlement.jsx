import ReportPage from "../components/ReportPage";

const COLUMNS = [
  { key: "prf",          label: "PRF" },
  { key: "mct",          label: "MCT" },
  { key: "nomenclature", label: "NOMENCLATURE" },
  { key: "ue",           label: "UE" },
];

async function fetchData(fromDate, toDate) {
  await new Promise((r) => setTimeout(r, 700));
  return [];
}

export default function ReportsUnitEntitlement() {
  return (
    <ReportPage
      title="ALL INDIA UNIT ENTITLEMENT OF B VEH W/O RESERVE"
      columns={COLUMNS}
      fetchData={fetchData}
    />
  );
}
