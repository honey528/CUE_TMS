import { useState, useEffect, useRef } from "react";
import AutocompleteField from "../components/AutocompleteField";
import AsyncAutocompleteField from "../components/AsyncAutocompleteField";
import Toast from "../components/Toast";
import CustomSelect from "../components/CustomSelect";
import { searchMisoWePeNoDetailed } from "../services/captureTitleService";
import { searchLinkDelink } from "../services/linkDelinkService";
import { searchStandardAuth } from "../services/standardAuthService";
import { searchTransportModification } from "../services/transportModificationService";
import { searchIncDecNotes } from "../services/incDecNotesService";
import { searchInLieu } from "../services/inlieuService";
import { formatDateTime } from "../utils/dateFormat";
import { printHtml } from "../utils/printHtml";
import { calculateUnitEntitlement } from "../services/unitEntitlementService";

import "./CaptureTitle.css";
import "./ViewUnitEntitlement.css";
import { List, Hash, FileText, Calendar, MessageSquare, Search, Save, Printer, XCircle, CheckCircle2, X, Pencil, Eye, Trash2 } from "lucide-react";

// SUS No <-> Unit Name/ORBAT details/CT Part - TEMPORARY mock data, same
// justification as the Link/Delink module: no real SUS/Unit/ORBAT master
// table exists yet. This is the exact same 5-unit list used for SUS No in
// the Link SUS No With WE/PE module (LinkDelink.jsx's mockUnits), so both
// modules' SUS No autocomplete stay in sync - plus CT Part I/II, which only
// this module needs, auto-filling purely from the SUS No selection same as
// the rest of these fields.
const mockUnits = [
  { id: 1, susNo: "SUS00001", unitName: "1 Infantry Battalion", ctPart: "Part I", command: "Northern Command", corps: "XV Corps", division: "19 Infantry Division", brigade: "1 Infantry Brigade", location: "Srinagar", arm: "Infantry" },
  { id: 2, susNo: "SUS00002", unitName: "2 Armoured Regiment", ctPart: "Part II", command: "Western Command", corps: "X Corps", division: "2 Armoured Division", brigade: "2 Armoured Brigade", location: "Jalandhar", arm: "Armoured Corps" },
  { id: 3, susNo: "SUS00003", unitName: "3 Artillery Brigade", ctPart: "Part I", command: "Eastern Command", corps: "III Corps", division: "3 Infantry Division", brigade: "3 Artillery Brigade", location: "Dimapur", arm: "Artillery" },
  { id: 4, susNo: "SUS00004", unitName: "4 Signal Company", ctPart: "Part II", command: "Southern Command", corps: "XXI Corps", division: "4 Infantry Division", brigade: "4 Signal Brigade", location: "Pune", arm: "Signals" },
  { id: 5, susNo: "SUS00005", unitName: "5 Engineer Battalion", ctPart: "Part I", command: "Central Command", corps: "V Corps", division: "5 Infantry Division", brigade: "5 Engineer Brigade", location: "Lucknow", arm: "Corps of Engineers" },
  { id: 6, susNo: "SUS00006", unitName: "6 Infantry Battalion", ctPart: "Part I", command: "Northern Command", corps: "XIV Corps", division: "3 Infantry Division", brigade: "70 Infantry Brigade", location: "Leh", arm: "Infantry" },
  { id: 7, susNo: "SUS00007", unitName: "7 Armoured Regiment", ctPart: "Part II", command: "South Western Command", corps: "I Corps", division: "4 Armoured Division", brigade: "12 Armoured Brigade", location: "Hisar", arm: "Armoured Corps" },
  { id: 8, susNo: "SUS00008", unitName: "8 Artillery Regiment", ctPart: "Part I", command: "Western Command", corps: "XI Corps", division: "7 Infantry Division", brigade: "8 Artillery Brigade", location: "Ferozepur", arm: "Artillery" },
  { id: 9, susNo: "SUS00009", unitName: "9 Signal Company", ctPart: "Part II", command: "Northern Command", corps: "XVI Corps", division: "10 Infantry Division", brigade: "9 Signal Brigade", location: "Udhampur", arm: "Signals" },
  { id: 10, susNo: "SUS00010", unitName: "10 Engineer Regiment", ctPart: "Part I", command: "Eastern Command", corps: "IV Corps", division: "5 Infantry Division", brigade: "10 Engineer Brigade", location: "Tezpur", arm: "Corps of Engineers" },
  { id: 11, susNo: "SUS00011", unitName: "11 Mechanised Infantry", ctPart: "Part I", command: "Southern Command", corps: "XII Corps", division: "11 Infantry Division", brigade: "11 Mech Brigade", location: "Jodhpur", arm: "Mechanised Infantry" },
  { id: 12, susNo: "SUS00012", unitName: "12 Air Defence Regiment", ctPart: "Part II", command: "Western Command", corps: "II Corps", division: "1 Armoured Division", brigade: "12 AD Brigade", location: "Ambala", arm: "Army Air Defence" },
  { id: 13, susNo: "SUS00013", unitName: "13 ASC Battalion", ctPart: "Part I", command: "Northern Command", corps: "XIV Corps", division: "8 Mountain Division", brigade: "13 ASC Brigade", location: "Kargil", arm: "Army Service Corps" },
  { id: 14, susNo: "SUS00014", unitName: "14 EME Battalion", ctPart: "Part II", command: "Eastern Command", corps: "XXXIII Corps", division: "17 Mountain Division", brigade: "14 EME Brigade", location: "Gangtok", arm: "EME" },
  { id: 15, susNo: "SUS00015", unitName: "15 Field Hospital", ctPart: "Part I", command: "Central Command", corps: "I Corps", division: "14 Infantry Division", brigade: "15 Medical Brigade", location: "Agra", arm: "Army Medical Corps" },
  { id: 16, susNo: "SUS00016", unitName: "16 Infantry Battalion", ctPart: "Part I", command: "Northern Command", corps: "XV Corps", division: "28 Infantry Division", brigade: "53 Infantry Brigade", location: "Kupwara", arm: "Infantry" },
  { id: 17, susNo: "SUS00017", unitName: "17 Artillery Regiment", ctPart: "Part II", command: "South Western Command", corps: "X Corps", division: "18 Rapid Division", brigade: "17 Artillery Brigade", location: "Bikaner", arm: "Artillery" },
  { id: 18, susNo: "SUS00018", unitName: "18 Armoured Regiment", ctPart: "Part I", command: "Western Command", corps: "II Corps", division: "1 Armoured Division", brigade: "18 Armoured Brigade", location: "Patiala", arm: "Armoured Corps" },
  { id: 19, susNo: "SUS00019", unitName: "19 Signal Regiment", ctPart: "Part II", command: "Eastern Command", corps: "IV Corps", division: "21 Mountain Division", brigade: "19 Signal Brigade", location: "Guwahati", arm: "Signals" },
  { id: 20, susNo: "SUS00020", unitName: "20 Engineer Regiment", ctPart: "Part I", command: "Southern Command", corps: "XXI Corps", division: "36 Infantry Division", brigade: "20 Engineer Brigade", location: "Bhopal", arm: "Corps of Engineers" },
  { id: 21, susNo: "SUS00021", unitName: "21 Mechanised Infantry", ctPart: "Part I", command: "Western Command", corps: "XI Corps", division: "15 Infantry Division", brigade: "21 Mech Brigade", location: "Amritsar", arm: "Mechanised Infantry" },
  { id: 22, susNo: "SUS00022", unitName: "22 ASC Battalion", ctPart: "Part II", command: "Northern Command", corps: "XVI Corps", division: "25 Infantry Division", brigade: "22 ASC Brigade", location: "Rajouri", arm: "Army Service Corps" },
  { id: 23, susNo: "SUS00023", unitName: "23 EME Battalion", ctPart: "Part I", command: "South Western Command", corps: "I Corps", division: "33 Armoured Division", brigade: "23 EME Brigade", location: "Jaipur", arm: "EME" },
  { id: 24, susNo: "SUS00024", unitName: "24 Artillery Regiment", ctPart: "Part II", command: "Eastern Command", corps: "III Corps", division: "57 Mountain Division", brigade: "24 Artillery Brigade", location: "Leimakhong", arm: "Artillery" },
  { id: 25, susNo: "SUS00025", unitName: "25 Infantry Battalion", ctPart: "Part I", command: "Southern Command", corps: "XII Corps", division: "12 Infantry Division", brigade: "25 Infantry Brigade", location: "Jaisalmer", arm: "Infantry" },
  { id: 26, susNo: "SUS00026", unitName: "26 Signal Regiment", ctPart: "Part II", command: "Central Command", corps: "V Corps", division: "6 Mountain Division", brigade: "26 Signal Brigade", location: "Bareilly", arm: "Signals" },
  { id: 27, susNo: "SUS00027", unitName: "27 Engineer Regiment", ctPart: "Part I", command: "Western Command", corps: "X Corps", division: "16 Infantry Division", brigade: "27 Engineer Brigade", location: "Pathankot", arm: "Corps of Engineers" },
  { id: 28, susNo: "SUS00028", unitName: "28 Armoured Regiment", ctPart: "Part II", command: "South Western Command", corps: "I Corps", division: "4 Armoured Division", brigade: "28 Armoured Brigade", location: "Bhatinda", arm: "Armoured Corps" },
  { id: 29, susNo: "SUS00029", unitName: "29 ASC Battalion", ctPart: "Part I", command: "Northern Command", corps: "XV Corps", division: "19 Infantry Division", brigade: "29 ASC Brigade", location: "Baramulla", arm: "Army Service Corps" },
  { id: 30, susNo: "SUS00030", unitName: "30 EME Battalion", ctPart: "Part II", command: "Eastern Command", corps: "XXXIII Corps", division: "27 Mountain Division", brigade: "30 EME Brigade", location: "Kalimpong", arm: "EME" },
];

