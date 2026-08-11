import api from "./api";

export async function searchExistingWePe(query) {
  const response = await api.get("/copy-wepe/search-existing", {
    params: { q: query },
  });
  return response.data;
}

export async function saveCopyWePe(formData) {
  const payload = {
    type_of_doc: formData.typeOfDoc,
    existing_we_pe_no: formData.existingWePeNo,
    new_we_pe_no: formData.newWePeNo,
  };
  const response = await api.post("/copy-wepe", payload);
  return response.data;
}

export async function searchCopies(filters) {
  const params = {};
  if (filters.typeOfDoc) params.type_of_doc = filters.typeOfDoc;
  if (filters.misoWePeNo) params.miso_we_pe_no = filters.misoWePeNo;
  if (filters.wePeTitle) params.we_pe_title = filters.wePeTitle;
  if (filters.status) params.status = filters.status;
  const response = await api.get("/copy-wepe", { params });
  return response.data;
}

export async function approveCopy(id) {
  const response = await api.patch(`/copy-wepe/${id}/approve`);
  return response.data;
}

export async function rejectCopy(id, rejectRemarks) {
  const response = await api.patch(`/copy-wepe/${id}/reject`, {
    reject_remarks: rejectRemarks || null,
  });
  return response.data;
}

export async function deleteCopy(id) {
  const response = await api.delete(`/copy-wepe/${id}`);
  return response.data;
}