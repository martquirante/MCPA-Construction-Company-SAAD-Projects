const COMPANY_NAME = "MCPA Construction and Supply";
const COMPANY_LOGO_URL = "/assets/mcpa-logo.png";
const COMPANY_EMAIL = "mcpa.construction@gmail.com";
const COMPANY_PHONE = "(+63) 949 775 8239";

function normalizePublicContactRow(row) {
  if (row.page_key !== "contact" || row.section_key !== "info") return row;
  if (row.content_key === "alt_email") return null;
  if (row.content_key === "email") return { ...row, content_value: COMPANY_EMAIL };
  if (row.content_key === "hotline") return { ...row, content_value: COMPANY_PHONE };
  return row;
}

module.exports = { COMPANY_NAME, COMPANY_LOGO_URL, COMPANY_EMAIL, COMPANY_PHONE, normalizePublicContactRow };
