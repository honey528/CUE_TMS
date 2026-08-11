import api from "./api";

// Convert dd/mm/yy text back to YYYY-MM-DD for the backend
function ddmmyyToIso(ddmmyy) {
  if (!ddmmyy) return null;
  const parts = ddmmyy.split("/");
  if (parts.length !== 3) return ddmmyy;
  const [dd, mm, yy] = parts;
  if (dd.length < 2 || mm.length < 2 || yy.length < 2) return ddmmyy;
  return `${dd}-${mm}-20${yy}`;
}

function toApiPayload(formData) {
  return {
    type_of_doc: formData.typeOfDoc,
    approved_uploaded_we_pe_no: formData.approvedUploadedWePeNo || null,
    miso_we_pe_no: formData.misoWePeNo,
    is_new_we_pe: formData.isNewWePe,
    superseded_we_pe_no: formData.supersededWePeNo || null,
    we_pe_title: formData.wePeTitle,
    effective_from: ddmmyyToIso(formData.effectiveFrom),
    effective_to: ddmmyyToIso(formData.effectiveTo),
    security_classification: formData.securityClassification,
    arm_service: formData.armService,
    sponsor_directorate: formData.sponsorDirectorate,
    remarks: formData.remarks || null,
  };
}

// Helper to convert backend date formats (e.g. DD/MM/YYYY, YYYY-MM-DD, DD-MM-YYYY)
// into the dd/mm/yy format expected by the masked text inputs.
export function toDDMMYY(dateStr) {
  if (!dateStr) return "";
  const parts = dateStr.split(/[-/]/);
  if (parts.length !== 3) return dateStr;

  let dd, mm, yyyy;
  if (parts[0].length === 4) {
    // YYYY-MM-DD
    yyyy = parts[0];
    mm = parts[1];
    dd = parts[2];
  } else if (parts[2].length === 4) {
    // DD-MM-YYYY or DD/MM/YYYY
    dd = parts[0];
    mm = parts[1];
    yyyy = parts[2];
  } else {
    // Already 2 digit year? Just return
    return dateStr;
  }

  return `${dd.padStart(2, '0')}/${mm.padStart(2, '0')}/${yyyy.slice(-2)}`;
}

// Converts a record returned by the API (GET /capture-title/{id}) into
// the camelCase shape the form's state uses - so Edit/View can load a row
// straight into the same fields Save reads from.
export function mapRecordToFormData(record) {
  return {
    typeOfDoc: record.type_of_doc || "",
    approvedUploadedWePeNo: record.uploaded_we_pe_no || "",
    misoWePeNo: record.miso_we_pe_no || "",
    isNewWePe: record.is_new_we_pe === "Yes" || Number(record.is_new_we_pe) === 1 ? "Yes" : "No",
    supersededWePeNo: record.superseded_we_pe_no || "",
    wePeTitle: record.we_pe_title || "",
    effectiveFrom: toDDMMYY(record.effective_from),
    effectiveTo: toDDMMYY(record.effective_to),
    securityClassification: record.security_classification || "",
    armService: record.arm_service || "",
    sponsorDirectorate: record.sponsor_directorate || "",
    remarks: record.remarks || "",
  };
}

export async function saveCaptureTitle(formData) {
  const payload = toApiPayload(formData);
  const response = await api.post("/capture-title", payload);
  return response.data;
}

export async function updateCaptureTitle(id, formData) {
  const payload = toApiPayload(formData);
  const response = await api.put(`/capture-title/${id}`, payload);
  return response.data;
}

export async function getCaptureTitleById(id) {
  const response = await api.get(`/capture-title/${id}`);
  return response.data;
}

export async function getLookupOptions(domainId) {
  const response = await api.get(`/capture-title/lookup/${domainId}`);
  const data = response.data || [];
  return data
    .map((item) => ({
      ...item,
      unique_code: String(item.unique_code || "").toUpperCase(),
    }))
    .sort((a, b) => a.unique_code.localeCompare(b.unique_code));
}

export async function searchUploadedWePeNo(query) {
  const response = await api.get("/capture-title/search-uploaded", {
    params: { q: query },
  });
  const seen = new Set();
  return response.data.filter((item) => {
    const val = item.uploaded_we_pe_no?.trim().toUpperCase();
    if (!val || seen.has(val)) return false;
    seen.add(val);
    return true;
  });
}

// Used by the Search screen - not restricted to Approved-only records,
// so it doesn't conflict with the default Status=Pending filter.
export async function searchUploadedWePeNoAnyStatus(query) {
  const response = await api.get("/capture-title/search-uploaded-any-status", {
    params: { q: query },
  });
  const seen = new Set();
  return response.data.filter((item) => {
    const val = item.uploaded_we_pe_no?.trim().toUpperCase();
    if (!val || seen.has(val)) return false;
    seen.add(val);
    return true;
  });
}

