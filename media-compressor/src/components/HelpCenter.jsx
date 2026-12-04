import React, { useEffect, useMemo, useState } from 'react';

const TOOL_GUIDES = [
  {
    id: 'compressor',
    icon: '⚡',
    short: '压缩',
    title: '文件太大，想瘦身',
    promise: '画质看着差不多，体积能小一大截',
    tags: ['图片压缩', '视频压缩', 'WebP', 'MP4', '文件太大'],
    steps: ['把图片或视频拖进上传框', '懒得研究参数，就点「高清无损」预设', '点「一键开始压缩」', '处理完单个下载，或全部打包带走'],
    tip: '发网站配图优先选 WebP；发群聊的视频选 MP4。第一次用，质量 90% 基本稳。'
  },
  {
    id: 'watermark',
    icon: '🪄',
    short: '水印',
    title: '去掉水印、字幕或杂物',
    promise: '图片用涂抹修补，视频用区域模糊遮掉',
    tags: ['去水印', '加水印', '去字幕', '日期', 'Logo', '杂物'],
    steps: ['先选图片还是视频，再导入素材', '图片：用画笔把不想要的地方涂满；视频：框住水印区域', '先看预览，边缘没盖住就再补一点', '点生成/导出，满意后下载'],
    tip: '框选范围别贪大，刚好盖住水印再多留一圈，修出来更自然。'
  },
  {
    id: 'video_grid',
    icon: '🔲',
    short: '拼图/分屏',
    title: '几张图拼一张，几个视频同屏播',
    promise: '对比图、九宫格、Reaction 分屏都能做',
    tags: ['拼图', '九宫格', '四分屏', '对比图', '同屏'],
    steps: ['先选「图片拼图」或「视频分屏」', '选 2、4 或 9 宫格版式', '把素材按顺序放进 A、B、C…位置', '调比例、间距和背景，预览后生成'],
    tip: '发小红书/抖音选 9:16，朋友圈或商品对比图选 1:1。'
  },
  {
    id: 'video_cropper',
    icon: '✂️',
    short: '裁剪',
    title: '横屏改竖屏，截掉不要的画面',
    promise: '把素材裁成平台要的尺寸，也能只留精彩片段',
    tags: ['裁剪', '9:16', '横屏转竖屏', '旋转', '截片段'],
    steps: ['导入一张图或一个视频', '抖音/视频号选 9:16，小红书封面常用 3:4', '拖动画面和裁剪框，把人脸/主体留在中间', '视频再调起点、终点，最后导出'],
    tip: '竖屏里主体别贴边，字幕和平台按钮会挡住底部与右侧。'
  },
  {
    id: 'video_splicer',
    icon: '🎞️',
    short: '拼接',
    title: '多段视频剪一剪，再连成一条',
    promise: '去废镜头、调顺序，一键合成长视频',
    tags: ['拼接', '合并视频', '混剪', '排序', '掐头去尾'],
    steps: ['一次选进 2 段或更多视频', '每段拖动起止点，把废镜头掐掉', '用上移/下移排好播放先后', '选 9:16 或 16:9，点「一键拼接导出」'],
    tip: '先剪短再拼，导出会更快。素材比例不一样时，「居中铺满」不留黑边。'
  },
  {
    id: 'video_fx',
    icon: '✨',
    short: '特效',
    title: '加画中画、花字、滤镜和 Logo',
    promise: '解说视频、品牌水印、氛围调色一站做好',
    tags: ['特效', '画中画', '花字', '滤镜', 'Logo', '字幕'],
    steps: ['先上传主视频', '需要小窗/Logo，就在「画中画」里加第二个素材', '再挑花字或滤镜，画面上可以直接拖位置', '先播一遍预览，没问题再导出极清成片'],
    tip: '特效别全开：一款调色 + 一处花字通常就够了，画面更耐看。'
  }
];