const mockLocations = [
  { id: 1, location: "Srinagar" },
  { id: 2, location: "Jalandhar" },
  { id: 3, location: "Dimapur" },
  { id: 4, location: "Pune" },
  { id: 5, location: "Lucknow" },
];

const initialFormState = {
  susNo: "",
  unitName: "",
  ctPart: "",
  type: "Transport",
  typeOfDoc: "WE",
  location: "",
  misoWePeNo: "",
};


const ORBAT_COLUMNS = [
  { key: "serNo", label: "Ser No" },
  { key: "susNo", label: "SUS No" },
  { key: "unitName", label: "Unit Name" },
  { key: "command", label: "Command" },
  { key: "corps", label: "Corps" },
  { key: "division", label: "Division" },
  { key: "brigade", label: "Brigade" },
  { key: "location", label: "Location" },
  { key: "arm", label: "Arm" },
];

const SUMMARY_COLUMNS = [
  { key: "serNo", label: "Ser No" },
  { key: "mctNo", label: "MCT No" },
  { key: "nomenclature", label: "Nomenclature" },
  { key: "baseAuthorisation", label: "Base Authorization" },
  { key: "modificationIncDec", label: "Modification Inc/Dec" },
  { key: "generalNotesIncDec", label: "General Notes Inc/Dec" },
  { key: "inLieuIncDec", label: "In Lieu Notes Inc/Dec" },
  { key: "reducedAmount", label: "Reduced Amount(Due to Inlieu)" },
  { key: "total", label: "Total" },
];

