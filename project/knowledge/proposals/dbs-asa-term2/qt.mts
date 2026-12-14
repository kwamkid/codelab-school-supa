import { readFileSync, writeFileSync } from 'fs';
import { ensurePdfServerRuntime } from '/Users/ampstark/Projects/aoo/aoocommerce/lib/pdf-server';
import { generateQuotationPdf } from '/Users/ampstark/Projects/aoo/aoocommerce/lib/quotation-pdf';
export async function run(out: string) {
ensurePdfServerRuntime();
const logo = readFileSync('/Users/ampstark/Projects/codelab/codelab-school-supa/public/logo-just-logo.svg');
const company = {
  name: 'CodeLab Thailand',
  tax_company_name: 'บริษัท คิดส์ เพาเวอร์ จำกัด',
  tax_branch: 'สำนักงานใหญ่',
  address: '9 ถนนพระรามที่ 2 แขวงท่าข้าม เขตบางขุนเทียน กรุงเทพมหานคร 10150',
  tax_id: '0105567222067',
  phone: '089-153-0539',
  logo_url: 'data:image/svg+xml;base64,' + logo.toString('base64'),
  vat_registered: false,
};
const items = [
  { product_name: 'VEX GO Robotics & STEM — Term 2 (Equipment not included)',
    sku: 'Y3 – Y5 · วันพฤหัส 2 คลาส: ASA slot 1 (15:20–16:20) และ slot 2 (16:20–17:20) · ราคาต่อ ชม./คน (1 ครั้ง = 1 ชม. = 550 บาท)',
    quantity: 1, unit_price: 550, discount_amount: 0, line_total: 550 },
  { product_name: 'VEX IQ Robotics — Term 2 (Equipment not included)',
    sku: 'Y6 – Y9 · วันศุกร์ ASA slot 1 + 2 (15:20–17:20) · ราคาต่อ ชม./คน (1 ครั้ง = 2 ชม. = 900 บาท)',
    quantity: 1, unit_price: 450, discount_amount: 0, line_total: 450 },
];
const blob = await generateQuotationPdf({
  quotation_number: 'QT2026120001', status: 'draft', issue_date: '2026-12-14', valid_until: '2027-01-13',
  payment_terms: 'ตามจำนวนนักเรียนและชั่วโมงเรียนจริง',
  notes: 'DBS ASA Program — Term 2 (5 Jan – 2 Apr 2027)\nVEX GO: วันพฤหัส · VEX IQ: วันศุกร์\nราคาคิดต่อชั่วโมงต่อนักเรียน 1 คน\nไม่รวมอุปกรณ์ (VEX GO / VEX IQ kits)',
  buyer_name: 'DBS Denla British School', buyer_branch: 'สำนักงานใหญ่',
  items_total: 1000, discount_amount: 0, subtotal: 1000, vat_amount: 0, total_amount: 1000, items,
}, false, { company, marks: null });
writeFileSync(out, Buffer.from(await blob.arrayBuffer()));
console.log('ok');
}
