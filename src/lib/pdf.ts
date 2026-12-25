import { jsPDF } from 'jspdf';
import type { Agreement, Organisation, Invoice } from '../types/proofloop';
import { formatMoney } from './money';

export function downloadInvoicePdf(invoice: Invoice, org: Organisation): void {
  const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  let y = 52;

  // Header band
  pdf.setFillColor(11, 25, 44);
  pdf.rect(0, 0, pageWidth, 88, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(20);
  pdf.text(org.name || 'ProofLoop Workspace', 44, 42);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10);
  pdf.text(org.businessEmail || '', 44, 60);

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(18);
  pdf.text('INVOICE', pageWidth - 44, 42, { align: 'right' });
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10);
  pdf.text(invoice.invoiceNumber, pageWidth - 44, 60, { align: 'right' });

  y = 118;
  pdf.setTextColor(15, 23, 42);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10);
  pdf.text('FROM', 44, y);
  pdf.text('BILL TO', 280, y);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10);
  const orgLines = pdf.splitTextToSize(
    `${org.name}\n${org.businessEmail}${org.businessAddress ? `\n${org.businessAddress}` : ''}`,
    210,
  );
  const clientLines = pdf.splitTextToSize(
    `${invoice.clientName}\n${invoice.clientEmail}\nProject: ${invoice.projectTitle}`,
    240,
  );
  pdf.text(orgLines, 44, y + 16);
  pdf.text(clientLines, 280, y + 16);

  y += 88;
  pdf.setDrawColor(226, 232, 240);
  pdf.line(44, y, pageWidth - 44, y);
  y += 22;

  pdf.setFont('helvetica', 'bold');
  pdf.text(`Issue Date: ${invoice.issueDate}`, 44, y);
  pdf.text(`Due Date: ${invoice.dueDate}`, 200, y);
  pdf.text(`Currency: ${invoice.currency}`, 350, y);
  pdf.text(`Status: ${invoice.status.replace('_', ' ').toUpperCase()}`, pageWidth - 44, y, {
    align: 'right',
  });

  y += 24;
  pdf.setFillColor(248, 250, 252);
  pdf.rect(44, y, pageWidth - 88, 26, 'F');
  pdf.setFontSize(9);
  pdf.text('DESCRIPTION', 54, y + 17);
  pdf.text('QTY', 340, y + 17, { align: 'right' });
  pdf.text('UNIT PRICE', 435, y + 17, { align: 'right' });
  pdf.text('AMOUNT', pageWidth - 54, y + 17, { align: 'right' });

  y += 38;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10);

  for (const item of invoice.items) {
    if (y > 700) {
      pdf.addPage();
      y = 54;
    }
    const descLines = pdf.splitTextToSize(item.description, 255);
    pdf.text(descLines, 54, y);
    pdf.text(String(item.quantity), 340, y, { align: 'right' });
    pdf.text(formatMoney(item.unitPriceCents, invoice.currency), 435, y, { align: 'right' });
    pdf.text(formatMoney(item.lineTotalCents, invoice.currency), pageWidth - 54, y, { align: 'right' });
    y += Math.max(22, descLines.length * 14 + 8);
    pdf.setDrawColor(241, 245, 249);
    pdf.line(44, y - 6, pageWidth - 44, y - 6);
  }

  y += 14;
  const totalsX = pageWidth - 190;
  pdf.text('Subtotal:', totalsX, y);
  pdf.text(formatMoney(invoice.subtotalCents, invoice.currency), pageWidth - 54, y, { align: 'right' });
  y += 18;

  const taxPct = (invoice.taxRateBps / 100).toFixed(2);
  pdf.text(`${invoice.taxLabel || 'Tax'} (${taxPct}%):`, totalsX, y);
  pdf.text(formatMoney(invoice.taxCents, invoice.currency), pageWidth - 54, y, { align: 'right' });
  y += 18;

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(11);
  pdf.text('Total:', totalsX, y);
  pdf.text(formatMoney(invoice.totalCents, invoice.currency), pageWidth - 54, y, { align: 'right' });
  y += 18;

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10);
  pdf.text('Paid to Date:', totalsX, y);
  pdf.text(formatMoney(invoice.paidCents, invoice.currency), pageWidth - 54, y, { align: 'right' });
  y += 18;

  pdf.setFont('helvetica', 'bold');
  pdf.text('Balance Due:', totalsX, y);
  pdf.text(formatMoney(invoice.balanceCents, invoice.currency), pageWidth - 54, y, { align: 'right' });

  if (invoice.notes) {
    y += 36;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9);
    pdf.text('NOTES & PAYMENT INSTRUCTIONS', 44, y);
    pdf.setFont('helvetica', 'normal');
    pdf.text(pdf.splitTextToSize(invoice.notes, pageWidth - 88), 44, y + 14);
  }

  pdf.setFontSize(8);
  pdf.setTextColor(100, 116, 139);
  pdf.text(
    'Tax settings are configurable per invoice. Verify tax treatment and local invoicing rules for your jurisdiction.',
    44,
    pdf.internal.pageSize.getHeight() - 36,
  );

  pdf.save(`${invoice.invoiceNumber}.pdf`);
}

