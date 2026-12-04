/**
 * SEO 倒推测算台 — 演示数据集与规格书标准算例预设
 * 包含虚构演示词簇数据（B 端激光设备 / C 端女靴独立站）及 v1.0 算法规格书标准核验算例
 */

export const DEMO_DATASETS = {
  B: {
    name: '演示案例 · B端激光切割设备站（虚构）',
    line: 'B',
    domain: 'www.demo-laser.example',
    brands: '示例激光',
    goalOverrides: { curB: 15, tMql: 30, T: 12, cap: 8, cost: 15000, bench: 1000, zvu: 1.3 },
    kwRaw: '激光切割机价格,2400|6000w激光切割机价格,880|3000w激光切割机价格,720|光纤激光切割机厂家,1300|激光切割机厂家,1900|管板一体激光切割机报价,260|12000w激光切割机多少钱,320|激光切割机定制,140|不锈钢激光切割机厂家,210|钣金激光切割机供应商,90|汽车钣金激光切割解决方案,50|光纤激光切割机,3600|管材激光切割机,1100|坡口激光切割机,300|大幅面激光切割机,480|激光切管机价格,590|碳钢激光切割机,260|交换台激光切割机,390|20000w激光切割机,210|铝板激光切割机,170|激光切割设备,2400|金属激光切割机,1300|数控激光切割机,880|激光切割和等离子切割哪个好,590|光纤激光vs等离子,170|激光切割机怎么选,880|3000w和6000w激光切割机区别,390|国产激光切割机品牌排行,1600|激光切割机推荐,480|激光切割机案例,70|激光切割和水刀切割区别,260|激光切割机原理,2900|激光切割机能切多厚,1300|激光切割机常见故障,720|激光功率与切割厚度对照表,390|激光切割机怎么操作,1000|激光切割机维护保养,480|钣金加工如何提效,210|什么是光纤激光器,590|示例激光官网,110',
    gscRaw: '激光切割机厂家,/,30,2400,9.5|光纤激光切割机厂家,/products/fiber-laser-cutter/,40,3100,7.8|6000w激光切割机价格,/products/6000w/,180,2200,2.4|3000w激光切割机价格,/products/3000w/,160,1500,1.6|光纤激光切割机,/products/fiber-laser-cutter/,90,6800,11.2|激光切割机原理,/blog/laser-principle/,60,5200,12.3|激光切割和等离子切割哪个好,/blog/laser-vs-plasma/,18,900,14|激光切割机怎么选,/guides/how-to-choose/,25,1800,8.9|激光切割机能切多厚,/blog/thickness/,120,2600,4.2|激光切割机价格,/products/,8,3000,24|激光切割机常见故障,/blog/faults/,30,600,3.1|激光切割机一台多少钱,/products/,2,750,18|示例激光官网,/,300,900,1.1',
    urlsRaw: '/,/about/,/contact/,/products/,/products/fiber-laser-cutter/,/products/6000w/,/products/3000w/,/products/tube-laser/,/blog/laser-principle/,/blog/laser-vs-plasma/,/blog/thickness/,/blog/faults/,/blog/company-news-2023/,/guides/how-to-choose/,/news/exhibition-2024/'
  },
  C: {
    name: '演示案例 · C端女靴 DTC 独立站（虚构）',
    line: 'C',
    domain: 'www.demo-boots.example',
    brands: '示例靴屋',
    goalOverrides: { rev: 40000, aov: 300, rep: 30, bd: 50, curC: 0, T: 11, cap: 60, cost: 3000, bench: 90, margin: 40, rpc: 0.5 },
    kwRaw: '女士短靴,6600|真皮短靴女,2900|黑色马丁靴女,4400|切尔西靴女,3600|长筒靴女,5400|雪地靴女,8100|平底短靴女,1900|粗跟短靴女,2400|小个子长靴,1600|过膝靴女,3300|加绒短靴女,2900|高跟短靴女,2200|白色短靴女,1600|棕色切尔西靴,900|防水雪地靴女,1300|骑士靴女,2400|中筒靴女,3300|厚底马丁靴女,2900|马丁靴哪个牌子好,2900|切尔西靴和马丁靴区别,1300|雪地靴测评,880|女靴品牌排行,1900|真皮靴子怎么选,720|短靴推荐,2200|短靴怎么搭配,9900|马丁靴搭配,6600|靴子怎么保养,1600|小个子穿搭技巧,3600|靴子磨脚怎么办,1300|示例靴屋旗舰店,400',
    gscRaw: '女士短靴,/collections/ankle-boots/,210,9000,6.2|切尔西靴女,/collections/chelsea-boots/,380,4200,2.3|黑色马丁靴女,/products/sku-1023/,40,3900,9.4|雪地靴女,/,25,6000,15.5|短靴怎么搭配,/blog/ankle-boots-outfits/,150,12000,8.1|马丁靴哪个牌子好,/blog/martin-boots/,20,1500,13|示例靴屋旗舰店,/,500,1200,1.0',
    urlsRaw: '/,/about/,/collections/ankle-boots/,/collections/chelsea-boots/,/collections/sale/,/products/sku-1023/,/products/sku-1024/,/products/sku-0871/,/blog/ankle-boots-outfits/,/blog/martin-boots/,/blog/brand-story/'
  }
};

