import { lengthProps } from '@/lib/textLimit';

// How long a text of the Shipping Bill may be: the field lengths of the ICEGATE SB JSON (CACHE01), under the names the
// export screens keep the values by. A box with one of these names takes no more characters than the file does, so
// nothing typed is cut off later. Text that is already longer (an old job, a job read from a file) stays as it is on
// screen and is reported when the Shipping Bill is validated.
export const SB_HEADER_LIMITS = {
  shipperName: 50,
  shipperAddress1: 35,
  shipperAddress2: 35,
  shipperCity: 35,
  shipperPin: 6,
  consigneeName: 35,
  consigneeAddress1: 35,
  consigneeAddress2: 35,
  consigneeAddress3: 35,
  consigneeAddress4: 35,
  rbiNo: 20,
  autoField_16: 300, // marks & numbers
  autoField_22: 15, // MAWB / MBL no
  autoField_24: 15, // HAWB / HBL no
};

export const SB_INVOICE_LIMITS = {
  no: 17,
  buyerName: 35,
  buyerAddress: 35, // each of the four address lines
  contractNo: 30,
  aeoCode: 17,
  aeoRole: 3,
  termPlace: 35,
  tpName: 70,
  tpAddress1: 70,
  tpAddress2: 50, // the flat file takes less than the JSON (70)
  tpCity: 35,
  tpPin: 10,
  tpCntryDiv: 35,
};

export const SB_ITEM_LIMITS = {
  desc: 120, // three lines of 40 in the file
  unit: 3,
  rateUnit: 3,
  endUse: 20,
  hawb: 15,
};

// e-Sanchit window: the document reference no of the supporting documents
export const SB_DOCUMENT_REFERENCE_LIMIT = 17;

export const SB_CONTAINER_LIMITS = {
  containerNo: 15,
  exciseSealNo: 35,
  deviceId: 35,
};

/** Props of a box with one of these lengths: typing stops there, a longer text already in the box shows red. */
export const sbLimit = (limit, text) => lengthProps(limit, text, 'Shipping Bill');
