function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

function escapeHtml(value: string | number | null | undefined): string {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function downloadCsvFile(
  fileName: string,
  headers: ReadonlyArray<string>,
  rows: ReadonlyArray<ReadonlyArray<string | number | null | undefined>>,
): void {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  // UTF-8 BOM para que Excel abra acentos en español correctamente
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName.endsWith('.csv') ? fileName : `${fileName}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 5_000);
}

export function printListDocument(options: {
  title: string;
  subtitle: string;
  meta?: ReadonlyArray<{ label: string; value: string }>;
  headers: ReadonlyArray<string>;
  rows: ReadonlyArray<ReadonlyArray<string | number | null | undefined>>;
}): void {
  const printWindow = window.open('', '_blank', 'width=960,height=720');
  if (!printWindow) return;

  const emitted = new Date().toLocaleString('es-VE');
  const metaHtml =
    options.meta && options.meta.length > 0
      ? `<div class="meta">${options.meta
          .map(
            (m) =>
              `<div class="meta-item"><span>${escapeHtml(m.label)}</span><strong>${escapeHtml(m.value)}</strong></div>`,
          )
          .join('')}</div>`
      : '';

  const thead = `<tr>${options.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr>`;
  const tbody = options.rows
    .map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`)
    .join('');

  printWindow.document.write(`<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(options.title)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #25221e; margin: 28px; font-size: 12px; }
    .bar { height: 4px; background: #1c1917; margin-bottom: 16px; }
    .hdr { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 1px solid #d6d3d1; padding-bottom: 10px; margin-bottom: 14px; }
    .brand { font-size: 10px; font-weight: 700; color: #78716c; letter-spacing: 0.08em; }
    h1 { margin: 2px 0 0; font-size: 17px; }
    .sub { font-size: 11px; color: #57534e; margin-top: 2px; }
    .date { font-size: 10px; color: #78716c; text-align: right; }
    .meta { display: flex; flex-wrap: wrap; gap: 16px; margin-bottom: 14px; padding: 8px 10px; background: #f5f5f4; border: 1px solid #e7e5e4; }
    .meta-item span { display: block; font-size: 9.5px; text-transform: uppercase; color: #78716c; }
    .meta-item strong { font-size: 12px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th, td { border-bottom: 1px solid #e7e5e4; padding: 6px 8px; text-align: left; }
    th { font-size: 10px; text-transform: uppercase; color: #57534e; background: #fafaf9; border-bottom: 1px solid #d6d3d1; }
    @media print { body { margin: 12mm; } }
  </style>
</head>
<body>
  <div class="bar"></div>
  <div class="hdr">
    <div>
      <div class="brand">FNP · ALMACÉN GENERAL DE DEPÓSITO</div>
      <h1>${escapeHtml(options.title)}</h1>
      <div class="sub">${escapeHtml(options.subtitle)}</div>
    </div>
    <div class="date">Emitido: ${escapeHtml(emitted)}</div>
  </div>
  ${metaHtml}
  <table>
    <thead>${thead}</thead>
    <tbody>${tbody}</tbody>
  </table>
  <script>window.onload = function () { window.print(); };</script>
</body>
</html>`);
  printWindow.document.close();
}
