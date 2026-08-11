import ReportPage from "../components/ReportPage";

const COLUMNS = [
  { key: "vehicalType", label: "VEHICLE TYPE" },
  { key: "ff",          label: "FF" },
  { key: "nff",         label: "NFF" },
  { key: "total",       label: "TOTAL" },
];

async function fetchData(fromDate, toDate) {
  await new Promise((r) => setTimeout(r, 700));
  return [];
}

export default function ReportsAuthAVehicles() {
  return (
    <ReportPage
      title="ALL INDIA AUTH OF A VEHICLE"
      columns={COLUMNS}
      fetchData={fetchData}
    />
  );
}