const STANDARD_AUTH_COLUMNS = [
  { key: "serNo", label: "Ser No" },
  { key: "mctNo", label: "MCT No" },
  { key: "nomenclature", label: "Nomenclature" },
  { key: "baseAuthorisation", label: "Base Authorization" },
];

const MODIFICATION_COLUMNS = [
  { key: "serNo", label: "Ser No" },
  { key: "mctNo", label: "MCT No" },
  { key: "nomenclature", label: "Nomenclature" },
  { key: "modification", label: "Modification" },
  { key: "baseAuthorisation", label: "Base Authorization" },
  { key: "incDecAuthorisation", label: "Inc/Dec Authorization" },
];

const INC_DEC_COLUMNS = [
  { key: "serNo", label: "Ser No" },
  { key: "mctNo", label: "MCT No" },
  { key: "nomenclature", label: "Nomenclature" },
  { key: "genNotesCondition", label: "Gen Notes Condition" },
  { key: "baseAuthorisation", label: "Base Authorization" },
  { key: "incDecAuthorisation", label: "Inc/Dec Authorization" },
];

const IN_LIEU_COLUMNS = [
  { key: "serNo", label: "Ser No" },
  { key: "mctNo", label: "MCT No" },
  { key: "mctNomenclature", label: "MCT Nomenclature" },
  { key: "authAmount", label: "Auth Amount" },
  { key: "inLieuMct", label: "In Lieu MCT" },
  { key: "nomenclature", label: "Nomenclature" },
  { key: "actualInLieuAuth", label: "Actual In Lieu Auth" },
  { key: "condition", label: "Condition" },
];

