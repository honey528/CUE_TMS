import api from "./api";

export async function searchVetting(filters) {
  const params = {};
  if (filters.typeOfDoc) params.type_of_doc = filters.typeOfDoc;
  if (filters.misoWePeNo) params.miso_we_pe_no = filters.misoWePeNo;
  if (filters.wePeTitle) params.we_pe_title = filters.wePeTitle;
  if (filters.armService) params.arm_service = filters.armService;
  if (filters.sponsorDirectorate) params.sponsor_directorate = filters.sponsorDirectorate;
  if (filters.searchOperator) params.search_operator = filters.searchOperator;
  const response = await api.get("/vetting", { params });
  return response.data;
}

export async function saveVetting(misoWePeNo, documentType, vettingType) {
  const response = await api.post("/vetting", {
    miso_we_pe_no: misoWePeNo,
    document_type: documentType,
    vetting_type: vettingType,
  });
  return response.data;
}