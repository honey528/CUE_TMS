import api from "./api";

function toApiPayload(formData) {
  return {
    sus_no: formData.susNo,
    unit_name: formData.unitName || null,
    type_of_doc: formData.typeOfDoc,
    miso_we_pe_no: formData.misoWePeNo,
    remarks: formData.remarks || null,
  };
}

// Converts a record returned by the API into the camelCase shape the
// form/results state uses.
export function mapRecordToFormData(record) {
  return {
    susNo: record.sus_no || "",
    typeOfDoc: record.type_of_doc || "",
    misoWePeNo: record.miso_we_pe_no || "",
    wePeTitle: record.we_pe_title || "",
    remarks: record.remarks || "",
    status: record.status || "",
    createdAt: record.created_at || "",
    delinkAt: record.delink_at || "",
    delinkBy: record.delink_by || "",
  };
}

export async function saveLinkDelink(formData) {
  const payload = toApiPayload(formData);
  const response = await api.post("/link-delink", payload);
  return response.data;
}

export async function updateLinkDelink(id, formData) {
  const payload = toApiPayload(formData);
  const response = await api.put(`/link-delink/${id}`, payload);
  return response.data;
}

export async function getLinkDelinkById(id) {
  const response = await api.get(`/link-delink/${id}`);
  return response.data;
}

export async function searchLinkDelink(filters = {}) {
  const params = {};
  if (filters.susNo) params.sus_no = filters.susNo;
  if (filters.typeOfDoc) params.type_of_doc = filters.typeOfDoc;
  if (filters.misoWePeNo) params.miso_we_pe_no = filters.misoWePeNo;
  if (filters.status) params.status = filters.status;
  const response = await api.get("/link-delink", { params });
  return response.data;
}

export async function approveLinkDelink(id) {
  const response = await api.patch(`/link-delink/${id}/approve`);
  return response.data;
}

export async function rejectLinkDelink(id) {
  const response = await api.patch(`/link-delink/${id}/reject`);
  return response.data;
}

export async function delinkLinkDelink(id) {
  const response = await api.patch(`/link-delink/${id}/delink`);
  return response.data;
}

export async function deleteLinkDelinkRecord(id) {
  const response = await api.delete(`/link-delink/${id}`);
  return response.data;
}

/**
 * POST /link-delink/{id}/details
 * Associates selected Footnote / Modification / In-Lieu IDs with a parent.
 *
 * @param {number} linkDelinkId  - ID of the parent link-delink record
 * @param {object} ids           - { footnote_ids, modification_ids, inlieu_ids }
 */
export async function saveLinkDelinkDetails(linkDelinkId, ids) {
  const response = await api.post(`/link-delink/${linkDelinkId}/details`, ids);
  return response.data;
}

/** GET /link-delink/{id}/details */
export async function getLinkDelinkDetails(linkDelinkId) {
  const response = await api.get(`/link-delink/${linkDelinkId}/details`);
  return response.data;
}

/** DELETE /link-delink/{id}/details/{detailId} */
export async function removeLinkDelinkDetail(linkDelinkId, detailId) {
  const response = await api.delete(`/link-delink/${linkDelinkId}/details/${detailId}`);
  return response.data;
}
