// The company's letter head for printed papers (PO, asset slips). It comes from Settings > Company Profile and the
// branch in Branch Master; where those are empty the details printed on the company's tax invoice are used.
export const INVOICE_HEAD = {
  name: 'COMMITTED CARGO CARE LIMITED', address1: 'A-406, Road No. 4, Street No. 8, Mahipalpur Extn.', address2: 'New Delhi - 110037, India',
  phone: '011-46151111', email: 'admin@committedcargo.com', gstin: '07AAACC6689E1ZJ', pan: 'AAACC6689E', cin: 'U63090DL1998PLC096746',
};

export const filled = (value) => (value != null && String(value).trim() !== '' ? String(value).trim() : '');

export function letterHead(company = {}, branch = {}) {
  const companyAddress = [filled(company.address1), filled(company.address2)].filter(Boolean).join(', ');
  const companyCity = [filled(company.city), filled(company.pincode)].filter(Boolean).join(' - ');
  return {
    name: filled(company.legalName) || filled(company.companyName) || INVOICE_HEAD.name,
    line1: companyAddress || INVOICE_HEAD.address1,
    line2: companyAddress ? [companyCity, filled(company.state), filled(company.country)].filter(Boolean).join(', ') : INVOICE_HEAD.address2,
    gstin: filled(company.gstin) || filled(branch.gstin) || INVOICE_HEAD.gstin,
    pan: filled(company.pan) || INVOICE_HEAD.pan,
    cin: filled(company.cin) || INVOICE_HEAD.cin,
    phone: filled(company.phone) || filled(branch.phone) || INVOICE_HEAD.phone,
    email: filled(company.email) || filled(branch.email) || INVOICE_HEAD.email,
  };
}
