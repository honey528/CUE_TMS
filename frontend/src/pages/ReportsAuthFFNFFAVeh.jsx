import ReportPage from "../components/ReportPage";

const COLUMNS = [
  { key: "gnlSpl",      label: "GNL SPL" },
  { key: "vehicleType", label: "VEHICLE TYPE" },
  { key: "ff",          label: "FF" },
  { key: "nff",         label: "NFF" },
  { key: "total",       label: "TOTAL" },
];

async function fetchData(fromDate, toDate) {
  await new Promise((r) => setTimeout(r, 700));
  return [];
}

export default function ReportsAuthFFNFFAVeh() {
  return (
    <ReportPage
      title="ALL INDIA AUTHORISATION FF NFF A VEH"
      columns={COLUMNS}
      fetchData={fetchData}
    />
  );
}