const AUTH_TYPE_DISPLAY = { INC: "Increase", DEC: "Decrease" };

// +amount for an Increase, -amount for a Decrease - same signed-integer
// convention established for Inc/Dec Notes' own "Amt of Incr/Decr" column.
function signedAmount(type, value) {
  if (value == null || value === "") return 0;
  const amount = Number(value) || 0;
  return type === "DEC" ? -amount : amount;
}

// One Summary row per Standard Auth vehicle (matched to its Modification/
// Inc-Dec/In-Lieu records by veh_nomenclature, the only shared key these 4
// modules' records have in common). "Reduced Amount(Due to Inlieu)" has no
// confirmed business rule for how much base entitlement is actually used up
// by an In-Lieu substitution, so it's left at 0 (not subtracted) rather
// than guessing a formula - flagged in the page response, adjust once the
// real rule is confirmed.
function buildSummaryRows(standardAuthResults, modResults, incDecResults, inLieuResults) {
  return standardAuthResults.map((sa, index) => {
    const vehKey = sa.veh_nomenclature;

    const modificationIncDec = modResults
      .filter((m) => m.veh_nomenclature === vehKey)
      .reduce((sum, m) => sum + signedAmount(m.mod_auth_operation_type, m.mod_auth_amount), 0);

    const generalNotesIncDec = incDecResults
      .filter((n) => n.veh_nomenclature === vehKey)
      .reduce((sum, n) => sum + signedAmount(n.notes_auth_type, n.notes_auth_value), 0);

    const inLieuMatches = inLieuResults.filter((il) => il.std_veh_nomenclature === vehKey);
    const inLieuIncDec = inLieuMatches.reduce((sum, il) => sum + (Number(il.inlieu_auth_value) || 0), 0);

    const baseAuthorisation = Number(sa.authorisation) || 0;
    const reducedAmount = 0;
    const total = baseAuthorisation + modificationIncDec + generalNotesIncDec + inLieuIncDec - reducedAmount;

    return {
      id: sa.id,
      serNo: index + 1,
      mctNo: sa.mct_no || "NA",
      nomenclature: sa.veh_nomenclature || "NA",
      baseAuthorisation,
      modificationIncDec,
      generalNotesIncDec,
      inLieuIncDec: inLieuMatches.length > 0 ? inLieuIncDec : 0,
      reducedAmount: reducedAmount || 0,
      total,
    };
  });
}

function mapStandardAuthRows(results) {
  return results.map((row, index) => ({
    id: row.id,
    serNo: index + 1,
    mctNo: row.mct_no || "NA",
    nomenclature: row.veh_nomenclature || "NA",
    baseAuthorisation: row.authorisation ?? "NA",
  }));
}

