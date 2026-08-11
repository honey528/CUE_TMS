import api from "./api";

function toApiPayload(formData) {
  return {
    type_of_doc: formData.typeOfDoc,
    miso_we_pe_no: formData.misoWePeNo,
    notes_scenario: formData.notesScenario,
    notes_scenario_value: formData.notesScenarioValue || null,
    mct_no: formData.mctNo,
    veh_nomenclature: formData.vehNomenclature || null,
    notes_auth_type: formData.incDecType,
    notes_auth_value: formData.incDecAmount ? parseInt(formData.incDecAmount, 10) : 0,
    condition: formData.condition || null,
    remarks: formData.remarks || null,
  };
}

export async function saveIncDecNotes(formData) {
  const payload = toApiPayload(formData);
  const response = await api.post("/inc-dec-notes", payload);
  return response.data;
}

export async function getIncDecNotesById(id) {
  const response = await api.get(`/inc-dec-notes/${id}`);
  return response.data;
}

export async function updateIncDecNotes(id, formData) {
  const payload = toApiPayload(formData);
  const response = await api.put(`/inc-dec-notes/${id}`, payload);
  return response.data;
}

export async function getBaseAuthorisation(misoWePeNo, vehNomenclature, mctNo) {
  const params = { miso_we_pe_no: misoWePeNo };
  if (vehNomenclature) params.veh_nomenclature = vehNomenclature;
  if (mctNo) params.mct_no = mctNo;
  const response = await api.get("/inc-dec-notes/base-authorisation", { params });
  return response.data?.authorisation ?? 0;
}

// Hardcoded Unit/Formation/Location sub-options - same source the backend
// validates Save/Update against.
export async function getScenarioOptions() {
  const response = await api.get("/inc-dec-notes/scenario-options");
  return response.data; // { UNIT: { label, options }, CMD: {...}, LOC: {...} }
}

export async function searchIncDecNotes(filters) {
  const params = {};
  if (filters.misoWePeId) params.miso_we_pe_id = filters.misoWePeId;
  if (filters.typeOfDoc) params.type_of_doc = filters.typeOfDoc;
  if (filters.misoWePeNo) params.miso_we_pe_no = filters.misoWePeNo;
  if (filters.wePeTitle) params.we_pe_title = filters.wePeTitle;
  if (filters.vehNomenclature) params.veh_nomenclature = filters.vehNomenclature;
  if (filters.status) params.status = filters.status;
  const response = await api.get("/inc-dec-notes", { params });
  return response.data;
}

export async function approveIncDecNotes(id) {
  const response = await api.patch(`/inc-dec-notes/${id}/approve`);
  return response.data;
}

export async function rejectIncDecNotes(id, payload) {
  const response = await api.patch(`/inc-dec-notes/${id}/reject`, {
    reject_type: payload.reject_type,
    reject_reason: payload.reject_reason || null,
  });
  return response.data;
}

export async function deleteIncDecNotes(id) {
  const response = await api.delete(`/inc-dec-notes/${id}`);
  return response.data;
}