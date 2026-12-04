import assert from 'node:assert/strict';
import {
  compute,
  loadKwCsv,
  loadGscCsv,
  loadSitemapText,
  buildPageList,
  toSpecJson,
  toMarkdownReport
} from './seo-planner/engine.js';
import { buildDemoRows, SPEC_BENCHMARKS } from './seo-planner/demo-data.js';

// 1. 校验算法规格书 3.5 节：B 端标准算例
{
  const bSpec = SPEC_BENCHMARKS.B;
  const r = compute({ line: 'B', p: bSpec.p, kw: [], gsc: [], urls: [] });

  assert.equal(Math.round(r.total * 10) / 10, 54.5, 'B2 总询盘需求应为 54.5');
  assert.equal(Math.round(r.gap * 10) / 10, 44.5, 'B3 SEO 缺口应为 44.5');
  assert.deepEqual(r.QC, [20, 16, 9], 'B4 三层询盘天花板应为 20 / 16 / 9');
  assert.equal(r.unmet, 0, 'B5 未满足差额应为 0');
  assert.equal(r.lights[0], 'y', '闸门一应为黄灯');
  assert.deepEqual(r.pnew, [13, 23, 38], 'B7 三层新建页应为 13 / 23 / 38');
  assert.equal(r.pTot, 74, 'B7 合计新建页应为 74');
  assert.equal(r.lights[1], 'g', '闸门二应为绿灯');
  assert.equal(r.rReq, 15, 'B8 所需月产能应为 15 页/月');
  assert.equal(r.tAch, 17, 'B8 按现有产能可达成月份应为第 17 月');
  assert.equal(r.lights[2], 'r', '闸门三应为红灯');
  assert.equal(Math.round(r.unitCost), 612, 'B9 每 MQL 成本应约为 612 元');
  assert.equal(r.lights[3], 'g', '闸门四应为绿灯');
  assert.equal(r.worst, 'r', 'B 端算例总判定应为红灯（卡在时间）');

  // 校验第 5 章：B 端 CRO +1pp 情景（cvr_L1 从 2.5% 提到 3.5%）
  const croScenario = r.scenarios.find(s => s.id === 'cro_plus_1pp');
  assert.ok(croScenario, '应生成 CRO +1pp 情景');
  assert.equal(croScenario.pagesNew, 39, 'CRO +1pp 后新建页面应从 74 降到 39 页');
  assert.equal(croScenario.rReq, 8, 'CRO +1pp 后月所需产能应降到 8 页/月');
}

// 2. 校验算法规格书 4.5 节：C 端标准算例
{
  const cSpec = SPEC_BENCHMARKS.C;
  const r = compute({ line: 'C', p: cSpec.p, kw: [], gsc: [], urls: [] });

  assert.equal(r.total, 1000, 'C1 总订单应为 1000 单');
  assert.equal(r.gap, 500, 'C2 SEO 缺口应为 500 单');
  assert.deepEqual(r.QC, [375, 140, 48], 'C3 三层订单天花板应为 375 / 140 / 48');
  assert.deepEqual(r.alloc, [375, 125, 0], 'C4 瀑布流分配应为 375 / 125 / 0');
  assert.equal(r.lights[0], 'y', '闸门一应为黄灯');
  assert.deepEqual(r.pnew, [125, 53, 0], 'C6 含收录损耗新建页应为 125 / 53 / 0');
  assert.equal(r.pTot, 178, 'C6 合计新建页应为 178 页');
  assert.equal(r.lights[1], 'g', '闸门二应为绿灯');
  assert.equal(r.rReq, 36, 'C7 所需月产能应为 36 页/月');
  assert.equal(r.tAch, 9, 'C7 按现有产能可达成月应为第 9 月');
  assert.equal(r.lights[2], 'g', '闸门三应为绿灯');
  assert.equal(r.unitCost, 40, 'C8 SEO 单均获客成本应为 40 元');
  assert.equal(r.lights[3], 'g', '闸门四应为绿灯');
  assert.equal(r.worst, 'y', 'C 端算例总判定应为黄灯');

  // 校验第 5 章：C 端客单价 +10% 情景（AOV 300 -> 330）
  const aovScenario = r.scenarios.find(s => s.id === 'aov_plus_10');
  assert.ok(aovScenario, '应生成客单价 +10% 情景');
  assert.equal(aovScenario.pagesNew, 152, 'AOV +10% 后新建页面应从 178 降到 152 页');
}

// 3. 校验真实词簇明细模式（CSV 解析 + 错配识别 + 快赢池 + 僵尸页 + 报告导出）
{
  const demoB = buildDemoRows('B');
  const r = compute({
    line: 'B',
    p: { domain: demoB.domain, brands: demoB.brands, ...demoB.goalOverrides },
    kw: demoB.kw,
    gsc: demoB.gsc,
    urls: demoB.urls
  });

  assert.equal(r.brandKw.length, 1, '应准确剔除品牌词“示例激光官网”');
  assert.ok(r.clusters.some(c => c.status === 'mis'), '应识别出落在首页的 L1 错配词簇（P0）');
  assert.ok(r.clusters.some(c => c.status === 'quick' && c.dUV > 0), '应识别出 4–20 名快赢词簇并估算可补 UV');
  assert.ok(r.zombies.length > 0, '应从 Sitemap 中识别出低展示僵尸页');

  const pages = buildPageList(r);
  assert.ok(pages.length > 0 && pages[0].pri === 'P0', 'P0 错配词簇应排在新建页面架构首位');

  const specJson = toSpecJson(r, { demo: true });
  assert.equal(specJson.line, 'B');
  assert.equal(specJson.funnel.layers.length, 3);
  assert.equal(specJson.sensitivity_top3.length, 3);

  const md = toMarkdownReport(r, { demo: true });
  assert.ok(md.includes('# SEO 询盘/订单倒推可行性规划报告'));
  assert.ok(md.includes('新建页面架构清单'));

  // 日检索量自动 ×30 测试
  const parsedKw = loadKwCsv('关键词,整体日检索量\n工业冷水机价格,20\n');
  assert.equal(parsedKw.rows[0].vol, 600, '日检索量列应自动 ×30 折算月搜索量');

  const parsedGsc = loadGscCsv('热门查询,网页,点击次数,展示次数,平均排名\n冷水机厂家,https://a.com/,10,500,8.5\n');
  assert.equal(parsedGsc.rows.length, 1);

  const parsedMap = loadSitemapText('<urlset><url><loc>https://a.com/products/a</loc></url></urlset>');
  assert.equal(parsedMap.rows[0], 'https://a.com/products/a');
}

console.log('SEO Reverse Feasibility Planner tests passed (Spec 3.5 B2B, Spec 4.5 DTC, Cluster/GSC/Sitemap & Scenarios).');