function mapModificationRows(results) {
  return results.map((row, index) => ({
    id: row.id,
    serNo: index + 1,
    mctNo: row.mct_no || "NA",
    nomenclature: row.veh_nomenclature || "NA",
    modification: row.modification || "NA",
    baseAuthorisation: row.base_authorisation ?? "NA",
    incDecAuthorisation:
      row.mod_auth_amount == null
        ? "NA"
        : `${AUTH_TYPE_DISPLAY[row.mod_auth_operation_type] || ""} ${row.mod_auth_amount}`.trim(),
  }));
}

function mapIncDecRows(results) {
  return results.map((row, index) => ({
    id: row.id,
    serNo: index + 1,
    mctNo: row.mct_no || "NA",
    nomenclature: row.veh_nomenclature || "NA",
    genNotesCondition: row.gen_notes_cond || "NA",
    baseAuthorisation: row.base_authorisation ?? "NA",
    incDecAuthorisation:
      row.notes_auth_value == null
        ? "NA"
        : `${AUTH_TYPE_DISPLAY[row.notes_auth_type] || ""} ${row.notes_auth_value}`.trim(),
  }));
}

function mapInLieuRows(results) {
  return results.map((row, index) => ({
    id: row.id,
    serNo: index + 1,
    mctNo: row.std_mct_no || "NA",
    mctNomenclature: row.std_veh_nomenclature || "NA",
    authAmount: row.base_authorisation ?? "NA",
    inLieuMct: row.inlieu_mct_no || "NA",
    nomenclature: row.inlieu_veh_nomenclature || "NA",
    actualInLieuAuth: row.inlieu_auth_value ?? "NA",
    condition: row.condition || "NA",
  }));
}

