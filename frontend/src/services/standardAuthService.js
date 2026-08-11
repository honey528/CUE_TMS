import api from "./api";

function toApiPayload(formData) {
  return {
    type_of_doc: formData.typeOfDoc,
    miso_we_pe_no: formData.misoWePeNo,
    mct_no: formData.mctNo,
    veh_nomenclature: formData.vehNomenclature || null,
    authorisation: formData.authorisation ? parseInt(formData.authorisation, 10) : 0,
    remarks: formData.remarks || null,
  };
}

export function mapRecordToFormData(record, vehicleOptions = []) {
  const getMctNo = (vehNomenclature) => {
    if (!vehNomenclature) return "";
    const match = vehicleOptions.find(
      (v) => v.vehNomenclature.toLowerCase() === vehNomenclature.toLowerCase()
    );
    return match ? match.mctNo : "";
  };

  return {
    typeOfDoc: record.type_of_doc || "",
    misoWePeNo: record.miso_we_pe_no || "",
    wePeTitle: record.we_pe_title || "",
    mctNo: getMctNo(record.veh_nomenclature),
    vehNomenclature: record.veh_nomenclature || "",
    authorisation: record.authorisation != null ? String(record.authorisation) : "",
    remarks: record.remarks || "",
  };
}
export async function saveStandardAuth(formData) {
  const payload = toApiPayload(formData);
  const response = await api.post("/standard-authorisation", payload);
  return response.data;
}

export async function getStandardAuthById(id) {
  const response = await api.get(`/standard-authorisation/${id}`);
  return response.data;
}

export async function updateStandardAuth(id, formData) {
  const payload = toApiPayload(formData);
  const response = await api.put(`/standard-authorisation/${id}`, payload);
  return response.data;
}

export async function searchStandardAuth(filters) {
  const params = {};
  if (filters.misoWePeId) params.miso_we_pe_id = filters.misoWePeId;
  if (filters.typeOfDoc) params.type_of_doc = filters.typeOfDoc;
  if (filters.misoWePeNo) params.miso_we_pe_no = filters.misoWePeNo;
  if (filters.wePeTitle) params.we_pe_title = filters.wePeTitle;
  if (filters.vehNomenclature) params.veh_nomenclature = filters.vehNomenclature;
  if (filters.status) params.status = filters.status;
  const response = await api.get("/standard-authorisation", { params });
  return response.data;
}

export async function approveStandardAuth(id) {
  const response = await api.patch(`/standard-authorisation/${id}/approve`);
  return response.data;
}

// Same payload shape as Capture WE/PE Title's rejectCaptureTitle - Error/
// Amendment reason plus an optional Letter No (required by the modal only
// when Amendment is checked).
export async function rejectStandardAuth(id, payload) {
  const response = await api.patch(`/standard-authorisation/${id}/reject`, {
    reject_type: payload.reject_type,
    reject_reason: payload.reject_reason || null,
  });
  return response.data;
}

export async function deleteStandardAuth(id) {
  const response = await api.delete(`/standard-authorisation/${id}`);
  return response.data;
}
export async function getVehicleOptions() {
  const response = await api.get("/standard-authorisation/vehicles");
  return response.data; // [{ id, mct_no, veh_nomenclature }]
}