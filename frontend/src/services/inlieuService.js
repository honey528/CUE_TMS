import api from "./api";

function toApiPayload(formData) {
  return {
    type_of_doc: formData.typeOfDoc,
    miso_we_pe_no: formData.misoWePeNo,
    std_mct_id: formData.stdMctId || formData.stdMctNo || null,
    std_mct_no: formData.stdMctNo || null,
    std_veh_nomenclature: formData.stdVehNomenclature || null,
    base_authorisation: formData.baseAuthorisation ? parseInt(formData.baseAuthorisation, 10) : 0,
    inlieu_mct_id: formData.inLieuMctId || formData.inLieuMctNo || null,
    inlieu_mct_no: formData.inLieuMctNo || null,
    inlieu_veh_nomenclature: formData.inLieuVehNomenclature || null,
    inlieu_auth_value: formData.inLieuAuthValue ? parseInt(formData.inLieuAuthValue, 10) : 0,
    condition: formData.condition,
    remarks: formData.remarks || null,
  };
}

export function mapRecordToFormData(record) {
  return {
    typeOfDoc: record.type_of_doc || "",
    misoWePeNo: record.miso_we_pe_no || "",
    wePeTitle: record.we_pe_title || "",
    stdMctId: record.std_mct_id || record.std_mct_no || "",
    stdMctNo: record.std_mct_no || "",
    stdVehNomenclature: record.std_veh_nomenclature || "",
    baseAuthorisation: record.base_authorisation ?? "",
    inLieuMctId: record.inlieu_mct_id || record.inlieu_mct_no || "",
    inLieuMctNo: record.inlieu_mct_no || "",
    inLieuVehNomenclature: record.inlieu_veh_nomenclature || "",
    inLieuAuthValue: record.inlieu_auth_value != null ? String(record.inlieu_auth_value) : "",
    condition: record.condition || "",
    remarks: record.remarks || "",
  };
}
export async function saveInLieu(formData) {
  const payload = toApiPayload(formData);
  const response = await api.post("/inlieu", payload);
  return response.data;
}

export async function getInLieuById(id) {
  const response = await api.get(`/inlieu/${id}`);
  return response.data;
}

export async function updateInLieu(id, formData) {
  const payload = toApiPayload(formData);
  const response = await api.put(`/inlieu/${id}`, payload);
  return response.data;
}

// Standard MCT No / Standard Vehicle Nomenclature must come from
// cue_tms_standard_auth_transport (real data), scoped to the selected
// MISO WE/PE No - unlike In-Lieu Vehicle, this is never mocked.
export async function searchStandardVehicles(misoWePeNo, term) {
  if (!misoWePeNo) return [];
  const response = await api.get("/inlieu/standard-vehicles", {
    params: { miso_we_pe_no: misoWePeNo, term: term || undefined },
  });
  return response.data;
}

export async function searchInLieuVehicles(term) {
  const response = await api.get("/inlieu/inlieu-vehicles", {
    params: { term: term || undefined },
  });
  return response.data;
}

// Base Authorisation is never typed manually - it's always fetched from
// Standard Authorisation for the selected MISO WE/PE No + Standard
// Vehicle, exactly like Inc/Dec Notes' and Transport Modification's
// equivalent lookups.
export async function getBaseAuthorisation(misoWePeNo, vehNomenclature, mctId) {
  const params = { miso_we_pe_no: misoWePeNo };
  if (vehNomenclature) params.veh_nomenclature = vehNomenclature;
  if (mctId) params.mct_id = mctId;
  const response = await api.get("/inlieu/base-authorisation", { params });
  return response.data;
}

export async function searchInLieu(filters) {
  const params = {};
  if (filters.misoWePeId) params.miso_we_pe_id = filters.misoWePeId;
  if (filters.typeOfDoc) params.type_of_doc = filters.typeOfDoc;
  if (filters.misoWePeNo) params.miso_we_pe_no = filters.misoWePeNo;
  if (filters.wePeTitle) params.we_pe_title = filters.wePeTitle;
  // Filters against real Standard Authorisation data via a join - see
  // search_inlieu's EXISTS clause.
  if (filters.stdVehNomenclature) params.std_veh_nomenclature = filters.stdVehNomenclature;
  // In-Lieu MCT No / Vehicle Nomenclature have no backing DB column (no
  // ORBAT table) - the backend matches these against a deterministic mock
  // value it attaches to every record, so this still works without ever
  // touching a non-existent column.
  if (filters.inLieuMctNo) params.inlieu_mct_no = filters.inLieuMctNo;
  if (filters.inLieuVehNomenclature) params.inlieu_veh_nomenclature = filters.inLieuVehNomenclature;
  if (filters.status) params.status = filters.status;
  const response = await api.get("/inlieu", { params });
  return response.data;
}

export async function approveInLieu(id) {
  const response = await api.patch(`/inlieu/${id}/approve`);
  return response.data;
}

// Same payload shape as the other 3 modules' reject calls - Error/
// Amendment reason plus an optional Letter No.
export async function rejectInLieu(id, payload) {
  const response = await api.patch(`/inlieu/${id}/reject`, {
    reject_type: payload.reject_type,
    reject_reason: payload.reject_reason || null,
  });
  return response.data;
}

export async function deleteInLieu(id) {
  const response = await api.delete(`/inlieu/${id}`);
  return response.data;
}
