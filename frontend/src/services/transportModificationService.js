import api from "./api";

function toApiPayload(formData) {
  return {
    type_of_doc: formData.typeOfDoc,
    miso_we_pe_no: formData.misoWePeNo,
    modification: formData.modification,
    mod_scenario: formData.modScenario,
    mod_scenario_value: formData.modScenarioValue,
    mct_no: formData.mctNo || null,
    veh_nomenclature: formData.vehNomenclature || null,
    mod_auth_operation_type: formData.incDecType,
    mod_auth_amount: formData.incDecAmount ? parseInt(formData.incDecAmount, 10) : 0,
    remarks: formData.remarks || null,
  };
}

export function mapRecordToFormData(record, vehicleOptions = []) {
  const getMctNo = (vehNomenclature) => {
    if (record.mct_no) return record.mct_no;
    if (!vehNomenclature) return "";
    const match = (vehicleOptions || []).find(
      (v) => v && v.vehNomenclature && v.vehNomenclature.toLowerCase() === vehNomenclature.toLowerCase()
    );
    return match ? match.mctNo : "";
  };

  const getIncDecTypeDisplay = (opType) => {
    if (opType === "INC" || opType === "Increase") return "Increase";
    if (opType === "DEC" || opType === "Decrease") return "Decrease";
    return "Increase";
  };

  return {
    typeOfDoc: record.type_of_doc || "",
    misoWePeNo: record.miso_we_pe_no || "",
    wePeTitle: record.we_pe_title || "",
    mctNo: record.mct_no || getMctNo(record.veh_nomenclature),
    vehNomenclature: record.veh_nomenclature || "",
    modification: record.modification || "",
    modScenario: record.mod_scenario || "",
    modScenarioValue: record.mod_scenario_value || "",
    incDecType: getIncDecTypeDisplay(record.mod_auth_operation_type),
    incDecAmount: record.mod_auth_amount != null ? String(record.mod_auth_amount) : "",
    remarks: record.remarks || "",
  };
}

export async function saveTransportModification(formData) {
  const payload = toApiPayload(formData);
  const response = await api.post("/transport-modification", payload);
  return response.data;
}

export async function getTransportModificationById(id) {
  const response = await api.get(`/transport-modification/${id}`);
  return response.data;
}

export async function updateTransportModification(id, formData) {
  const payload = toApiPayload(formData);
  const response = await api.put(`/transport-modification/${id}`, payload);
  return response.data;
}

export async function getBaseAuthorisation(misoWePeNo, vehNomenclature, mctNo = null) {
  const response = await api.get("/transport-modification/base-authorisation", {
    params: { miso_we_pe_no: misoWePeNo, veh_nomenclature: vehNomenclature, mct_no: mctNo },
  });
  return response.data;
}

export async function searchTransportModification(filters) {
  const params = {};
  if (filters.misoWePeId) params.miso_we_pe_id = filters.misoWePeId;
  if (filters.typeOfDoc) params.type_of_doc = filters.typeOfDoc;
  if (filters.misoWePeNo) params.miso_we_pe_no = filters.misoWePeNo;
  if (filters.wePeTitle) params.we_pe_title = filters.wePeTitle;
  if (filters.mctNo) params.mct_no = filters.mctNo;
  if (filters.vehNomenclature) params.veh_nomenclature = filters.vehNomenclature;
  if (filters.modification) params.modification = filters.modification;
  if (filters.status) params.status = filters.status;
  const response = await api.get("/transport-modification", { params });
  return response.data;
}

export async function approveTransportModification(id) {
  const response = await api.patch(`/transport-modification/${id}/approve`);
  return response.data;
}

export async function rejectTransportModification(id, payload) {
  const response = await api.patch(`/transport-modification/${id}/reject`, {
    reject_type: payload.reject_type,
    reject_reason: payload.reject_reason || null,
  });
  return response.data;
}

export async function deleteTransportModification(id) {
  const response = await api.delete(`/transport-modification/${id}`);
  return response.data;
}
