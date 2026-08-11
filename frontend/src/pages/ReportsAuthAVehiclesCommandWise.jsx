import ReportPage from "../components/ReportPage";

const COLUMNS = [
  { key: "gnlSpl",          label: "GNL SPL" },
  { key: "vehicleDescType", label: "VEHICLE DESC TYPE" },
  { key: "cc",              label: "CC" },
  { key: "sc",              label: "SC" },
  { key: "wc",              label: "WC" },
  { key: "ec",              label: "EC" },
  { key: "nc",              label: "NC" },
  { key: "artrac",          label: "ARTRAC" },
  { key: "anc",             label: "ANC" },
  { key: "swc",             label: "SWC" },
  { key: "mod",             label: "MOD" },
  { key: "sfc",             label: "SFC" },
  { key: "un",              label: "UN" },
  { key: "total",           label: "TOTAL" },
];

async function fetchData(fromDate, toDate) {
  await new Promise((r) => setTimeout(r, 700));
  return [];
}

export default function ReportsAuthAVehiclesCommandWise() {
  return (
    <ReportPage
      title="ALL INDIA AUTHORISATION OF A VEHICLES - COMMAND WISE"
      columns={COLUMNS}
      fetchData={fetchData}
    />
  );
}