export const SPEC_BENCHMARKS = {
  B: {
    name: '规格书 3.5 算例 · B端汇总测算（30 MQL）',
    line: 'B',
    domain: 'b2b-benchmark.example',
    brands: '',
    p: {
      goalMode: 'mql',
      tMql: 30,
      curB: 10,
      site: 'normal',
      T: 12,
      cap: 8,
      cost: 15000,
      bench: 1000,
      mqlr: 55,
      zvu: 1.0,
      cv: [2.5, 0.8, 0.15],
      up: [40, 80, 150],
      M: 7,
      mStock: 2,
      kpp: 8,
      maturityTarget: 1.0,
      minPagesL3: 0,
      manualV: [8000, 20000, 60000],
      manualStockUV: [300, 200, 0],
      manualClusters: [18, 30, 60]
    }
  },
  C: {
    name: '规格书 4.5 算例 · C端汇总测算（30万营收）',
    line: 'C',
    domain: 'dtc-benchmark.example',
    brands: '',
    p: {
      rev: 300000,
      aov: 300,
      rep: 30,
      bd: 200,
      curC: 0,
      site: 'normal',
      T: 11,
      cap: 60,
      cost: 20000,
      bench: 90,
      margin: 40,
      rpc: 0.5,
      cv: [2.5, 1.0, 0.2],
      up: [150, 300, 500],
      sb: [50, 30, 20],
      idx: 80,
      seasonIndex: 1.0,
      aovUplift: 0,
      cvrUplift: 0,
      M: 6,
      mStock: 2,
      kpp: 8,
      maturityTarget: 1.0,
      minPagesL3: 0,
      recoAsL1: true,
      manualV: [300000, 200000, 300000],
      manualStockUV: [0, 0, 0],
      manualClusters: [400, 80, 150]
    }
  }
};

export function buildDemoRows(line = 'B') {
  const d = DEMO_DATASETS[line] || DEMO_DATASETS.B;
  const kw = d.kwRaw.split('|').map(x => {
    const [k, v] = x.split(',');
    return { kw: k, vol: Number(v) || 0 };
  });
  const gsc = d.gscRaw.split('|').map(x => {
    const [q, p, c, i, pos] = x.split(',');
    return {
      q,
      page: 'https://' + d.domain + p,
      clk: Number(c) || 0,
      impr: Number(i) || 0,
      pos: Number(pos) || 100
    };
  });
  const urls = d.urlsRaw.split(',').map(p => 'https://' + d.domain + p);
  return {
    name: d.name,
    line: d.line,
    domain: d.domain,
    brands: d.brands,
    goalOverrides: { ...d.goalOverrides },
    kw,
    gsc,
    urls
  };
}

export const KNOWN_LIMITATIONS = [
  'B 端长周期归因：科普/对比页（L2/L3）的辅助转化未直接计入末次询盘，实际品牌回流价值通常高于直接转化测算。',
  '单页成熟 UV 为均值估算：真实搜索流量呈明显长尾分布，往往由头部 20% 核心页面贡献大部分流量。',
  'C 端搜索结果页挤占率（SERP Block）与各层转化率默认值属经验假设，不同品类差异显著，建议优先用站点真实数据校准。',
  '国内 C 端搜索需求主要集中在淘宝、小红书、抖音等站内搜索；本模型面向 Google / 百度网页自然搜索，站内搜索需另设天花板。',
  '瀑布式分配会优先吃满 L1/L2，可能将 L3 分配压低至 0；实际建站可在高级参数中设置「L3 保底页数」用于内链拓扑与整站权重。',
  '闸门三默认采用「目标月所有新建页面 100% 跑完爬坡期」的严格口径；若允许部分成熟，可在高级参数或杠杆情景切换 80% 宽松口径。'
];
