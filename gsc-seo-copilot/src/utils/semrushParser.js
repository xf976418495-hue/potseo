/**
 * Parses Semrush keywords CSV export files.
 */

function cleanCell(cell) {
  if (!cell) return '';
  return cell.replace(/^["']|["']$/g, '').trim();
}

/**
 * Parses Semrush CSV content.
 * Supports comma-separated and semicolon-separated formats.
 */
export function parseSemrushCsv(text) {
  if (!text) return [];

  const lines = text.split(/\r?\n/);
  if (lines.length === 0) return [];

  const firstLine = lines[0];
  const semicolonCount = (firstLine.match(/;/g) || []).length;
  const commaCount = (firstLine.match(/,/g) || []).length;
  const separator = semicolonCount > commaCount ? ';' : ',';

  const rows = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    const cells = [];
    let inQuotes = false;
    let currentCell = '';
    
    for (let c = 0; c < line.length; c++) {
      const char = line[c];
      if (char === '"') {
        inQuotes = !inQuotes;
      } else if (char === separator && !inQuotes) {
        cells.push(cleanCell(currentCell));
        currentCell = '';
      } else {
        currentCell += char;
      }
    }
    cells.push(cleanCell(currentCell));
    
    if (cells.length > 0 && cells.some(c => c !== '')) {
      rows.push(cells);
    }
  }

  if (rows.length === 0) return [];

  const headers = rows[0].map(c => c.toLowerCase());
  const headerIndices = {
    keyword: -1,
    volume: -1,
    kd: -1,
    cpc: -1,
    competition: -1
  };

  const headerMap = {
    keyword: ['keyword', '关键词', '关键字', '词'],
    volume: ['search volume', 'volume', '搜索量', '检索量', '月搜索量'],
    kd: ['keyword difficulty', 'kd', 'kd %', '关键词难度', '难度'],
    cpc: ['cpc', 'cpc (usd)', 'cpc (cny)', '每次点击费用'],
    competition: ['competition', 'competitive density', '竞争度', '竞争烈度']
  };

  for (let col = 0; col < headers.length; col++) {
    const cellValue = headers[col];
    for (const [field, aliases] of Object.entries(headerMap)) {
      if (aliases.some(alias => cellValue === alias || cellValue.includes(alias))) {
        headerIndices[field] = col;
        break;
      }
    }
  }

  let startRow = 1;
  if (headerIndices.keyword === -1) {
    headerIndices.keyword = 0;
    headerIndices.volume = rows[0].length > 1 ? 1 : -1;
    headerIndices.kd = rows[0].length > 2 ? 2 : -1;
    headerIndices.cpc = rows[0].length > 3 ? 3 : -1;
    headerIndices.competition = rows[0].length > 4 ? 4 : -1;
    startRow = 0;
  }

  const results = [];
  for (let r = startRow; r < rows.length; r++) {
    const row = rows[r];
    const query = row[headerIndices.keyword];

    if (!query || query.toLowerCase() === 'keyword' || query.toLowerCase() === '关键词') continue;

    let volume = 0;
    if (headerIndices.volume !== -1 && row[headerIndices.volume]) {
      volume = parseInt(row[headerIndices.volume].replace(/[^0-9]/g, ''), 10) || 0;
    }

    let kd = 0;
    if (headerIndices.kd !== -1 && row[headerIndices.kd]) {
      kd = parseFloat(row[headerIndices.kd].replace(/%/g, '')) || 0;
    }

    let cpc = 0;
    if (headerIndices.cpc !== -1 && row[headerIndices.cpc]) {
      cpc = parseFloat(row[headerIndices.cpc].replace(/[^0-9.]/g, '')) || 0;
    }

    let competition = 0;
    if (headerIndices.competition !== -1 && row[headerIndices.competition]) {
      competition = parseFloat(row[headerIndices.competition]) || 0;
    }

    results.push({
      query,
      source: 'semrush',
      volume,
      kd,
      cpc,
      competition,
      timeframe: 'none'
    });
  }

  return results;
}
