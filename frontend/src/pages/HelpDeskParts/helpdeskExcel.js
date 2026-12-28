// The Excel file of a ticket list: the tickets as the list shows them, with what was done and the dates.
import { writeSheet } from '../PurchaseParts/assetStock';
import { EXCEL_HEADER, excelLine } from './helpdeskText';

const today = () => new Date().toISOString().slice(0, 10);

export const ticketsToExcel = (rows) => writeSheet(`Help_Desk_Tickets_${today()}.xlsx`, 'Tickets', EXCEL_HEADER, rows.map(excelLine));
