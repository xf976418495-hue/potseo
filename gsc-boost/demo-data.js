// Built-in Demo Dataset (AI Tool Site + B2B Standalone Site) for GSC Traffic Boost Diagnostics

export const CATEGORIES = {
  all: {
    id: 'all',
    label: '全部机会',
    shortLabel: '全部',
    desc: '全站高价值提权机会汇总'
  },
  boost: {
    id: 'boost',
    label: '临门一脚·补页/加内链',
    shortLabel: '补页/加内链',
    desc: '排名 8–20 位 + 高展示'
  },
  new_page: {
    id: 'new_page',
    label: '词页错配·新建页面',
    shortLabel: '新建页面',
    desc: '高展示但 URL 路径未覆盖'
  },
  tdk: {
    id: 'tdk',
    label: '包装太差·改 TDK',
    shortLabel: '改 TDK',
    desc: '排名 1–5 位 + CTR < 3%'
  },
  cannibal: {
    id: 'cannibal',
    label: '内部蚕食·合并权重',
    shortLabel: '合并权重',
    desc: '同词多页竞争内耗'
  }
};

export const DEMO_OPPORTUNITIES = [
  {
    id: 'demo-1',
    page: 'https://docmind-ai.io/tools/ai-pdf-summarizer',
    query: 'free ai pdf summarizer for research papers',
    position: 11.2,
    impressions: 28400,
    clicks: 312,
    ctr: 1.1,
    category: 'boost',
    score: 94,
    estimatedGain: 1420,
    scoreReason: '当前展示高达 28,400 次，排名卡在第二页顶部（第 11.2 位），Google 已认可该工具页基础相关性。若通过支撑文章与内链推入前 3–5 位，CTR 预计可从 1.1% 提升至 6.0%，月增约 1,420 次高意向点击。',
    status: 'pending',
    executedAt: null,
    aiGenerated: false,
    actionPlan: {
      type: 'boost',
      supportingArticles: [
        { title: 'How to Summarize 100-Page Academic PDFs Without Losing Citations (2026 Guide)', anchor: 'AI PDF summarizer for research papers' },
        { title: '7 Best Tools to Extract Key Findings from Literature Reviews Automatically', anchor: 'free academic PDF summarizer' },
        { title: 'Prompt Templates for PhD Students Reading Complex IEEE & PubMed Papers', anchor: 'summarize research papers online' }
      ],
      internalLinkSources: [
        { url: '/blog/best-ai-study-tools-for-students', clicks: '4,120 点击/月', suggestion: '在「论文阅读效率」段落第 2 句自然植入锚文本指向本页' },
        { url: '/tools/chat-with-pdf', clicks: '3,680 点击/月', suggestion: '在底部「Related Tools」模块将本页置顶并加上场景说明' }
      ]
    }
  },
  {
    id: 'demo-2',
    page: 'https://apex-cnc-mfg.com/blog/cnc-machining-complete-guide',
    query: '5 axis cnc machining cost per hour',
    position: 9.4,
    impressions: 16200,
    clicks: 210,
    ctr: 1.3,
    category: 'new_page',
    score: 91,
    estimatedGain: 980,
    scoreReason: '该词带有极强的 B2B 询盘意图，但目前承接它的是一篇宽泛的科普长文，URL 与 H1 均未直接覆盖“成本/小时报价”。新建专属报价拆解页后，预计可快速冲入前 3 位并显著拉升询盘转化。',
    status: 'pending',
    executedAt: null,
    aiGenerated: false,
    actionPlan: {
      type: 'new_page',
      suggestedSlug: '/pricing/5-axis-cnc-machining-cost-per-hour',
      suggestedH1: '5-Axis CNC Machining Cost Per Hour: 2026 Rate Breakdown & Estimator',
      pageType: '商业报价页 + 简易计算器（高转化商业页）',
      outline: [
        'H2: Average 5-Axis CNC Hourly Rates ($75–$150/hr) by Region & Tolerance',
        'H2: 4 Hidden Factors That Drive Up 5-Axis Machining Costs (Setup, Material, CAM)',
        'H2: 3-Axis vs. 5-Axis Cost Comparison Table (Real Part Case Study)',
        'H2: How to Reduce Your 5-Axis Quote by 20% (DFM Checklist + Instant Quote CTA)'
      ],
      migrationTip: '新页上线后，在原科普文 /blog/cnc-machining-complete-guide 的价格段落中，用精准锚文本指向新页面。'
    }
  },
  {
    id: 'demo-3',
    page: 'https://meetflow.ai/pricing',
    query: 'ai meeting notes pricing comparison',
    position: 2.8,
    impressions: 19500,
    clicks: 370,
    ctr: 1.9,
    category: 'tdk',
    score: 89,
    estimatedGain: 860,
    scoreReason: '已排在首页第 2.8 位，但 CTR 仅为 1.9%（同排位行业基准约为 6.5%–8%）。完全不需要写新文章或加权重，问题出在 Title 过于平淡且缺少“对比”和“免费额度”钩子。',
    status: 'pending',
    executedAt: null,
    aiGenerated: false,
    actionPlan: {
      type: 'tdk',
      currentTitle: 'Pricing Plans - MeetFlow AI',
      currentMeta: 'Check out our flexible pricing plans for individuals, teams, and enterprises. Start using MeetFlow AI today.',
      optimizedTitle: 'AI Meeting Notes Pricing (2026): MeetFlow vs Otter & Fireflies — Free Plan Included',
      optimizedMeta: 'Compare AI meeting note-taker pricing side-by-side. See how MeetFlow saves teams 40% with unlimited transcription, CRM sync, and zero per-seat traps.',
      whyBetter: '1. 前置核心词与年份增加时效性；2. 明确点出竞品对比与“Free Plan”直击搜索意图；3. Meta 补充具体省钱比例（40%）拉高点击意愿。'
    }
  },
  {
    id: 'demo-4',
    page: 'https://apex-cnc-mfg.com/products/custom-aluminum-enclosure',
    query: 'custom aluminum enclosure manufacturer',
    position: 7.6,
    impressions: 12800,
    clicks: 295,
    ctr: 2.3,
    category: 'cannibal',
    score: 85,
    estimatedGain: 640,
    scoreReason: '检测到站内有 2 个页面同时在竞争该高价值 B2B 核心词，导致 Google 频繁切换展示页、排名卡在第 7–8 位无法突破。合并权重后预计可稳进前 3 位。',
    status: 'pending',
    executedAt: null,
    aiGenerated: false,
    actionPlan: {
      type: 'cannibal',
      competingPages: [
        {
          url: '/products/custom-aluminum-enclosure',
          role: '建议作为主推页（保留并强化）',
          isPrimary: true,
          impressions: 8100,
          clicks: 215,
          position: 6.8,
          reason: '产品转化结构完整，带询盘表单且当前排名与点击率显著更高。'
        },
        {
          url: '/services/aluminum-housing-fabrication',
          role: '建议降权或 301 合并',
          isPrimary: false,
          impressions: 4700,
          clicks: 80,
          position: 11.4,
          reason: '内容高度重合，分流了 36% 的展示量与内链权重。'
        }
      ],
      steps: [
        '将 /services/aluminum-housing-fabrication 页面中独有的工艺参数表合并至主推产品页。',
        '对弱页设置 301 永久重定向至 /products/custom-aluminum-enclosure（若业务需保留，则将弱页 Title 改为长尾词“CNC Aluminum Housing Prototyping”并在正文首段加内链指向主推页）。',
        '检查全站导航与博客内链，将所有指向弱页的锚文本统一改指主推页。'
      ]
    }
  },
  {
    id: 'demo-5',
    page: 'https://salespulse.io/solutions/b2b-lead-enrichment',
    query: 'b2b email enrichment api',
    position: 13.5,
    impressions: 14900,
    clicks: 119,
    ctr: 0.8,
    category: 'boost',
    score: 84,
    estimatedGain: 590,
    scoreReason: '核心 API 商业词排在第 13.5 位，展示量稳定在 1.49 万。该页目前站内入链较少，需要补充面向开发者的集成教程页，并从高流量博客导流。',
    status: 'pending',
    executedAt: null,
    aiGenerated: false,
    actionPlan: {
      type: 'boost',
      supportingArticles: [
        { title: 'How to Enrich HubSpot Leads Automatically Using Python & REST API', anchor: 'B2B email enrichment API' },
        { title: 'Waterfall Enrichment Explained: Achieving High Valid B2B Email Match Rates', anchor: 'email enrichment API for SaaS' },
        { title: 'Clearbit Alternatives in 2026: API Latency & Accuracy Benchmarks', anchor: 'B2B data enrichment API' }
      ],
      internalLinkSources: [
        { url: '/blog/cold-email-deliverability-checklist', clicks: '2,890 点击/月', suggestion: '在「验证收件人邮箱」步骤中加链指向本 API 方案页' },
        { url: '/docs/api-quickstart', clicks: '1,940 点击/月', suggestion: '在 API 概览顶部增加商业方案页入口链接' }
      ]
    }
  },
  {
    id: 'demo-6',
    page: 'https://meetflow.ai/features/voice-to-text',
    query: 'whisper api vs deepgram accuracy',
    position: 10.8,
    impressions: 11400,
    clicks: 148,
    ctr: 1.3,
    category: 'new_page',
    score: 82,
    estimatedGain: 520,
    scoreReason: '用户明确在找 Whisper 与 Deepgram 的准确率实测对比，但目前是用通用功能页硬顶，跳出率偏高。专门写一篇带音频样本实测数据的对比页极易拿到首页前 3。',
    status: 'pending',
    executedAt: null,
    aiGenerated: false,
    actionPlan: {
      type: 'new_page',
      suggestedSlug: '/blog/whisper-api-vs-deepgram-accuracy-benchmark',
      suggestedH1: 'Whisper API vs Deepgram (2026): Real-World WER Accuracy & Latency Test',
      pageType: '深度评测对比页（BOFU 开发者引流页）',
      outline: [
        'H2: TL;DR Benchmark Summary Table (WER%, Latency, Pricing per Hour)',
        'H2: Accuracy Test on Accented English, Technical Jargon & Noisy Audio',
        'H2: Streaming Latency & Concurrency Limits for Production Apps',
        'H2: Which One Should You Choose? (+ How MeetFlow Combines Both)'
      ],
      migrationTip: '文章发布后，在 /features/voice-to-text 页面底部技术架构介绍处加内链导流。'
    }
  },
  {
    id: 'demo-7',
    page: 'https://apex-cnc-mfg.com/guides/iso-9001-cnc-tolerance',
    query: 'standard cnc machining tolerances chart',
    position: 3.1,
    impressions: 22100,
    clicks: 486,
    ctr: 2.2,
    category: 'tdk',
    score: 80,
    estimatedGain: 710,
    scoreReason: '工程师高频搜索词，排名稳居第 3.1 位，但当前标题未强调“免费 PDF 对照表下载”和具体公差标准（ISO 2768），导致点击被下方带表格摘要的竞品截胡。',
    status: 'pending',
    executedAt: null,
    aiGenerated: false,
    actionPlan: {
      type: 'tdk',
      currentTitle: 'ISO 9001 CNC Tolerance Guide - Apex Manufacturing',
      currentMeta: 'Learn about CNC machining tolerances and how Apex ensures high quality precision parts for aerospace and medical industries.',
      optimizedTitle: 'Standard CNC Machining Tolerances Chart (ISO 2768-mK) + Free PDF Table',
      optimizedMeta: 'Instant reference chart for standard & tight CNC tolerances (±0.005" to ±0.0005") across aluminum, steel & plastics. Download the printable engineer PDF.',
      whyBetter: '1. 把 ISO 9001 修正为工程师真正搜的 ISO 2768 标准；2. 给出具体公差数值和“Free PDF Table”强钩子，显著提升搜索结果点击率。'
    }
  },
  {
    id: 'demo-8',
    page: 'https://docmind-ai.io/blog/ai-seo-tools-2026',
    query: 'best ai seo content optimization tool',
    position: 8.9,
    impressions: 9600,
    clicks: 172,
    ctr: 1.8,
    category: 'cannibal',
    score: 77,
    estimatedGain: 410,
    scoreReason: '去年的旧榜单文（/blog/ai-seo-tools-2025）未做重定向，仍在持续抢夺今年新文的展示量，造成典型的年度文章内部蚕食。',
    status: 'pending',
    executedAt: null,
    aiGenerated: false,
    actionPlan: {
      type: 'cannibal',
      competingPages: [
        {
          url: '/blog/ai-seo-tools-2026',
          role: '建议作为主推页（统一归口）',
          isPrimary: true,
          impressions: 6200,
          clicks: 124,
          position: 8.4,
          reason: '内容最新，且已开始积累近期自然点击。'
        },
        {
          url: '/blog/ai-seo-tools-2025',
          role: '建议 301 重定向至 2026 版',
          isPrimary: false,
          impressions: 3400,
          clicks: 48,
          position: 12.1,
          reason: '历史外链留在该旧 URL 上，白白分散了新文章的排名信号。'
        }
      ],
      steps: [
        '直接将 /blog/ai-seo-tools-2025 做 301 永久重定向到 /blog/ai-seo-tools-2026，回收全部历史外链权重。',
        '长期最佳实践：建议后续把 URL 改为不带年份的常青路径（如 /blog/best-ai-seo-tools），每年只更新正文与 Title 年份。'
      ]
    }
  },
  {
    id: 'demo-9',
    page: 'https://salespulse.io/templates/saas-onboarding-checklist',
    query: 'b2b saas onboarding template',
    position: 15.2,
    impressions: 8300,
    clicks: 58,
    ctr: 0.7,
    category: 'boost',
    score: 74,
    estimatedGain: 320,
    scoreReason: '高转化模板页排在第 15.2 位（第二页中部），目前仅靠 1 条内链支撑。补充 2 篇客户成功场景文章并从首页资源栏给入口，有望 4 周内进入首页。',
    status: 'pending',
    executedAt: null,
    aiGenerated: false,
    actionPlan: {
      type: 'boost',
      supportingArticles: [
        { title: 'First 30 Days B2B SaaS Onboarding Metrics Every CS Team Must Track', anchor: 'B2B SaaS onboarding template' },
        { title: 'How to Cut Enterprise Customer Onboarding Time in Half (Playbook)', anchor: 'SaaS customer onboarding checklist' }
      ],
      internalLinkSources: [
        { url: '/blog/reduce-saas-churn-strategies', clicks: '1,820 点击/月', suggestion: '在「优化前 14 天激活率」小节嵌入模板下载内链' }
      ]
    }
  }
];