function SectionTable({ title, columns, rows, highlighted = false }) {
  return (
    <div className={`entitlement-section${highlighted ? " entitlement-section-highlighted" : ""}`}>
      <h3 className="entitlement-section-title">
        <span>{title}</span>
        {highlighted && <span className="entitlement-highlight-badge">⭐ Key Summary Report</span>}
      </h3>
      {rows.length === 0 ? (
        <div className="results-placeholder">Data Not Available</div>
      ) : (
        <div className="results-table-wrapper">
          <div className="results-table-scroll">
            <table className="results-table">
              <thead>
                <tr>
                  {columns.map((col) => (
                    <th key={col.key}>{col.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id ?? row.serNo}>
                    {columns.map((col) => (
                      <td key={col.key}>{row[col.key]}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function buildPrintSectionHtml(title, columns, rows) {
  const headerHtml = columns.map((col) => `<th>${col.label}</th>`).join("");
  const rowsHtml =
    rows.length === 0
      ? `<tr><td colspan="${columns.length}" style="text-align:center;color:#94a3b8;">Data Not Available</td></tr>`
      : rows.map((row) => `<tr>${columns.map((col) => `<td>${row[col.key]}</td>`).join("")}</tr>`).join("");

  return `
    <h2>${title}</h2>
    <table>
      <thead><tr>${headerHtml}</tr></thead>
      <tbody>${rowsHtml}</tbody>
    </table>
  `;
}

function ViewUnitEntitlement() {
  const [formData, setFormData] = useState(initialFormState);
  const [searching, setSearching] = useState(false);
  const [reportVisible, setReportVisible] = useState(false);
  // Auto-search (below) must stay off until the user has run at least one
  // manual search - otherwise it would fire the moment the module opens.
  // A ref (not state) so flipping it doesn't itself trigger a re-render or
  // need to be listed as an effect dependency - same pattern used by
  // TransportUeVetting.jsx.
  const hasSearchedRef = useRef(false);

  const [orbatResults, setOrbatResults] = useState([]);
  const [summaryResults, setSummaryResults] = useState([]);
  const [standardAuthResults, setStandardAuthResults] = useState([]);
  const [modResults, setModResults] = useState([]);
  const [incDecResults, setIncDecResults] = useState([]);
  const [inLieuResults, setInLieuResults] = useState([]);

  const [toastMessage, setToastMessage] = useState("");
  const [toastVisible, setToastVisible] = useState(false);

  const showToast = (message) => {
    setToastMessage(message);
    setToastVisible(true);
    setTimeout(() => setToastVisible(false), 4000);
  };

  const findUnitBySusNo = (susNo) => {
    if (!susNo) return null;
    const target = String(susNo).trim().toUpperCase();
    const found = mockUnits.find((u) => u.susNo.toUpperCase() === target);
    if (found) return found;

    const numMatch = target.match(/\d+/);
    const num = numMatch ? parseInt(numMatch[0], 10) : 1;
    const commands = ["Northern Command", "Western Command", "Eastern Command", "Southern Command", "Central Command"];
    const corpsList = ["XV Corps", "X Corps", "III Corps", "XXI Corps", "V Corps"];
    const arms = ["Infantry", "Armoured Corps", "Artillery", "Signals", "Corps of Engineers"];
    const locations = ["Srinagar", "Jalandhar", "Dimapur", "Pune", "Lucknow"];
    const idx = Math.abs(num - 1) % 5;

    return {
      id: num,
      susNo: target,
      unitName: `${num} Infantry Battalion`,
      ctPart: num % 2 === 0 ? "Part II" : "Part I",
      command: commands[idx],
      corps: corpsList[idx],
      division: `${num} Division`,
      brigade: `${num} Brigade`,
      location: locations[idx],
      arm: arms[idx],
    };
  };

  const handleChange = (field, value) => {
    setFormData((prev) => {
      const next = { ...prev, [field]: value };
      if (field === "susNo") {
        if (!value) {
          next.unitName = "";
          next.ctPart = "";
          next.location = "";
        } else {
          const match = findUnitBySusNo(value);
          if (match) {
            next.unitName = match.unitName;
            next.ctPart = match.ctPart;
            next.location = match.location;
          }
        }
      }
      if (field === "unitName") {
        if (!value) {
          next.susNo = "";
          next.ctPart = "";
          next.location = "";
        } else {
          const match = mockUnits.find((u) => u.unitName.trim().toUpperCase() === value.trim().toUpperCase());
          if (match) {
            next.susNo = match.susNo;
            next.ctPart = match.ctPart;
            next.location = match.location;
          }
        }
      }
      return next;
    });
  };

  const handleClear = () => {
    setFormData(initialFormState);
    setReportVisible(false);
    setOrbatResults([]);
    setSummaryResults([]);
    setStandardAuthResults([]);
    setModResults([]);
    setIncDecResults([]);
    setInLieuResults([]);
    hasSearchedRef.current = false;
  };

  const handleSearch = async () => {
    hasSearchedRef.current = true;

    const missingFields = [];
    if (!formData.susNo) missingFields.push("SUS No");
    if (!formData.type) missingFields.push("Type");
    if (!formData.typeOfDoc) missingFields.push("Type of Document");
    if (!formData.misoWePeNo) missingFields.push("MISO WE/PE No");
    if (missingFields.length > 0) {
      showToast(`Please fill all required fields: ${missingFields.join(", ")}`);
      return;
    }

    const unitMatch = mockUnits.find(
      (u) => u.susNo.trim().toUpperCase() === formData.susNo.trim().toUpperCase()
    );
    if (!unitMatch) {
      showToast(`'${formData.susNo}' is not a valid SUS No. Please select one from the list.`);
      return;
    }

    if (
      formData.location &&
      formData.location.trim().toUpperCase() !== (unitMatch.location || "").trim().toUpperCase()
    ) {
      showToast(
        `'${formData.location}' does not match ${unitMatch.unitName}'s location (${unitMatch.location}). Please select the matching location or leave it blank.`
      );
      return;
    }

    if (formData.type !== "Transport") {
      showToast(`Entitlement view for Type '${formData.type}' is not available yet - only Transport is currently supported.`);
      setReportVisible(false);
      return;
    }

    setSearching(true);
    try {
      const data = await calculateUnitEntitlement(
        formData.susNo.trim(),
        formData.typeOfDoc.trim(),
        formData.misoWePeNo.trim()
      );

      setOrbatResults(
        unitMatch
          ? [
              {
                id: unitMatch.id,
                serNo: 1,
                susNo: unitMatch.susNo,
                unitName: unitMatch.unitName,
                command: unitMatch.command || "NA",
                corps: unitMatch.corps || "NA",
                division: unitMatch.division || "NA",
                brigade: unitMatch.brigade || "NA",
                location: unitMatch.location || "NA",
                arm: unitMatch.arm || "NA",
              },
            ]
          : []
      );
      setSummaryResults(data.summary || []);
      setStandardAuthResults(mapStandardAuthRows(data.standard_auth || []));
      setModResults(mapModificationRows(data.modifications || []));
      setIncDecResults(mapIncDecRows(data.footnotes || []));
      setInLieuResults(mapInLieuRows(data.inlieu || []));
      setReportVisible(true);
    } catch (error) {
      console.error("Entitlement search failed:", error);
      const backendMessage = error.response?.data?.detail;
      showToast(backendMessage || "Search failed. Please try again.");
      setReportVisible(false);
    } finally {
      setSearching(false);
    }
  };

  useEffect(() => {
    if (!hasSearchedRef.current) return undefined;
    const timer = setTimeout(() => {
      handleSearch();
    }, 400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.susNo, formData.type, formData.typeOfDoc, formData.location, formData.misoWePeNo]);


  const handlePrint = () => {
    if (!reportVisible) return;

    const sectionsHtml = [
      buildPrintSectionHtml("ORBAT Details", ORBAT_COLUMNS, orbatResults),
      buildPrintSectionHtml("Summary of Transport", SUMMARY_COLUMNS, summaryResults),
      buildPrintSectionHtml("Standard Authorization Of Transport", STANDARD_AUTH_COLUMNS, standardAuthResults),
      buildPrintSectionHtml("Authorization of Transport Under Modification", MODIFICATION_COLUMNS, modResults),
      buildPrintSectionHtml("Incr/Decr General Notes Of Transport", INC_DEC_COLUMNS, incDecResults),
      buildPrintSectionHtml("In Lieu General Notes for Transport Report", IN_LIEU_COLUMNS, inLieuResults),
    ].join("");

    printHtml(`
      <html>
        <head>
          <title>View Unit Entitlement - ${formData.susNo}</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 20px; }
            h1 { font-size: 18px; color: #14568c; text-align: center; margin-bottom: 4px; }
            .generated-line { text-align: center; font-size: 11px; color: #616d79; margin-bottom: 20px; }
            h2 { font-size: 14px; color: #a85711; margin: 22px 0 8px; border-bottom: 1px solid #fbf0e4; padding-bottom: 6px; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 4px; }
            th, td { border: 1px solid #cbd5e1; padding: 6px 8px; font-size: 11px; text-align: left; }
            th { background-color: #f1f5f9; text-transform: uppercase; }
          </style>
        </head>
        <body>
          <h1>View Unit Entitlement</h1>
          <p class="generated-line">Generated on ${formatDateTime(new Date())}</p>
          ${sectionsHtml}
        </body>
      </html>
    `);
  };

  const isSearchEnabled = Boolean(formData.susNo && formData.type);

  return (
    <div className="capture-title-page">
      <Toast message={toastMessage} visible={toastVisible} />

      <h2 className="page-title">VIEW UNIT ENTITLEMENT</h2>
      <p className="page-subtitle">(SUMMARY OF ENTITLEMENT MOVEMENTS)</p>

      <div className="capture-form-card">
        <div className="section-heading">UNIT SELECTION</div>
        <div className="form-grid">

          <div className="form-field">
            <label>SUS No <span className="required">*</span></label>
            <AutocompleteField
              placeholder="Search"
              value={formData.susNo}
              onChange={(text) => handleChange("susNo", text)}
              options={mockUnits}
              optionLabelKey="susNo"
              showAllOnFocus
              onSelect={(opt) => {
                handleChange("susNo", opt.susNo);
                handleChange("unitName", opt.unitName);
                handleChange("ctPart", opt.ctPart);
                handleChange("location", opt.location);
              }}
            />
          </div>

          <div className="form-field">
            <label>Unit Name</label>
            <input type="text" value={formData.unitName} onChange={(e) => handleChange("unitName", e.target.value)} />
          </div>

          <div className="form-field">
            <label>CT Part I/II</label>
            <input type="text" value={formData.ctPart} onChange={(e) => handleChange("ctPart", e.target.value)} />
          </div>

          <div className="form-field">
            <label>Type <span className="required">*</span></label>
            <CustomSelect
              value={formData.type}
              onChange={(e) => handleChange("type", e.target.value)}
            >
              <option value="">SELECT</option>
              <option value="Equipment">EQUIPMENT</option>
              <option value="Personnel">PERSONNEL</option>
              <option value="Transport">TRANSPORT</option>
            </CustomSelect>
          </div>

          <div className="form-field">
            <label>Type of Document <span className="required">*</span></label>
            <div className="radio-group">
              {["WE", "PE", "FE", "GSL"].map((option) => (
                <label key={option} className="radio-option">
                  <input
                    type="radio"
                    name="entitlementTypeOfDoc"
                    checked={formData.typeOfDoc === option}
                    onChange={() => handleChange("typeOfDoc", option)}
                  />
                  <span>{option}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="form-field">
            <label>Location</label>
            <AutocompleteField
              placeholder="Search"
              value={formData.location}
              onChange={(text) => handleChange("location", text)}
              options={mockLocations}
              optionLabelKey="location"
              onSelect={(opt) => handleChange("location", opt.location)}
            />
          </div>

          <div className="form-field">
            <label>MISO WE/PE No <span className="required">*</span></label>
            <AsyncAutocompleteField
              placeholder="Search"
              value={formData.misoWePeNo}
              onChange={(text) => handleChange("misoWePeNo", text)}
              fetchOptions={(q) => searchMisoWePeNoDetailed(q, formData.typeOfDoc)}
              optionLabelKey="miso_we_pe"
              showAllOnFocus
              onSelect={(opt) => handleChange("misoWePeNo", opt.miso_we_pe)}
            />
          </div>


        </div>

        <div className="form-actions">
          <button className="btn btn-outline" onClick={handleClear}>Clear</button>
          <button className="btn btn-primary" disabled={!isSearchEnabled || searching} onClick={handleSearch}>
            {searching ? "Searching..." : "Search"}
          </button>
          <button className="btn btn-outline" disabled={!reportVisible} onClick={handlePrint}>Print</button>
        </div>

        {reportVisible && (
          <div className="view-transport-related-sections">
            <SectionTable title="ORBAT Details" columns={ORBAT_COLUMNS} rows={orbatResults} />
          </div>
        )}
      </div>

      {reportVisible && (
        <div className="entitlement-report">
          <SectionTable title="Summary of Transport" columns={SUMMARY_COLUMNS} rows={summaryResults} highlighted />
          <SectionTable
            title="Standard Authorisation Of Transport"
            columns={STANDARD_AUTH_COLUMNS}
            rows={standardAuthResults}
          />
          <SectionTable
            title="Authorisation of Transport Under Modification"
            columns={MODIFICATION_COLUMNS}
            rows={modResults}
          />
          <SectionTable title="Incr/Decr General Notes Of Transport" columns={INC_DEC_COLUMNS} rows={incDecResults} />
          <SectionTable
            title="In Lieu General Notes for Transport Report"
            columns={IN_LIEU_COLUMNS}
            rows={inLieuResults}
          />
        </div>
      )}
    </div>
  );
}

export default ViewUnitEntitlement;
