/**
 * Membuat berkas PDF minimal yang valid (%PDF-1.4) di memori untuk pratinjau & unduhan signed URL
 * ketika bucket Supabase Storage belum terhubung.
 */
function escapePdfText(text: string): string {
  return text
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

export function buildSamplePdfBlob(lines: string[]): Blob {
  const textOps = lines
    .map((line, index) => {
      const fontSize = index === 0 ? 15 : index === 1 ? 11 : 10;
      const dy = index === 0 ? 770 : index === 1 ? -20 : -18;
      const posOp = index === 0 ? `50 ${dy} Td` : `0 ${dy} Td`;
      return `/F1 ${fontSize} Tf ${posOp} (${escapePdfText(line)}) Tj`;
    })
    .join("\n");

  const streamContent = `BT\n${textOps}\nET`;
  const objects: string[] = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    `5 0 obj\n<< /Length ${streamContent.length} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }
  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

  return new Blob([pdf], { type: "application/pdf" });
}
