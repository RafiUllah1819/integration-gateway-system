import PDFDocument from 'pdfkit';

export interface ReportData {
  jobId: string;
  partnerId: string;
  partnerName: string;
  metadata: Record<string, unknown>;
  attachments: Array<{ originalName: string; mimeType: string; sizeBytes: number }>;
  processedAt: Date;
}

// Returns raw PDF bytes
export function generateJobReport(data: ReportData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50 });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Header
    doc
      .fontSize(20)
      .text('Integration Gateway — Job Report', { align: 'center' })
      .moveDown();

    // Job summary
    doc.fontSize(12).text(`Job ID:        ${data.jobId}`);
    doc.text(`Partner:       ${data.partnerName} (${data.partnerId})`);
    doc.text(`Processed at:  ${data.processedAt.toISOString()}`);
    doc.moveDown();

    // Metadata
    doc.fontSize(14).text('Metadata', { underline: true }).moveDown(0.5);
    doc.fontSize(10).text(JSON.stringify(data.metadata, null, 2));
    doc.moveDown();

    // Attachments
    doc.fontSize(14).text('Attachments', { underline: true }).moveDown(0.5);
    if (data.attachments.length === 0) {
      doc.fontSize(10).text('None');
    } else {
      data.attachments.forEach((a, i) => {
        doc
          .fontSize(10)
          .text(`${i + 1}. ${a.originalName}  [${a.mimeType}]  ${(a.sizeBytes / 1024).toFixed(1)} KB`);
      });
    }

    doc.end();
  });
}
