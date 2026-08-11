import ReportPage from "../components/ReportPage";

const COLUMNS = [
  { key: "gnlSpl",      label: "GNL SPL" },
  { key: "vehDesc",     label: "VEHICLE DESC TYPE" },
  { key: "reserve",     label: "RESERVE (%)" },
  { key: "cc",          label: "CC" },
  { key: "sc",          label: "SC" },
  { key: "wc",          label: "WC" },
  { key: "ec",          label: "EC" },
  { key: "nc",          label: "NC" },
  { key: "atc",         label: "ATC" },
  { key: "anc",         label: "ANC" },
  { key: "swc",         label: "SWC" },
  { key: "mod",         label: "MOD" },
  { key: "sfc",         label: "SFC" },
  { key: "un",          label: "UN" },
  { key: "total",       label: "TOTAL" },
  { key: "reserveQty",  label: "RESERVE QTY" },
  { key: "grandTotal",  label: "GRAND TOTAL" },
];

async function fetchData(fromDate, toDate) {
  await new Promise((r) => setTimeout(r, 700));
  return [];
}

export default function Reports() {
  return (
    <ReportPage
      title="ALL INDIA AUTHORISATION OF B VEHICLES — COMMAND WISE"
      columns={COLUMNS}
      fetchData={fetchData}
    />
  );
}