export function downloadAgreementPdf(agreement: Agreement, org: Organisation): void {
  const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  let y = 52;

  pdf.setFillColor(11, 25, 44);
  pdf.rect(0, 0, pageWidth, 84, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(18);
  pdf.text(agreement.title, 44, 40);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10);
  pdf.text(
    `${org.name} · Version ${agreement.version} · Status: ${agreement.status.toUpperCase()}`,
    44,
    60,
  );

  y = 116;
  pdf.setTextColor(15, 23, 42);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10);
  pdf.text(`Client: ${agreement.clientName} (${agreement.clientEmail})`, 44, y);
  pdf.text(`Project: ${agreement.projectTitle}`, 44, y + 16);
  pdf.text(
    `Agreed Price: ${formatMoney(agreement.priceCents, agreement.currency)} · Start: ${agreement.startDate} · Deadline: ${agreement.deadline}`,
    44,
    y + 32,
  );

  y += 58;
  pdf.setFont('helvetica', 'bold');
  pdf.text('AGREED SCOPE', 44, y);
  y += 16;
  pdf.setFont('helvetica', 'normal');
  const scopeLines = pdf.splitTextToSize(agreement.scopeSummary, pageWidth - 88);
  pdf.text(scopeLines, 44, y);
  y += scopeLines.length * 14 + 20;

  if (agreement.deliverablesList.length > 0) {
    pdf.setFont('helvetica', 'bold');
    pdf.text('DELIVERABLES', 44, y);
    y += 16;
    pdf.setFont('helvetica', 'normal');
    for (const item of agreement.deliverablesList) {
      const lines = pdf.splitTextToSize(`• ${item}`, pageWidth - 96);
      pdf.text(lines, 50, y);
      y += lines.length * 14 + 4;
    }
    y += 12;
  }

  pdf.setFont('helvetica', 'bold');
  pdf.text('PAYMENT TERMS', 44, y);
  y += 16;
  pdf.setFont('helvetica', 'normal');
  const termLines = pdf.splitTextToSize(agreement.paymentTerms, pageWidth - 88);
  pdf.text(termLines, 44, y);
  y += termLines.length * 14 + 24;

  if (agreement.acknowledgedAt) {
    pdf.setFont('helvetica', 'bold');
    pdf.text(`Electronic Acknowledgement Recorded: ${agreement.acknowledgedBy} on ${agreement.acknowledgedAt}`, 44, y);
    y += 18;
  }

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  pdf.setTextColor(100, 116, 139);
  const disclaimer =
    'Notice: Electronic acknowledgement in ProofLoop records mutual commercial confirmation and timestamped audit history, and does not constitute a regulated cryptographic digital signature under local e-signature statutes unless independently executed.';
  pdf.text(pdf.splitTextToSize(disclaimer, pageWidth - 88), 44, pdf.internal.pageSize.getHeight() - 48);

  pdf.save(`Agreement-${agreement.title.replace(/[^a-zA-Z0-9_-]+/g, '_')}-v${agreement.version}.pdf`);
}
