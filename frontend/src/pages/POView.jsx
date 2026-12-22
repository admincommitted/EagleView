import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Download, FileText } from 'lucide-react';
import html2pdf from 'html2pdf.js';
import { errorMessage } from '@/services/axiosInstance';
import { rgbColorsForHtml2canvas } from '@/lib/cssColors';
import { Button, Page, PageHeader } from '@/components/ui';
import { purchaseApi } from './PurchaseParts/purchaseApi';
import MaterialReceivedNote from './PurchaseParts/MaterialReceivedNote';
import PurchaseOrderDocument from './PurchaseParts/PurchaseOrderDocument';
import { branchRows } from './PurchaseParts/purchaseFormat';
import { filled, letterHead } from './PurchaseParts/letterHead';

const PDF_OPTIONS = {
  margin: 0.5,
  image: { type: 'jpeg', quality: 0.98 },
  html2canvas: { scale: 2, ...rgbColorsForHtml2canvas },
  jsPDF: { unit: 'in', format: 'letter', orientation: 'portrait' },
};

const dayMonthYear = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
};

const sameName = (first, second) => first && second && String(first).toUpperCase() === String(second).toUpperCase();

function poBranch(branches, branchName) {
  return branches.find((branch) => [branch.branchName, branch.branchCode, branch.icaffeCode].some((name) => sameName(name, branchName)))
    || branches.find((branch) => branch.isDefault)
    || {};
}

export default function POView() {
  const { id } = useParams();
  const [po, setPo] = useState(null);
  const [company, setCompany] = useState({});
  const [branches, setBranches] = useState([]);
  const sheetRef = useRef(null);

  useEffect(() => {
    const loadPurchaseOrder = async () => {
      try {
        setPo(await purchaseApi.purchaseOrder(id));
      } catch (error) {
        console.error(errorMessage(error));
      }
    };
    loadPurchaseOrder();
  }, [id]);

  useEffect(() => {
    const loadCompany = async () => {
      try {
        setCompany((await purchaseApi.companyProfile())?.data || {});
      } catch {
        // the tax-invoice head is used
      }
    };
    const loadBranches = async () => {
      try {
        setBranches(branchRows(await purchaseApi.companyBranches()));
      } catch {
        // the tax-invoice head is used
      }
    };
    loadCompany();
    loadBranches();
  }, []);

  if (!po) return <div>Loading...</div>;

  const branch = poBranch(branches, po.branch);
  const head = letterHead(company, branch);
  const shipAddress = filled(branch.address) || [head.line1, head.line2].join(', ');
  const downloadPdf = () => html2pdf().set({ ...PDF_OPTIONS, filename: `${po.poNumber}.pdf` }).from(sheetRef.current).save();

  return (
    <Page className="tw:mx-auto tw:w-full tw:max-w-[800px]">
      <PageHeader icon={FileText} title={`PO Details: ${po.poNumber}`}
        actions={<Button variant="default" onClick={downloadPdf}><Download /> Download PDF</Button>} />

      <PurchaseOrderDocument po={po} head={head} shipAddress={shipAddress} issuedOn={dayMonthYear(po.createdAt)} sheetRef={sheetRef} />

      {po.status === 'Approved' && <MaterialReceivedNote />}
    </Page>
  );
}
