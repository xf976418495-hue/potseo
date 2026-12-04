import React, { useState, useEffect, useRef } from 'react';

// Reusable SVG Icon Helper
function ToolSvgIcon({ type, color = 'currentColor', size = 18 }) {
  const style = { width: size, height: size, stroke: color, fill: 'none', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', flexShrink: 0 };
  
  switch (type) {
    case 'compress':
      return <svg style={style} viewBox="0 0 24 24"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>;
    case 'stamp':
      return <svg style={style} viewBox="0 0 24 24"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>;
    case 'inpaint':
      return <svg style={style} viewBox="0 0 24 24"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"></path></svg>;
    case 'grid':
      return <svg style={style} viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="14" y="14" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect></svg>;
    case 'crop':
      return <svg style={style} viewBox="0 0 24 24"><circle cx="6" cy="6" r="3"></circle><circle cx="6" cy="18" r="3"></circle><line x1="20" y1="4" x2="8.12" y2="15.88"></line><line x1="14.47" y1="14.48" x2="20" y2="20"></line><line x1="8.12" y1="8.12" x2="12" y2="12"></line></svg>;
    case 'splice':
      return <svg style={style} viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" rx="2.18" ry="2.18"></rect><line x1="7" y1="2" x2="7" y2="22"></line><line x1="17" y1="2" x2="17" y2="22"></line><line x1="2" y1="12" x2="22" y2="12"></line></svg>;
    case 'fx':
      return <svg style={style} viewBox="0 0 24 24"><polygon points="23 7 16 12 23 17 23 7"></polygon><rect x="1" y="5" width="15" height="14" rx="2" ry="2"></rect></svg>;
    case 'image':
      return <svg style={style} viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>;
    case 'video':
      return <svg style={style} viewBox="0 0 24 24"><polygon points="23 7 16 12 23 17 23 7"></polygon><rect x="1" y="5" width="15" height="14" rx="2" ry="2"></rect></svg>;
    case 'search':
      return <svg style={style} viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>;
    case 'info':
      return <svg style={style} viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>;
    case 'target':
      return <svg style={style} viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"></circle><circle cx="12" cy="12" r="6"></circle><circle cx="12" cy="12" r="2"></circle></svg>;
    case 'arrow':
      return <svg style={style} viewBox="0 0 24 24"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>;
    case 'upload':
      return <svg style={style} viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>;
    default:
      return <svg style={style} viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"></circle></svg>;
  }
}

export default function HomePortal({ 
  onSelectTab, 
  onLaunchWithFiles,
  itemsCount = 0 
}) {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [activeCategory, setActiveCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [dropModalFiles, setDropModalFiles] = useState(null);
  const [isHomeDragOver, setIsHomeDragOver] = useState(false);
  const homeFileInputRef = useRef(null);
  const homeDragCounterRef = useRef(0);

  // 轮播图数据
  const slides = [
    {
      id: 'image_portal',
      tab: 'watermark',
      tag: '图片专区',
      title: '图片智能修补与多宫格拼图工坊',
      subtitle: '图片 Inpaint 智能擦除修补 · 4/9 宫格自由排版 · 9:16 小红书构图裁剪 · 极速 WebP 瘦身',
      btnText: '探索图片工坊',
      bgGradient: 'linear-gradient(135deg, rgba(2, 132, 199, 0.9) 0%, rgba(37, 99, 235, 0.9) 50%, rgba(79, 70, 229, 0.9) 100%)',
      badge: '图片专区',
      stats: '累计处理 12.8W+ 素材',
      mediaType: 'image'
    },
    {
      id: 'video_portal',
      tab: 'video_fx',
      tag: '视频专区',
      title: '视频特效画中画与序列拼接工坊',
      subtitle: '画中画/LOGO 自由叠放 · 36 款滤镜花字 · 四分屏同步渲染 · 多片段无缝拼接导出',
      btnText: '探索视频工坊',
      bgGradient: 'linear-gradient(135deg, rgba(14, 116, 144, 0.9) 0%, rgba(2, 132, 199, 0.9) 50%, rgba(99, 102, 241, 0.9) 100%)',
      badge: '视频专区',
      stats: '支持 4K/60FPS 极清导出',
      mediaType: 'video'
    },
    {
      id: 'compressor_slide',
      tab: 'compressor',
      tag: '核心压缩',
      title: '全媒体画质无损压缩与格式转换中心',
      subtitle: '视觉无损减半 50%~80% · 图片转 WebP / 视频转 MP4/WebM · 智能打标命名',
      btnText: '进入批量压缩',
      bgGradient: 'linear-gradient(135deg, rgba(13, 148, 136, 0.9) 0%, rgba(2, 132, 199, 0.9) 50%, rgba(59, 130, 246, 0.9) 100%)',
      badge: '图/视通用',
      stats: '平均压缩率高达 68%',
      mediaType: 'dual'
    }
  ];

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentSlide(prev => (prev + 1) % slides.length);
    }, 6000);
    return () => clearInterval(timer);
  }, [slides.length]);

  // 完整工具库
  const allTools = [
    {
      id: 'img_compressor',
      tab: 'compressor',
      iconType: 'compress',
      mediaTag: '图片专用',
      mediaType: 'image',
      name: '图片极速瘦身与 WebP 转换',
      english: 'Image Compressor & WebP Converter',
      category: 'image',
      typeGroup: ['image', 'batch', 'ai'],
      badge: '减半 80%',
      badgeColor: '#38bdf8',
      description: '将 JPG / PNG / SVG 图片体积暴降 50%~80%，并保持肉眼无损画质。批量互转为现代高压缩率 WebP 格式，提速网站加载。',
      useCase: '网站配图极速加速、自媒体多图极速上传、手机存储空间瘦身',
      themeColor: '#38bdf8',
      keywords: ['图片压缩', 'webp', 'png', 'jpg', '瘦身', '图片格式']
    },
    {
      id: 'img_watermark_stamp',
      tab: 'watermark',
      iconType: 'stamp',
      mediaTag: '图片专用',
      mediaType: 'image',
      name: '图片批量加日期、文字与图片水印工坊',
      english: 'Batch Image Date & Text Stamp',
      category: 'image',
      typeGroup: ['image'],
      badge: '批量打标',
      badgeColor: '#ff9900',
      description: '多图批量导入，自动提取照片真实拍摄日期，支持九宫格定位、自定义版权文字、透明图片/LOGO 水印、缩放旋转、防盗平铺与原图打包 ZIP。',
      useCase: '摄影作品版权打标、相机照片批量时间戳、电商防盗水印、微商凭证加字',
      themeColor: '#ff9900',
      keywords: ['加日期', '加文字', '图片水印', 'logo水印', '时间戳', 'EXIF', '水印', '批量加水印', '胶片日期']
    },
    {
      id: 'img_watermark',
      tab: 'watermark',
      iconType: 'inpaint',
      mediaTag: '图片专用',
      mediaType: 'image',
      name: '图片 AI Inpaint 智能擦除修补',
      english: 'Image AI Inpaint Remover',
      category: 'image',
      typeGroup: ['image', 'ai'],
      badge: 'AI 消除',
      badgeColor: '#818cf8',
      description: '通过自研 AI Inpaint 神经网络算法，框选水印或杂物区域后自动深度补全背景纹理，毫秒级擦除台标、文字、路人杂物。',
      useCase: '小红书封面去水印、自媒体搬运二次修图、电商商品背景杂物擦除',
      themeColor: '#818cf8',
      keywords: ['图片去水印', 'inpaint', '消除', '擦除', '修补', '去路人']
    },
    {
      id: 'img_grid',
      tab: 'video_grid',
      iconType: 'grid',
      mediaTag: '图片专用',
      mediaType: 'image',
      name: '图片多宫格拼图与对比排版',
      english: 'Image Multi-Grid & Collage',
      category: 'image',
      typeGroup: ['image'],
      badge: '爆款排版',
      badgeColor: '#60a5fa',
      description: '支持图片 4 宫格、9 宫格、左右二分屏对比图自由拼贴；支持圆角、内间距、边框背景色调节与一键自适应导出。',
      useCase: '小红书爆款多图封面、对比评测图排版、电商商品九宫格矩阵',
      themeColor: '#60a5fa',
      keywords: ['拼图', '九宫格', '四宫格', '多宫格', '对比图', '小红书排版']
    },
    {
      id: 'img_crop',
      tab: 'video_cropper',
      iconType: 'crop',
      mediaTag: '图片专用',
      mediaType: 'image',
      name: '图片 9:16 与自媒体比例裁剪',
      english: 'Image Spatial Aspect Cropper',
      category: 'image',
      typeGroup: ['image'],
      badge: '构图裁剪',
      badgeColor: '#38bdf8',
      description: '提供 9:16 (竖屏)、1:1 (方图)、3:4 (小红书笔记)、16:9 (横屏) 自由比例裁剪。支持 90° 旋转、水平镜像翻转与构图微调。',
      useCase: '小红书笔记封面制作、微信头像截取、自媒体多平台尺寸适配',
      themeColor: '#38bdf8',
      keywords: ['图片裁剪', '9:16', '1:1', '3:4', '旋转', '翻转', '构图']
    },
    {
      id: 'vid_compressor',
      tab: 'compressor',
      iconType: 'compress',
      mediaTag: '视频专用',
      mediaType: 'video',
      name: '视频体积瘦身与 MP4 转码',
      english: 'Video Compressor & MP4 Transcoder',
      category: 'video',
      typeGroup: ['video', 'batch'],
      badge: '高压缩比',
      badgeColor: '#38bdf8',
      description: '支持超大视频无损极速压缩减半 50%~70%，支持 MP4 / WebM 极速转码与 CRF/码率精细控制，极大降低视频传输等待。',
      useCase: '超大短视频极速瘦身、微信群聊视频发送、网站背景视频加载加速',
      themeColor: '#38bdf8',
      keywords: ['视频压缩', 'mp4', 'webm', '视频瘦身', '转码', '清晰度']
    },
    {
      id: 'vid_watermark',
      tab: 'watermark',
      iconType: 'inpaint',
      mediaTag: '视频专用',
      mediaType: 'video',
      name: '视频 Delogo 动态消除去水印',
      english: 'Video Delogo Dynamic Blurring',
      category: 'video',
      typeGroup: ['video'],
      badge: '动态模糊',
      badgeColor: '#818cf8',
      description: '通过 FFmpeg 原生 Delogo 滤镜与动态高斯模糊技术，精准覆盖视频右上角台标、滚动字幕或平台水印，极速导出干净成片。',
      useCase: '短视频去平台LOGO、去录屏时间戳、短剧视频消除字幕二次创作',
      themeColor: '#818cf8',
      keywords: ['视频去水印', 'delogo', '去字幕', '去台标', '视频消除']
    },
    {
      id: 'vid_grid',
      tab: 'video_grid',
      iconType: 'grid',
      mediaTag: '视频专用',
      mediaType: 'video',
      name: '四路视频多分屏同屏同步合成',
      english: '4-Way Video Split Screen Compositor',
      category: 'video',
      typeGroup: ['video'],
      badge: '四路同播',
      badgeColor: '#60a5fa',
      description: '支持同时导入多路短视频，一键生成四分屏/二分屏同屏同步播放合成视频。支持音轨混合模式与自定义背景网格间距。',
      useCase: '多角度 Reaction 反应视频、游戏多视角对比、舞蹈同屏跟跳展示',
      themeColor: '#60a5fa',
      keywords: ['视频分屏', '四分屏', '二分屏', '多分屏', '同屏播放', '反应视频']
    },
    {
      id: 'vid_crop',
      tab: 'video_cropper',
      iconType: 'crop',
      mediaTag: '视频专用',
      mediaType: 'video',
      name: '9:16 短视频比例空间裁剪',
      english: '9:16 Short Video Aspect Cropper',
      category: 'video',
      typeGroup: ['video'],
      badge: '9:16 竖屏',
      badgeColor: '#38bdf8',
      description: '将 16:9 横屏电影/录屏片段裁剪为 9:16 抖音/小红书/TikTok 竖屏比例。支持画面旋转、高光区间精准截取与无黑边填充。',
      useCase: '横屏影视剪辑转竖屏短视频、消除不需要的边缘黑边、高光片段截取',
      themeColor: '#38bdf8',
      keywords: ['视频裁剪', '9:16', '竖屏剪辑', '横屏转竖屏', '截取片段']
    },
    {
      id: 'vid_splice',
      tab: 'video_splicer',
      iconType: 'splice',
      mediaTag: '视频专用',
      mediaType: 'video',
      name: '多视频裁切与序列拼接工坊',
      english: 'Multi-Video Splicer & Cutter',
      category: 'video',
      typeGroup: ['video'],
      badge: '一键成片',
      badgeColor: '#2dd4bf',
      description: '导入多个视频素材，独立截取每个视频的精彩瞬间，自由拖拽调整前后播放顺序，一键无缝合并导出 9:16 或 16:9 超清完整长片。',
      useCase: '多段素材混剪成片、短剧片段连缀合并、视频片头片尾合成',
      themeColor: '#2dd4bf',
      keywords: ['视频拼接', '合并', '混剪', '序列', '多视频', '连接视频']
    },
    {
      id: 'vid_fx',
      tab: 'video_fx',
      iconType: 'fx',
      mediaTag: '视频专用',
      mediaType: 'video',
      name: '视频智能特效与画中画工坊',
      english: 'Video FX, Filters & PIP Studio',
      category: 'video',
      typeGroup: ['video'],
      badge: '爆款特效',
      badgeColor: '#f43f5e',
      description: '支持在视频中任意叠加画中画（第二路视频或专属浮水印 LOGO），内置 36 款电影级调色滤镜与爆款短视频发光花字。',
      useCase: '添加专属浮水印LOGO、解说类画中画视频制作、电影感滤镜调色、爆款字幕花字',
      themeColor: '#f43f5e',
      keywords: ['画中画', '视频特效', '滤镜', 'PIP', '花字', '水印LOGO', '字幕特效']
    }
  ];

  // 搜索与分类过滤
  const filteredTools = allTools.filter(tool => {
    const matchCategory = activeCategory === 'all' || 
      tool.category === activeCategory || 
      (tool.typeGroup && tool.typeGroup.includes(activeCategory));
    
    if (!matchCategory) return false;
    if (!searchQuery.trim()) return true;

    const query = searchQuery.toLowerCase().trim();
    return tool.name.toLowerCase().includes(query) ||
      tool.english.toLowerCase().includes(query) ||
      tool.description.toLowerCase().includes(query) ||
      tool.useCase.toLowerCase().includes(query) ||
      (tool.keywords && tool.keywords.some(kw => kw.toLowerCase().includes(query)));
  });

  const handleHomeFileChange = (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) {
      setDropModalFiles(files);
    }
    e.target.value = '';
  };

  const handleHomeDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    homeDragCounterRef.current += 1;
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'copy';
      setIsHomeDragOver(true);
    }
  };

  const handleHomeDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'copy';
    }
    if (!isHomeDragOver) {
      setIsHomeDragOver(true);
    }
  };

  const handleHomeDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    homeDragCounterRef.current -= 1;
    if (homeDragCounterRef.current <= 0) {
      homeDragCounterRef.current = 0;
      setIsHomeDragOver(false);
    }
  };

  const handleHomeDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    homeDragCounterRef.current = 0;
    setIsHomeDragOver(false);
    const files = Array.from(e.dataTransfer?.files || []);
    if (files.length > 0) {
      setDropModalFiles(files);
    }
  };

  const handleConfirmLaunch = (targetTab) => {
    if (dropModalFiles && dropModalFiles.length > 0) {
      if (onLaunchWithFiles) {
        onLaunchWithFiles(dropModalFiles, targetTab);
      } else {
        onSelectTab(targetTab);
      }
      setDropModalFiles(null);
    }
  };

  const hasImages = dropModalFiles?.some(f => f.type.startsWith('image/'));
  const hasVideos = dropModalFiles?.some(f => f.type.startsWith('video/'));

  return (
    <div 
      className="home-portal-wrapper"
      onDragEnter={handleHomeDragEnter}
      onDragOver={handleHomeDragOver}
      onDragLeave={handleHomeDragLeave}
      onDrop={handleHomeDrop}
      style={{ position: 'relative' }}
    >
      {/* 拖拽悬浮提示层 */}
      {isHomeDragOver && (
        <div className="global-drag-overlay">
          <div className="global-drag-box">
            <div style={{ marginBottom: '14px' }}>
              <ToolSvgIcon type="upload" color="var(--color-primary)" size={48} />
            </div>
            <h3 style={{ fontSize: '20px', fontWeight: '700', color: '#fff', marginBottom: '8px' }}>
              释放鼠标直接载入素材
            </h3>
            <p style={{ fontSize: '13.5px', color: 'var(--color-primary)', margin: 0 }}>
              系统将自动识别图片与视频，并为您快捷分发至各个创作工坊
            </p>
          </div>
        </div>
      )}

      {/* 1. TOP SEARCH BAR */}
      <section className="home-search-section">
        <div className="home-search-bar-container">
          <div className="home-search-input-wrapper">
            <span className="home-search-icon">
              <ToolSvgIcon type="search" color="var(--color-text-muted)" size={16} />
            </span>
            <input 
              type="text"
              className="home-search-input"
              placeholder="搜索功能（例如：图片去水印、九宫格拼图、视频拼接、9:16竖屏裁剪、画中画...）"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button 
                type="button" 
                className="home-search-clear-btn"
                onClick={() => setSearchQuery('')}
              >
                ✕
              </button>
            )}
          </div>
          <div className="home-quick-actions">
            <button 
              type="button" 
              className="home-action-btn-highlight"
              onClick={() => homeFileInputRef.current?.click()}
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <ToolSvgIcon type="upload" color="#ffffff" size={15} />
              <span>导入媒体素材</span>
            </button>
            <input 
              type="file" 
              ref={homeFileInputRef} 
              multiple 
              accept="image/*,video/*" 
              style={{ display: 'none' }}
              onChange={handleHomeFileChange}
            />
          </div>
        </div>

        {/* 热门搜索直达 */}
        <div className="home-search-chips">
          <span className="search-chips-label">热门推荐：</span>
          {[
            { text: '图片去水印', query: '图片去水印' },
            { text: '九宫格拼图', query: '九宫格' },
            { text: '视频拼接', query: '视频拼接' },
            { text: '9:16 竖屏', query: '9:16' },
            { text: '画中画特效', query: '画中画' },
            { text: '格式无损压缩', query: '压缩' }
          ].map(item => (
            <button
              key={item.text}
              type="button"
              className={`search-chip-btn ${searchQuery === item.query ? 'active' : ''}`}
              onClick={() => setSearchQuery(searchQuery === item.query ? '' : item.query)}
            >
              {item.text}
            </button>
          ))}
        </div>
      </section>

      {/* 2. HERO CAROUSEL BANNER */}
      {!searchQuery && (
        <section className="home-hero-carousel" style={{ background: slides[currentSlide].bgGradient }}>
          <div className="hero-content-col">
            <div className="hero-badge-tag">
              <span>{slides[currentSlide].tag}</span>
              <span className="hero-sub-badge">{slides[currentSlide].badge}</span>
            </div>
            <h2 className="hero-title">{slides[currentSlide].title}</h2>
            <p className="hero-subtitle">{slides[currentSlide].subtitle}</p>
            
            <div className="hero-action-row">
              <button 
                type="button" 
                className="hero-primary-btn"
                onClick={() => onSelectTab(slides[currentSlide].tab)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                <span>{slides[currentSlide].btnText}</span>
                <ToolSvgIcon type="arrow" color="#ffffff" size={14} />
              </button>
              <span className="hero-stats-text">{slides[currentSlide].stats}</span>
            </div>
          </div>

          {/* Right Visual Floating Showcase Cards */}
          <div className="hero-visual-showcase">
            <div className="showcase-card showcase-card-main">
              <div className="showcase-card-header">
                <span className="showcase-dot red"></span>
                <span className="showcase-dot yellow"></span>
                <span className="showcase-dot green"></span>
                <span className="showcase-title">媒体处理引擎 PRO</span>
              </div>
              <div className="showcase-card-body">
                <div className="showcase-item-preview">
                  <span className="preview-icon" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <ToolSvgIcon type={slides[currentSlide].mediaType === 'image' ? 'image' : 'video'} color="var(--color-primary)" size={22} />
                  </span>
                  <div className="preview-info">
                    <strong>{slides[currentSlide].title}</strong>
                    <p>纯本地运算 · 毫秒级极速渲染 · 隐私无损</p>
                  </div>
                </div>
                <div className="showcase-progress-bar">
                  <div className="progress-fill" style={{ width: '92%' }}></div>
                </div>
                <div className="showcase-meta-row">
                  <span>GPU 硬件加速已就绪</span>
                  <span>100% 本地安全</span>
                </div>
              </div>
            </div>

            <div className="showcase-card showcase-card-float">
              <span className="float-badge">PRO 引擎</span>
              <p>图片与视频全流程极速创作</p>
            </div>
          </div>

          {/* Carousel Dots */}
          <div className="hero-carousel-dots">
            {slides.map((slide, idx) => (
              <button
                key={slide.id}
                type="button"
                className={`carousel-dot ${idx === currentSlide ? 'active' : ''}`}
                onClick={() => setCurrentSlide(idx)}
                title={slide.title}
              />
            ))}
          </div>
        </section>
      )}

      {/* 3. 核心专区：图片创作工坊与短视频工坊 */}
      {!searchQuery && (
        <section className="home-dual-zones-container" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          
          {/* CATEGORY SELECTOR BAR */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '10px',
            background: 'var(--color-surface)',
            padding: '10px 16px',
            borderRadius: '12px',
            border: '1px solid var(--color-border)',
            boxShadow: 'var(--color-shadow-sm)',
            backdropFilter: 'blur(20px)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
              <span style={{ fontSize: '13px', fontWeight: '700', color: 'var(--color-text-main)' }}>功能分类：</span>
            </div>

            <div className="category-filter-tabs" style={{ margin: 0 }}>
              {[
                { id: 'all', label: '全部工坊' },
                { id: 'image', label: '图片创作' },
                { id: 'video', label: '短视频剪辑' },
                { id: 'batch', label: '批量压缩' },
                { id: 'ai', label: 'AI 智能工具' },
              ].map(cat => (
                <button
                  key={cat.id}
                  type="button"
                  className={`category-tab-btn ${activeCategory === cat.id ? 'active' : ''}`}
                  onClick={() => setActiveCategory(cat.id)}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {/* DUAL ZONE BENTO CARDS */}
          {(activeCategory === 'all' || activeCategory === 'image' || activeCategory === 'video') && (
            <div style={{
              display: 'grid',
              gridTemplateColumns: activeCategory === 'all' ? 'repeat(2, minmax(0, 1fr))' : '1fr',
              gap: '14px'
            }}>
              
              {/* 图片专区 */}
              {(activeCategory === 'all' || activeCategory === 'image') && (
                <div style={{
                  background: 'var(--color-surface)',
                  border: '1px solid var(--color-border)',
                  borderRadius: '16px',
                  padding: '20px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                  boxShadow: 'var(--color-shadow)',
                  backdropFilter: 'blur(20px)'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <div style={{
                        width: '36px',
                        height: '36px',
                        borderRadius: '9px',
                        background: 'var(--color-surface-hover)',
                        border: '1px solid var(--color-border)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'var(--color-primary)'
                      }}>
                        <ToolSvgIcon type="image" color="var(--color-primary)" size={20} />
                      </div>
                      <div>
                        <span style={{ fontSize: '10px', background: 'var(--color-surface-hover)', color: 'var(--color-primary)', border: '1px solid var(--color-border)', padding: '1px 5px', borderRadius: '4px', fontWeight: '700' }}>IMAGE</span>
                        <h3 style={{ fontSize: '15px', fontWeight: '700', color: 'var(--color-text-main)', margin: '2px 0 0 0' }}>图片创作工坊专区</h3>
                      </div>
                    </div>
                    <span style={{ fontSize: '11px', color: 'var(--color-text-muted)', background: 'var(--color-surface-hover)', padding: '2px 8px', borderRadius: '6px', border: '1px solid var(--color-border)' }}>
                      4 大核心功能
                    </span>
                  </div>

                  <p style={{ fontSize: '12px', color: 'var(--color-text-secondary)', margin: 0, lineHeight: 1.5 }}>
                    面向自媒体图文、小红书封面与海报，提供 AI 智能修补、多宫格拼图与极速无损压缩。
                  </p>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '8px' }}>
                    <button 
                      type="button" 
                      onClick={() => onSelectTab('compressor')}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '10px 12px',
                        borderRadius: '10px',
                        background: 'var(--color-surface-card)',
                        border: '1px solid var(--color-border)',
                        color: 'var(--color-text-main)',
                        cursor: 'pointer',
                        textAlign: 'left',
                        transition: 'all 0.15s'
                      }}
                    >
                      <ToolSvgIcon type="compress" color="#38bdf8" size={18} />
                      <div>
                        <strong style={{ display: 'block', fontSize: '12.5px', color: 'var(--color-text-main)' }}>图片极速压缩</strong>
                        <span style={{ fontSize: '10.5px', color: 'var(--color-text-muted)' }}>WebP 转换 · 减半 80%</span>
                      </div>
                    </button>

                    <button 
                      type="button" 
                      onClick={() => onSelectTab('watermark')}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '10px 12px',
                        borderRadius: '10px',
                        background: 'var(--color-surface-card)',
                        border: '1px solid var(--color-border)',
                        color: 'var(--color-text-main)',
                        cursor: 'pointer',
                        textAlign: 'left',
                        transition: 'all 0.15s'
                      }}
                    >
                      <ToolSvgIcon type="inpaint" color="#818cf8" size={18} />
                      <div>
                        <strong style={{ display: 'block', fontSize: '12.5px', color: 'var(--color-text-main)' }}>AI 擦除修补</strong>
                        <span style={{ fontSize: '10.5px', color: 'var(--color-text-muted)' }}>Inpaint 智能消除</span>
                      </div>
                    </button>

                    <button 
                      type="button" 
                      onClick={() => onSelectTab('video_grid')}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '10px 12px',
                        borderRadius: '10px',
                        background: 'var(--color-surface-card)',
                        border: '1px solid var(--color-border)',
                        color: 'var(--color-text-main)',
                        cursor: 'pointer',
                        textAlign: 'left',
                        transition: 'all 0.15s'
                      }}
                    >
                      <ToolSvgIcon type="grid" color="#60a5fa" size={18} />
                      <div>
                        <strong style={{ display: 'block', fontSize: '12.5px', color: 'var(--color-text-main)' }}>多宫格拼图排版</strong>
                        <span style={{ fontSize: '10.5px', color: 'var(--color-text-muted)' }}>4/9 宫格 · 二分屏对比</span>
                      </div>
                    </button>

                    <button 
                      type="button" 
                      onClick={() => onSelectTab('video_cropper')}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '10px 12px',
                        borderRadius: '10px',
                        background: 'var(--color-surface-card)',
                        border: '1px solid var(--color-border)',
                        color: 'var(--color-text-main)',
                        cursor: 'pointer',
                        textAlign: 'left',
                        transition: 'all 0.15s'
                      }}
                    >
                      <ToolSvgIcon type="crop" color="#2dd4bf" size={18} />
                      <div>
                        <strong style={{ display: 'block', fontSize: '12.5px', color: 'var(--color-text-main)' }}>9:16 构图裁剪</strong>
                        <span style={{ fontSize: '10.5px', color: 'var(--color-text-muted)' }}>竖屏/方图自适应裁切</span>
                      </div>
                    </button>
                  </div>
                </div>
              )}

              {/* 视频专区 */}
              {(activeCategory === 'all' || activeCategory === 'video') && (
                <div style={{
                  background: 'var(--color-surface)',
                  border: '1px solid var(--color-border)',
                  borderRadius: '16px',
                  padding: '20px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                  boxShadow: 'var(--color-shadow)',
                  backdropFilter: 'blur(20px)'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <div style={{
                        width: '36px',
                        height: '36px',
                        borderRadius: '9px',
                        background: 'var(--color-surface-hover)',
                        border: '1px solid var(--color-border)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'var(--color-secondary)'
                      }}>
                        <ToolSvgIcon type="video" color="var(--color-secondary)" size={20} />
                      </div>
                      <div>
                        <span style={{ fontSize: '10px', background: 'var(--color-surface-hover)', color: 'var(--color-secondary)', border: '1px solid var(--color-border)', padding: '1px 5px', borderRadius: '4px', fontWeight: '700' }}>VIDEO</span>
                        <h3 style={{ fontSize: '15px', fontWeight: '700', color: 'var(--color-text-main)', margin: '2px 0 0 0' }}>短视频剪辑工坊专区</h3>
                      </div>
                    </div>
                    <span style={{ fontSize: '11px', color: 'var(--color-text-muted)', background: 'var(--color-surface-hover)', padding: '2px 8px', borderRadius: '6px', border: '1px solid var(--color-border)' }}>
                      7 大核心功能
                    </span>
                  </div>

                  <p style={{ fontSize: '12px', color: 'var(--color-text-secondary)', margin: 0, lineHeight: 1.5 }}>
                    面向短视频自媒体创作，提供画中画特效、字幕 Delogo 消除、四分屏与多视频序列拼接。
                  </p>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
                    <button 
                      type="button" 
                      onClick={() => onSelectTab('video_splicer')}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '10px 6px',
                        borderRadius: '10px',
                        background: 'var(--color-surface-card)',
                        border: '1px solid var(--color-border)',
                        color: 'var(--color-text-main)',
                        cursor: 'pointer',
                        textAlign: 'center',
                        transition: 'all 0.15s'
                      }}
                    >
                      <ToolSvgIcon type="splice" color="#2dd4bf" size={18} />
                      <strong style={{ fontSize: '12px', color: 'var(--color-text-main)' }}>多视频拼接</strong>
                      <span style={{ fontSize: '10px', color: 'var(--color-text-muted)' }}>片段截取合并</span>
                    </button>

                    <button 
                      type="button" 
                      onClick={() => onSelectTab('video_fx')}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '10px 6px',
                        borderRadius: '10px',
                        background: 'var(--color-surface-card)',
                        border: '1px solid var(--color-border)',
                        color: 'var(--color-text-main)',
                        cursor: 'pointer',
                        textAlign: 'center',
                        transition: 'all 0.15s'
                      }}
                    >
                      <ToolSvgIcon type="fx" color="#f43f5e" size={18} />
                      <strong style={{ fontSize: '12px', color: 'var(--color-text-main)' }}>画中画特效</strong>
                      <span style={{ fontSize: '10px', color: 'var(--color-text-muted)' }}>36 款滤镜花字</span>
                    </button>

                    <button 
                      type="button" 
                      onClick={() => onSelectTab('video_grid')}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '10px 6px',
                        borderRadius: '10px',
                        background: 'var(--color-surface-card)',
                        border: '1px solid var(--color-border)',
                        color: 'var(--color-text-main)',
                        cursor: 'pointer',
                        textAlign: 'center',
                        transition: 'all 0.15s'
                      }}
                    >
                      <ToolSvgIcon type="grid" color="#60a5fa" size={18} />
                      <strong style={{ fontSize: '12px', color: 'var(--color-text-main)' }}>四分屏同播</strong>
                      <span style={{ fontSize: '10px', color: 'var(--color-text-muted)' }}>四路同步合成</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* 4. CATEGORIZED FULL TOOL SUITE */}
      <section className="home-tool-suite-section">
        <div className="tool-suite-header">
          <div className="tool-suite-title-row">
            <h3 className="section-title">
              {searchQuery ? `搜索结果 (${filteredTools.length})` : 
               activeCategory === 'image' ? '图片创作工具集' : 
               activeCategory === 'video' ? '短视频剪辑工具集' : '创作工具集'}
            </h3>
            <span className="section-subtitle">
              覆盖图片处理与视频剪辑全链路生产力工具
            </span>
          </div>
        </div>

        {filteredTools.length === 0 ? (
          <div className="tools-empty-state">
            <div style={{ marginBottom: '12px' }}>
              <ToolSvgIcon type="search" color="var(--color-text-muted)" size={36} />
            </div>
            <h4>未找到与 "{searchQuery}" 相关的工具</h4>
            <p>可尝试搜索：去水印、拼图、拼接、9:16、画中画、压缩</p>
            <button 
              type="button" 
              className="btn btn-secondary btn-sm"
              onClick={() => { setSearchQuery(''); setActiveCategory('all'); }}
            >
              清空搜索条件
            </button>
          </div>
        ) : (
          <div className="tools-rich-grid">
            {filteredTools.map((tool) => (
              <div 
                key={tool.id} 
                className="tool-rich-card"
                onClick={() => onSelectTab(tool.tab)}
              >
                <div className="tool-card-top">
                  <div 
                    className="tool-card-icon"
                    style={{ background: `${tool.themeColor}18`, color: tool.themeColor, borderColor: `${tool.themeColor}33` }}
                  >
                    <ToolSvgIcon type={tool.iconType} color={tool.themeColor} size={20} />
                  </div>
                  <div className="tool-card-title-wrap">
                    <div className="tool-card-title-row">
                      <h4 className="tool-card-title">{tool.name}</h4>
                      <span 
                        className="tool-card-badge"
                        style={{ background: `${tool.badgeColor}18`, color: tool.badgeColor, borderColor: `${tool.badgeColor}33` }}
                      >
                        {tool.badge}
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
                      <span style={{
                        fontSize: '10px',
                        padding: '1px 5px',
                        borderRadius: '4px',
                        background: tool.mediaType === 'image' ? 'rgba(56, 189, 248, 0.15)' : tool.mediaType === 'video' ? 'rgba(99, 102, 241, 0.15)' : 'rgba(16, 185, 129, 0.15)',
                        color: tool.mediaType === 'image' ? '#38bdf8' : tool.mediaType === 'video' ? '#818cf8' : '#34d399',
                        fontWeight: '600'
                      }}>
                        {tool.mediaTag}
                      </span>
                      <span className="tool-card-eng">{tool.english}</span>
                    </div>
                  </div>
                </div>

                <div className="tool-card-desc-box">
                  <div className="desc-label" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <ToolSvgIcon type="info" color="var(--color-primary)" size={13} />
                    <span>功能说明</span>
                  </div>
                  <p className="desc-text">{tool.description}</p>
                </div>

                <div className="tool-card-usecase-box">
                  <span className="usecase-tag" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <ToolSvgIcon type="target" color="var(--color-secondary)" size={13} />
                    <span>适用场景</span>
                  </span>
                  <span className="usecase-text">{tool.useCase}</span>
                </div>

                <div className="tool-card-footer">
                  <button 
                    type="button" 
                    className="tool-card-action-btn"
                    style={{ borderColor: `${tool.themeColor}44`, color: tool.themeColor, display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                  >
                    <span>进入工坊</span>
                    <ToolSvgIcon type="arrow" color={tool.themeColor} size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 5. DRAG & DROP QUICK LAUNCHER MODAL */}
      {dropModalFiles && (
        <div className="home-drop-modal-overlay">
          <div className="home-drop-modal-card" style={{ maxWidth: '600px' }}>
            <div className="modal-header">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ToolSvgIcon type="upload" color="var(--color-primary)" size={18} />
                <span>智能媒体分发器</span>
              </h3>
              <button 
                type="button" 
                className="modal-close-btn"
                onClick={() => setDropModalFiles(null)}
              >
                ✕
              </button>
            </div>
            
            <p className="modal-lead">
              已载入 <strong>{dropModalFiles.length}</strong> 个素材文件：
              <span className="modal-file-names">
                {dropModalFiles.map(f => f.name).slice(0, 3).join(', ')}
                {dropModalFiles.length > 3 ? ` 等共 ${dropModalFiles.length} 个` : ''}
              </span>
            </p>
            <p className="modal-guide-text">请选择对应创作工坊：</p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <span style={{ fontSize: '12px', fontWeight: '700', color: '#38bdf8', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px' }}>
                  <ToolSvgIcon type="image" color="#38bdf8" size={15} />
                  <span>图片工坊通道</span>
                  {hasImages && <span style={{ fontSize: '10px', background: 'rgba(56, 189, 248, 0.2)', color: '#38bdf8', padding: '1px 5px', borderRadius: '4px' }}>检测到图片</span>}
                </span>
                <div className="modal-target-grid">
                  <button 
                    type="button" 
                    className="modal-target-btn"
                    onClick={() => handleConfirmLaunch('compressor')}
                  >
                    <span className="target-icon"><ToolSvgIcon type="compress" color="#38bdf8" size={16} /></span>
                    <div className="target-info">
                      <strong>图片批量压缩 / WebP</strong>
                      <span>体积减半 80% · 极速出图</span>
                    </div>
                  </button>

                  <button 
                    type="button" 
                    className="modal-target-btn"
                    onClick={() => handleConfirmLaunch('watermark')}
                  >
                    <span className="target-icon"><ToolSvgIcon type="inpaint" color="#818cf8" size={16} /></span>
                    <div className="target-info">
                      <strong>图片 AI Inpaint 去水印/修补</strong>
                      <span>智能擦除台标 · 补全背景</span>
                    </div>
                  </button>

                  <button 
                    type="button" 
                    className="modal-target-btn"
                    onClick={() => handleConfirmLaunch('video_grid')}
                  >
                    <span className="target-icon"><ToolSvgIcon type="grid" color="#60a5fa" size={16} /></span>
                    <div className="target-info">
                      <strong>图片多宫格拼图 / 4/9 宫格</strong>
                      <span>多图自由排版 · 二分屏对比</span>
                    </div>
                  </button>

                  <button 
                    type="button" 
                    className="modal-target-btn"
                    onClick={() => handleConfirmLaunch('video_cropper')}
                  >
                    <span className="target-icon"><ToolSvgIcon type="crop" color="#2dd4bf" size={16} /></span>
                    <div className="target-info">
                      <strong>图片 9:16 构图裁剪</strong>
                      <span>小红书/方图自适应裁切</span>
                    </div>
                  </button>
                </div>
              </div>

              <div>
                <span style={{ fontSize: '12px', fontWeight: '700', color: '#818cf8', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px' }}>
                  <ToolSvgIcon type="video" color="#818cf8" size={15} />
                  <span>视频工坊通道</span>
                  {hasVideos && <span style={{ fontSize: '10px', background: 'rgba(129, 140, 248, 0.2)', color: '#818cf8', padding: '1px 5px', borderRadius: '4px' }}>检测到视频</span>}
                </span>
                <div className="modal-target-grid">
                  <button 
                    type="button" 
                    className="modal-target-btn"
                    onClick={() => handleConfirmLaunch('video_splicer')}
                  >
                    <span className="target-icon"><ToolSvgIcon type="splice" color="#2dd4bf" size={16} /></span>
                    <div className="target-info">
                      <strong>多视频裁切与序列拼接</strong>
                      <span>片段截取 · 排序一键合并</span>
                    </div>
                  </button>

                  <button 
                    type="button" 
                    className="modal-target-btn"
                    onClick={() => handleConfirmLaunch('video_fx')}
                  >
                    <span className="target-icon"><ToolSvgIcon type="fx" color="#f43f5e" size={16} /></span>
                    <div className="target-info">
                      <strong>视频特效与画中画制作</strong>
                      <span>36 款电影滤镜 · 爆款花字</span>
                    </div>
                  </button>

                  <button 
                    type="button" 
                    className="modal-target-btn"
                    onClick={() => handleConfirmLaunch('video_grid')}
                  >
                    <span className="target-icon"><ToolSvgIcon type="grid" color="#60a5fa" size={16} /></span>
                    <div className="target-info">
                      <strong>四路视频多分屏同播合成</strong>
                      <span>多路同屏同步渲染</span>
                    </div>
                  </button>

                  <button 
                    type="button" 
                    className="modal-target-btn"
                    onClick={() => handleConfirmLaunch('video_cropper')}
                  >
                    <span className="target-icon"><ToolSvgIcon type="crop" color="#38bdf8" size={16} /></span>
                    <div className="target-info">
                      <strong>9:16 短视频竖屏比例裁剪</strong>
                      <span>横屏转竖屏 · 画面微调</span>
                    </div>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 6. SYSTEM RUNTIME STATS */}
      <footer className="home-portal-footer">
        <div className="footer-stats-bar">
          <div className="footer-stat-item">
            <span className="stat-num">100%</span>
            <span className="stat-label">纯浏览器本地极速计算</span>
          </div>
          <div className="footer-stat-item">
            <span className="stat-num">图片 / 视频</span>
            <span className="stat-label">两大创作专区全链路覆盖</span>
          </div>
          <div className="footer-stat-item">
            <span className="stat-num">极清无损</span>
            <span className="stat-label">智能多格式极速互转与打包</span>
          </div>
          <div className="footer-stat-item">
            <span className="stat-num">SEO 写作</span>
            <span className="stat-label">一键跨系统存库无缝引用</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
