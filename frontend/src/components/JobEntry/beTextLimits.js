import { lengthProps } from '@/lib/textLimit';

// How long a text may be in the Bill of Entry file that goes to ICEGATE.
//
// The lengths are those of the ICEGATE BE JSON schema; where the file takes less than the schema allows (the supplier
// name and address, the reason of a permission request) or the BE checks refuse a shorter text (the invoice number),
// that shorter length. The boxes of the Import job stop taking letters at these lengths, so what is typed is never
// cut or refused later. A text that comes in another way - a party picked from the master, a job read from a file -
// is still checked at Validate / Submit (node-backend/src/utils/customs/icegateValidate.js).

// Job Header: importer, IGM, containers, bond, certificate, High Sea Sale seller
export const BE_HEADER_LIMITS = {
  nameOfImporter: 50,
  iecCode: 10,
  address1: 35,
  address2: 35,
  city: 35,
  state: 25,
  pin: 6,
  aeoCode: 10,
  autoField_13: 20, // CTX registration no
  igmNumber: 7,
  mawbNo: 20,
  hawbNo: 20,
  marksAndNumbers1: 40,
  gatewayIgmNo: 7,
  contNo: 11,
  sealNo: 10,
  truckNo: 20,
  autoField_24: 10, // bond no
  autoField_26: 2, // bond code
  autoField_30: 30, // certificate no
  autoField_32: 2, // certificate type
  hssName: 50,
  autoField_41: 10, // seller IEC
  autoField_42: 35, // seller address 1
  autoField_43: 35, // seller address 2
  autoField_44: 35, // seller city
  autoField_45: 6, // seller PIN
  permissionReason: 120,
};

// Invoices: the invoice itself, supplier, seller, broker, third party, references
export const BE_INVOICE_LIMITS = {
  invNo: 16,
  supplierName: 70,
  supplierAddress1: 70,
  supplierAddress2: 35,
  supplierAddress3: 35,
  sellerName: 100,
  sellerAddress1: 100,
  sellerAddress2: 100,
  sellerAddress3: 100,
  sellerPin: 10,
  brokerName: 50,
  brokerAddress1: 35,
  brokerAddress2: 35,
  brokerAddress3: 35,
  brokerPin: 10,
  purchaseOrderNumber: 20,
  contractNumber: 20,
  lcNumber: 20,
  svbReferenceNumber: 20,
  otherRelevantInform: 100,
  conditionsAttachedWithSale: 40,
  natureOfDiscount: 35,
  thirdPartyName: 70,
  thirdPartyAddress1: 70,
  thirdPartyAddress2: 50,
  thirdPartyCity: 35,
  thirdPartyCntrySubDvsn: 35,
  thirdPartyPin: 10,
  termsPlace: 35,
  authorizedEconomicOperatorCode: 17,
  authorizedEconomicOperatorRole: 3,
};

// Items: the description (two fields of 60 in the file) and the notification boxes of the duty lines
export const BE_ITEM_LIMITS = {
  desc: 120,
  NotificationNo: 10,
  SrNo: 10,
};

/** Props of a box with one of these lengths: typing stops there, a longer text already in the box shows red. */
export const beLimit = (limit, text) => lengthProps(limit, text, 'Bill of Entry');