const FAQS = [
  ['为什么处理时像卡住了？', '长视频第一次处理会慢一点，先别刷新页面。尽量关掉其他占内存的软件；素材越短、分辨率越低，处理越快。'],
  ['点导出后文件去哪了？', '通常在浏览器的“下载”文件夹。页面下方的“成片历史”里也能再次下载，不用重复处理。'],
  ['为什么导出后还是很大？', '剪辑工坊默认优先保画质。先把成片点「送去压缩」，再用 MP4 和高清预设压一次。'],
  ['会不会把我的视频传走？', '大部分图片和视频处理都在当前浏览器里完成。别关页面、别清缓存，未下载的临时结果可能会丢。'],
  ['手机上能不能用？', '能用，但长视频更吃内存。复杂拼接和特效建议用电脑 Chrome/Edge，成功率更高。'],
  ['MOV 或特殊格式打不开？', '先去「压缩」转成 MP4 再剪，兼容性最好。遇到超大素材，也建议先压缩再处理。']
];

const QUICK_RECIPES = [
  { icon: '📱', name: '横屏转抖音竖屏', path: '裁剪 → 选 9:16 → 移动主体 → 导出', tool: 'video_cropper' },
  { icon: '🎬', name: '三段素材混剪成片', path: '拼接 → 批量导入 → 掐头去尾 → 排序导出', tool: 'video_splicer' },
  { icon: '🗣️', name: '做解说画中画', path: '特效 → 主视频 → 加小窗 → 圆形主播框 → 导出', tool: 'video_fx' },
  { icon: '🧼', name: '去掉右上角水印', path: '水印 → 导入 → 框住水印 → 预览生成', tool: 'watermark' },
  { icon: '🆚', name: '做前后对比图', path: '拼图 → 左右两分屏 → 放入两张图 → 生成', tool: 'video_grid' },
  { icon: '🪶', name: '视频太大发不出去', path: '压缩 → 导入 → MP4 高清 → 一键压缩', tool: 'compressor' }
];

const TAB_LABELS = {
  start: '🚀 新手上路',
  recipes: '🔥 常用玩法',
  tools: '🧰 按工具学',
  fixes: '🛟 卡住了'
};

