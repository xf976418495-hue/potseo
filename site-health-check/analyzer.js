// Deterministic Technical Evidence, Anti-Stuffing GEO Passage Scorer & Pending Verification Extractor

export const GOOGLE_10_QUESTIONS = [
  {
    id: 'q1',
    title: '原创资讯或分析',
    short_desc: '是否提供一手调研、实测样本或独到行业拆解，而非同质化搬运整合？',
    rubric: '0-3分：纯改写公开常识，随处可见；4-6分：做了分类汇总但缺乏独家样本或新视角；7-10分：包含原创实验/调研样本、基准实测或独到行业洞察。'
  },
  {
    id: 'q2',
    title: '只有做过的人才知道的细节',
    short_desc: '是否展现亲历者实操过程、具体配置参数或真实踩坑复盘（E-E-A-T 经验度）？',
    rubric: '0-3分：纸上谈兵，充斥推诿词；4-6分：有常规步骤但缺少真实场景细节；7-10分：包含一线实操参数、真实案例复盘或失败踩坑教训。'
  },
  {
    id: 'q3',
    title: '值得收藏分享',
    short_desc: '是否包含对比表格、选型决策矩阵、检查清单等高密度实用资产？',
    rubric: '0-3分：泛泛而谈的水文；4-6分：解答了基础概念但缺乏可复用清单或表格；7-10分：提供清晰的决策矩阵、横向对比表或可直接落地的核查清单。'
  },
  {
    id: 'q4',
    title: '完整深入且承认适用边界',
    short_desc: '是否深入覆盖核心机制，并客观说明方案优缺点与不适用场景（Trade-offs）？',
    rubric: '0-3分：漂亮小标题下全是两三句空话；4-6分：覆盖常规面但未说明局限性与边界条件；7-10分：透明交代方法论，明确指出适用与不适用边界。'
  },
  {
    id: 'q5',
    title: '标题贴切且章节开门见山',
    short_desc: '主标题是否克制准确，且各 H2/H3 章节前 1~2 句直接给出明确结论（Answer-First）？',
    rubric: '0-3分：标题党夸大，或正文大量寒暄铺垫把答案埋在段尾；4-6分：标题尚可但部分小节拖沓；7-10分：标题精准，且核心小节首句直给定义或选型结论。'
  },
  {
    id: 'q6',
    title: '围绕读者需求而非机械套模板',
    short_desc: '行文是否直接回应真实搜索疑问，无生硬关键词堆砌或车轱辘话凑字数？',
    rubric: '0-3分：生硬堆砌 SEO 词，每段重复套话；4-6分：行文通顺但略带模板感；7-10分：紧扣读者痛点，段落自包含且少用模糊指代词。'
  },
  {
    id: 'q7',
    title: '超越同类页面的附加价值',
    short_desc: '与同类文章和 AI 默认回答相比，是否提供了无可替代的增量判断？',
    rubric: '0-3分：与大模型默认泛泛回答毫无差异；4-6分：整合较全但缺少鲜明专家判断；7-10分：给出反常识洞察、实操权衡建议或深度拆解。'
  },
  {
    id: 'q8',
    title: '论据具名溯源（无出处数字不加分）',
    short_desc: '关键事实与数据是否明确标注权威机构/官方文档/实测样本出处，拒绝孤立数字堆砌？',
    rubric: '0-3分：堆砌无出处的百分比/金额，或充斥「研究表明/专家认为/提升300%」等无来源断言；4-6分：事实基本合理但部分论据未注明来源或测试条件；7-10分：关键论据均明确标注权威报告、官方文档或可复现测试方法。'
  },
  {
    id: 'q9',
    title: '读完无需再搜即可闭环落地',
    short_desc: '读者读完后是否已获得完整可执行方案，无需退回搜索补查关键步骤？',
    rubric: '0-3分：只讲为什么要做、不讲具体怎么做；4-6分：给出方向但缺关键实操环节；7-10分：从判断标准、执行步骤到验证方法形成完整闭环。'
  },
  {
    id: 'q10',
    title: '真人专业语感且无 AI 水文套话',
    short_desc: '是否具备鲜明专业语感，杜绝「在当今快节奏时代 / 值得注意的是 / 总而言之」等套话？',
    rubric: '0-3分：命中多项低质 AI 水文红旗；4-6分：结构工整但语气中庸平淡；7-10分：语言精炼果断、有明确专业立场与取舍。'
  }
];

// 9 Pure Technical Evidence Checks (Zero AI Tokens, Strictly Objective Signals)
export const TECH_EVIDENCE_ITEMS = [
  { id: 'ssr_ready', title: 'SSR 服务端直出', desc: '检查 HTML 源码是否直接包含正文，避免纯客户端 SPA 空壳导致爬虫读不到内容' },
  { id: 'crawl_index_signals', title: 'Canonical 与准入指令', desc: '检查 canonical 标签且无 noindex/noai 拦截（注：仅代表允许抓取，不代表已被实际收录）' },
  { id: 'h1_tag', title: 'H1 主标题唯一性', desc: '检查页面是否具备非空且唯一的 <h1> 主标题' },
  { id: 'meta_description', title: 'Meta 描述标签', desc: '检查 <meta name="description"> 是否存在且字符长度适中' },
  { id: 'heading_hierarchy', title: '标题层级与问句化', desc: '检查 H1→H2→H3 不跳级，并统计贴合问答检索的问句式小标题' },
  { id: 'schema_article', title: 'JSON-LD 结构化实体', desc: '检查 Article/BlogPosting 结构化脚本、sameAs 实体外链及无废弃 Schema' },
  { id: 'author', title: '作者署名与资质标记', desc: '检查 JSON-LD Person、meta author 或页面作者栏标记' },
  { id: 'publish_date', title: '发布与更新时间戳', desc: '检查 datePublished / dateModified / <time> 标签及时效性' },
  { id: 'links_and_media', title: '站内内链与图片 Alt', desc: '检查正文关联内链（防孤岛页）与图片 alt 无障碍描述覆盖率' }
];

const ARTICLE_SCHEMA_TYPES = new Set([
  'article', 'newsarticle', 'blogposting', 'techarticle', 'scholarlyarticle',
  'report', 'socialmediaposting', 'medicalwebpage', 'liveblogposting'
]);

const LANDING_SCHEMA_TYPES = new Set([
  'softwareapplication', 'webapplication', 'mobileapplication', 'product',
  'service', 'organization', 'localbusiness', 'faqpage', 'webpage', 'website'
]);

const DEPRECATED_SCHEMA_TYPES = new Set(['specialannouncement', 'courseinfo']);

export function classifyArticleScore(score) {
  if (score <= 37) return 'fix_first';
  if (score <= 63) return 'watch';
  return 'pass';
}

export function classifyQuestionScore(score) {
  if (score <= 3) return 'fix_first';
  if (score <= 6) return 'watch';
  return 'pass';
}

