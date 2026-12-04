/**
 * Parses Google Search Console performance export files (CSV)
 * and manually pasted text.
 */

// Helper to clean quotes and whitespace
function cleanCell(cell) {
  if (!cell) return '';
  return cell.replace(/^["']|["']$/g, '').trim();
}

/**
 * Parses a CSV content string into structured keyword objects
 * @param {string} text - Raw file content
 * @param {string} timeframe - Target timeframe ('24h', '7d', '1m', '3m')
 * @returns {Array} List of keywords
 */
export function parseGscCsv(text, timeframe = '1m') {
  if (!text) return [];

  // Split into lines, handle CRLF
  const lines = text.split(/\r?\n/);
  if (lines.length === 0) return [];

  // Parse lines into cells, taking quotes into account
  const rows = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    // Simple CSV splitter that respects double quotes
    const cells = [];
    let inQuotes = false;
    let currentCell = '';
    
    for (let c = 0; c < line.length; c++) {
      const char = line[c];
      if (char === '"') {
        inQuotes = !inQuotes;
      } else if (char === ',' && !inQuotes) {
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

  // Detect headers
  const firstRow = rows[0].map(c => c.toLowerCase());
  
  // Potential header matchers
  const headerMap = {
    query: ['query', 'keywords', 'keyword', '查询字符', '关键字', '关键词', '查询'],
    clicks: ['clicks', 'click', '点击次数', '点击', '点击量'],
    impressions: ['impressions', 'impression', '展示次数', '展示', '展现', '曝光量', '曝光'],
    ctr: ['ctr', 'click through rate', '点击率'],
    position: ['position', 'average position', '平均排名', '排名', '位置']
  };

  const headerIndices = {
    query: -1,
    clicks: -1,
    impressions: -1,
    ctr: -1,
    position: -1
  };

  // Find index for each field
  for (let col = 0; col < firstRow.length; col++) {
    const cellValue = firstRow[col];
    for (const [field, aliases] of Object.entries(headerMap)) {
      if (aliases.some(alias => cellValue === alias || cellValue.includes(alias))) {
        headerIndices[field] = col;
        break;
      }
    }
  }

  let startRow = 1;
  // If we couldn't match 'query' index, maybe there are no headers and it's just raw data
  if (headerIndices.query === -1) {
    // Guess positions: Column 0: Query, 1: Clicks, 2: Impressions, 3: CTR, 4: Position
    headerIndices.query = 0;
    headerIndices.clicks = rows[0].length > 1 ? 1 : -1;
    headerIndices.impressions = rows[0].length > 2 ? 2 : -1;
    headerIndices.ctr = rows[0].length > 3 ? 3 : -1;
    headerIndices.position = rows[0].length > 4 ? 4 : -1;
    startRow = 0; // Start parsing from row 0
  }

  const results = [];
  for (let r = startRow; r < rows.length; r++) {
    const row = rows[r];
    const query = row[headerIndices.query];
    
    // Skip if query is empty or if it looks like a header name itself
    if (!query || query.toLowerCase() === 'query' || query.toLowerCase() === '查询字符') continue;

    // Parse metrics safely
    let clicks = 0;
    if (headerIndices.clicks !== -1 && row[headerIndices.clicks]) {
      clicks = parseInt(row[headerIndices.clicks].replace(/[^0-9]/g, ''), 10) || 0;
    }

    let impressions = 0;
    if (headerIndices.impressions !== -1 && row[headerIndices.impressions]) {
      impressions = parseInt(row[headerIndices.impressions].replace(/[^0-9]/g, ''), 10) || 0;
    }

    let ctr = 0;
    if (headerIndices.ctr !== -1 && row[headerIndices.ctr]) {
      // Handles percentages like "1.5%" or raw float "0.015"
      const ctrStr = row[headerIndices.ctr].replace(/%/g, '').trim();
      const val = parseFloat(ctrStr);
      if (!isNaN(val)) {
        ctr = row[headerIndices.ctr].includes('%') ? val / 100 : val;
      }
    } else if (clicks > 0 && impressions > 0) {
      ctr = clicks / impressions;
    }

    let position = 0;
    if (headerIndices.position !== -1 && row[headerIndices.position]) {
      position = parseFloat(row[headerIndices.position]) || 0;
    }

    results.push({
      query,
      source: 'gsc',
      clicks,
      impressions,
      ctr,
      position,
      timeframe
    });
  }

  return results;
}

/**
 * Parses raw pasted text where keywords are separated by commas, tabs or newlines
 * @param {string} text - User pasted text
 * @param {string} timeframe - Target timeframe
 * @returns {Array} List of keywords
 */
export function parsePastedKeywords(text, timeframe = '1m') {
  if (!text) return [];

  // Try split by lines
  const lines = text.split(/\r?\n/);
  const results = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    // Check if it's a CSV row (has commas or tabs)
    if (line.includes(',') || line.includes('\t')) {
      const delimiter = line.includes('\t') ? '\t' : ',';
      const parts = line.split(delimiter).map(cleanCell);
      
      const query = parts[0];
      if (!query || query.toLowerCase() === 'query' || query.toLowerCase() === '关键词') continue;

      const clicks = parts.length > 1 ? (parseInt(parts[1], 10) || 0) : 0;
      const impressions = parts.length > 2 ? (parseInt(parts[2], 10) || 0) : 0;
      let ctr = 0;
      if (parts.length > 3 && parts[3]) {
        const ctrStr = parts[3].replace(/%/g, '').trim();
        const val = parseFloat(ctrStr);
        if (!isNaN(val)) {
          ctr = parts[3].includes('%') ? val / 100 : val;
        }
      } else if (clicks > 0 && impressions > 0) {
        ctr = clicks / impressions;
      }
      const position = parts.length > 4 ? (parseFloat(parts[4]) || 0) : 0;

      results.push({
        query,
        source: 'gsc',
        clicks,
        impressions,
        ctr,
        position,
        timeframe
      });
    } else {
      // Just a single keyword on this line
      results.push({
        query: line,
        source: 'gsc',
        clicks: 0,
        impressions: 0,
        ctr: 0,
        position: 0,
        timeframe
      });
    }
  }

  return results;
}

/**
 * Analyzes GSC and Semrush keywords to determine writing priority and actionable SEO recommendations.
 */
export function analyzeKeywordsPriority(keywords) {
  if (!keywords || keywords.length === 0) return [];

  return keywords.map(kw => {
    let priority = 'low'; // 'high' | 'medium' | 'low'
    let recommendation = '建议观察';
    let type = 'opportunity'; // 'sprint' | 'ctr' | 'opportunity' | 'maintain' | 'comp-gold' | 'comp-normal' | 'comp-hard'

    if (kw.source === 'gsc' || !kw.source) {
      const pos = kw.position || 0;
      const impressions = kw.impressions || 0;
      const ctr = kw.ctr || 0;

      if (pos >= 11 && pos <= 20 && impressions > 0) {
        priority = 'high';
        recommendation = '🚀 冲刺首页：目前排在第2页，搜索流量的黄金跳板。写一篇新文章或者在此基础上大幅扩充内容，即可打入首页。';
        type = 'sprint';
      } else if (impressions > 300 && ctr < 0.015) {
        priority = 'high';
        recommendation = '🔥 优化点击率 (CTR)：有大量曝光但几乎没有点击。建议重写吸引人的 H1、网页标题，或调整内容更紧密地契合搜索意图。';
        type = 'ctr';
      } else if (pos > 20 && impressions > 50) {
        priority = 'medium';
        recommendation = '🌱 长尾商机：Google 已经开始收录并产生曝光。适合写新博文，围绕该长尾词展开，进一步筑固整站主题权威。';
        type = 'opportunity';
      } else if (pos >= 1 && pos <= 3) {
        priority = 'low';
        recommendation = '🟢 稳固排名：当前排在前3名。排名极为稳固，无需改动文章，只需做好日常排名监测。';
        type = 'maintain';
      } else {
        priority = 'low';
        recommendation = '⚙️ 基础长尾：目前曝光极低，可以做辅助长尾词融入到大主题的文章中。';
        type = 'opportunity';
      }
    } else if (kw.source === 'semrush') {
      const kd = kw.kd || 0;
      const vol = kw.volume || 0;

      if (kd < 30 && vol >= 300) {
        priority = 'high';
        recommendation = '💎 竞品软肋黄金词：搜索量高且关键词难度 (KD) 极低。这是新站流量爆发的最佳红利词，强烈推荐立即建档撰写！';
        type = 'comp-gold';
      } else if (kd >= 30 && kd <= 50 && vol >= 800) {
        priority = 'medium';
        recommendation = '📈 中难度潜力词：难度中等但检索量巨大。建议将本词作为次级标题融入核心文章中，或后期规划撰写。';
        type = 'comp-normal';
      } else if (kd > 50) {
        priority = 'low';
        recommendation = '⚠️ 高难竞争词：难度极高，大厂盘踞。新站目前不建议硬碰硬，建议暂时搁置。';
        type = 'comp-hard';
      } else {
        priority = 'low';
        recommendation = '🌱 小量长尾：检索量较少但难度低，适合作为次要关键词塞入其他文章。';
        type = 'comp-normal';
      }
    }

    return {
      ...kw,
      priority,
      recommendation,
      type
    };
  });
}
