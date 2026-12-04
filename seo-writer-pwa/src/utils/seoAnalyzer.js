/**
 * Multilingual Word Count Helper
 * Counts English words and CJK characters accurately.
 */
export function countWords(text) {
  if (!text) return 0;
  // Clean markdown syntax to get pure text content
  const cleanText = text
    .replace(/[\u005B\u005D#*`_~()]/g, ' ')
    .replace(/<\/?[^>]+(>|$)/g, ' '); // Strip HTML tags if any

  // Count CJK (Chinese, Japanese, Korean) characters
  const cjkMatches = cleanText.match(/[\u4e00-\u9fa5\u3040-\u309f\u30a0-\u30ff\uac00-\ud7af]/g) || [];
  const cjkCount = cjkMatches.length;

  // Remove CJK characters to count English/other space-separated words
  const nonCjkText = cleanText.replace(/[\u4e00-\u9fa5\u3040-\u309f\u30a0-\u30ff\uac00-\ud7af]/g, ' ');
  const wordMatches = nonCjkText.match(/[a-zA-Z0-9_\u00C0-\u00FF\u0100-\u017F'-]+/g) || [];
  const wordCount = wordMatches.length;

  return cjkCount + wordCount;
}

/**
 * Parses markdown to extract headings and audit their structure
 */
export function analyzeHeadings(markdown) {
  if (!markdown) return { headings: [], errors: ['No content found.'] };

  const lines = markdown.split('\n');
  const headings = [];
  const errors = [];
  let h1Count = 0;

  lines.forEach((line, index) => {
    // Match Markdown headers: # Header Text
    const match = line.match(/^(#{1,6})\s+(.+)$/);
    if (match) {
      const level = match[1].length;
      const text = match[2].trim();
      headings.push({ level, text, line: index + 1 });
      if (level === 1) {
        h1Count++;
      }
    }
  });

  // H1 validation
  if (h1Count === 0) {
    errors.push({
      type: 'warning',
      message: 'Missing H1 heading. Every page should have exactly one main H1 title.',
      id: 'missing-h1'
    });
  } else if (h1Count > 1) {
    errors.push({
      type: 'error',
      message: `Multiple H1 headings detected (${h1Count}). Good SEO practice requires only one H1.`,
      id: 'multiple-h1'
    });
  }

  // Heading hierarchy validation (check for skips, e.g. H2 to H4)
  let lastLevel = 0;
  headings.forEach((heading) => {
    if (lastLevel > 0 && heading.level > lastLevel + 1) {
      errors.push({
        type: 'warning',
        message: `Heading level skip detected: H${lastLevel} is directly followed by H${heading.level} ("${heading.text}").`,
        id: `skip-h${lastLevel}-h${heading.level}-${heading.line}`
      });
    }
    lastLevel = heading.level;
  });

  return { headings, errors };
}

/**
 * Analyzes keyword density and occurrences in critical SEO locations
 */
export function analyzeKeyword(markdown, keyword) {
  if (!keyword || !markdown) {
    return {
      count: 0,
      density: 0,
      checks: {
        inTitle: false,
        inIntroduction: false,
        inConclusion: false,
        inHeadings: false,
        densityStatus: 'none'
      }
    };
  }

  const cleanKeyword = keyword.trim().toLowerCase();
  const cleanMarkdown = markdown.toLowerCase();

  // Escape special regex characters in the keyword
  const escapedKeyword = cleanKeyword.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
  
  // Word boundary regex for English words or just raw matching for CJK characters
  let regex;
  const isCjk = /[\u4e00-\u9fa5\u3040-\u309f\u30a0-\u30ff\uac00-\ud7af]/.test(cleanKeyword);
  if (isCjk) {
    regex = new RegExp(escapedKeyword, 'gi');
  } else {
    regex = new RegExp(`\\b${escapedKeyword}\\b`, 'gi');
  }

  const matches = cleanMarkdown.match(regex) || [];
  const count = matches.length;

  const totalWords = countWords(markdown);
  const density = totalWords > 0 ? (count / totalWords) * 100 : 0;

  // Calculate density status
  let densityStatus = 'good'; // 1% to 2.5% is good
  if (density === 0) {
    densityStatus = 'none';
  } else if (density < 0.8) {
    densityStatus = 'low';
  } else if (density > 3.0) {
    densityStatus = 'high';
  }

  // 1. Check in Title (H1)
  const firstLine = markdown.split('\n').find(line => line.startsWith('# '));
  const inTitle = firstLine ? firstLine.toLowerCase().includes(cleanKeyword) : false;

  // 2. Check in Introduction (first 150 words)
  const words = markdown.split(/\s+/);
  const introText = words.slice(0, 150).join(' ').toLowerCase();
  const inIntroduction = introText.includes(cleanKeyword);

  // 3. Check in Conclusion (last 150 words)
  const conclusionText = words.slice(-150).join(' ').toLowerCase();
  const inConclusion = conclusionText.includes(cleanKeyword);

  // 4. Check in H2/H3 headings
  const headings = markdown.split('\n').filter(line => line.startsWith('## ') || line.startsWith('### '));
  const inHeadings = headings.some(h => h.toLowerCase().includes(cleanKeyword));

  return {
    count,
    density: parseFloat(density.toFixed(2)),
    checks: {
      inTitle,
      inIntroduction,
      inConclusion,
      inHeadings,
      densityStatus
    }
  };
}

/**
 * Calculates a basic readability/sentence length statistics for SEO
 */
export function analyzeReadability(markdown) {
  if (!markdown) return { score: 100, status: 'good', averageSentenceLength: 0 };

  const sentences = markdown.split(/[.!?。！？\n]/).filter(s => s.trim().length > 5);
  if (sentences.length === 0) return { score: 100, status: 'good', averageSentenceLength: 0 };

  let totalWords = 0;
  sentences.forEach(s => {
    totalWords += countWords(s);
  });

  const averageSentenceLength = parseFloat((totalWords / sentences.length).toFixed(1));

  let score = 100;
  let status = 'good';

  // Under 15 words per sentence is great, 15-22 is normal, above 22 is hard
  if (averageSentenceLength > 25) {
    score = 40;
    status = 'hard';
  } else if (averageSentenceLength > 18) {
    score = 75;
    status = 'moderate';
  }

  return {
    score,
    status,
    averageSentenceLength
  };
}

/**
 * Quick on-page SEO assessment summary
 */
export function getSEOScore(headingErrors, primaryKeywordMetrics, readabilityMetrics, wordCount) {
  let score = 100;

  // Word count deductions (ideal blog post is 600+ words)
  if (wordCount === 0) {
    return 0;
  } else if (wordCount < 300) {
    score -= 15;
  } else if (wordCount < 600) {
    score -= 5;
  }

  // Heading hierarchy deductions
  const headingErrorsCount = headingErrors.filter(e => e.type === 'error').length;
  const headingWarningsCount = headingErrors.filter(e => e.type === 'warning').length;
  score -= headingErrorsCount * 15;
  score -= headingWarningsCount * 5;

  // Keyword optimization points
  if (primaryKeywordMetrics.count === 0) {
    score -= 25; // Critical error: no focus keyword
  } else {
    const checks = primaryKeywordMetrics.checks;
    if (!checks.inTitle) score -= 8;
    if (!checks.inIntroduction) score -= 5;
    if (!checks.inConclusion) score -= 3;
    if (!checks.inHeadings) score -= 4;

    if (primaryKeywordMetrics.densityStatus === 'low') score -= 5;
    if (primaryKeywordMetrics.densityStatus === 'high') score -= 10;
  }

  // Readability
  if (readabilityMetrics.status === 'hard') score -= 10;
  if (readabilityMetrics.status === 'moderate') score -= 5;

  return Math.max(0, Math.min(100, score));
}

/**
 * Automatically corrects markdown heading issues locally.
 * - Adds an H1 if completely missing (based on the default title).
 * - Demotes duplicate H1 headings (after the first one) to H2.
 * - Fixes skips in heading levels (e.g. H2 followed directly by H4 will be adjusted to H3).
 */
export function fixHeadingHierarchy(markdown, defaultTitle = '未命名文章') {
  if (!markdown) return `# ${defaultTitle}\n\n在这里开始写下你的内容...`;

  const lines = markdown.split('\n');
  const fixedLines = [];
  let h1Count = 0;
  let lastLevel = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // Match headers starting with # (up to 6) followed by spaces and title text
    const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);

    if (headingMatch) {
      let level = headingMatch[1].length;
      const text = headingMatch[2].trim();

      // Rule 1: Only one H1 is allowed. Demote subsequent H1s to H2
      if (level === 1) {
        h1Count++;
        if (h1Count > 1) {
          level = 2;
        }
      }

      // Rule 2: Heading level cannot skip. If level jumps by more than 1, adjust it
      if (lastLevel > 0 && level > lastLevel + 1) {
        level = lastLevel + 1;
      }

      fixedLines.push('#'.repeat(level) + ' ' + text);
      lastLevel = level;
    } else {
      fixedLines.push(line);
    }
  }

  // Rule 3: If no H1 at all, prepend it
  if (h1Count === 0) {
    fixedLines.unshift(`# ${defaultTitle}`, '');
  }

  return fixedLines.join('\n');
}

/**
 * Classic LCS algorithm to diff two strings line by line.
 * Returns array of objects { type: 'added' | 'removed' | 'unchanged', text: string }
 */
export function diffLines(oldStr, newStr) {
  const oldLines = (oldStr || '').split('\n');
  const newLines = (newStr || '').split('\n');

  const dp = Array(oldLines.length + 1)
    .fill(0)
    .map(() => Array(newLines.length + 1).fill(0));

  for (let i = 1; i <= oldLines.length; i++) {
    for (let j = 1; j <= newLines.length; j++) {
      if (oldLines[i - 1] === newLines[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }

  const diff = [];
  let i = oldLines.length;
  let j = newLines.length;

  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && oldLines[i - 1] === newLines[j - 1]) {
      diff.unshift({ type: 'unchanged', text: oldLines[i - 1] });
      i--;
      j--;
    } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
      diff.unshift({ type: 'added', text: newLines[j - 1] });
      j--;
    } else {
      diff.unshift({ type: 'removed', text: oldLines[i - 1] });
      i--;
    }
  }

  return diff;
}

/**
 * Programmatically audits a markdown article for Generative Engine Optimization (GEO) compatibility
 */
export function analyzeGEO(markdown) {
  if (!markdown) {
    return {
      hasBulletSummary: false,
      hasQuestionHeadings: false,
      hasTables: false,
      hasQuotes: false,
      hasDataPoints: false,
      questionHeadingCount: 0,
      tableCount: 0,
      quoteCount: 0,
      dataPointCount: 0,
      listItemsCount: 0
    };
  }

  const lines = markdown.split('\n');

  // 1. Check for bullet summary at the beginning (first 1000 characters)
  const introText = markdown.slice(0, 1000);
  const listRegex = /\n\s*([-*+•]|\d+\.)\s+.+/g;
  const listMatches = introText.match(listRegex) || [];
  const hasBulletSummary = listMatches.length >= 2;

  // 2. Check H2/H3 for Q&A format (contains question words or ends with question mark)
  let questionHeadingCount = 0;
  const questionWords = ['如何', '为什么', '什么是', '什么是', '怎么', '多少', '怎么做', '吗', 'why', 'how', 'what', 'who', 'when', 'where', 'which', '?', '？'];
  
  lines.forEach(line => {
    const headingMatch = line.match(/^(##|###)\s+(.+)$/);
    if (headingMatch) {
      const headingText = headingMatch[2].toLowerCase();
      const isQuestion = questionWords.some(word => headingText.includes(word));
      if (isQuestion) {
        questionHeadingCount++;
      }
    }
  });
  const hasQuestionHeadings = questionHeadingCount > 0;

  // 3. Check for Markdown tables
  let tableCount = 0;
  let inTable = false;
  lines.forEach(line => {
    const trimmed = line.trim();
    if (trimmed.startsWith('|') && trimmed.indexOf('-', trimmed.indexOf('|') + 1) === -1) {
      // It's a table row (starts with | and isn't the separator row)
      if (!inTable) {
        inTable = true;
        tableCount++;
      }
    } else if (!trimmed.startsWith('|')) {
      inTable = false;
    }
  });
  const hasTables = tableCount > 0;

  // 4. Check for quotes / expert citations (lines starting with >)
  const quoteMatches = markdown.match(/^\s*>\s+.+/gm) || [];
  const quoteCount = quoteMatches.length;
  const hasQuotes = quoteCount > 0;

  // 5. Check for data points (percentages, numbers with units, metrics)
  // Matches "95%", "2026年", "1.5倍", etc.
  const dataRegex = /(\b\d+(\.\d+)?%|\b\d+(年|个|万|亿|倍|次|点|%|分)\b)/gi;
  const dataMatches = markdown.match(dataRegex) || [];
  const dataPointCount = dataMatches.length;
  const hasDataPoints = dataPointCount >= 2;

  return {
    hasBulletSummary,
    hasQuestionHeadings,
    hasTables,
    hasQuotes,
    hasDataPoints,
    questionHeadingCount,
    tableCount,
    quoteCount,
    dataPointCount,
    listItemsCount: listMatches.length
  };
}

/**
 * Calculates a 0-100 GEO scoring based on GEO checks, readability, and word count
 */
export function getGEOScore(geoMetrics, readabilityMetrics, wordCount) {
  if (wordCount === 0) return 0;

  let score = 0;

  // Checklist contributions (Max 80 points)
  if (geoMetrics.hasBulletSummary) score += 20;
  if (geoMetrics.hasQuestionHeadings) score += 15;
  if (geoMetrics.hasTables) score += 20;
  if (geoMetrics.hasQuotes) score += 10;
  if (geoMetrics.hasDataPoints) score += 15;

  // Word count contributions (Max 20 points)
  if (wordCount >= 600) {
    score += 20;
  } else if (wordCount >= 300) {
    score += 10;
  } else {
    score += 5;
  }

  // Deduct slightly if sentence length is hard
  if (readabilityMetrics.status === 'hard') {
    score -= 5;
  }

  return Math.max(0, Math.min(100, score));
}

