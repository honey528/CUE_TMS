import api from "./api";

/**
 * Calculates unit entitlement for a composite context (susNo, typeOfDoc, misoWePeNo).
 *
 * @param {string} susNo - SUS No of the unit
 * @param {string} typeOfDoc - Document type (WE, PE, FE, GSL)
 * @param {string} misoWePeNo - MISO WE/PE No
 */
export async function calculateUnitEntitlement(susNo, typeOfDoc, misoWePeNo) {
  const params = {
    sus_no: susNo,
    type_of_doc: typeOfDoc,
    miso_we_pe_no: misoWePeNo,
  };
  const response = await api.get("/unit-entitlement/calculate", { params });
  return response.data;
}
