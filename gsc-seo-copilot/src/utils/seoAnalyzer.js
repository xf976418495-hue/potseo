/**
 * Multilingual Word Count Helper
 * Counts English words and CJK characters accurately.
 */
export function countWords(text) {
  if (!text) return 0;
  const cleanText = text
    .replace(/[\u005B\u005D#*`_~()]/g, ' ')
    .replace(/<\/?[^>]+(>|$)/g, ' '); 

  const cjkMatches = cleanText.match(/[\u4e00-\u9fa5\u3040-\u309f\u30a0-\u30ff\uac00-\ud7af]/g) || [];
  const cjkCount = cjkMatches.length;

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

  const escapedKeyword = cleanKeyword.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
  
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

  let densityStatus = 'good'; 
  if (density === 0) {
    densityStatus = 'none';
  } else if (density < 0.8) {
    densityStatus = 'low';
  } else if (density > 3.0) {
    densityStatus = 'high';
  }

  const firstLine = markdown.split('\n').find(line => line.startsWith('# '));
  const inTitle = firstLine ? firstLine.toLowerCase().includes(cleanKeyword) : false;

  const words = markdown.split(/\s+/);
  const introText = words.slice(0, 150).join(' ').toLowerCase();
  const inIntroduction = introText.includes(cleanKeyword);

  const conclusionText = words.slice(-150).join(' ').toLowerCase();
  const inConclusion = conclusionText.includes(cleanKeyword);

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

  if (wordCount === 0) {
    return 0;
  } else if (wordCount < 300) {
    score -= 15;
  } else if (wordCount < 600) {
    score -= 5;
  }

  const headingErrorsCount = headingErrors.filter(e => e.type === 'error').length;
  const headingWarningsCount = headingErrors.filter(e => e.type === 'warning').length;
  score -= headingErrorsCount * 15;
  score -= headingWarningsCount * 5;

  if (primaryKeywordMetrics.count === 0) {
    score -= 25; 
  } else {
    const checks = primaryKeywordMetrics.checks;
    if (!checks.inTitle) score -= 8;
    if (!checks.inIntroduction) score -= 5;
    if (!checks.inConclusion) score -= 3;
    if (!checks.inHeadings) score -= 4;

    if (primaryKeywordMetrics.densityStatus === 'low') score -= 5;
    if (primaryKeywordMetrics.densityStatus === 'high') score -= 10;
  }

  if (readabilityMetrics.status === 'hard') score -= 10;
  if (readabilityMetrics.status === 'moderate') score -= 5;

  return Math.max(0, Math.min(100, score));
}

/**
 * Automatically corrects markdown heading issues locally.
 */
export function fixHeadingHierarchy(markdown, defaultTitle = '未命名文章') {
  if (!markdown) return `# ${defaultTitle}\n\n在这里开始写下你的内容...`;

  const lines = markdown.split('\n');
  const fixedLines = [];
  let h1Count = 0;
  let lastLevel = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);

    if (headingMatch) {
      let level = headingMatch[1].length;
      const text = headingMatch[2].trim();

      if (level === 1) {
        h1Count++;
        if (h1Count > 1) {
          level = 2;
        }
      }

      if (lastLevel > 0 && level > lastLevel + 1) {
        level = lastLevel + 1;
      }

      fixedLines.push('#'.repeat(level) + ' ' + text);
      lastLevel = level;
    } else {
      fixedLines.push(line);
    }
  }

  if (h1Count === 0) {
    fixedLines.unshift(`# ${defaultTitle}`, '');
  }

  return fixedLines.join('\n');
}

/**
 * Classic LCS algorithm to diff two strings line by line.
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