export default function HelpCenter({ open, activeTab, onClose, onGoToTool }) {
  const [section, setSection] = useState('start');
  const [query, setQuery] = useState('');
  const [expandedTool, setExpandedTool] = useState(activeTab === 'home' ? 'video_splicer' : activeTab);
  const [expandedFaq, setExpandedFaq] = useState(0);

  useEffect(() => {
    if (!open) return undefined;
    setSection('start');
    setQuery('');
    setExpandedTool(activeTab === 'home' ? 'video_splicer' : activeTab);
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = oldOverflow;
    };
  }, [open, activeTab, onClose]);

  const filteredTools = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return TOOL_GUIDES;
    return TOOL_GUIDES.filter((tool) => [tool.title, tool.promise, tool.short, ...tool.tags, ...tool.steps]
      .join(' ')
      .toLowerCase()
      .includes(needle));
  }, [query]);

  if (!open) return null;

  const currentGuide = TOOL_GUIDES.find((tool) => tool.id === activeTab);
  const launch = (tool) => {
    onGoToTool(tool);
    onClose();
  };

  return (
    <div className="help-center-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="help-center" role="dialog" aria-modal="true" aria-labelledby="help-center-title">
        <header className="help-center-header">
          <div>
            <div className="help-center-kicker">POTSEO 剪辑助手</div>
            <h2 id="help-center-title">不会用？照着做，三步出片</h2>
            <p>不讲专业黑话。你想做什么，就从哪里开始。</p>
          </div>
          <button type="button" className="help-close-btn" onClick={onClose} aria-label="关闭帮助中心">×</button>
        </header>

        <div className="help-search-wrap">
          <span aria-hidden="true">🔎</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onFocus={() => setSection('tools')}
            placeholder="搜你遇到的问题，比如：横屏转竖屏、视频太大、去水印…"
            aria-label="搜索帮助"
          />
          {query && <button type="button" onClick={() => setQuery('')}>清空</button>}
        </div>

        <nav className="help-tabs" aria-label="帮助分类">
          {Object.entries(TAB_LABELS).map(([id, label]) => (
            <button key={id} type="button" className={section === id ? 'active' : ''} onClick={() => setSection(id)}>
              {label}
            </button>
          ))}
        </nav>

        <div className="help-center-body">
          {section === 'start' && (
            <div className="help-panel-stack">
              {currentGuide && (
                <div className="help-context-card">
                  <div className="help-context-icon">{currentGuide.icon}</div>
                  <div>
                    <span>你现在在「{currentGuide.short}」</span>
                    <strong>{currentGuide.title}</strong>
                    <p>{currentGuide.steps.join(' → ')}</p>
                  </div>
                  <button type="button" onClick={() => { setSection('tools'); setExpandedTool(currentGuide.id); }}>看详细步骤</button>
                </div>
              )}

              <div className="help-start-grid">
                <article className="help-start-card">
                  <span className="help-step-no">01</span>
                  <div className="help-step-icon">📥</div>
                  <h3>先把素材放进来</h3>
                  <p>点上传，或者直接把图片/视频拖到页面里。要拼接就一次多选几段。</p>
                </article>
                <article className="help-start-card">
                  <span className="help-step-no">02</span>
                  <div className="help-step-icon">🛠️</div>
                  <h3>按你想要的效果调</h3>
                  <p>先用推荐值就行。比例、顺序、起止点这些，看着预览慢慢调。</p>
                </article>
                <article className="help-start-card">
                  <span className="help-step-no">03</span>
                  <div className="help-step-icon">📤</div>
                  <h3>预览没问题再导出</h3>
                  <p>成片大就再送去压缩。下载成功前别关页面，避免白等。</p>
                </article>
              </div>

              <div className="help-plain-note">
                <span>一句话诀窍</span>
                <strong>先用 10～30 秒的小片段试效果，满意了再上完整视频。</strong>
                <p>这样最快，也不容易因为参数没调好重复等。</p>
              </div>
            </div>
          )}

          {section === 'recipes' && (
            <div className="help-recipe-grid">
              {QUICK_RECIPES.map((recipe) => (
                <article className="help-recipe-card" key={recipe.name}>
                  <div className="help-recipe-icon">{recipe.icon}</div>
                  <div>
                    <h3>{recipe.name}</h3>
                    <p>{recipe.path}</p>
                  </div>
                  <button type="button" onClick={() => launch(recipe.tool)}>现在就做 <span>→</span></button>
                </article>
              ))}
            </div>
          )}

          {section === 'tools' && (
            <div className="help-tools-list">
              {filteredTools.length === 0 && (
                <div className="help-empty">
                  <span>🤔</span>
                  <strong>暂时没搜到这个说法</strong>
                  <p>试试搜“拼接”“9:16”“太大”或“水印”。</p>
                </div>
              )}
              {filteredTools.map((tool) => {
                const expanded = expandedTool === tool.id;
                return (
                  <article className={`help-tool-card ${expanded ? 'expanded' : ''}`} key={tool.id}>
                    <button type="button" className="help-tool-summary" onClick={() => setExpandedTool(expanded ? null : tool.id)} aria-expanded={expanded}>
                      <span className="help-tool-icon">{tool.icon}</span>
                      <span className="help-tool-title"><strong>{tool.title}</strong><small>{tool.promise}</small></span>
                      {activeTab === tool.id && <em>当前工具</em>}
                      <span className="help-chevron">⌄</span>
                    </button>
                    {expanded && (
                      <div className="help-tool-detail">
                        <ol>
                          {tool.steps.map((step, index) => <li key={step}><span>{index + 1}</span><p>{step}</p></li>)}
                        </ol>
                        <div className="help-tip"><b>💡 少走弯路：</b>{tool.tip}</div>
                        <button type="button" className="help-launch-btn" onClick={() => launch(tool.id)}>打开「{tool.short}」开始做 <span>→</span></button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          {section === 'fixes' && (
            <div className="help-faq-list">
              <div className="help-fix-banner">
                <span>🛟</span>
                <div><strong>先别急着刷新！</strong><p>正在渲染的视频一刷新就要重来。先看看下面有没有你的情况。</p></div>
              </div>
              {FAQS.map(([question, answer], index) => (
                <article className="help-faq-item" key={question}>
                  <button type="button" onClick={() => setExpandedFaq(expandedFaq === index ? null : index)} aria-expanded={expandedFaq === index}>
                    <span>{question}</span><b>{expandedFaq === index ? '−' : '+'}</b>
                  </button>
                  {expandedFaq === index && <p>{answer}</p>}
                </article>
              ))}
            </div>
          )}
        </div>

        <footer className="help-center-footer">
          <span><b>推荐顺序：</b>先剪辑 → 再压缩 → 最后下载/存到写作库</span>
          <button type="button" onClick={onClose}>我会了，去试试</button>
        </footer>
      </section>
    </div>
  );
}