export async function searchSupersededWePeNo(query) {
  const response = await api.get("/capture-title/search-superseded", {
    params: { q: query },
  });
  const seen = new Set();
  return response.data.filter((item) => {
    const val = item.uploaded_we_pe_no?.trim().toUpperCase();
    if (!val || seen.has(val)) return false;
    seen.add(val);
    return true;
  });
}

export async function searchMisoWePeNo(query) {
  const response = await api.get("/capture-title/search-miso", {
    params: { q: query },
  });
  const seen = new Set();
  return response.data
    .filter((value) => {
      const val = typeof value === "string" ? value.trim().toUpperCase() : value;
      if (!val || seen.has(val)) return false;
      seen.add(val);
      return true;
    })
    .map((value) => ({ value }));
}

export async function searchMisoWePeNoDetailed(query, typeOfDoc = null) {
  const params = { q: query };
  if (typeOfDoc) params.type_of_doc = typeOfDoc;
  const response = await api.get("/capture-title/search-miso-detailed", { params });
  const seen = new Set();
  return response.data.filter((item) => {
    const val = item.miso_we_pe?.trim().toUpperCase();
    if (!val || seen.has(val)) return false;
    seen.add(val);
    return true;
  });
}


// Autocomplete source for the WE/PE Title field - suggestion only, never a
// validation gate. An empty array here is a normal "nothing matched yet"
// response, not an error, and the caller is always free to keep whatever
// the user has typed regardless of what (if anything) came back.
export async function searchWePeTitle(query) {
  const response = await api.get("/capture-title/search-title", {
    params: { q: query },
  });
  // Backend already returns [{ we_pe_title: "..." }, ...] - it used to
  // return plain strings, which is why this used to re-wrap each item.
  // Re-wrapping now double-nests it into { we_pe_title: { we_pe_title: "..." } },
  // and rendering an object as a React child (opt[optionLabelKey] in
  // AsyncAutocompleteField) throws and blanks the whole page - reproduced
  // on every module's Search tab since they all share this function.
  return response.data;
}

// Like searchWePeTitle, but each result also carries its id/miso_we_pe -
// used where picking a title should also auto-fill the record's MISO
// WE/PE No (e.g. Transport UE Vetting), not just suggest title text.
export async function searchWePeTitleDetailed(query) {
  const response = await api.get("/capture-title/search-title-detailed", {
    params: { q: query },
  });
  return response.data;
}

export async function searchCaptureTitles(filters) {
  const params = {};
  if (filters.typeOfDoc) params.type_of_doc = filters.typeOfDoc;
  if (filters.misoWePeNo) params.miso_we_pe_no = filters.misoWePeNo;
  if (filters.wePeTitle) params.we_pe_title = filters.wePeTitle;
  if (filters.uploadedWePeNo) params.uploaded_we_pe_no = filters.uploadedWePeNo;
  if (filters.status) params.status = filters.status;
  if (filters.securityClassification) params.security_classification = filters.securityClassification;
  if (filters.armService) params.arm_service = filters.armService;
  if (filters.sponsorDirectorate) params.sponsor_directorate = filters.sponsorDirectorate;
  if (filters.isNewWePe) params.is_new_we_pe = filters.isNewWePe;
  if (filters.supersededWePeNo) params.superseded_we_pe_no = filters.supersededWePeNo;
  if (filters.effectiveFrom) params.effective_from = filters.effectiveFrom;
  if (filters.effectiveTo) params.effective_to = filters.effectiveTo;
  if (filters.remarks) params.remarks = filters.remarks;
  const response = await api.get("/capture-title", { params });
  return response.data;
}

// options.copyData / options.modules only matter when the record being
// approved supersedes another MISO (see ApproveConfirmModal's Copy Data
// prompt) - for a normal MISO they're simply sent as false/[] and the
// backend ignores them.
export async function approveCaptureTitle(id, options = {}) {
  const { copyData = false, modules = [] } = options;
  const response = await api.patch(`/capture-title/${id}/approve`, {
    copy_data: copyData,
    modules,
  });
  return response.data;
}

export async function rejectCaptureTitle(id, payload) {
  const response = await api.patch(`/capture-title/${id}/reject`, {
    reject_type: payload.reject_type,
    reject_reason: payload.reject_reason || null,
  });
  return response.data;
}

export async function deleteCaptureTitleRecord(id) {
  const response = await api.delete(`/capture-title/${id}`);
  return response.data;
}