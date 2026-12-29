export const FIELD_ROW = 'tw:flex tw:flex-col tw:gap-2 tw:lg:flex-row tw:lg:items-center tw:lg:gap-4';
export const FIVE_COLUMNS = 'tw:grid tw:grid-cols-1 tw:gap-x-4 tw:gap-y-1.5 tw:sm:grid-cols-2 tw:lg:grid-cols-5 tw:lg:items-center';
// Exporter, Consignee and SubAgent run the full width, one under the other, laid out as the importer is on the BE
// screen: every line is two halves (FIELD_ROW holding a field or a HALF_ROW of fields), and a box is as wide as what
// goes in it - a name or an address takes the rest of its half, a PIN or a Y/N only a few characters.
export const HALF_ROW = 'tw:flex tw:min-w-0 tw:flex-1 tw:flex-col tw:gap-2 tw:md:flex-row tw:md:items-center tw:md:gap-4';
// the label column of the left half and of the right half, so the boxes of each half start on one line
export const LEFT_LABEL = '125px';
export const RIGHT_LABEL = '110px';

export const includesText = (text, query) => String(text || '').toLowerCase().includes(String(query || '').toLowerCase());

// ComboInput settings of the master lists: the code is shown bold, the name beside it
export const COUNTRY_LIST = {
  getValue: (country) => country.code,
  getLabel: (country) => country.name,
  filter: (country, query) => includesText(country.name, query) || includesText(country.code, query),
};

export const PORT_LIST = {
  getValue: (port) => port.portCode,
  // a foreign port says its country too: on an air job two places can share a 3-letter code (PAR in FR and in US)
  getLabel: (port) => `${port.portName}${port.countryCode ? `, ${port.countryCode}` : ''} (${port.category})`,
  filter: (port, query) => includesText(port.portName, query) || includesText(port.portCode, query),
};

export const UQC_LIST = {
  getValue: (uqc) => uqc.uqcCode,
  getLabel: (uqc) => uqc.description,
  filter: (uqc, query) => includesText(uqc.uqcCode, query) || includesText(uqc.description, query),
};