function countEffectiveUnits(text) {
  const str = String(text || '');
  const cjkChars = (str.match(/[\u4e00-\u9fff]/g) || []).length;
  const asciiWords = (str.match(/[A-Za-z0-9]+(?:[-'][A-Za-z0-9]+)*/g) || []).length;
  const isCjk = cjkChars > asciiWords * 1.2;
  const equivWords = isCjk ? Math.round(cjkChars / 1.8 + asciiWords) : asciiWords;
  return { cjkChars, asciiWords, equivWords, isCjk };
}

function firstNUnits(text, equivLimit = 60) {
  const str = String(text || '').trim();
  const metrics = countEffectiveUnits(str);
  if (metrics.isCjk) return str.slice(0, equivLimit * 2);
  return str.split(/\s+/).slice(0, equivLimit).join(' ');
}

export function isQuestionHeading(text) {
  const t = String(text || '').trim();
  if (!t) return false;
  if (t.endsWith('?') || t.endsWith('？')) return true;
  return /^(?:what|how|why|when|where|which|who|can|should|is|are|does|do)\b|(?:如何|怎么|为什么|什么是|哪些|多少|是否|要不要|怎么选)/i.test(t);
}

const SOURCE_ATTRIBUTION_REGEX = /(?:according to\s+[A-Z0-9][A-Za-z0-9\s.-]{2,35}|per\s+[A-Z][A-Za-z0-9\s.-]{2,25}(?:report|study|survey|docs|benchmark|data)|source\s*:\s*\S+|official\s+(?:docs|documentation|report|benchmark|guide)|in\s+our\s+(?:benchmark|test|experiment)\s+(?:using|across|on|with)|we\s+(?:tested|measured|benchmarked)\s+[^.]{3,40})|(?:根据\s*[^，。；\n]{2,24}(?:官方|报告|白皮书|文档|财报|实测|公告|统计)|来源[:：]\s*\S+|出处[:：]\s*\S+|我们(?:在|使用|基于)[^，。；\n]{2,24}(?:实测|测试|压测|抽样))/i;

/**
 * 4-Dimension GEO Editorial Extractability Scorer (0-100)
 * Fix #1: NEVER rewards raw number / percentage / currency stuffing!
 */
export function scorePassageEditorial(text, heading = '', hasTableOrList = false) {
  const cleanText = String(text || '').trim();
  const metrics = countEffectiveUnits(cleanText);
  const ew = metrics.equivWords;
  const isCjk = metrics.isCjk;

  const breakdown = {
    answer_first: 0,              // max 35: 开门见山直给定义/判断结论 + 问句标题
    self_containment: 0,          // max 30: 黄金切分长度 + 低指代歧义 + 明确专名锚点
    structural_clarity: 0,        // max 25: 句长节奏 + 逻辑层次 + 列表/对比表
    source_attribution: 0         // max 10: 具名权威出处或透明测试方法（纯数字堆砌得 0 分！）
  };

  // 1. Answer-First Opening Quality (max 35) — NO raw number regexes!
  let af = 0;
  const opening = firstNUnits(cleanText, 55);
  const definitionPatterns = [
    /\b\w+\s+is\s+(?:a|an|the)\s/i,
    /\b\w+\s+refers?\s+to\s/i,
    /\b\w+\s+means?\s/i,
    /\b(?:the\s+(?:best|key|main|primary|core|fastest|most\s+reliable)\s+\w+|yes,|no,|to\s+\w+\s+[^,.]{3,35},\s+you\s+(?:need|should|must))/i,
    /是指|指的是|定义为|本质上是|核心在于|简单来说|简而言之|最佳方案是|核心区别在于|取决于以下|建议优先选择/
  ];
  if (definitionPatterns.some(re => re.test(opening))) {
    af += 16;
  } else if (definitionPatterns.some(re => re.test(cleanText))) {
    af += 8;
  }

  // Penalize throat-clearing / AI cliché openings; reward crisp declarative first sentence
  const aiFluffOpening = /^(?:in today's|in the ever-evolving|when it comes to|have you ever wondered|as we all know|在当今|随着.{2,15}的发展|众所周知|谈到.{2,15}时|不知道你是否)/i.test(opening);
  const sentences = cleanText.split(/[.!?。！？；;]+/).map(s => s.trim()).filter(Boolean);
  if (!aiFluffOpening && sentences.length > 0) {
    const firstUnits = countEffectiveUnits(sentences[0]).equivWords;
    if (firstUnits >= 6 && firstUnits <= 30) af += 11;
    else if (firstUnits > 30 && firstUnits <= 42) af += 6;
  }

  if (heading && isQuestionHeading(heading)) {
    af += 8;
  } else if (heading && heading.trim().length >= 4) {
    af += 3;
  }
  const hasVagueUnattributed = /(?:studies?\s+(?:show|indicate|prove)|research\s+(?:shows|indicates)|experts?\s+say|研究表明|数据显示|调查发现|专家指出)/i.test(cleanText)
    && !SOURCE_ATTRIBUTION_REGEX.test(cleanText);
  if (hasVagueUnattributed) {
    af = Math.max(0, af - 5);
  }
  breakdown.answer_first = Math.min(35, af);

  // 2. Passage Self-Containment (max 30)
  let sc = 0;
  if (ew >= 115 && ew <= 185) sc += 12;
  else if (ew >= 80 && ew <= 230) sc += 9;
  else if (ew >= 50 && ew <= 290) sc += 5;
  else if (ew >= 28 && ew <= 400) sc += 2;

  const pronouns = isCjk
    ? (cleanText.match(/(?:它|它们|他|他们|她|这个|这些|那个|那些|该方案|此方法)/g) || []).length
    : (cleanText.match(/\b(?:it|they|them|their|this|that|these|those)\b/gi) || []).length;

  if (ew > 0) {
    const pRatio = pronouns / ew;
    if (pRatio < 0.025) sc += 10;
    else if (pRatio < 0.045) sc += 7;
    else if (pRatio < 0.07) sc += 4;
  }

  const enEntities = (cleanText.match(/\b[A-Z][A-Za-z0-9.+-]{1,}(?:\s+[A-Z][A-Za-z0-9.+-]+)*\b/g) || []).length;
  const zhEntities = (cleanText.match(/(?:《[^》]{2,25}》|「[^」]{2,20}」|“[^”]{2,20}”|`[^`]{2,30}`)/g) || []).length;
  const entityTotal = enEntities + zhEntities;
  if (entityTotal >= 3) sc += 8;
  else if (entityTotal >= 1) sc += 5;
  breakdown.self_containment = Math.min(30, sc);

  // 3. Structural Clarity (max 25)
  let sr = 0;
  if (sentences.length > 0) {
    const avgLen = ew / sentences.length;
    if (avgLen >= 10 && avgLen <= 23) sr += 9;
    else if (avgLen >= 7 && avgLen <= 30) sr += 6;
    else sr += 2;
  }
  if (/(?:first|second|third|finally|in contrast|however|for example|specifically)|(?:首先|其次|最后|相比之下|具体而言|例如|需要注意的是|适用场景)/i.test(cleanText)) {
    sr += 6;
  }
  if (hasTableOrList || /(?:(?:^|\s)\d+[.)、]\s|\b(?:step|option)\s+\d+|第[一二三四五六七八九十\d]+[步点条项])/i.test(cleanText)) {
    sr += 7;
  }
  if (cleanText.includes('\n') || sentences.length >= 2) {
    sr += 3;
  }
  breakdown.structural_clarity = Math.min(25, sr);

  // 4. Verifiable Attribution & Methodology (max 10) — ONLY named source or explicit test setup, NEVER bare numbers
  let sa = 0;
  if (SOURCE_ATTRIBUTION_REGEX.test(cleanText)) {
    sa += 7;
  }
  if (/\[[^\]]+\]\(https?:\/\/[^)]+\)/.test(cleanText) || /https?:\/\/[^\s)]+/.test(cleanText)) {
    sa += 3;
  }
  breakdown.source_attribution = Math.min(10, sa);

  const total = breakdown.answer_first + breakdown.self_containment + breakdown.structural_clarity + breakdown.source_attribution;
  let grade = 'F';
  let label = '难以独立抽取';
  if (total >= 80) { grade = 'A'; label = '极易被 AI 直接引用'; }
  else if (total >= 65) { grade = 'B'; label = '结构清晰易提取'; }
  else if (total >= 50) { grade = 'C'; label = '中等可提取性'; }
  else if (total >= 35) { grade = 'D'; label = '铺垫偏多难提取'; }

  const previewClean = cleanText.replace(/\s+/g, ' ').trim();
  return {
    heading: heading || '导语 / 正文开篇',
    equiv_words: ew,
    total_score: total,
    grade,
    label,
    breakdown,
    preview: previewClean.slice(0, 115) + (previewClean.length > 115 ? '...' : '')
  };
}

/**
 * Extract unattributed statistical claims / vague authority claims so they are surfaced
 * in "待核验项 (Pending Verification)" instead of inflating the score!
 */
export function extractUnverifiedClaims(cleanBodyText, rawHtml = '') {
  const claims = [];
  const seen = new Set();
  const lines = String(cleanBodyText || '')
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(l => l && !l.startsWith('#') && !l.startsWith('| ---'));

  const statClaimRegex = /(?:\d+(?:\.\d+)?\s*%|\b\d+(?:\.\d+)?x\b|(?:\$|¥|￥|€|£)\s*\d[\d,.]*|\d+(?:,\d{3})+|\d+\s*(?:倍|万|亿|million|billion)\b)/i;
  const vagueAuthorityRegex = /(?:studies?\s+(?:show|indicate|prove|suggest)|research\s+(?:shows|indicates|proves)|experts?\s+(?:say|agree|recommend)|statistics\s+show|研究表明|数据显示|调查发现|统计表明|专家指出|据统计|业内公认)/i;

  for (const line of lines) {
    const sentences = line.split(/(?<=[.!?。！？])\s+/).map(s => s.trim()).filter(Boolean);
    for (const sent of sentences) {
      if (sent.length < 14 || sent.length > 260) continue;
      const hasStat = statClaimRegex.test(sent);
      const hasVagueAuth = vagueAuthorityRegex.test(sent);
      if (!hasStat && !hasVagueAuth) continue;

      // Ignore benign layout/version/step percentages like "100% free" or "Step 1" unless paired with performance claims
      if (/^100%\s*(?:free|online|safe|privacy|免费)/i.test(sent) && !hasVagueAuth) continue;

      const hasNamedSource = SOURCE_ATTRIBUTION_REGEX.test(sent) || /\[[^\]]+\]\(https?:\/\//.test(sent);
      if (!hasNamedSource) {
        const snippet = sent.replace(/^[-*•\d.)\s]+/, '').trim().slice(0, 140);
        const key = snippet.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          claims.push({
            type: hasVagueAuth ? '无出处权威背书' : '未标注来源的统计数字',
            excerpt: snippet,
            advice: hasVagueAuth
              ? '请补充具体研究机构名称、发布年份与原文链接，或删除空泛的「研究表明/数据显示」表述。'
              : '孤立数字不再获得自动加分；请核实该数值真伪并注明实测样本条件或第三方数据出处。'
          });
        }
      }
      if (claims.length >= 6) break;
    }
    if (claims.length >= 6) break;
  }

  return claims;
}

export function parseDocumentAndExtract(rawContent, url = '', sourceFormat = 'html') {
  if (sourceFormat === 'markdown') {
    let body = String(rawContent || '');
    let title = '';
    let metaDescription = '';
    const fmMatch = body.match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*\r?\n?([\s\S]*)$/);
    if (fmMatch) {
      const fmRaw = fmMatch[1];
      body = fmMatch[2];
      for (const line of fmRaw.split(/\r?\n/)) {
        const idx = line.indexOf(':');
        if (idx !== -1) {
          const k = line.slice(0, idx).trim().toLowerCase();
          const v = line.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
          if (k === 'title') title = v;
          if (k === 'description' || k === 'summary') metaDescription = v;
        }
      }
    }
    if (!title) {
      const h1m = body.match(/^#\s+(.+)$/m);
      title = h1m ? h1m[1].trim() : (url || '未命名 Markdown 文稿');
    }
    return {
      title,
      metaDescription,
      bodyText: body.trim(),
      wordCount: body.replace(/\s+/g, '').length,
      doc: null
    };
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(String(rawContent || ''), 'text/html');

  let title = (doc.querySelector('title')?.textContent || '').replace(/\s+/g, ' ').trim();
  if (!title) {
    title = (doc.querySelector('h1')?.textContent || '').replace(/\s+/g, ' ').trim() || url;
  }
  const metaDescription = (
    doc.querySelector('meta[name="description" i]')?.getAttribute('content')
    || doc.querySelector('meta[property="og:description" i]')?.getAttribute('content')
    || ''
  ).trim();

  // Clone DOM to extract clean structured Markdown-like text without mutating original doc
  const clone = doc.body ? doc.body.cloneNode(true) : doc.documentElement.cloneNode(true);
  clone.querySelectorAll('script, style, noscript, iframe, svg, canvas, nav, footer, aside, form').forEach(el => el.remove());

  const mainRoot = clone.querySelector('article')
    || clone.querySelector('main')
    || clone.querySelector('[role="main"]')
    || clone.querySelector('.post-content, .article-content, .entry-content, .markdown-body, .prose')
    || clone;

  const lines = [];
  const walkBlock = (root) => {
    const blocks = root.querySelectorAll('h1, h2, h3, h4, p, li, table, blockquote, pre, summary, dt, dd');
    const handledInTable = new Set();
    blocks.forEach(el => {
      if (handledInTable.has(el)) return;
      if (el.closest('table') && el.tagName.toLowerCase() !== 'table') return;

      const tag = el.tagName.toLowerCase();
      if (tag === 'summary' || tag === 'dt') {
        const txt = el.textContent.replace(/\s+/g, ' ').trim();
        if (txt) lines.push(`### ${txt}`);
        return;
      }
      if (tag === 'dd') {
        const txt = el.textContent.replace(/\s+/g, ' ').trim();
        if (txt) lines.push(txt);
        return;
      }
      if (tag === 'table') {
        el.querySelectorAll('*').forEach(child => handledInTable.add(child));
        const rows = [];
        el.querySelectorAll('tr').forEach((tr, rIdx) => {
          const cells = [...tr.querySelectorAll('th, td')].map(c => c.textContent.replace(/\s+/g, ' ').trim());
          if (cells.some(Boolean)) {
            rows.push(`| ${cells.join(' | ')} |`);
            if (rIdx === 0) rows.push(`| ${cells.map(() => '---').join(' | ')} |`);
          }
        });
        if (rows.length > 0) lines.push(rows.join('\n'));
        return;
      }

      const txt = el.textContent.replace(/\s+/g, ' ').trim();
      if (!txt) return;
      if (/^h[1-4]$/.test(tag)) {
        const lvl = Number(tag[1]);
        lines.push(`${'#'.repeat(lvl)} ${txt}`);
      } else if (tag === 'li') {
        lines.push(`- ${txt}`);
      } else if (tag === 'blockquote') {
        lines.push(`> ${txt}`);
      } else {
        lines.push(txt);
      }
    });
  };

  walkBlock(mainRoot);
  if (mainRoot !== clone) {
    const extraFaqRoots = [...clone.querySelectorAll('[id*="faq" i], [class*="faq" i]')]
      .filter(el => !mainRoot.contains(el) && !el.parentElement?.closest('[id*="faq" i], [class*="faq" i]'));
    extraFaqRoots.forEach(faqEl => walkBlock(faqEl));
  }
  let bodyText = lines.join('\n\n').trim();
  if (bodyText.length < 80) {
    bodyText = (mainRoot.textContent || '').replace(/\s+/g, ' ').trim();
  }

  return {
    title,
    metaDescription,
    bodyText,
    wordCount: bodyText.replace(/\s+/g, '').length,
    doc
  };
}

export function analyzeCitability(rawContent, sourceFormat = 'html', preParsedDoc = null) {
  const blocks = [];

  if (sourceFormat === 'markdown') {
    const body = String(rawContent || '')
      .replace(/^---\s*\r?\n[\s\S]*?\r?\n---\s*\r?\n?/, '')
      .replace(/```[\s\S]*?```/g, '');
    let currentH = '导语 / 开篇';
    let buf = [];
    let hasTl = false;
    for (const rawLine of body.split(/\r?\n/)) {
      const s = rawLine.trim();
      const hm = s.match(/^(#{1,4})\s+(.+)$/);
      if (hm) {
        if (buf.length > 0) {
          const joined = buf.join('\n').trim();
          if (countEffectiveUnits(joined).equivWords >= 18) {
            blocks.push({ heading: currentH, content: joined, hasTl });
          }
        }
        currentH = hm[2].trim();
        buf = [];
        hasTl = false;
      } else if (s) {
        if (s.startsWith('- ') || s.startsWith('* ') || s.startsWith('|') || /^\d+\.\s/.test(s)) {
          hasTl = true;
        }
        buf.push(s);
      }
    }
    if (buf.length > 0) {
      const joined = buf.join('\n').trim();
      if (countEffectiveUnits(joined).equivWords >= 18) {
        blocks.push({ heading: currentH, content: joined, hasTl });
      }
    }
  } else {
    const parser = new DOMParser();
    const doc = preParsedDoc
      ? preParsedDoc.cloneNode(true)
      : parser.parseFromString(String(rawContent || ''), 'text/html');
    doc.querySelectorAll('script, style, nav, footer, header, aside, form, noscript, svg').forEach(el => el.remove());
    const root = doc.querySelector('article') || doc.querySelector('main') || doc.body || doc;

    let currentH = '导语 / 正文开篇';
    let buf = [];
    let hasTl = false;

    root.querySelectorAll('h1, h2, h3, h4, p, ul, ol, table, blockquote').forEach(el => {
      const tag = el.tagName.toLowerCase();
      if ((tag === 'p' || tag === 'ul' || tag === 'ol') && el.closest('table, ul, ol') && el.closest('table, ul, ol') !== el) {
        return;
      }
      if (/^h[1-4]$/.test(tag)) {
        if (buf.length > 0) {
          const joined = buf.join('\n').trim();
          if (countEffectiveUnits(joined).equivWords >= 18) {
            blocks.push({ heading: currentH, content: joined, hasTl });
          }
        }
        currentH = el.textContent.replace(/\s+/g, ' ').trim() || currentH;
        buf = [];
        hasTl = false;
      } else if (tag === 'ul' || tag === 'ol') {
        const items = [...el.querySelectorAll(':scope > li')].map(li => li.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean);
        if (items.length > 0) {
          hasTl = true;
          buf.push(items.map((it, idx) => `${idx + 1}. ${it}`).join('\n'));
        }
      } else if (tag === 'table') {
        const rows = [];
        el.querySelectorAll('tr').forEach(tr => {
          const cells = [...tr.querySelectorAll('th, td')].map(c => c.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean);
          if (cells.length > 0) rows.push(cells.join(' | '));
        });
        if (rows.length > 0) {
          hasTl = true;
          buf.push(rows.slice(0, 6).join('\n'));
        }
      } else {
        const txt = el.textContent.replace(/\s+/g, ' ').trim();
        if (txt) buf.push(txt);
      }
    });

    if (buf.length > 0) {
      const joined = buf.join('\n').trim();
      if (countEffectiveUnits(joined).equivWords >= 18) {
        blocks.push({ heading: currentH, content: joined, hasTl });
      }
    }
  }

  if (blocks.length === 0) {
    return {
      average_score: 0,
      total_blocks: 0,
      optimal_length_blocks: 0,
      grade_counts: { A: 0, B: 0, C: 0, D: 0, F: 0 },
      dimension_averages: {
        answer_first: 0,
        self_containment: 0,
        structural_clarity: 0,
        source_attribution: 0
      },
      top_blocks: [],
      weakest_block: null
    };
  }

  const scored = blocks.map(b => scorePassageEditorial(b.content, b.heading, b.hasTl));
  const avgScore = Math.round(scored.reduce((acc, s) => acc + s.total_score, 0) / scored.length);
  const gradeCounts = { A: 0, B: 0, C: 0, D: 0, F: 0 };
  const dimSums = { answer_first: 0, self_containment: 0, structural_clarity: 0, source_attribution: 0 };
  let optimalCount = 0;

  for (const s of scored) {
    gradeCounts[s.grade] = (gradeCounts[s.grade] || 0) + 1;
    if (s.equiv_words >= 115 && s.equiv_words <= 185) optimalCount += 1;
    for (const k of Object.keys(dimSums)) {
      dimSums[k] += s.breakdown[k] || 0;
    }
  }

  const dimAvg = {};
  for (const k of Object.keys(dimSums)) {
    dimAvg[k] = Number((dimSums[k] / scored.length).toFixed(1));
  }

  const sortedDesc = [...scored].sort((a, b) => b.total_score - a.total_score);
  return {
    average_score: avgScore,
    total_blocks: scored.length,
    optimal_length_blocks: optimalCount,
    grade_counts: gradeCounts,
    dimension_averages: dimAvg,
    top_blocks: sortedDesc.slice(0, 3),
    weakest_block: sortedDesc[sortedDesc.length - 1] || null
  };
}

function parseYearAgeWarning(dateStr) {
  const m = String(dateStr || '').match(/\b(20\d{2})[-/.](\d{1,2})/);
  if (!m) return '';
  const year = Number(m[1]);
  const month = Number(m[2]);
  const now = new Date();
  const monthsOld = (now.getFullYear() - year) * 12 + ((now.getMonth() + 1) - month);
  if (monthsOld >= 24) return ' · 距今超24个月建议刷新';
  if (monthsOld <= 6) return ' · 近期更新';
  return '';
}

function extractJsonLdObjects(doc) {
  const results = [];
  const collect = (node) => {
    if (!node) return;
    if (Array.isArray(node)) {
      node.forEach(collect);
    } else if (typeof node === 'object') {
      results.push(node);
      if (Array.isArray(node['@graph'])) node['@graph'].forEach(collect);
    }
  };

  doc.querySelectorAll('script[type*="ld+json" i]').forEach(script => {
    const raw = (script.textContent || '').trim();
    if (!raw) return;
    try {
      collect(JSON.parse(raw));
    } catch {
      try {
        collect(JSON.parse(raw.replace(/,\s*([}\]])/g, '$1')));
      } catch {
        // ignore invalid JSON-LD
      }
    }
  });
  return results;
}

function getNodeTypes(node) {
  const t = node?.['@type'] || node?.type;
  if (typeof t === 'string') return [t];
  if (Array.isArray(t)) return t.map(String);
  return [];
}

/**
 * Run 9 Deterministic Technical Evidence Checks (Zero AI, Strictly Objective)
 * Fix #2: Explicitly separates "Canonical & Crawl Permission" from "Actual Search Engine Indexing"!
 */
export function runTechnicalChecks(rawContent, {
  url = '',
  responseHeaders = {},
  sourceFormat = 'html',
  strictH1 = true,
  isLandingPage = false,
  preParsedDoc = null
} = {}) {
  if (sourceFormat === 'markdown') {
    let body = String(rawContent || '');
    const fm = {};
    const fmMatch = body.match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*\r?\n?([\s\S]*)$/);
    if (fmMatch) {
      body = fmMatch[2];
      for (const line of fmMatch[1].split(/\r?\n/)) {
        const idx = line.indexOf(':');
        if (idx !== -1) fm[line.slice(0, idx).trim().toLowerCase()] = line.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
      }
    }
    const bodyNoCode = body.replace(/```[\s\S]*?```/g, '');
    const headings = [...bodyNoCode.matchAll(/^(#{1,6})\s+(.+)$/gm)].map(m => [m[1].length, m[2].trim()]);
    const h1s = headings.filter(([lvl]) => lvl === 1).map(([, t]) => t);
    if (h1s.length === 0 && fm.title) h1s.push(fm.title);

    let skipped = false;
    let prev = 1;
    for (const [lvl] of headings) {
      if (lvl > prev + 1) { skipped = true; break; }
      prev = lvl;
    }
    const h2Count = headings.filter(([lvl]) => lvl === 2).length;
    const qHeadings = headings.filter(([lvl, t]) => (lvl === 2 || lvl === 3) && isQuestionHeading(t)).length;
    const mdLinks = [...bodyNoCode.matchAll(/\[([^\]]*)\]\(([^)]+)\)/g)];
    const mdImgs = [...bodyNoCode.matchAll(/!\[([^\]]*)\]\(([^)]+)\)/g)];
    const imgOk = mdImgs.length === 0 || (mdImgs.filter(m => m[1].trim()).length / mdImgs.length >= 0.7);

    return {
      checks: {
        ssr_ready: {
          passed: bodyNoCode.trim().length >= 80,
          detail: bodyNoCode.trim().length >= 80 ? '纯静态 Markdown 文本，无 JS 渲染阻碍' : '正文字符数过少'
        },
        crawl_index_signals: {
          passed: true,
          detail: '本地文稿无 noindex/noai 拦截（上线后需在 GSC 核验实际收录）'
        },
        h1_tag: h1s.length === 1
          ? { passed: true, detail: `唯一 H1：${h1s[0].slice(0, 38)}` }
          : { passed: h1s.length > 1 ? !strictH1 : false, detail: h1s.length > 1 ? `检测到 ${h1s.length} 个一级标题` : '缺少 # 一级标题或 Frontmatter title' },
        meta_description: {
          passed: Boolean(fm.description || fm.summary),
          detail: (fm.description || fm.summary) ? `Frontmatter 已设描述（${(fm.description || fm.summary).length} 字符）` : 'Frontmatter 未配置 description'
        },
        heading_hierarchy: {
          passed: !skipped && h2Count >= 1,
          detail: (!skipped && h2Count >= 1) ? `层级规范（${h2Count} 个 H2，${qHeadings} 个问句标题）` : (skipped ? '标题存在跳级（如 H1 直接跳 H3）' : '缺少 H2 二级章节划分')
        },
        schema_article: {
          passed: false,
          detail: 'Markdown 源文件不含 HTML JSON-LD 结构化脚本'
        },
        author: {
          passed: Boolean(fm.author || fm.authors),
          detail: (fm.author || fm.authors) ? `Frontmatter 署名：${fm.author || fm.authors}` : 'Frontmatter 未配置 author'
        },
        publish_date: {
          passed: Boolean(fm.lastmod || fm.updated || fm.date),
          detail: (fm.lastmod || fm.updated || fm.date) ? `日期：${fm.lastmod || fm.updated || fm.date}` : '未配置 date / lastmod'
        },
        links_and_media: {
          passed: mdLinks.length >= 1 && imgOk,
          detail: `含 ${mdLinks.length} 个链接，${mdImgs.length} 张图片`
        }
      },
      metaExtra: { authorHasSameAs: false, canonicalHref: '', robotsFlags: [] }
    };
  }

  const parser = new DOMParser();
  const doc = preParsedDoc || parser.parseFromString(String(rawContent || ''), 'text/html');
  const ldNodes = extractJsonLdObjects(doc);

  // 1. Author & Credentials
  const personNodes = ldNodes.filter(n => getNodeTypes(n).some(t => t.split('/').pop().toLowerCase() === 'person'));
  let authorDetail = '';
  let authorHasSameAs = false;

  for (const node of ldNodes) {
    const author = node.author;
    if (!author) continue;
    const list = Array.isArray(author) ? author : [author];
    const names = [];
    const extras = [];
    for (const a of list) {
      if (typeof a === 'string' && a.trim()) names.push(a.trim());
      else if (a && typeof a === 'object') {
        if (a.name && String(a.name).trim()) names.push(String(a.name).trim());
        if (a.jobTitle) extras.push('职衔');
        if (a.sameAs) { extras.push('sameAs'); authorHasSameAs = true; }
        if (a.url) extras.push('主页');
      }
    }
    if (names.length > 0) {
      for (const pn of personNodes) {
        if (pn.sameAs) { if (!extras.includes('sameAs')) extras.push('sameAs'); authorHasSameAs = true; }
        if (pn.jobTitle && !extras.includes('职衔')) extras.push('职衔');
      }
      authorDetail = `JSON-LD 署名：${names.join(', ').slice(0, 32)}${extras.length ? `（含 ${extras.join('、')}）` : ''}`;
      break;
    }
  }

  if (!authorDetail) {
    const metaAuthor = doc.querySelector('meta[name="author" i], meta[property="article:author" i], meta[itemprop="author" i]');
    if (metaAuthor?.getAttribute('content')?.trim()) {
      authorDetail = `Meta 署名：${metaAuthor.getAttribute('content').trim().slice(0, 36)}`;
    }
  }
  if (!authorDetail) {
    const authorEl = doc.querySelector('[rel="author"], [itemprop="author"], .author, .byline, .post-author, .entry-author');
    const txt = (authorEl?.textContent || '').replace(/\s+/g, ' ').trim();
    if (txt.length >= 1 && txt.length <= 80) authorDetail = `页面署名：${txt.slice(0, 36)}`;
  }

  let authorCheck = {
    passed: Boolean(authorDetail),
    detail: authorDetail || '未检测到作者署名（建议补充 JSON-LD Person 与实名背景）'
  };
  if (isLandingPage && !authorCheck.passed) {
    const hasBrand = doc.querySelector('meta[property="og:site_name" i], meta[name="application-name" i]')
      || ldNodes.some(n => getNodeTypes(n).some(t => t.split('/').pop().toLowerCase() === 'organization'));
    if (hasBrand) {
      authorCheck = { passed: true, detail: '产品/工具落地页（具备品牌实体标识，免个人署名）' };
    }
  }

  // 2. Publish & Update Date
  let pub = '';
  let mod = '';
  for (const node of ldNodes) {
    if (!pub && typeof node.datePublished === 'string' && node.datePublished.trim()) pub = node.datePublished.trim().slice(0, 10);
    if (!mod && typeof node.dateModified === 'string' && node.dateModified.trim()) mod = node.dateModified.trim().slice(0, 10);
  }
  let dateDetail = '';
  if (pub && mod && mod !== pub) dateDetail = `发布 ${pub} / 更新 ${mod}${parseYearAgeWarning(mod)}`;
  else if (pub || mod) dateDetail = `${mod ? 'dateModified' : 'datePublished'}: ${mod || pub}${parseYearAgeWarning(mod || pub)}`;

  if (!dateDetail) {
    const mDate = doc.querySelector('meta[property="article:modified_time" i], meta[property="article:published_time" i], meta[name="date" i], meta[itemprop="datePublished" i]');
    if (mDate?.getAttribute('content')?.trim()) {
      const val = mDate.getAttribute('content').trim().slice(0, 19);
      dateDetail = `Meta 时间：${val}${parseYearAgeWarning(val)}`;
    }
  }
  if (!dateDetail) {
    const timeEl = doc.querySelector('time');
    const dt = (timeEl?.getAttribute('datetime') || timeEl?.textContent || '').replace(/\s+/g, ' ').trim();
    if (dt) dateDetail = `<time>：${dt.slice(0, 19)}${parseYearAgeWarning(dt)}`;
  }
  let dateCheck = {
    passed: Boolean(dateDetail),
    detail: dateDetail || '未检测到发布或更新时间戳'
  };
  if (isLandingPage && !dateCheck.passed) {
    dateCheck = { passed: true, detail: '常青产品/工具落地页（免文章发布时间要求）' };
  }

  // 3. JSON-LD Schema
  let matchedSchema = '';
  let sameAsCount = 0;
  let hasSpeakable = false;
  const deprecatedFound = [];

  for (const node of ldNodes) {
    const sa = node.sameAs;
    if (Array.isArray(sa)) sameAsCount += sa.filter(x => typeof x === 'string' && x.startsWith('http')).length;
    else if (typeof sa === 'string' && sa.startsWith('http')) sameAsCount += 1;
    if (node.speakable) hasSpeakable = true;
    for (const t of getNodeTypes(node)) {
      const cleanT = t.split('/').pop().trim();
      const lowT = cleanT.toLowerCase();
      const allowed = ARTICLE_SCHEMA_TYPES.has(lowT) || (isLandingPage && LANDING_SCHEMA_TYPES.has(lowT));
      if (allowed && !matchedSchema) matchedSchema = cleanT;
      if (DEPRECATED_SCHEMA_TYPES.has(lowT)) deprecatedFound.push(cleanT);
    }
  }

  let schemaCheck;
  if (matchedSchema) {
    const tags = [sameAsCount > 0 ? `sameAs×${sameAsCount}` : '缺sameAs外链'];
    if (hasSpeakable) tags.push('含speakable');
    if (deprecatedFound.length) tags.push(`含废弃${deprecatedFound[0]}`);
    schemaCheck = {
      passed: deprecatedFound.length === 0,
      detail: `JSON-LD ${matchedSchema}（${tags.join('，')}）`
    };
  } else if (doc.querySelector('[itemscope]')) {
    schemaCheck = { passed: false, detail: '仅检测到旧版 Microdata，建议改为服务端 JSON-LD' };
  } else {
    schemaCheck = { passed: false, detail: '未检测到 JSON-LD Article / BlogPosting 结构化脚本' };
  }

  // 4. H1
  const h1Texts = [...doc.querySelectorAll('h1')].map(h => h.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean);
  let h1Check;
  if (h1Texts.length === 1) h1Check = { passed: true, detail: `唯一 H1：${h1Texts[0].slice(0, 40)}` };
  else if (h1Texts.length > 1) h1Check = { passed: !strictH1, detail: `存在 ${h1Texts.length} 个 <h1>（建议仅保留 1 个主标题）` };
  else h1Check = { passed: false, detail: '页面缺少有效的 <h1> 主标题' };

  // 5. Meta Description
  const descText = (doc.querySelector('meta[name="description" i]')?.getAttribute('content') || '').trim();
  let metaCheck;
  if (descText) {
    const len = descText.length;
    const hint = (len >= 40 && len <= 165) ? '长度理想' : (len < 40 ? '偏短' : '超长易截断');
    metaCheck = { passed: true, detail: `已设置（${len} 字符，${hint}）` };
  } else if (doc.querySelector('meta[property="og:description" i]')?.getAttribute('content')?.trim()) {
    metaCheck = { passed: false, detail: '缺少 <meta name="description">（仅有 og:description）' };
  } else {
    metaCheck = { passed: false, detail: '缺少 <meta name="description"> 标签' };
  }

  // 6. Heading Hierarchy
  const scopeEl = doc.querySelector('article') || doc.querySelector('main') || doc.body || doc;
  const headingSeq = [];
  let h2Count = 0;
  let qHeadingCount = 0;
  scopeEl.querySelectorAll('h1, h2, h3, h4, h5, h6').forEach(el => {
    const txt = el.textContent.replace(/\s+/g, ' ').trim();
    if (!txt) return;
    const lvl = Number(el.tagName[1]);
    headingSeq.push(lvl);
    if (lvl === 2) h2Count += 1;
    if ((lvl === 2 || lvl === 3) && isQuestionHeading(txt)) qHeadingCount += 1;
  });

  let skippedLevel = false;
  for (let i = 1; i < headingSeq.length; i++) {
    if (headingSeq[i] > headingSeq[i - 1] + 1) { skippedLevel = true; break; }
  }
  let hhCheck;
  if (skippedLevel) hhCheck = { passed: false, detail: `标题层级存在跳级（共 ${h2Count} 个 H2）` };
  else if (h2Count === 0) hhCheck = { passed: false, detail: '正文缺少 <h2> 二级章节标题，不利于分段提取' };
  else hhCheck = { passed: true, detail: `层级清晰（${h2Count} 个 H2${qHeadingCount > 0 ? `，含 ${qHeadingCount} 个问句标题` : ''}）` };

  // 7. Canonical & Crawl/Index Permission Directives (Explicitly NOT actual indexing!)
  const canonHref = (doc.querySelector('link[rel~="canonical" i]')?.getAttribute('href') || '').trim();
  const robotsFlags = [];
  doc.querySelectorAll('meta[name]').forEach(m => {
    const name = (m.getAttribute('name') || '').toLowerCase();
    if (/^(robots|googlebot|gptbot|claudebot|perplexitybot)$/.test(name)) {
      const cVal = (m.getAttribute('content') || '').toLowerCase();
      for (const bad of ['noindex', 'none', 'noai']) {
        if (cVal.includes(bad)) robotsFlags.push(`${name}:${bad}`);
      }
    }
  });
  const xRobots = String(responseHeaders?.['x-robots-tag'] || '').toLowerCase();
  for (const bad of ['noindex', 'none', 'noai']) {
    if (xRobots.includes(bad)) robotsFlags.push(`Header:${bad}`);
  }

  let canonCheck;
  if (robotsFlags.length > 0) {
    canonCheck = { passed: false, detail: `检测到禁止索引/AI指令：${robotsFlags.join(', ')}` };
  } else if (!canonHref) {
    canonCheck = { passed: false, detail: '缺少 <link rel="canonical"> 规范链接标签' };
  } else {
    canonCheck = {
      passed: true,
      detail: `已设 Canonical 且无 noindex/noai（仅代表允许抓取，非实际收录）`
    };
  }

  // 8. SSR Check & Internal Links + Media Alt
  const jsRoots = [...doc.querySelectorAll('#app, #root, #__next, #__nuxt')];
  const jsRootLengths = jsRoots.map(r => [r.id || 'app', (r.textContent || '').trim().length]);

  let parsedPage = null;
  try { if (url) parsedPage = new URL(url); } catch {}
  let internalLinkCount = 0;
  scopeEl.querySelectorAll('a[href]').forEach(a => {
    const hrefRaw = (a.getAttribute('href') || '').trim();
    if (!hrefRaw || hrefRaw.startsWith('#') || hrefRaw.startsWith('javascript:') || hrefRaw.startsWith('mailto:') || hrefRaw.startsWith('tel:')) return;
    if (parsedPage) {
      try {
        const resUrl = new URL(hrefRaw, url);
        if (resUrl.hostname === parsedPage.hostname && resUrl.pathname !== parsedPage.pathname) internalLinkCount += 1;
      } catch {}
    } else if (hrefRaw.startsWith('/')) {
      internalLinkCount += 1;
    }
  });

  const imgs = [...scopeEl.querySelectorAll('img')];
  const imgsWithAlt = imgs.filter(im => (im.getAttribute('alt') || '').trim().length > 0).length;

  const ssrClone = (doc.body || doc.documentElement).cloneNode(true);
  ssrClone.querySelectorAll('script, style, nav, footer, header, noscript, svg').forEach(el => el.remove());
  const visibleText = (ssrClone.textContent || '').replace(/\s+/g, ' ').trim();
  const cjkCount = (visibleText.match(/[\u4e00-\u9fff]/g) || []).length;
  const enWords = visibleText ? visibleText.split(/\s+/).length : 0;
  const effectiveLen = Math.max(cjkCount, enWords);

  let ssrCheck;
  if (jsRootLengths.some(([, len]) => len < 50) && effectiveLen < 180) {
    ssrCheck = { passed: false, detail: `疑似纯客户端渲染 SPA（#${jsRootLengths[0][0]} 直出内容极少）` };
  } else if (effectiveLen < 120) {
    ssrCheck = { passed: false, detail: `HTML 源码直出正文偏少（约 ${effectiveLen} 字/词）` };
  } else {
    ssrCheck = { passed: true, detail: `服务端 HTML 直出正常（可读正文约 ${effectiveLen} 字/词）` };
  }

  const imgRatioOk = imgs.length === 0 || (imgsWithAlt / imgs.length >= 0.7);
  const linksOk = internalLinkCount >= 1;
  let mediaCheck;
  if (linksOk && imgRatioOk) {
    mediaCheck = { passed: true, detail: `站内关联链接 ${internalLinkCount} 个${imgs.length ? `，图片 Alt ${imgsWithAlt}/${imgs.length}` : ''}` };
  } else if (!linksOk) {
    mediaCheck = { passed: false, detail: `缺少站内关联内链（建议补充 3~5 个相关内链；图片 Alt ${imgsWithAlt}/${imgs.length}）` };
  } else {
    mediaCheck = { passed: false, detail: `部分图片缺少 alt 描述（已填 ${imgsWithAlt}/${imgs.length}，内链 ${internalLinkCount} 个）` };
  }

  return {
    checks: {
      ssr_ready: ssrCheck,
      crawl_index_signals: canonCheck,
      h1_tag: h1Check,
      meta_description: metaCheck,
      heading_hierarchy: hhCheck,
      schema_article: schemaCheck,
      author: authorCheck,
      publish_date: dateCheck,
      links_and_media: mediaCheck
    },
    metaExtra: { authorHasSameAs, canonicalHref: canonHref, robotsFlags }
  };
}

/**
 * Build explicit "待核验项 (Pending Verification Items)" for an article.
 * Combines:
 * 1) Search engine actual indexing verification (HTTP 200 != indexed; cross-checked with synced GSC cache if present)
 * 2) Unattributed statistical / factual claims extracted from text
 * 3) E-E-A-T credentials / first-hand proof items requiring human verification
 */
export function buildVerificationItems({
  url = '',
  fetchStatus = 'ok',
  statusCode = 200,
  techChecks = {},
  metaExtra = {},
  unverifiedClaims = [],
  aiVerificationItems = [],
  aiEvidenceNeeded = [],
  gscUrlSet = null
}) {
  const items = [];
  const isHttpUrl = /^https?:\/\//i.test(url);

  // 1. Actual Indexing vs Crawl Status Verification
  if (isHttpUrl) {
    const cleanUrl = url.replace(/\/+$/, '').toLowerCase();
    const matchedInGsc = gscUrlSet && (gscUrlSet.has(cleanUrl) || gscUrlSet.has(`${cleanUrl}/`));
    if (fetchStatus !== 'ok') {
      items.push({
        category: 'indexing',
        badge: '抓取阻断',
        level: 'high',
        title: '目标 URL 当前无法正常抓取，需优先排查可访问性',
        detail: `HTTP 状态异常（${statusCode || '连接失败'}），搜索引擎与 AI 爬虫当前均无法稳定读取该页。`,
        action_url: `https://www.google.com/search?q=${encodeURIComponent(`site:${url}`)}`,
        action_label: 'Google site: 检索核验'
      });
    } else if (metaExtra?.robotsFlags?.length > 0) {
      items.push({
        category: 'indexing',
        badge: '指令拦截',
        level: 'high',
        title: '页面含 noindex / noai 拦截标签，将阻止实际收录',
        detail: `检测到 ${metaExtra.robotsFlags.join(', ')}。若该页需要获取搜索流量，请移除拦截标签后在 GSC 提交重新抓取。`,
        action_url: `https://www.google.com/search?q=${encodeURIComponent(`site:${url}`)}`,
        action_label: 'Google site: 检索核验'
      });
    } else if (matchedInGsc) {
      items.push({
        category: 'indexing',
        badge: '收录复核',
        level: 'low',
        title: '本地 GSC 词库曾有曝光记录，改稿后仍需核验最新收录快照',
        detail: '当前 HTTP 200 且允许抓取；您在写作台同步的 GSC 数据中存在该 URL 记录，重要改版后建议通过 GSC「网址检查」确认最新索引版本。',
        action_url: `https://www.google.com/search?q=${encodeURIComponent(`site:${url}`)}`,
        action_label: 'Google site: 快照核验'
      });
    } else {
      items.push({
        category: 'indexing',
        badge: '收录待核验',
        level: 'medium',
        title: '抓取正常 (HTTP 200) ≠ 实际已收录，需核验 Google 真实索引状态',
        detail: '程序仅能确认该页 HTTP 访问正常且未设 noindex，无法代替 Google 内部索引库判断「是否已收录」或「是否判为抓取但未编入索引」。请通过 GSC 网址检查或 site: 指令核验。',
        action_url: `https://www.google.com/search?q=${encodeURIComponent(`site:${url}`)}`,
        action_label: '一键查 Google site:'
      });
    }
  } else {
    items.push({
      category: 'indexing',
      badge: '上线后核验',
      level: 'medium',
      title: '本地文稿尚未绑定线上收录状态',
      detail: '发布上线后，请使用 GSC「网址检查 (URL Inspection)」请求编入索引并核验实际收录结果。'
    });
  }

  // 2. Unattributed Statistics / Vague Authority Claims
  for (const c of unverifiedClaims) {
    items.push({
      category: 'stat_claim',
      badge: c.type || '数字待核验',
      level: 'high',
      title: `待核验数据/断言：「${c.excerpt}」`,
      detail: c.advice
    });
  }

  // 3. Author Identity & E-E-A-T Real-World Proof
  if (!techChecks?.author?.passed || !metaExtra?.authorHasSameAs) {
    items.push({
      category: 'eeat',
      badge: '作者资质待核验',
      level: 'medium',
      title: '核验真实作者背景与外部权威主页关联 (sameAs)',
      detail: '模板化伪造署名易触发质量降权；请核对作者栏是否关联真实 LinkedIn / X / 团队履历页并在 JSON-LD Person 中声明 sameAs。'
    });
  }

  // 4. AI-surfaced specific verification items / missing first-hand evidence
  for (const aiItem of (aiVerificationItems || [])) {
    if (!aiItem || !aiItem.title) continue;
    items.push({
      category: 'ai_verify',
      badge: 'AI 标记待核实',
      level: 'medium',
      title: String(aiItem.title).slice(0, 120),
      detail: String(aiItem.detail || '请人工核实该处事实准确性或补充真实测试截图/原始出处。').slice(0, 220)
    });
  }

  if ((!aiVerificationItems || aiVerificationItems.length === 0) && Array.isArray(aiEvidenceNeeded)) {
    for (const ev of aiEvidenceNeeded.slice(0, 2)) {
      items.push({
        category: 'eeat',
        badge: '一手补料待补',
        level: 'medium',
        title: String(ev).slice(0, 120),
        detail: '需由产品/运营人员补充真实测试记录、实机截图或官方原始出处链接，切勿由 AI 凭空编造。'
      });
    }
  }

  return items;
}

export function generateTechFixSnippet(article) {
  const bc = article?.basic_checks || {};
  const url = /^https?:\/\//i.test(article?.url || '') ? article.url : 'https://example.com/blog/article';
  const title = String(article?.title || 'Article Title').trim();
  let origin = 'https://example.com';
  let brandName = 'BrandName';
  try {
    const p = new URL(url);
    origin = `${p.protocol}//${p.host}`;
    brandName = (p.hostname.replace(/^www\./i, '').split('.')[0] || 'Brand').replace(/^\w/, c => c.toUpperCase());
  } catch {}
  const today = new Date().toISOString().slice(0, 10);

  const missingItems = [];
  const headLines = [];

  if (!bc.crawl_index_signals?.passed) {
    missingItems.push('Canonical 规范链接');
    headLines.push(`<link rel="canonical" href="${url}" />`);
  }
  if (!bc.meta_description?.passed) {
    missingItems.push('Meta Description 描述标签');
    headLines.push(`<meta name="description" content="[请填入 120~155 字符的核心结论摘要：${title.slice(0, 42)}]" />`);
  }

  const schemaDetail = bc.schema_article?.detail || '';
  const needsJsonLd = !bc.schema_article?.passed
    || !bc.author?.passed
    || !bc.publish_date?.passed
    || schemaDetail.includes('缺sameAs');

  if (needsJsonLd) {
    if (!bc.schema_article?.passed) missingItems.push('JSON-LD BlogPosting 结构化数据');
    if (!bc.author?.passed) missingItems.push('JSON-LD Person 作者资质署名');
    if (!bc.publish_date?.passed) missingItems.push('datePublished / dateModified 时间戳');
    if (schemaDetail.includes('缺sameAs')) missingItems.push('sameAs 实体外链');

    const ldGraph = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Organization',
          '@id': `${origin}/#organization`,
          name: brandName,
          url: origin,
          sameAs: [
            `https://x.com/${brandName.toLowerCase()}`,
            `https://www.linkedin.com/company/${brandName.toLowerCase()}`
          ]
        },
        {
          '@type': 'BlogPosting',
          '@id': `${url}#article`,
          mainEntityOfPage: url,
          headline: title.slice(0, 110),
          datePublished: today,
          dateModified: today,
          author: {
            '@type': 'Person',
            name: `[待核验填入真实作者姓名]`,
            jobTitle: '[待填入真实职位/资质]',
            url: `${origin}/about`,
            sameAs: ['[待填入作者真实 LinkedIn / X 主页 URL]']
          },
          publisher: { '@id': `${origin}/#organization` },
          speakable: {
            '@type': 'SpeakableSpecification',
            cssSelector: ['article h1', 'article h2 + p']
          }
        }
      ]
    };
    headLines.push(`<script type="application/ld+json">\n${JSON.stringify(ldGraph, null, 2)}\n</script>`);
  }

  return {
    has_fixes: headLines.length > 0,
    missing_items: missingItems,
    code: headLines.join('\n\n')
  };
}
