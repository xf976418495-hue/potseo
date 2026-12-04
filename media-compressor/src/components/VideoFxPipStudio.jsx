import React, { useState, useEffect, useRef, useCallback } from 'react';
import { formatFileSize } from '../utils/imageCompressor';

// --- ALL 36 DISTINCT PRESET EFFECTS & TRANSITIONS METADATA ---
export const ALL_EFFECTS = [
  // --- Category 1: Color & Cinematic LUTs (10) ---
  { id: 'fx_none', cat: 'color', name: '1. 原画纯净 (Original)', icon: '💎', desc: '无任何色彩偏移，100%纯净原画', css: 'none' },
  { id: 'fx_teal_orange', cat: 'color', name: '2. 好莱坞青橙 (Teal & Orange)', icon: '🎬', desc: '欧美大片冷暖反差，肤色暖金背景冷蓝', css: 'contrast(1.18) saturate(1.28) hue-rotate(-8deg)' },
  { id: 'fx_vintage_film', cat: 'color', name: '3. 80s 复古胶片 (Vintage Film)', icon: '🎞️', desc: '柯达暖黄偏色与柔和反差，怀旧故事感', css: 'sepia(0.32) contrast(1.1) brightness(1.02) saturate(1.15)' },
  { id: 'fx_cyberpunk', cat: 'color', name: '4. 赛博朋克霓虹 (Cyberpunk)', icon: '🌆', desc: '蓝紫暗调与高光荧光粉，潮酷科技范', css: 'contrast(1.25) saturate(1.4) hue-rotate(190deg) brightness(0.95)' },
  { id: 'fx_noir', cat: 'color', name: '5. 艺术黑白大师 (Noir Monochrome)', icon: '🖤', desc: '高反差光影立体艺术黑白，质感拉满', css: 'grayscale(1) contrast(1.35) brightness(0.95)' },
  { id: 'fx_pastel', cat: 'color', name: '6. 日系小清新 (Pastel Bright)', icon: '🌸', desc: '通透高光与淡雅柔和，小红书穿搭风', css: 'brightness(1.14) contrast(0.95) saturate(1.15)' },
  { id: 'fx_sunset', cat: 'color', name: '7. 暖阳落日 (Golden Sunset)', icon: '🌅', desc: '浓郁金黄与浪漫黄昏光影氛围', css: 'sepia(0.25) saturate(1.4) brightness(1.05) hue-rotate(-15deg)' },
  { id: 'fx_moody', cat: 'color', name: '8. 暗黑重工业 (Moody Dark)', icon: '🌑', desc: '压低暗部与冷峻金属高锐度质感', css: 'contrast(1.35) brightness(0.82) saturate(0.88)' },
  { id: 'fx_emerald', cat: 'color', name: '9. 莫兰迪冷翡翠 (Emerald Cool)', icon: '🍃', desc: '高级清冷绿调，静奢高级美感', css: 'hue-rotate(45deg) saturate(1.2) contrast(1.1)' },
  { id: 'fx_mocha', cat: 'color', name: '10. 浓郁复古摩卡咖 (Warm Mocha)', icon: '☕', desc: '咖啡棕暖咖基调，秋冬质感大片', css: 'sepia(0.45) contrast(1.15) brightness(0.92) saturate(1.25)' },

  // --- Category 2: Lighting & Atmospheric Particles (6) ---
  { id: 'fx_vignette', cat: 'lighting', name: '11. 电影暗角聚焦 (Vignette)', icon: '🔦', desc: '四周柔和暗角，主角高光聚光灯效果', isToggle: true },
  { id: 'fx_light_leaks', cat: 'lighting', name: '12. 梦幻流金漏光 (Light Leaks)', icon: '✨', desc: '镜头边缘随机流动彩虹/流金光晕', isToggle: true },
  { id: 'fx_bokeh', cat: 'lighting', name: '13. 星光光斑粒子 (Bokeh Dust)', icon: '🌟', desc: '空中缓缓飘落闪烁的金色微光粒子', isToggle: true },
  { id: 'fx_film_grain', cat: 'lighting', name: '14. 35mm 物理胶片微粒 (Grain)', icon: '📽️', desc: '动态生成真实物理胶卷噪点微粒', isToggle: true },
  { id: 'fx_bloom_glow', cat: 'lighting', name: '15. 高光仙气辉光 (Bloom Glow)', icon: '💫', desc: '画面高光部分向外柔和发散弥漫', isToggle: true },
  { id: 'fx_falling_snow', cat: 'lighting', name: '16. 唯美浪漫落雪 (Snow Drift)', icon: '❄️', desc: '前景缓缓飘落轻柔白雪粒子', isToggle: true },

  // --- Category 3: Motion & Glitch (5) ---
  { id: 'fx_glitch', cat: 'motion', name: '17. RGB 色差故障 (Glitch)', icon: '⚡', desc: '画面边缘红蓝原色错位抖动', isToggle: true },
  { id: 'fx_vhs', cat: 'motion', name: '18. 老电视扫描线 (VHS Scanlines)', icon: '📼', desc: '80年代录像带扫描线与红色REC闪烁标', isToggle: true },
  { id: 'fx_beat_pulse', cat: 'motion', name: '19. 节拍卡点微缩放 (Beat Pulse)', icon: '💓', desc: '随节拍周期性微呼吸放大，打破沉闷', isToggle: true },
  { id: 'fx_camera_shake', cat: 'motion', name: '20. 手持镜头呼吸微晃 (Shake)', icon: '🎥', desc: '模拟真实手持自然轻微晃动', isToggle: true },
  { id: 'fx_strobe_flash', cat: 'motion', name: '21. 爆点瞬态闪白 (White Strobe)', icon: '⚡', desc: '开场或节点瞬间柔和亮闪', isToggle: true },

  // --- Category 4: Video Transitions (8) ---
  { id: 'trans_fade_black', cat: 'transition', name: '22. 电影黑场淡入淡出 (Fade Black)', icon: '🎬', desc: '经典电影黑场柔和过渡转场', isTrans: true, transKey: 'fade_black' },
  { id: 'trans_flash_white', cat: 'transition', name: '23. 瞬态白光闪烁转场 (Flash White)', icon: '⚡', desc: '强烈视觉冲击白光切入', isTrans: true, transKey: 'flash_white' },
  { id: 'trans_circle_iris', cat: 'transition', name: '24. 圆形聚光灯展开 (Iris Circle)', icon: '⭕', desc: '聚光灯圆形由中心向外平滑展开', isTrans: true, transKey: 'circle_iris' },
  { id: 'trans_slide_left', cat: 'transition', name: '25. 向左滑动推屏 (Slide Left)', icon: '⬅️', desc: '画面从右向左流畅滑入', isTrans: true, transKey: 'slide_left' },
  { id: 'trans_slide_up', cat: 'transition', name: '26. 向上推屏划入 (Slide Up)', icon: '⬆️', desc: '画面自下而上整齐推入', isTrans: true, transKey: 'slide_up' },
  { id: 'trans_zoom_in', cat: 'transition', name: '27. 极速冲屏推镜头 (Zoom Rush)', icon: '🚀', desc: '镜头从超大特写急速推近定格', isTrans: true, transKey: 'zoom_in' },
  { id: 'trans_blur_dissolve', cat: 'transition', name: '28. 动态毛玻璃叠化 (Blur Dissolve)', icon: '🌫️', desc: '虚化模糊渐变到清晰画面', isTrans: true, transKey: 'blur_dissolve' },
  { id: 'trans_glitch_wipe', cat: 'transition', name: '29. 故障重影切入 (Glitch Wipe)', icon: '📺', desc: '短视频热门科技感重影划入', isTrans: true, transKey: 'glitch_wipe' },

  // --- Category 5: Shorts Packaging & Ratio (7) ---
  { id: 'fx_text_style', cat: 'hook', name: '30. 专业花字与双轴调位 (Typography)', icon: '✍️', desc: '7款精修花字、X/Y双轴微调与画板拖拽', isTextTool: true },
  { id: 'fx_progress_bar', cat: 'hook', name: '31. 底部动态完播进度条 (Progress)', icon: '📈', desc: '视频底部炫彩推进条，提升完播率', isProgress: true },
  { id: 'fx_blur_916', cat: 'hook', name: '32. 9:16 上下毛玻璃背景自适应', icon: '📱', desc: '横屏变竖屏，上下自动虚化填充', isRatio: '9:16_blur' },
  { id: 'fx_cinema_bars', cat: 'hook', name: '33. 2.35:1 电影宽银幕黑边遮幅', icon: '🎬', desc: '经典电影上下黑色遮幅', isRatio: 'cinema_2.35' },
  { id: 'fx_mirror_flip', cat: 'hook', name: '34. 水平镜像翻转 (去重神器)', icon: '🪞', desc: '左右镜像翻转，防搬运判重', isFlip: true },
  { id: 'fx_blur_11', cat: 'hook', name: '35. 1:1 正方形社交画幅', icon: '⏹️', desc: '正方形居中毛玻璃自适应', isRatio: '1:1_blur' },
  { id: 'fx_speed_dedup', cat: 'hook', name: '36. 1.04x 算法去重微变速', icon: '⚡', desc: '人眼无感但改变视频元数据指纹', isSpeed: 1.04 }
];

// --- 7 PROFESSIONAL SHORT-VIDEO TYPOGRAPHY FLOWER TEXT STYLES ---
const TEXT_STYLE_PRESETS = [
  { id: 'viral_yellow', name: '🔥 抖音爆款黄黑气泡', desc: '亮黄圆角底框 + 纯黑加粗立体字 + 柔和投影', bg: '#facc15', color: '#000000', stroke: 'none', shadow: true },
  { id: 'clean_white_outline', name: '🤍 经典白字黑描边 (百搭Vlog)', desc: '纯白大字 + 纯黑外描边 + 45°立体阴影 (百搭任何背景)', bg: 'transparent', color: '#ffffff', stroke: '#000000', shadow: true },
  { id: 'black_gold', name: '👑 黑金轻奢质感花字', desc: '深黑底框 + 金黄边框 + 香槟金渐变高贵大字', bg: '#18181b', color: '#fef08a', stroke: '#eab308', shadow: true },
  { id: 'neon_glow', name: '🟣 赛博霓虹双色发光', desc: '深紫半透底 + 荧光紫粉外发光 + 纯白高亮字', bg: 'rgba(15,10,30,0.85)', color: '#ffffff', stroke: '#ec4899', glow: true },
  { id: 'red_alert', name: '🚨 爆点警告红底白字', desc: '鲜红醒目底框 + 纯白加粗大字 + 强视觉冲击', bg: '#dc2626', color: '#ffffff', stroke: '#991b1b', shadow: true },
  { id: 'cinema_dark_bar', name: '🎬 电影半透明高级黑条', desc: '高透黑毛玻璃条 + 雅致白字 + 宽字距', bg: 'rgba(0,0,0,0.72)', color: '#f4f4f5', stroke: 'none', shadow: false },
  { id: 'rainbow_gradient', name: '🌈 潮酷彩虹渐变流光', desc: '幻彩渐变底框 + 白色文字 + 活力潮流范', bg: 'linear-gradient(90deg, #6366f1, #ec4899)', color: '#ffffff', stroke: 'none', shadow: true }
];

// --- PIP SHAPES & TYPES ---
const PIP_SHAPES = [
  { id: 'circle', label: '👤 圆形主播框', desc: '解说/真人互动', icon: '👤' },
  { id: 'card', label: '🎴 悬浮圆角卡片', desc: '特写/细节画中画', icon: '🎴' },
  { id: 'mockup_phone', label: '📱 iPhone 手机模型', desc: '手机屏幕内嵌', icon: '📱' },
  { id: 'logo_watermark', label: '🏷️ 品牌 LOGO/水印', desc: '透明防盗水印', icon: '🏷️' },
  { id: 'split_top_bottom', label: '🌓 上下双分屏', desc: '50/50 对比', icon: '🌓' },
  { id: 'dedup_ghost', label: '👻 微透叠加去重', desc: '0.04% 微透防搬运', icon: '👻' }
];

export default function VideoFxPipStudio({ onPushToWriter, onSendToCompressor, externalVideo }) {
  const [activeFxCat, setActiveFxCat] = useState('all');

  // 1. Primary Video State
  const [mainVideo, setMainVideo] = useState(null);
  const [mainDuration, setMainDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  // Time Trim & Speed & Flip
  const [startTime, setStartTime] = useState(0);
  const [endTime, setEndTime] = useState(0);
  const [speedRate, setSpeedRate] = useState(1.0);
  const [isFlipped, setIsFlipped] = useState(false);

  // 2. Secondary PIP Layer State with Dual-Axis (X / Y) Positioning
  const [pipLayers, setPipLayers] = useState([]);
  const [selectedPipId, setSelectedPipId] = useState(null);
  const pipItem = pipLayers.find(layer => layer.id === selectedPipId) || pipLayers[pipLayers.length - 1] || null;
  const hasPip = pipLayers.length > 0;
  const updatePip = (key, value) => setPipLayers(layers => layers.map(layer =>
    layer.id === pipItem?.id ? { ...layer, [key]: value } : layer));
  const pipShape = pipItem?.pipShape ?? 'circle';
  const setPipShape = value => updatePip('pipShape', value);
  const pipPosX = pipItem?.pipPosX ?? 82;
  const setPipPosX = value => updatePip('pipPosX', value);
  const pipPosY = pipItem?.pipPosY ?? 78;
  const setPipPosY = value => updatePip('pipPosY', value);
  const pipScale = pipItem?.pipScale ?? 0.28;
  const setPipScale = value => updatePip('pipScale', value);
  const pipOpacity = pipItem?.pipOpacity ?? 1;
  const setPipOpacity = value => updatePip('pipOpacity', value);
  const pipBorderColor = pipItem?.pipBorderColor ?? '#6366f1';
  const setPipBorderColor = value => updatePip('pipBorderColor', value);
  const pipBorderWidth = pipItem?.pipBorderWidth ?? 3;
  const setPipBorderWidth = value => updatePip('pipBorderWidth', value);
  const pipCornerRadius = pipItem?.pipCornerRadius ?? 12;
  const setPipCornerRadius = value => updatePip('pipCornerRadius', value);
  const pipVolume = pipItem?.pipVolume ?? 0.8;
  const setPipVolume = value => updatePip('pipVolume', value);

  const [mainVolume, setMainVolume] = useState(1.0);
  const pipResourcesRef = useRef(new Map());
  const removePip = () => {
    if (!pipItem) return;
    const resource = pipResourcesRef.current.get(pipItem.id);
    resource?.video?.pause();
    URL.revokeObjectURL(pipItem.previewUrl);
    pipResourcesRef.current.delete(pipItem.id);
    setPipLayers(layers => layers.filter(layer => layer.id !== pipItem.id));
    setSelectedPipId(null);
  };
  useEffect(() => () => {
    pipResourcesRef.current.forEach(resource => {
      resource.video?.pause();
      URL.revokeObjectURL(resource.url);
    });
    pipResourcesRef.current.clear();
  }, []);

  // 3. Active States for Effects
  const [activeColorFilter, setActiveColorFilter] = useState('fx_none');
  const [vignetteStrength, setVignetteStrength] = useState(0);
  const [enableLightLeaks, setEnableLightLeaks] = useState(false);
  const [enableBokeh, setEnableBokeh] = useState(false);
  const [enableFilmGrain, setEnableFilmGrain] = useState(false);
  const [enableBloomGlow, setEnableBloomGlow] = useState(false);
  const [enableSnow, setEnableSnow] = useState(false);
  const [enableGlitch, setEnableGlitch] = useState(false);
  const [enableVhs, setEnableVhs] = useState(false);
  const [enableBeatPulse, setEnableBeatPulse] = useState(false);
  const [enableCameraShake, setEnableCameraShake] = useState(false);
  const [enableStrobeFlash, setEnableStrobeFlash] = useState(false);

  // 4. Transitions State
  const [activeTransition, setActiveTransition] = useState('none');
  const [transDuration, setTransDuration] = useState(0.8);
  const [transTiming, setTransTiming] = useState('intro_outro');

  // 5. Professional Typography & Dual-Axis (X / Y) Positioning Engine
  const [aspectMode, setAspectMode] = useState('original');
  const [hookTitleText, setHookTitleText] = useState('');
  const [hookSubText, setHookSubText] = useState('');
  const [textStyleId, setTextStyleId] = useState('viral_yellow');
  const [textPosX, setTextPosX] = useState(50); // Horizontal position % (5% ~ 95%, 50 = Center)
  const [textPosY, setTextPosY] = useState(12); // Vertical position % (5% ~ 92%, 12 = Top)
  const [textFontSize, setTextFontSize] = useState(36);
  const [textStrokeWidth, setTextStrokeWidth] = useState(4);
  const [textBgOpacity, setTextBgOpacity] = useState(95);
  const [showProgressBar, setShowProgressBar] = useState(false);
  const [progressBarColor, setProgressBarColor] = useState('gradient');

  // Active Drag Target on Canvas: 'none' | 'text' | 'pip'
  const [dragTarget, setDragTarget] = useState('none');
  const [isStudioDragOver, setIsStudioDragOver] = useState(false);
  const studioDragCounterRef = useRef(0);

  const handleStudioDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    studioDragCounterRef.current += 1;
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'copy';
      setIsStudioDragOver(true);
    }
  };

  const handleStudioDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'copy';
    }
    if (!isStudioDragOver) {
      setIsStudioDragOver(true);
    }
  };

  const handleStudioDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    studioDragCounterRef.current -= 1;
    if (studioDragCounterRef.current <= 0) {
      studioDragCounterRef.current = 0;
      setIsStudioDragOver(false);
    }
  };

  const handleStudioDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    studioDragCounterRef.current = 0;
    setIsStudioDragOver(false);
    const files = Array.from(e.dataTransfer?.files || []);
    if (files.length > 0) {
      if (!mainVideo) {
        handleLoadMainFile(files[0]);
        files.slice(1).forEach(handleLoadPipFile);
      } else {
        files.forEach(handleLoadPipFile);
      }
    }
  };

  // 6. Output / Export State
  const [isRendering, setIsRendering] = useState(false);
  const [renderProgress, setRenderProgress] = useState(0);
  const [historyResults, setHistoryResults] = useState([]);

  // Mobile Floating Mini PiP State & Dragging
  const [isScrolledPast, setIsScrolledPast] = useState(false);
  const [isMiniFloatOpen, setIsMiniFloatOpen] = useState(true);
  const [floatPos, setFloatPos] = useState({ x: null, y: null });
  const [isDraggingFloat, setIsDraggingFloat] = useState(false);
  const floatDragStartRef = useRef({ startX: 0, startY: 0, initialX: 0, initialY: 0, hasMoved: false });

  // Touch & Mouse Drag Handlers for Floating PiP Window
  const handleFloatDragStart = (e) => {
    const clientX = e.clientX ?? e.touches?.[0]?.clientX;
    const clientY = e.clientY ?? e.touches?.[0]?.clientY;
    if (clientX === undefined || clientY === undefined) return;

    setIsDraggingFloat(true);
    const winW = typeof window !== 'undefined' ? window.innerWidth : 380;
    const winH = typeof window !== 'undefined' ? window.innerHeight : 700;
    const curX = floatPos.x ?? (winW - 135 - 12);
    const curY = floatPos.y ?? (winH - 175 - 76);

    floatDragStartRef.current = {
      startX: clientX,
      startY: clientY,
      initialX: curX,
      initialY: curY,
      hasMoved: false
    };
  };

  useEffect(() => {
    const handleFloatDragMove = (e) => {
      if (!isDraggingFloat) return;
      const clientX = e.clientX ?? e.touches?.[0]?.clientX;
      const clientY = e.clientY ?? e.touches?.[0]?.clientY;
      if (clientX === undefined || clientY === undefined) return;

      const dx = clientX - floatDragStartRef.current.startX;
      const dy = clientY - floatDragStartRef.current.startY;

      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
        floatDragStartRef.current.hasMoved = true;
      }

      const winW = window.innerWidth;
      const winH = window.innerHeight;
      const maxX = winW - 135 - 6;
      const maxY = winH - 165 - 70; // avoid bottom tab bar

      const newX = Math.max(6, Math.min(maxX, floatDragStartRef.current.initialX + dx));
      const newY = Math.max(10, Math.min(maxY, floatDragStartRef.current.initialY + dy));

      setFloatPos({ x: newX, y: newY });
    };

    const handleFloatDragEnd = () => {
      if (!isDraggingFloat) return;
      setIsDraggingFloat(false);
      // Magnetic snap to left or right screen edge for ultra-clean dock feel
      if (floatPos.x !== null) {
        const winW = window.innerWidth;
        const snapX = (floatPos.x + 135 / 2 < winW / 2) ? 10 : (winW - 135 - 10);
        setFloatPos(prev => ({ ...prev, x: snapX }));
      }
    };

    if (isDraggingFloat) {
      window.addEventListener('mousemove', handleFloatDragMove);
      window.addEventListener('mouseup', handleFloatDragEnd);
      window.addEventListener('touchmove', handleFloatDragMove, { passive: true });
      window.addEventListener('touchend', handleFloatDragEnd);
    }

    return () => {
      window.removeEventListener('mousemove', handleFloatDragMove);
      window.removeEventListener('mouseup', handleFloatDragEnd);
      window.removeEventListener('touchmove', handleFloatDragMove);
      window.removeEventListener('touchend', handleFloatDragEnd);
    };
  }, [isDraggingFloat, floatPos]);

  // DOM Refs
  const mainVideoRef = useRef(null);
  const getPipVideos = () => pipLayers.map(layer => ({ layer, video: pipResourcesRef.current.get(layer.id)?.video })).filter(entry => entry.video);
  const canvasRef = useRef(null);
  const miniCanvasRef = useRef(null);
  const mainFileInputRef = useRef(null);
  const pipFileInputRef = useRef(null);
  const animFrameIdRef = useRef(null);

  // Mobile Scroll Listener to trigger Corner Mini Floating Player
  useEffect(() => {
    const handleScroll = () => {
      if (typeof window !== 'undefined' && window.innerWidth <= 992) {
        const scrollY = window.scrollY || document.documentElement.scrollTop;
        setIsScrolledPast(scrollY > 380);
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Sync external video when sent from other modules
  useEffect(() => {
    if (externalVideo) {
      handleLoadMainFile(externalVideo.file || externalVideo);
    }
  }, [externalVideo]);

  // Load Main Video
  const handleLoadMainFile = (file) => {
    if (!file) return;
    if (mainVideo?.previewUrl) URL.revokeObjectURL(mainVideo.previewUrl);

    const previewUrl = URL.createObjectURL(file);
    const item = {
      file,
      name: file.name || 'main-video.mp4',
      previewUrl,
      size: file.size || 0,
      width: 1280,
      height: 720,
      duration: 10
    };
    setMainVideo(item);
    setIsPlaying(false);
  };

  // Load PIP Layer (Video or Image)
  const handleLoadPipFile = (file) => {
    if (!file) return;


    const isVideo = file.type.startsWith('video/') || /\.(mp4|webm|mov)$/i.test(file.name);
    const previewUrl = URL.createObjectURL(file);

    const item = {
      file,
      id: crypto.randomUUID(),
      pipShape: 'circle', pipPosX: 82, pipPosY: 78, pipScale: 0.28,
      pipOpacity: 1, pipBorderColor: '#6366f1', pipBorderWidth: 3, pipCornerRadius: 12, pipVolume: 0.8,
      type: isVideo ? 'video' : 'image',
      name: file.name,
      previewUrl,
      width: isVideo ? 640 : 400,
      height: isVideo ? 360 : 400
    };
    const resource = { url: previewUrl };
    if (!isVideo) {
      const img = new Image();
      resource.image = img;
      img.onload = () => setPipLayers(layers => layers.map(layer => layer.id === item.id
        ? { ...layer, width: img.naturalWidth || 400, height: img.naturalHeight || 400 } : layer));
      img.src = previewUrl;
    }
    pipResourcesRef.current.set(item.id, resource);
    setPipLayers(layers => [...layers, {
      ...item,
      pipPosX: 82 - (layers.length % 4) * 18,
      pipPosY: 78 - (Math.floor(layers.length / 4) % 3) * 24
    }]);
    setSelectedPipId(item.id);
  };

  const handleMainLoadedMetadata = (e) => {
    const v = e.target;
    const dur = v.duration || 10;
    const natW = v.videoWidth || 1280;
    const natH = v.videoHeight || 720;

    setMainDuration(dur);
    setStartTime(0);
    setEndTime(dur);
    setMainVideo(prev => prev ? { ...prev, width: natW, height: natH, duration: dur } : null);
  };

  // Direct Canvas Drag Event Handlers (Supports Text or PIP layer dragging)
  const handleCanvasMouseDown = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const clientX = e.clientX || (e.touches && e.touches[0]?.clientX);
    const clientY = e.clientY || (e.touches && e.touches[0]?.clientY);
    if (clientX === undefined || clientY === undefined) return;

    const xPct = ((clientX - rect.left) / rect.width) * 100;
    const yPct = ((clientY - rect.top) / rect.height) * 100;

    // Check distance to PIP vs Text to decide what is being dragged
    let target = 'none';
    const nearestPip = [...pipLayers].reverse().reduce((best, layer) => {
      const distance = Math.hypot(xPct - layer.pipPosX, yPct - layer.pipPosY);
      return !best || distance < best.distance ? { layer, distance } : best;
    }, null);
    const distToPip = nearestPip?.distance ?? 999;
    const distToText = hookTitleText.trim() ? Math.hypot(xPct - textPosX, yPct - textPosY) : 999;

    if (distToPip < 25 && distToPip <= distToText) {
      setSelectedPipId(nearestPip.layer.id);
      setPipLayers(layers => layers.map(layer => layer.id === nearestPip.layer.id ? { ...layer, pipPosX: Math.max(5, Math.min(95, Math.round(xPct))), pipPosY: Math.max(5, Math.min(95, Math.round(yPct))) } : layer));
      setDragTarget('pip');
      return;
    } else if (distToText < 30) {
      target = 'text';
    } else if (hasPip) {
      target = 'pip';
    } else if (hookTitleText.trim()) {
      target = 'text';
    }

    if (target !== 'none') {
      setDragTarget(target);
      updateTargetPosition(target, xPct, yPct);
    }
  };

  const handleCanvasMouseMove = (e) => {
    if (dragTarget === 'none' || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const clientX = e.clientX || (e.touches && e.touches[0]?.clientX);
    const clientY = e.clientY || (e.touches && e.touches[0]?.clientY);
    if (clientX === undefined || clientY === undefined) return;

    const xPct = ((clientX - rect.left) / rect.width) * 100;
    const yPct = ((clientY - rect.top) / rect.height) * 100;
    updateTargetPosition(dragTarget, xPct, yPct);
  };

  const handleCanvasMouseUp = () => {
    setDragTarget('none');
  };

  const updateTargetPosition = (target, xPct, yPct) => {
    const clampedX = Math.round(Math.max(5, Math.min(95, xPct)));
    const clampedY = Math.round(Math.max(5, Math.min(95, yPct)));

    if (target === 'text') {
      setTextPosX(clampedX);
      setTextPosY(clampedY);
    } else if (target === 'pip') {
      setPipPosX(clampedX);
      setPipPosY(clampedY);
    }
  };

  // Quick Anchor Preset for PIP Position
  const setPipAnchor = (anchor) => {
    if (anchor === 'tl') { setPipPosX(18); setPipPosY(18); }
    else if (anchor === 'tr') { setPipPosX(82); setPipPosY(18); }
    else if (anchor === 'bl') { setPipPosX(18); setPipPosY(80); }
    else if (anchor === 'br') { setPipPosX(82); setPipPosY(80); }
    else if (anchor === 'center') { setPipPosX(50); setPipPosY(50); }
  };

  // One-Click Preset Combo Handlers
  const applyComboPreset = (comboId) => {
    if (comboId === 'dedup') {
      setIsFlipped(true);
      setSpeedRate(1.04);
      setVignetteStrength(35);
      setEnableFilmGrain(true);
      setActiveColorFilter('fx_vintage_film');
      setActiveTransition('glitch_wipe');
      alert('🔥 已一键应用【去重防搬运套餐】：水平镜像 + 1.04x微变速 + 胶片微噪点 + 35%电影暗角 + 故障重影转场！');
    } else if (comboId === 'cinema') {
      setActiveColorFilter('fx_teal_orange');
      setVignetteStrength(45);
      setEnableLightLeaks(true);
      setAspectMode('cinema_2.35');
      setActiveTransition('fade_black');
      setTextStyleId('cinema_dark_bar');
      setTextPosX(50);
      setTextPosY(84);
      alert('🎬 已一键应用【好莱坞电影大片套餐】：青橙色调 + 2.35:1 宽银幕黑边 + 电影暗角 + 梦幻流金漏光 + 底部电影字幕！');
    } else if (comboId === 'shorts') {
      setAspectMode('9:16_blur');
      setShowProgressBar(true);
      setTextStyleId('viral_yellow');
      setTextPosX(50);
      setTextPosY(12);
      setActiveTransition('zoom_in');
      if (!hookTitleText) setHookTitleText('🔥 90% 的人都不知道的实用技巧！');
      if (!hookSubText) setHookSubText('👉 点赞收藏防止走丢');
      alert('📱 已一键应用【短视频爆款竖屏套餐】：9:16 虚化自适应 + 顶部黄黑大标题 + 底部动态进度条 + 极速冲屏转场！');
    } else if (comboId === 'vhs_retro') {
      setActiveColorFilter('fx_vintage_film');
      setEnableVhs(true);
      setEnableFilmGrain(true);
      setActiveTransition('glitch_wipe');
      setTextStyleId('clean_white_outline');
      alert('📼 已一键应用【90年代复古录像套餐】：VHS 电视扫描线 + 胶片微粒 + 暖黄怀旧色调 + 录像带转场！');
    }
  };

  // Toggle Play / Pause Synchronously
  const togglePlay = () => {
    const mainEl = mainVideoRef.current;
    const pipVideos = getPipVideos();
    if (!mainEl) return;

    if (isPlaying) {
      mainEl.pause();
      pipVideos.forEach(({ video }) => video.pause());
      setIsPlaying(false);
    } else {
      if (mainEl.currentTime >= endTime - 0.1 || mainEl.currentTime < startTime) {
        mainEl.currentTime = startTime;
        pipVideos.forEach(({ video }) => { video.currentTime = 0; });
      }
      mainEl.playbackRate = speedRate;
      mainEl.volume = mainVolume;
      mainEl.play().catch(e => console.warn('Main play error:', e));

      pipVideos.forEach(({ layer, video }) => {
        video.playbackRate = speedRate;
        video.volume = layer.pipVolume;
        video.play().catch(e => console.warn('Pip play error:', e));
      });
      setIsPlaying(true);
    }
  };

  // Real-time Canvas 60fps Rendering Loop
  const renderFrame = useCallback(() => {
    const canvas = canvasRef.current;
    const mainEl = mainVideoRef.current;
    if (!canvas || !mainEl || !mainVideo) return;

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const curT = mainEl.currentTime;
    setCurrentTime(curT);

    if (curT < startTime) {
      mainEl.currentTime = startTime;
    } else if (curT >= endTime) {
      if (isPlaying) {
        mainEl.currentTime = startTime;
        const pipVideos = getPipVideos();
        pipVideos.forEach(({ video }) => { video.currentTime = 0; });
      }
    }

    let targetW = mainEl.videoWidth || 1280;
    let targetH = mainEl.videoHeight || 720;

    if (aspectMode === '9:16_blur') {
      targetW = 720;
      targetH = 1280;
    } else if (aspectMode === '1:1_blur') {
      const dim = Math.max(targetW, targetH, 720);
      targetW = dim;
      targetH = dim;
    }

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.clearRect(0, 0, targetW, targetH);

    // --- CALCULATE TRANSITION PROGRESS ---
    const tDuration = Math.max(0.2, transDuration);
    let transProgress = 1.0;
    let transPhase = 'none';

    if (activeTransition !== 'none') {
      if ((transTiming === 'intro_outro' || transTiming === 'intro_only') && curT < startTime + tDuration) {
        transProgress = Math.max(0, Math.min(1, (curT - startTime) / tDuration));
        transPhase = 'intro';
      } else if ((transTiming === 'intro_outro' || transTiming === 'outro_only') && curT > endTime - tDuration) {
        transProgress = Math.max(0, Math.min(1, (endTime - curT) / tDuration));
        transPhase = 'outro';
      }
    }

    // --- STEP 1: RENDER BACKGROUND ---
    if (aspectMode === '9:16_blur' || aspectMode === '1:1_blur') {
      ctx.save();
      ctx.filter = 'blur(28px) brightness(0.7) saturate(1.2)';
      const bgScale = Math.max(targetW / mainEl.videoWidth, targetH / mainEl.videoHeight) * 1.25;
      const bgW = mainEl.videoWidth * bgScale;
      const bgH = mainEl.videoHeight * bgScale;
      const bgX = (targetW - bgW) / 2;
      const bgY = (targetH - bgH) / 2;
      ctx.drawImage(mainEl, bgX, bgY, bgW, bgH);
      ctx.restore();
    } else {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, targetW, targetH);
    }

    // --- STEP 2: RENDER MAIN VIDEO FOREGROUND ---
    ctx.save();
    const colorObj = ALL_EFFECTS.find(p => p.id === activeColorFilter);
    let activeFilter = colorObj?.css || 'none';

    if (activeTransition === 'blur_dissolve' && transPhase !== 'none') {
      const blurAmount = Math.round((1 - transProgress) * 24);
      activeFilter = activeFilter === 'none' ? `blur(${blurAmount}px)` : `${activeFilter} blur(${blurAmount}px)`;
    }

    ctx.filter = activeFilter;

    if (isFlipped) {
      ctx.translate(targetW, 0);
      ctx.scale(-1, 1);
    }

    let fgX = 0, fgY = 0, fgW = targetW, fgH = targetH;
    if (aspectMode === '9:16_blur' || aspectMode === '1:1_blur') {
      const scale = Math.min(targetW / mainEl.videoWidth, targetH / mainEl.videoHeight);
      fgW = mainEl.videoWidth * scale;
      fgH = mainEl.videoHeight * scale;
      fgX = (targetW - fgW) / 2;
      fgY = (targetH - fgH) / 2;
    }

    if (enableCameraShake && isPlaying) {
      const shakeX = Math.sin(curT * 14) * 4;
      const shakeY = Math.cos(curT * 10) * 3;
      fgX += shakeX;
      fgY += shakeY;
    }

    if (enableBeatPulse && isPlaying) {
      const pulseScale = 1.0 + (Math.sin(curT * 6) + 1) * 0.02;
      const diffW = fgW * (pulseScale - 1);
      const diffH = fgH * (pulseScale - 1);
      fgX -= diffW / 2;
      fgY -= diffH / 2;
      fgW += diffW;
      fgH += diffH;
    }

    if (activeTransition === 'slide_left' && transPhase !== 'none') {
      const slideOffset = (1 - transProgress) * targetW;
      fgX += (transPhase === 'intro' ? slideOffset : -slideOffset);
    }

    if (activeTransition === 'slide_up' && transPhase !== 'none') {
      const slideOffset = (1 - transProgress) * targetH;
      fgY += (transPhase === 'intro' ? slideOffset : -slideOffset);
    }

    if (activeTransition === 'zoom_in' && transPhase !== 'none') {
      const zoomScale = 1.0 + (1 - transProgress) * 0.6;
      const zW = fgW * (zoomScale - 1);
      const zH = fgH * (zoomScale - 1);
      fgX -= zW / 2;
      fgY -= zH / 2;
      fgW += zW;
      fgH += zH;
      ctx.globalAlpha = Math.max(0.1, transProgress);
    }

    if (activeTransition === 'circle_iris' && transPhase !== 'none') {
      const maxRadius = Math.sqrt(targetW * targetW + targetH * targetH) / 2;
      const radius = maxRadius * transProgress;
      ctx.beginPath();
      ctx.arc(targetW / 2, targetH / 2, radius, 0, Math.PI * 2);
      ctx.clip();
    }

    ctx.drawImage(mainEl, fgX, fgY, fgW, fgH);
    ctx.restore();

    // --- STEP 3: RENDER PIP LAYER WITH DUAL-AXIS (X / Y) COORDINATES ---
    for (const pipItem of pipLayers) {
      const { pipShape, pipPosX, pipPosY, pipScale, pipOpacity, pipBorderColor, pipBorderWidth, pipCornerRadius } = pipItem;
      const resource = pipResourcesRef.current.get(pipItem.id);
      const pipSource = pipItem.type === 'video' ? resource?.video : resource?.image;
      if (pipSource && (pipItem.type === 'video' ? pipSource.readyState >= 2 : pipSource.complete && pipSource.naturalWidth > 0)) {
        ctx.save();
        ctx.globalAlpha = pipOpacity;

        const pScale = pipScale;
        let pW = targetW * pScale;
        let pH = (pipItem.height / pipItem.width) * pW || pW;

        // Determine X & Y from pipPosX and pipPosY
        const anchorX = (pipPosX / 100) * targetW;
        const anchorY = (pipPosY / 100) * targetH;

        let pX = Math.max(6, Math.min(targetW - pW - 6, anchorX - pW / 2));
        let pY = Math.max(6, Math.min(targetH - pH - 6, anchorY - pH / 2));

        // Circular Avatar Mode
        if (pipShape === 'circle') {
          const radius = Math.min(pW, pH) / 2;
          const centerX = pX + radius;
          const centerY = pY + radius;

          ctx.beginPath();
          ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
          ctx.closePath();
          ctx.clip();

          ctx.drawImage(pipSource, pX, pY, radius * 2, radius * 2);

          if (pipBorderWidth > 0) {
            ctx.strokeStyle = pipBorderColor;
            ctx.lineWidth = pipBorderWidth * 2;
            ctx.stroke();
          }
        } 
        // Rounded Card Mode
        else if (pipShape === 'card') {
          ctx.shadowColor = 'rgba(0,0,0,0.6)';
          ctx.shadowBlur = 16;

          ctx.beginPath();
          ctx.roundRect(pX, pY, pW, pH, pipCornerRadius);
          ctx.closePath();
          ctx.clip();

          ctx.drawImage(pipSource, pX, pY, pW, pH);

          if (pipBorderWidth > 0) {
            ctx.strokeStyle = pipBorderColor;
            ctx.lineWidth = pipBorderWidth * 2;
            ctx.stroke();
          }
        } 
        // iPhone Mockup Frame Mode
        else if (pipShape === 'mockup_phone') {
          pW = targetW * 0.32;
          pH = pW * (16 / 9);
          pX = Math.max(6, Math.min(targetW - pW - 6, anchorX - pW / 2));
          pY = Math.max(6, Math.min(targetH - pH - 6, anchorY - pH / 2));

          ctx.fillStyle = '#1c1c1e';
          ctx.strokeStyle = '#3a3a3c';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.roundRect(pX - 6, pY - 6, pW + 12, pH + 12, 24);
          ctx.fill();
          ctx.stroke();

          ctx.beginPath();
          ctx.roundRect(pX, pY, pW, pH, 18);
          ctx.clip();
          ctx.drawImage(pipSource, pX, pY, pW, pH);
        } 
        // Transparent Watermark Logo Mode
        else if (pipShape === 'logo_watermark') {
          pW = targetW * (pipScale * 0.7);
          pH = (pipItem.height / pipItem.width) * pW || pW;
          pX = Math.max(6, Math.min(targetW - pW - 6, anchorX - pW / 2));
          pY = Math.max(6, Math.min(targetH - pH - 6, anchorY - pH / 2));
          ctx.drawImage(pipSource, pX, pY, pW, pH);
        } 
        // Dedup Ghost Mode (0.04% subtle transparent blend across canvas)
        else if (pipShape === 'dedup_ghost') {
          ctx.globalAlpha = 0.04;
          ctx.drawImage(pipSource, 0, 0, targetW, targetH);
        } 
        // Split Top / Bottom
        else if (pipShape === 'split_top_bottom') {
          ctx.drawImage(pipSource, 0, targetH / 2, targetW, targetH / 2);
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(0, targetH / 2);
          ctx.lineTo(targetW, targetH / 2);
          ctx.stroke();
        }

        // Draw Drag Bounding Highlight when PIP is being dragged
        if (dragTarget === 'pip' && pipItem.id === (selectedPipId || pipLayers[pipLayers.length - 1]?.id) && pipShape !== 'dedup_ghost' && pipShape !== 'split_top_bottom') {
          ctx.save();
          ctx.strokeStyle = '#ec4899';
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 4]);
          ctx.strokeRect(pX - 4, pY - 4, pW + 8, pH + 8);
          ctx.restore();
        }

        ctx.restore();
      }
    }

    // --- STEP 4: OVERLAY EFFECTS ---
    if (vignetteStrength > 0) {
      ctx.save();
      const radius = Math.max(targetW, targetH) * 0.75;
      const grad = ctx.createRadialGradient(targetW / 2, targetH / 2, radius * 0.35, targetW / 2, targetH / 2, radius);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, `rgba(0,0,0,${vignetteStrength / 100})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.restore();
    }

    if (enableLightLeaks) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const leakOffset = Math.sin(curT * 1.5) * (targetW * 0.3);
      const leakGrad = ctx.createRadialGradient(targetW * 0.85 + leakOffset, targetH * 0.15, 10, targetW * 0.85 + leakOffset, targetH * 0.15, targetW * 0.5);
      leakGrad.addColorStop(0, 'rgba(255, 215, 100, 0.45)');
      leakGrad.addColorStop(0.5, 'rgba(255, 100, 150, 0.25)');
      leakGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = leakGrad;
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.restore();
    }

    if (enableBokeh) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < 20; i++) {
        const px = ((Math.sin(i * 99 + curT * 0.8) + 1) / 2) * targetW;
        const py = ((Math.cos(i * 77 + curT * 0.6) + 1) / 2) * targetH;
        const pSize = 4 + (i % 6) * 3;
        const alpha = 0.2 + (Math.sin(curT * 2 + i) + 1) * 0.2;

        ctx.fillStyle = `rgba(255, 235, 160, ${alpha})`;
        ctx.beginPath();
        ctx.arc(px, py, pSize, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (enableSnow) {
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
      for (let i = 0; i < 28; i++) {
        const sx = ((Math.sin(i * 43 + curT * 0.3) + 1) / 2) * targetW;
        const sy = (curT * 45 + i * 37) % targetH;
        const sRadius = 2 + (i % 3) * 1.5;
        ctx.beginPath();
        ctx.arc(sx, sy, sRadius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (enableBloomGlow) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.filter = 'blur(16px) brightness(1.2)';
      ctx.drawImage(mainEl, fgX, fgY, fgW, fgH);
      ctx.restore();
    }

    if (enableFilmGrain) {
      ctx.save();
      ctx.globalCompositeOperation = 'overlay';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      for (let i = 0; i < 1400; i++) {
        const gx = Math.random() * targetW;
        const gy = Math.random() * targetH;
        ctx.fillRect(gx, gy, 1.5, 1.5);
      }
      ctx.restore();
    }

    if ((enableGlitch || (activeTransition === 'glitch_wipe' && transPhase !== 'none')) && isPlaying) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const offset = Math.sin(curT * 25) * (activeTransition === 'glitch_wipe' ? 14 : 6);
      ctx.drawImage(mainEl, fgX + offset, fgY, fgW, fgH);
      ctx.restore();
    }

    if (enableVhs) {
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
      for (let y = 0; y < targetH; y += 4) {
        ctx.fillRect(0, y, targetW, 1.5);
      }
      if (Math.floor(curT * 2) % 2 === 0) {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(36, 36, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 14px monospace';
        ctx.fillText('REC', 50, 41);
      }
      ctx.restore();
    }

    if (enableStrobeFlash && isPlaying) {
      if (Math.floor(curT * 4) % 8 === 0) {
        ctx.save();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.restore();
      }
    }

    if (transPhase !== 'none') {
      if (activeTransition === 'fade_black') {
        ctx.save();
        ctx.fillStyle = `rgba(0, 0, 0, ${1 - transProgress})`;
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.restore();
      } else if (activeTransition === 'flash_white') {
        ctx.save();
        ctx.fillStyle = `rgba(255, 255, 255, ${(1 - transProgress) * 0.95})`;
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.restore();
      }
    }

    if (aspectMode === 'cinema_2.35') {
      const barHeight = targetH * 0.12;
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, targetW, barHeight);
      ctx.fillRect(0, targetH - barHeight, targetW, barHeight);
    }

    // --- STEP 5: DUAL-AXIS (X / Y) TYPOGRAPHY FLOWER TEXT ENGINE ---
    if (hookTitleText.trim()) {
      ctx.save();
      const mainText = hookTitleText.trim();
      const subText = hookSubText.trim();

      const scaleFactor = targetW / 720;
      const mainFontSize = Math.max(16, Math.round(textFontSize * scaleFactor));
      const subFontSize = Math.max(12, Math.round(mainFontSize * 0.65));
      const strokeW = Math.max(1, Math.round(textStrokeWidth * scaleFactor));

      ctx.font = `900 ${mainFontSize}px 'Plus Jakarta Sans', 'Noto Sans SC', system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const mainMetrics = ctx.measureText(mainText);
      let maxContentWidth = mainMetrics.width;

      if (subText) {
        ctx.font = `700 ${subFontSize}px 'Plus Jakarta Sans', 'Noto Sans SC', system-ui, sans-serif`;
        const subMetrics = ctx.measureText(subText);
        if (subMetrics.width > maxContentWidth) maxContentWidth = subMetrics.width;
      }

      const paddingX = Math.max(20, Math.round(28 * scaleFactor));
      const paddingY = Math.max(10, Math.round(14 * scaleFactor));
      const boxW = Math.min(targetW - 24, maxContentWidth + paddingX * 2);
      const totalTextH = subText ? (mainFontSize + subFontSize + 8 * scaleFactor) : mainFontSize;
      const boxH = totalTextH + paddingY * 2;

      const anchorX = (textPosX / 100) * targetW;
      const anchorY = (textPosY / 100) * targetH;

      const boxX = Math.max(8, Math.min(targetW - boxW - 8, anchorX - boxW / 2));
      const boxY = Math.max(8, Math.min(targetH - boxH - 8, anchorY - boxH / 2));
      const textCenterX = boxX + boxW / 2;

      const styleObj = TEXT_STYLE_PRESETS.find(s => s.id === textStyleId) || TEXT_STYLE_PRESETS[0];

      // Draw Flower Background Box
      if (styleObj.bg !== 'transparent') {
        ctx.save();
        ctx.globalAlpha = textBgOpacity / 100;

        if (styleObj.shadow) {
          ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
          ctx.shadowBlur = 18 * scaleFactor;
          ctx.shadowOffsetY = 6 * scaleFactor;
        }

        if (styleObj.id === 'rainbow_gradient') {
          const grad = ctx.createLinearGradient(boxX, boxY, boxX + boxW, boxY);
          grad.addColorStop(0, '#6366f1');
          grad.addColorStop(0.5, '#ec4899');
          grad.addColorStop(1, '#f59e0b');
          ctx.fillStyle = grad;
        } else {
          ctx.fillStyle = styleObj.bg;
        }

        ctx.beginPath();
        const cornerR = styleObj.id === 'cinema_dark_bar' ? 6 : Math.round(14 * scaleFactor);
        ctx.roundRect(boxX, boxY, boxW, boxH, cornerR);
        ctx.fill();

        if (styleObj.id === 'black_gold') {
          ctx.strokeStyle = '#eab308';
          ctx.lineWidth = 2 * scaleFactor;
          ctx.stroke();
        } else if (styleObj.id === 'neon_glow') {
          ctx.strokeStyle = '#ec4899';
          ctx.lineWidth = 2.5 * scaleFactor;
          ctx.shadowColor = '#ec4899';
          ctx.shadowBlur = 12 * scaleFactor;
          ctx.stroke();
        }

        ctx.restore();
      }

      // Draw Drag Bounding Box Highlight when dragging
      if (dragTarget === 'text') {
        ctx.save();
        ctx.strokeStyle = '#60a5fa';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(boxX - 4, boxY - 4, boxW + 8, boxH + 8);
        ctx.restore();
      }

      // Draw Main Text
      ctx.save();
      ctx.font = `900 ${mainFontSize}px 'Plus Jakarta Sans', 'Noto Sans SC', system-ui, sans-serif`;
      const mainTextY = subText ? (boxY + paddingY + mainFontSize * 0.45) : (boxY + boxH / 2);

      if (styleObj.stroke && styleObj.stroke !== 'none') {
        ctx.strokeStyle = styleObj.stroke;
        ctx.lineWidth = strokeW * 2;
        ctx.lineJoin = 'round';
        ctx.strokeText(mainText, textCenterX, mainTextY);
      }

      if (styleObj.glow) {
        ctx.shadowColor = '#a855f7';
        ctx.shadowBlur = 16 * scaleFactor;
      } else if (styleObj.shadow) {
        ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
        ctx.shadowBlur = 8 * scaleFactor;
        ctx.shadowOffsetY = 2 * scaleFactor;
      }

      if (styleObj.id === 'black_gold') {
        const goldGrad = ctx.createLinearGradient(0, mainTextY - mainFontSize / 2, 0, mainTextY + mainFontSize / 2);
        goldGrad.addColorStop(0, '#ffffff');
        goldGrad.addColorStop(0.4, '#fef08a');
        goldGrad.addColorStop(1, '#eab308');
        ctx.fillStyle = goldGrad;
      } else {
        ctx.fillStyle = styleObj.color;
      }

      ctx.fillText(mainText, textCenterX, mainTextY);
      ctx.restore();

      // Draw Sub Text
      if (subText) {
        ctx.save();
        ctx.font = `700 ${subFontSize}px 'Plus Jakarta Sans', 'Noto Sans SC', system-ui, sans-serif`;
        const subTextY = boxY + boxH - paddingY - subFontSize * 0.4;

        if (styleObj.stroke && styleObj.stroke !== 'none') {
          ctx.strokeStyle = styleObj.stroke;
          ctx.lineWidth = Math.max(1, strokeW * 1.2);
          ctx.lineJoin = 'round';
          ctx.strokeText(subText, textCenterX, subTextY);
        }

        ctx.fillStyle = styleObj.id === 'viral_yellow' ? '#1f2937' : 'rgba(255, 255, 255, 0.9)';
        ctx.fillText(subText, textCenterX, subTextY);
        ctx.restore();
      }

      ctx.restore();
    }

    // --- STEP 6: ANIMATED RUNNING PROGRESS BAR ---
    if (showProgressBar) {
      ctx.save();
      const progressPercent = Math.max(0, Math.min(1, (curT - startTime) / Math.max(0.1, endTime - startTime)));
      const barH = Math.max(4, Math.round(targetH * 0.008));
      const barW = targetW * progressPercent;

      ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.fillRect(0, targetH - barH, targetW, barH);

      if (progressBarColor === 'gradient') {
        const grad = ctx.createLinearGradient(0, 0, targetW, 0);
        grad.addColorStop(0, '#6366f1');
        grad.addColorStop(0.5, '#a855f7');
        grad.addColorStop(1, '#10b981');
        ctx.fillStyle = grad;
      } else {
        ctx.fillStyle = progressBarColor;
      }
      ctx.fillRect(0, targetH - barH, barW, barH);
      ctx.restore();
    }

    // --- STEP 7: MIRROR LIVE FRAME TO MOBILE FLOATING CORNER CANVAS ---
    const miniCanvas = miniCanvasRef.current;
    if (miniCanvas) {
      const miniCtx = miniCanvas.getContext('2d');
      if (miniCtx) {
        const miniW = 140;
        const miniH = Math.round(140 * (targetH / targetW)) || 140;
        if (miniCanvas.width !== miniW || miniCanvas.height !== miniH) {
          miniCanvas.width = miniW;
          miniCanvas.height = miniH;
        }
        miniCtx.drawImage(canvas, 0, 0, miniW, miniH);
      }
    }

    animFrameIdRef.current = requestAnimationFrame(renderFrame);
  }, [
    mainVideo, startTime, endTime, isPlaying, speedRate, isFlipped, aspectMode,
    pipLayers, selectedPipId, hasPip, pipItem, pipShape, pipPosX, pipPosY, pipScale, pipOpacity, pipBorderColor, pipBorderWidth, pipCornerRadius,
    activeColorFilter, vignetteStrength, enableLightLeaks, enableBokeh, enableFilmGrain, enableBloomGlow, enableSnow,
    enableGlitch, enableVhs, enableBeatPulse, enableCameraShake, enableStrobeFlash,
    activeTransition, transDuration, transTiming,
    hookTitleText, hookSubText, textStyleId, textPosX, textPosY, textFontSize, textStrokeWidth, textBgOpacity,
    dragTarget, showProgressBar, progressBarColor, isScrolledPast, isMiniFloatOpen
  ]);

  useEffect(() => {
    animFrameIdRef.current = requestAnimationFrame(renderFrame);
    return () => {
      if (animFrameIdRef.current) cancelAnimationFrame(animFrameIdRef.current);
    };
  }, [renderFrame]);

  // High Performance 100% HD MP4/WebM Recording & Export
  const handleStartExport = async () => {
    const canvas = canvasRef.current;
    const mainEl = mainVideoRef.current;
    if (!canvas || !mainEl || !mainVideo) return;

    setIsRendering(true);
    setRenderProgress(1);

    try {
      mainEl.pause();
      mainEl.currentTime = startTime;
      const pipVideos = getPipVideos();
      pipVideos.forEach(({ video }) => { video.currentTime = 0; });

      let combinedStream;
      const canvasStream = canvas.captureStream(30);

      try {
        const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        const dest = audioCtx.createMediaStreamDestination();

        const mainSource = audioCtx.createMediaElementSource(mainEl);
        const mainGain = audioCtx.createGain();
        mainGain.gain.value = mainVolume;
        mainSource.connect(mainGain);
        mainGain.connect(dest);
        mainGain.connect(audioCtx.destination);

        for (const { layer, video } of pipVideos) {
          try {
            const pipSource = audioCtx.createMediaElementSource(video);
            const pipGain = audioCtx.createGain();
            pipGain.gain.value = layer.pipVolume;
            pipSource.connect(pipGain);
            pipGain.connect(dest);
          } catch (e) {
            console.warn('PIP audio attach skipped:', e);
          }
        }

        const audioTracks = dest.stream.getAudioTracks();
        if (audioTracks.length > 0) {
          canvasStream.addTrack(audioTracks[0]);
        }
      } catch (audioErr) {
        console.warn('Audio Context Mixing skipped:', audioErr);
      }

      combinedStream = canvasStream;

      let mimeType = 'video/mp4';
      if (!MediaRecorder.isTypeSupported('video/mp4')) {
        mimeType = 'video/webm;codecs=vp9';
        if (!MediaRecorder.isTypeSupported(mimeType)) mimeType = 'video/webm';
      }

      const recorder = new MediaRecorder(combinedStream, {
        mimeType,
        videoBitsPerSecond: 20000000
      });

      const chunks = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      const clipDuration = Math.max(0.5, (endTime - startTime) / speedRate);

      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: mimeType });
        const url = URL.createObjectURL(blob);
        const baseName = (mainVideo.name || 'video').replace(/\.[a-zA-Z0-9]+$/, '');
        const outputExt = mimeType.includes('mp4') ? '.mp4' : '.webm';
        const outputName = `${baseName}_FX_PIP_${clipDuration.toFixed(0)}s${outputExt}`;

        const newResult = {
          id: `fx_${Date.now()}`,
          name: outputName,
          blob,
          url,
          size: blob.size,
          duration: clipDuration,
          width: canvas.width,
          height: canvas.height,
          createdAt: new Date().toLocaleTimeString()
        };

        setHistoryResults(prev => [newResult, ...prev]);
        setIsRendering(false);
        setRenderProgress(100);
      };

      recorder.start(100);

      mainEl.playbackRate = speedRate;
      mainEl.play();
      pipVideos.forEach(({ video }) => { video.playbackRate = speedRate; video.play().catch(console.warn); });

      const renderStartTime = Date.now();
      const progressInterval = setInterval(() => {
        const elapsed = (Date.now() - renderStartTime) / 1000;
        const pct = Math.min(99, Math.round((elapsed / clipDuration) * 100));
        setRenderProgress(pct);

        if (mainEl.currentTime >= endTime - 0.1 || elapsed >= clipDuration + 0.5) {
          clearInterval(progressInterval);
          mainEl.pause();
          pipVideos.forEach(({ video }) => video.pause());
          recorder.stop();
        }
      }, 100);

    } catch (err) {
      console.error('Export Error:', err);
      setIsRendering(false);
      alert('导出失败: ' + err.message);
    }
  };

  const handleDownloadResult = (res) => {
    const a = document.createElement('a');
    a.href = res.url;
    a.download = res.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handlePushWriter = (res) => {
    if (!res.blob) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      const mediaEntry = {
        id: `media_${Date.now()}`,
        name: res.name,
        type: 'video',
        dataUrl: reader.result,
        size: res.size,
        createdAt: new Date().toISOString()
      };
      try {
        const existing = JSON.parse(localStorage.getItem('seo_writer_media_library') || '[]');
        existing.unshift(mediaEntry);
        localStorage.setItem('seo_writer_media_library', JSON.stringify(existing));
        alert(`✅ 成功将【${res.name}】存入 SEO 写作系统媒体库！`);
      } catch (err) {
        alert('存入写作库失败: ' + err.message);
      }
    };
    reader.readAsDataURL(res.blob);
  };

  const handlePushPinterest = (res) => {
    if (!res.blob) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      const entry = {
        id: `pin_media_${Date.now()}`,
        name: res.name,
        type: 'video',
        dataUrl: reader.result,
        size: res.size,
        timestamp: Date.now()
      };
      try {
        localStorage.setItem('pinterest_pending_video', JSON.stringify(entry));
        window.location.href = '/pinterest/';
      } catch (err) {
        alert('推送到 Pinterest 失败: ' + err.message);
      }
    };
    reader.readAsDataURL(res.blob);
  };

  const isEffectActive = (fx) => {
    if (fx.cat === 'color') return activeColorFilter === fx.id;
    if (fx.isTrans) return activeTransition === fx.transKey;
    if (fx.id === 'fx_vignette') return vignetteStrength > 0;
    if (fx.id === 'fx_light_leaks') return enableLightLeaks;
    if (fx.id === 'fx_bokeh') return enableBokeh;
    if (fx.id === 'fx_film_grain') return enableFilmGrain;
    if (fx.id === 'fx_bloom_glow') return enableBloomGlow;
    if (fx.id === 'fx_falling_snow') return enableSnow;
    if (fx.id === 'fx_glitch') return enableGlitch;
    if (fx.id === 'fx_vhs') return enableVhs;
    if (fx.id === 'fx_beat_pulse') return enableBeatPulse;
    if (fx.id === 'fx_camera_shake') return enableCameraShake;
    if (fx.id === 'fx_strobe_flash') return enableStrobeFlash;
    if (fx.isTextTool) return !!hookTitleText.trim();
    if (fx.id === 'fx_progress_bar') return showProgressBar;
    if (fx.id === 'fx_blur_916') return aspectMode === '9:16_blur';
    if (fx.id === 'fx_blur_11') return aspectMode === '1:1_blur';
    if (fx.id === 'fx_cinema_bars') return aspectMode === 'cinema_2.35';
    if (fx.id === 'fx_mirror_flip') return isFlipped;
    if (fx.id === 'fx_speed_dedup') return speedRate === 1.04;
    return false;
  };

  const handleToggleEffect = (fx) => {
    if (fx.cat === 'color') {
      setActiveColorFilter(fx.id);
    } else if (fx.isTrans) {
      setActiveTransition(prev => prev === fx.transKey ? 'none' : fx.transKey);
    } else if (fx.id === 'fx_vignette') {
      setVignetteStrength(prev => prev > 0 ? 0 : 50);
    } else if (fx.id === 'fx_light_leaks') {
      setEnableLightLeaks(prev => !prev);
    } else if (fx.id === 'fx_bokeh') {
      setEnableBokeh(prev => !prev);
    } else if (fx.id === 'fx_film_grain') {
      setEnableFilmGrain(prev => !prev);
    } else if (fx.id === 'fx_bloom_glow') {
      setEnableBloomGlow(prev => !prev);
    } else if (fx.id === 'fx_falling_snow') {
      setEnableSnow(prev => !prev);
    } else if (fx.id === 'fx_glitch') {
      setEnableGlitch(prev => !prev);
    } else if (fx.id === 'fx_vhs') {
      setEnableVhs(prev => !prev);
    } else if (fx.id === 'fx_beat_pulse') {
      setEnableBeatPulse(prev => !prev);
    } else if (fx.id === 'fx_camera_shake') {
      setEnableCameraShake(prev => !prev);
    } else if (fx.id === 'fx_strobe_flash') {
      setEnableStrobeFlash(prev => !prev);
    } else if (fx.isTextTool) {
      if (!hookTitleText) {
        setHookTitleText('🔥 90% 的人都不知道的实用技巧！');
        setHookSubText('👉 点赞收藏防止走丢');
      } else {
        setHookTitleText('');
      }
    } else if (fx.id === 'fx_progress_bar') {
      setShowProgressBar(prev => !prev);
    } else if (fx.isRatio) {
      setAspectMode(prev => prev === fx.isRatio ? 'original' : fx.isRatio);
    } else if (fx.isFlip) {
      setIsFlipped(prev => !prev);
    } else if (fx.isSpeed) {
      setSpeedRate(prev => prev === 1.04 ? 1.0 : 1.04);
    }
  };

  const filteredEffects = activeFxCat === 'all' 
    ? ALL_EFFECTS 
    : ALL_EFFECTS.filter(e => e.cat === activeFxCat);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      
      {/* Hidden Source Video Elements */}
      {mainVideo?.previewUrl && (
        <video 
          ref={mainVideoRef}
          src={mainVideo.previewUrl}
          playsInline
          muted={mainVolume === 0}
          onLoadedMetadata={handleMainLoadedMetadata}
          style={{ display: 'none' }}
        />
      )}
      {pipLayers.filter(layer => layer.type === 'video').map(layer => (
        <video
          key={layer.id}
          ref={video => { const resource = pipResourcesRef.current.get(layer.id); if (resource) resource.video = video; }}
          src={layer.previewUrl}
          playsInline
          muted={layer.pipVolume === 0}
          loop
          onLoadedMetadata={e => {
            const video = e.currentTarget;
            setPipLayers(layers => layers.map(item => item.id === layer.id ? { ...item, width: video.videoWidth || 640, height: video.videoHeight || 360 } : item));
            if (isPlaying) { video.playbackRate = speedRate; video.volume = layer.pipVolume; video.play().catch(console.warn); }
          }}
          style={{ display: 'none' }}
        />
      ))}

      {/* Main Studio Console Grid with Responsive Layout (Desktop 2-Col, Mobile Single Col) */}
      <div className="studio-grid-layout" style={{ width: '100%' }}>
        
        {/* LEFT COLUMN: 60FPS WORKBENCH (Desktop Sticky, Mobile Standard Flow) */}
        <div 
          className="glass-panel studio-sticky-preview" 
          style={{
            padding: '14px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
            background: '#0a0c13',
            boxShadow: '0 12px 40px rgba(0,0,0,0.6)',
            border: '1px solid rgba(99, 102, 241, 0.25)'
          }}
        >
          
          {/* Header Title & Upload Triggers */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '16px' }}>🎬</span>
              <h3 style={{ fontSize: '14px', fontWeight: '800', color: '#ffffff', margin: 0, maxWidth: '180px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={mainVideo ? mainVideo.name : '实时预览舞台'}>
                {mainVideo ? mainVideo.name : '实时预览舞台'}
              </h3>
              <span className="badge badge-purple" style={{ fontSize: '10px' }}>60 FPS</span>
            </div>

            <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => mainFileInputRef.current?.click()}
                className="btn btn-secondary btn-sm"
                style={{ fontSize: '11px', padding: '4px 8px', background: 'rgba(99, 102, 241, 0.1)', color: '#818cf8', borderColor: 'rgba(99, 102, 241, 0.3)' }}
              >
                {mainVideo ? '🔄 换视频' : '📁 传主视频'}
              </button>
              <input 
                ref={mainFileInputRef}
                type="file" 
                accept="video/*,.mp4,.mov,.webm" 
                style={{ display: 'none' }}
                onChange={(e) => e.target.files?.[0] && handleLoadMainFile(e.target.files[0])}
              />

              <button
                type="button"
                onClick={() => pipFileInputRef.current?.click()}
                className="btn btn-secondary btn-sm"
                style={{ fontSize: '11px', padding: '4px 8px', background: 'rgba(236, 72, 153, 0.1)', color: '#f472b6', borderColor: 'rgba(236, 72, 153, 0.3)' }}
              >
                {'➕ 加图层'}
              </button>
              <input 
                ref={pipFileInputRef}
                type="file" 
                accept="video/*,image/*,.mp4,.png,.jpg,.webp" 
                style={{ display: 'none' }}
                multiple
                onChange={(e) => { Array.from(e.target.files || []).forEach(handleLoadPipFile); e.target.value = ''; }}
              />
            </div>
          </div>

          {/* Canvas Viewport Stage (Supports Direct Mouse / Touch Dragging on Text or PIP) */}
          <div style={{
            background: '#040508',
            borderRadius: '12px',
            border: '1px solid var(--color-border)',
            minHeight: '180px',
            maxHeight: '360px',
            width: '100%',
            maxWidth: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            position: 'relative',
            overflow: 'hidden',
            boxShadow: isStudioDragOver ? '0 0 30px rgba(99, 102, 241, 0.4)' : 'inset 0 0 40px rgba(0,0,0,0.8)',
            border: isStudioDragOver ? '2px dashed #6366f1' : '1px solid var(--color-border)',
            transition: 'all 0.2s'
          }}
          onDragEnter={handleStudioDragEnter}
          onDragOver={handleStudioDragOver}
          onDragLeave={handleStudioDragLeave}
          onDrop={handleStudioDrop}
          >
            {!mainVideo ? (
              <div 
                onClick={() => mainFileInputRef.current?.click()}
                className={`dropzone ${isStudioDragOver ? 'active' : ''}`}
                style={{ textAlign: 'center', cursor: 'pointer', padding: '28px 12px', width: '100%', border: 'none', background: 'transparent' }}
              >
                <div style={{ fontSize: '36px', marginBottom: '8px' }}>✨</div>
                <div style={{ fontSize: '14.5px', fontWeight: '700', color: '#fff', marginBottom: '4px' }}>
                  {isStudioDragOver ? '释放鼠标立即载入视频' : '点击或拖拽上传主视频开启特效与画中画'}
                </div>
                <p style={{ fontSize: '11.5px', color: 'var(--color-text-sub)', margin: 0 }}>
                  支持 MP4 / WebM · 60FPS 满帧渲染 · 0 Token
                </p>
              </div>
            ) : (
              <>
                <canvas 
                  ref={canvasRef}
                  onMouseDown={handleCanvasMouseDown}
                  onMouseMove={handleCanvasMouseMove}
                  onMouseUp={handleCanvasMouseUp}
                  onMouseLeave={handleCanvasMouseUp}
                  onTouchStart={handleCanvasMouseDown}
                  onTouchMove={handleCanvasMouseMove}
                  onTouchEnd={handleCanvasMouseUp}
                  style={{
                    maxWidth: '100%',
                    maxHeight: '350px',
                    width: 'auto',
                    height: 'auto',
                    objectFit: 'contain',
                    borderRadius: '8px',
                    boxShadow: '0 8px 30px rgba(0,0,0,0.6)',
                    cursor: (hookTitleText || hasPip) ? (dragTarget !== 'none' ? 'grabbing' : 'grab') : 'default'
                  }}
                  title="可在画面上直接按住拖拽调整文字或画中画位置"
                />

                {/* Direct Drag Hint Overlay */}
                {(hookTitleText || hasPip) && (
                  <div style={{
                    position: 'absolute',
                    bottom: '8px',
                    left: '12px',
                    background: 'rgba(0,0,0,0.7)',
                    padding: '3px 8px',
                    borderRadius: '4px',
                    fontSize: '10px',
                    color: '#93c5fd',
                    pointerEvents: 'none'
                  }}>
                    💡 可在视频上直接拖拽文字/画中画位置
                  </div>
                )}

                {/* Rendering Loading Mask */}
                {isRendering && (
                  <div style={{
                    position: 'absolute',
                    inset: 0,
                    background: 'rgba(5, 6, 12, 0.92)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 40,
                    padding: '20px'
                  }}>
                    <div style={{ fontSize: '15px', fontWeight: '800', color: '#ffffff', marginBottom: '10px' }}>
                      ⏳ 正在极清原画 (20Mbps) 导出...
                    </div>
                    <div style={{ width: '220px', height: '6px', background: 'rgba(255,255,255,0.1)', borderRadius: '3px', overflow: 'hidden', marginBottom: '8px' }}>
                      <div style={{ width: `${renderProgress}%`, height: '100%', background: 'linear-gradient(90deg, #6366f1, #a855f7, #10b981)', transition: 'width 0.1s' }} />
                    </div>
                    <div style={{ fontSize: '12px', color: '#10b981', fontWeight: '700' }}>
                      {renderProgress}% 完成
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Time & Play Controls Bar */}
          {mainVideo && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={togglePlay}
                    disabled={isRendering}
                    style={{
                      background: isPlaying ? '#ef4444' : 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '8px',
                      padding: '7px 14px',
                      fontSize: '12.5px',
                      fontWeight: '700',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px'
                    }}
                  >
                    {isPlaying ? '⏸️ 暂停' : '▶️ 播放'}
                  </button>

                  <div style={{ fontSize: '11.5px', color: 'var(--color-text-sub)', fontFamily: 'monospace' }}>
                    <b style={{ color: '#fff' }}>{currentTime.toFixed(1)}s</b> / {mainDuration.toFixed(1)}s
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '11px', color: 'var(--color-text-sub)' }}>变速:</span>
                  {[0.8, 1.0, 1.04, 1.25, 1.5].map(rate => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => setSpeedRate(rate)}
                      style={{
                        border: 'none',
                        background: speedRate === rate ? '#6366f1' : 'rgba(255,255,255,0.05)',
                        color: speedRate === rate ? '#fff' : '#94a3b8',
                        padding: '3px 6px',
                        borderRadius: '4px',
                        fontSize: '10.5px',
                        fontWeight: '700',
                        cursor: 'pointer'
                      }}
                    >
                      {rate === 1.04 ? '1.04x去重' : `${rate}x`}
                    </button>
                  ))}
                </div>
              </div>

              {/* In/Out Trim Sliders (Stacked for Mobile) */}
              <div style={{
                background: 'rgba(255,255,255,0.02)',
                padding: '8px 10px',
                borderRadius: '8px',
                border: '1px solid var(--color-border)',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px' }}>
                  <span style={{ color: 'var(--color-text-sub)' }}>✂️ 片段裁剪区间:</span>
                  <span style={{ color: '#c084fc', fontFamily: 'monospace', fontWeight: '700' }}>
                    {startTime.toFixed(1)}s ~ {endTime.toFixed(1)}s
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <input 
                    type="range"
                    min="0"
                    max={Math.max(0.1, mainDuration - 0.2)}
                    step="0.1"
                    value={startTime}
                    onChange={(e) => setStartTime(parseFloat(e.target.value))}
                    style={{ flex: 1, accentColor: '#6366f1' }}
                    title="起点"
                  />
                  <input 
                    type="range"
                    min="0.2"
                    max={mainDuration || 10}
                    step="0.1"
                    value={endTime}
                    onChange={(e) => setEndTime(parseFloat(e.target.value))}
                    style={{ flex: 1, accentColor: '#10b981' }}
                    title="终点"
                  />
                </div>
              </div>

            </div>
          )}

          {/* Export Action Button */}
          {mainVideo && (
            <button
              type="button"
              onClick={handleStartExport}
              disabled={isRendering}
              className="btn btn-primary"
              style={{
                padding: '12px 24px',
                fontSize: '14px',
                fontWeight: '800',
                background: 'linear-gradient(135deg, #6366f1 0%, #a855f7 100%)',
                boxShadow: '0 4px 20px rgba(99, 102, 241, 0.4)',
                border: 'none',
                borderRadius: '10px',
                cursor: isRendering ? 'not-allowed' : 'pointer'
              }}
            >
              {isRendering ? `⏳ 正在极清原画导出中 (${renderProgress}%)` : '⚡ 导出 100% 极清原画成片 (.MP4)'}
            </button>
          )}

        </div>

        {/* RIGHT COLUMN: 36-Effects Matrix, PIP Studio & Dual-Axis Typography Studio */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          
          {/* 1. One-Click Combo Templates */}
          <div className="glass-panel" style={{ padding: '16px' }}>
            <div style={{ fontSize: '13px', fontWeight: '700', color: '#fff', marginBottom: '10px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                🔥 4 大一键爆款套餐
              </span>
              <span style={{ fontSize: '11px', color: 'var(--color-text-sub)' }}>点击 1 秒应用组合</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(125px, 1fr))', gap: '8px' }}>
              <button 
                type="button" 
                onClick={() => applyComboPreset('dedup')}
                className="btn btn-secondary btn-sm"
                style={{ fontSize: '11px', padding: '6px 8px', justifyContent: 'center', background: 'rgba(239, 68, 68, 0.1)', color: '#f87171', borderColor: 'rgba(239, 68, 68, 0.3)' }}
              >
                ⚡ 一键去重防搬运
              </button>
              <button 
                type="button" 
                onClick={() => applyComboPreset('cinema')}
                className="btn btn-secondary btn-sm"
                style={{ fontSize: '11px', padding: '6px 8px', justifyContent: 'center', background: 'rgba(59, 130, 246, 0.1)', color: '#60a5fa', borderColor: 'rgba(59, 130, 246, 0.3)' }}
              >
                🎬 好莱坞电影大片
              </button>
              <button 
                type="button" 
                onClick={() => applyComboPreset('shorts')}
                className="btn btn-secondary btn-sm"
                style={{ fontSize: '11px', padding: '6px 8px', justifyContent: 'center', background: 'rgba(234, 179, 8, 0.1)', color: '#facc15', borderColor: 'rgba(234, 179, 8, 0.3)' }}
              >
                📱 短视频爆款竖屏
              </button>
              <button 
                type="button" 
                onClick={() => applyComboPreset('vhs_retro')}
                className="btn btn-secondary btn-sm"
                style={{ fontSize: '11px', padding: '6px 8px', justifyContent: 'center', background: 'rgba(168, 85, 247, 0.1)', color: '#c084fc', borderColor: 'rgba(168, 85, 247, 0.3)' }}
              >
                📼 90年代复古回忆
              </button>
            </div>
          </div>

          {/* 2. PIP & DUAL-AXIS (X / Y) POSITIONING CONTROLLER */}
          <div className="glass-panel" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
              <div style={{ fontSize: '13px', fontWeight: '800', color: '#fff', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span>🎦 画中画 (PIP) 与 LOGO 排版</span>
                {hasPip && <span className="badge badge-green">{pipLayers.length} 个图层</span>}
              </div>
              {hasPip && (
                <button 
                  type="button" 
                  onClick={removePip} disabled={isRendering}
                  style={{ background: 'none', border: 'none', color: '#f43f5e', fontSize: '11px', cursor: 'pointer' }}
                >
                  ✕ 移除选中图层
                </button>
              )}
            </div>

            {!hasPip ? (
              <div 
                onClick={() => pipFileInputRef.current?.click()}
                style={{
                  border: '1px dashed rgba(236, 72, 153, 0.4)',
                  padding: '14px',
                  borderRadius: '10px',
                  textAlign: 'center',
                  cursor: 'pointer',
                  background: 'rgba(236, 72, 153, 0.03)'
                }}
              >
                <span style={{ fontSize: '18px' }}>➕</span>
                <div style={{ fontSize: '12px', color: '#f472b6', fontWeight: '600', marginTop: '3px' }}>
                  点击添加视频、图片或 LOGO，支持多选
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {pipLayers.map((layer, index) => (
                    <button key={layer.id} type="button" className="btn btn-secondary btn-sm"
                      aria-pressed={pipItem?.id === layer.id}
                      style={{ borderColor: pipItem?.id === layer.id ? '#ec4899' : undefined }}
                      onClick={() => setSelectedPipId(layer.id)}>
                      {index + 1}. {layer.name}
                    </button>
                  ))}
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => pipFileInputRef.current?.click()}>➕ 添加图层</button>
                </div>
                <div style={{ fontSize: '11px', color: 'var(--color-text-sub)' }}>正在编辑：{pipItem?.name}（后添加的图层显示在上方）</div>
                {/* PIP Shape Selector */}
                <div>
                  <label style={{ fontSize: '11.5px', color: 'var(--color-text-sub)', fontWeight: '600', marginBottom: '6px', display: 'block' }}>
                    选择画中画/LOGO形态:
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(105px, 1fr))', gap: '6px' }}>
                    {PIP_SHAPES.map(shape => {
                      const isSel = pipShape === shape.id;
                      return (
                        <button
                          key={shape.id}
                          type="button"
                          onClick={() => setPipShape(shape.id)}
                          style={{
                            border: isSel ? '1.5px solid #ec4899' : '1px solid var(--color-border)',
                            background: isSel ? 'rgba(236, 72, 153, 0.2)' : 'rgba(255,255,255,0.03)',
                            color: isSel ? '#f472b6' : 'var(--color-text-sub)',
                            padding: '6px 4px',
                            borderRadius: '6px',
                            fontSize: '11px',
                            fontWeight: isSel ? '700' : '500',
                            cursor: 'pointer',
                            textAlign: 'center'
                          }}
                        >
                          {shape.icon} {shape.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* PIP DUAL-AXIS (X / Y) POSITION SLIDERS & 4-CORNER ANCHORS */}
                {pipShape !== 'dedup_ghost' && pipShape !== 'split_top_bottom' && (
                  <div style={{
                    background: 'rgba(255,255,255,0.02)',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    border: '1px solid var(--color-border)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px', fontSize: '11.5px' }}>
                      <span style={{ color: 'var(--color-text-sub)', fontWeight: '600' }}>
                        📐 坐标: X: <b style={{ color: '#38bdf8' }}>{pipPosX}%</b> · Y: <b style={{ color: '#ec4899' }}>{pipPosY}%</b>
                      </span>
                      <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                        {[
                          { label: '↖ 左上', anchor: 'tl' },
                          { label: '↗ 右上', anchor: 'tr' },
                          { label: '↙ 左下', anchor: 'bl' },
                          { label: '↘ 右下', anchor: 'br' },
                          { label: '🎯 居中', anchor: 'center' }
                        ].map(a => (
                          <button
                            key={a.anchor}
                            type="button"
                            onClick={() => setPipAnchor(a.anchor)}
                            style={{
                              border: 'none',
                              background: 'rgba(255,255,255,0.06)',
                              color: '#fff',
                              padding: '2px 5px',
                              borderRadius: '4px',
                              fontSize: '10px',
                              fontWeight: '600',
                              cursor: 'pointer'
                            }}
                          >
                            {a.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* X Slider */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11px', color: 'var(--color-text-sub)' }}>
                      <span style={{ whiteSpace: 'nowrap' }}>↔️ 水平:</span>
                      <input 
                        type="range" 
                        min="5" 
                        max="95" 
                        value={pipPosX} 
                        onChange={(e) => setPipPosX(parseInt(e.target.value))}
                        style={{ flex: 1, accentColor: '#38bdf8' }}
                      />
                    </div>

                    {/* Y Slider */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11px', color: 'var(--color-text-sub)' }}>
                      <span style={{ whiteSpace: 'nowrap' }}>↕️ 垂直:</span>
                      <input 
                        type="range" 
                        min="5" 
                        max="95" 
                        value={pipPosY} 
                        onChange={(e) => setPipPosY(parseInt(e.target.value))}
                        style={{ flex: 1, accentColor: '#ec4899' }}
                      />
                    </div>
                  </div>
                )}

                {/* Scale, Opacity & Border Color (Responsive Grid) */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(95px, 1fr))', gap: '8px', fontSize: '11px', color: 'var(--color-text-sub)' }}>
                  <div>
                    <label>缩放: <b style={{ color: '#fff' }}>{Math.round(pipScale * 100)}%</b></label>
                    <input 
                      type="range" 
                      min="0.12" 
                      max="0.6" 
                      step="0.01" 
                      value={pipScale} 
                      onChange={(e) => setPipScale(parseFloat(e.target.value))}
                      style={{ width: '100%', accentColor: '#ec4899' }}
                    />
                  </div>
                  <div>
                    <label>透明度: <b style={{ color: '#fff' }}>{Math.round(pipOpacity * 100)}%</b></label>
                    <input 
                      type="range" 
                      min="0.05" 
                      max="1.0" 
                      step="0.05" 
                      value={pipOpacity} 
                      onChange={(e) => setPipOpacity(parseFloat(e.target.value))}
                      style={{ width: '100%', accentColor: '#ec4899' }}
                    />
                  </div>
                  <div>
                    <label>描边: <b style={{ color: '#fff' }}>{pipBorderWidth}px</b></label>
                    <input 
                      type="range" 
                      min="0" 
                      max="8" 
                      value={pipBorderWidth} 
                      onChange={(e) => setPipBorderWidth(parseInt(e.target.value))}
                      style={{ width: '100%', accentColor: '#6366f1' }}
                    />
                  </div>
                </div>

              </div>
            )}
          </div>

          {/* 3. DUAL-AXIS (X / Y) TYPOGRAPHY FLOWER TEXT & POSITIONING STUDIO */}
          <div className="glass-panel" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
              <div style={{ fontSize: '13px', fontWeight: '800', color: '#fff', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span>✍️ 爆款花字排版与 X/Y 双轴调位</span>
                <span className="badge badge-green" style={{ fontSize: '10px' }}>可画板拖拽</span>
              </div>
              {hookTitleText && (
                <button 
                  type="button" 
                  onClick={() => { setHookTitleText(''); setHookSubText(''); }}
                  style={{ background: 'none', border: 'none', color: '#f43f5e', fontSize: '11px', cursor: 'pointer' }}
                >
                  ✕ 清空文字
                </button>
              )}
            </div>

            {/* Inputs: Main Headline & Sub Headline */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <input 
                type="text"
                value={hookTitleText}
                onChange={(e) => setHookTitleText(e.target.value)}
                placeholder="主标题文案（如：🔥 实用技巧必备！）"
                style={{
                  width: '100%',
                  background: 'rgba(0,0,0,0.4)',
                  border: '1px solid var(--color-border)',
                  color: '#ffffff',
                  padding: '8px 10px',
                  borderRadius: '6px',
                  fontSize: '12px',
                  outline: 'none',
                  fontWeight: '600'
                }}
              />
              <input 
                type="text"
                value={hookSubText}
                onChange={(e) => setHookSubText(e.target.value)}
                placeholder="副标题/引导关注（可选，如：👉 点赞收藏防止走丢）"
                style={{
                  width: '100%',
                  background: 'rgba(0,0,0,0.3)',
                  border: '1px solid rgba(255,255,255,0.08)',
                  color: '#94a3b8',
                  padding: '6px 10px',
                  borderRadius: '6px',
                  fontSize: '11px',
                  outline: 'none'
                }}
              />
            </div>

            {/* 7 Flower Text Styles Selector */}
            <div>
              <label style={{ fontSize: '11.5px', color: 'var(--color-text-sub)', fontWeight: '600', marginBottom: '6px', display: 'block' }}>
                选择专业精修花字样式:
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '6px' }}>
                {TEXT_STYLE_PRESETS.map(preset => {
                  const isSelected = textStyleId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setTextStyleId(preset.id)}
                      style={{
                        border: isSelected ? '1.5px solid #6366f1' : '1px solid var(--color-border)',
                        background: isSelected ? 'rgba(99, 102, 241, 0.18)' : 'rgba(255,255,255,0.03)',
                        color: isSelected ? '#ffffff' : 'var(--color-text-sub)',
                        padding: '6px 8px',
                        borderRadius: '6px',
                        fontSize: '11px',
                        fontWeight: isSelected ? '700' : '500',
                        cursor: 'pointer',
                        textAlign: 'left',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '2px',
                        transition: 'all 0.15s'
                      }}
                    >
                      <div style={{ fontWeight: '700', color: isSelected ? '#a5b4fc' : '#fff' }}>
                        {preset.name}
                      </div>
                      <div style={{ fontSize: '9.5px', opacity: 0.75, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {preset.desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* DUAL-AXIS (X / Y) POSITIONING SLIDERS & ANCHOR BUTTONS */}
            <div style={{
              background: 'rgba(255,255,255,0.02)',
              padding: '10px 12px',
              borderRadius: '8px',
              border: '1px solid var(--color-border)',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px'
            }}>
              {/* X-Axis Horizontal Position */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px', fontSize: '11.5px' }}>
                  <span style={{ color: 'var(--color-text-sub)', fontWeight: '600' }}>
                    ↔️ 水平 X: <b style={{ color: '#38bdf8' }}>{textPosX}%</b>
                  </span>
                  <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                    {[
                      { label: '靠左 20%', val: 20 },
                      { label: '居中 50%', val: 50 },
                      { label: '靠右 80%', val: 80 }
                    ].map(anchor => (
                      <button
                        key={anchor.val}
                        type="button"
                        onClick={() => setTextPosX(anchor.val)}
                        style={{
                          border: 'none',
                          background: textPosX === anchor.val ? '#0284c7' : 'rgba(255,255,255,0.06)',
                          color: textPosX === anchor.val ? '#fff' : '#94a3b8',
                          padding: '2px 5px',
                          borderRadius: '4px',
                          fontSize: '10px',
                          fontWeight: '600',
                          cursor: 'pointer'
                        }}
                      >
                        {anchor.label}
                      </button>
                    ))}
                  </div>
                </div>
                <input 
                  type="range"
                  min="5"
                  max="95"
                  value={textPosX}
                  onChange={(e) => setTextPosX(parseInt(e.target.value))}
                  style={{ width: '100%', accentColor: '#38bdf8' }}
                />
              </div>

              {/* Y-Axis Vertical Position */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px', fontSize: '11.5px' }}>
                  <span style={{ color: 'var(--color-text-sub)', fontWeight: '600' }}>
                    ↕️ 垂直 Y: <b style={{ color: '#c084fc' }}>{textPosY}%</b>
                  </span>
                  <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                    {[
                      { label: '顶部 12%', val: 12 },
                      { label: '正中 50%', val: 50 },
                      { label: '中下 75%', val: 75 },
                      { label: '底部 86%', val: 86 }
                    ].map(anchor => (
                      <button
                        key={anchor.val}
                        type="button"
                        onClick={() => setTextPosY(anchor.val)}
                        style={{
                          border: 'none',
                          background: textPosY === anchor.val ? '#a855f7' : 'rgba(255,255,255,0.06)',
                          color: textPosY === anchor.val ? '#fff' : '#94a3b8',
                          padding: '2px 5px',
                          borderRadius: '4px',
                          fontSize: '10px',
                          fontWeight: '600',
                          cursor: 'pointer'
                        }}
                      >
                        {anchor.label}
                      </button>
                    ))}
                  </div>
                </div>
                <input 
                  type="range"
                  min="5"
                  max="92"
                  value={textPosY}
                  onChange={(e) => setTextPosY(parseInt(e.target.value))}
                  style={{ width: '100%', accentColor: '#a855f7' }}
                />
              </div>

              {/* Fine Tuning: Font Size, Outline Thickness & Background Opacity */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(90px, 1fr))', gap: '8px', fontSize: '11px', color: 'var(--color-text-sub)', marginTop: '2px' }}>
                <div>
                  <label>字号: <b style={{ color: '#fff' }}>{textFontSize}px</b></label>
                  <input 
                    type="range" 
                    min="18" 
                    max="64" 
                    value={textFontSize} 
                    onChange={(e) => setTextFontSize(parseInt(e.target.value))}
                    style={{ width: '100%', accentColor: '#6366f1' }}
                  />
                </div>
                <div>
                  <label>描边: <b style={{ color: '#fff' }}>{textStrokeWidth}px</b></label>
                  <input 
                    type="range" 
                    min="0" 
                    max="8" 
                    value={textStrokeWidth} 
                    onChange={(e) => setTextStrokeWidth(parseInt(e.target.value))}
                    style={{ width: '100%', accentColor: '#6366f1' }}
                  />
                </div>
                <div>
                  <label>底框: <b style={{ color: '#fff' }}>{textBgOpacity}%</b></label>
                  <input 
                    type="range" 
                    min="10" 
                    max="100" 
                    value={textBgOpacity} 
                    onChange={(e) => setTextBgOpacity(parseInt(e.target.value))}
                    style={{ width: '100%', accentColor: '#6366f1' }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 4. FULL 36-EFFECTS & TRANSITIONS MASTER CATALOGUE */}
          <div className="glass-panel" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontSize: '13px', fontWeight: '700', color: '#fff', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span>✨ 36 种全能特效、滤镜与转场大仓库</span>
                <span className="badge badge-green" style={{ fontSize: '10.5px' }}>36 款已收录</span>
              </div>
            </div>

            {/* Category Tabs Switcher */}
            <div style={{
              display: 'flex',
              background: 'rgba(0, 0, 0, 0.4)',
              padding: '3px',
              borderRadius: '8px',
              border: '1px solid var(--color-border)',
              gap: '4px',
              overflowX: 'auto'
            }}>
              {[
                { id: 'all', label: '🌟 全部 (36)' },
                { id: 'color', label: '🎨 调色 (10)' },
                { id: 'lighting', label: '✨ 光影 (6)' },
                { id: 'motion', label: '⚡ 动感 (5)' },
                { id: 'transition', label: '🔄 转场 (8)' },
                { id: 'hook', label: '🎯 包装 (7)' }
              ].map(cat => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveFxCat(cat.id)}
                  style={{
                    border: 'none',
                    background: activeFxCat === cat.id ? 'linear-gradient(135deg, #6366f1 0%, #a855f7 100%)' : 'transparent',
                    color: activeFxCat === cat.id ? '#fff' : 'var(--color-text-sub)',
                    padding: '5px 10px',
                    borderRadius: '6px',
                    fontSize: '11.5px',
                    fontWeight: activeFxCat === cat.id ? '700' : '500',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap'
                  }}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Dynamic Effects Grid (Shows all items matching current tab) */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))',
              gap: '8px',
              maxHeight: '280px',
              overflowY: 'auto',
              paddingRight: '4px'
            }}>
              {filteredEffects.map(fx => {
                const isActive = isEffectActive(fx);
                return (
                  <div
                    key={fx.id}
                    onClick={() => handleToggleEffect(fx)}
                    style={{
                      background: isActive ? 'rgba(99, 102, 241, 0.16)' : 'rgba(255, 255, 255, 0.02)',
                      border: isActive ? '1.5px solid #6366f1' : '1px solid var(--color-border)',
                      borderRadius: '8px',
                      padding: '10px',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px',
                      transition: 'all 0.15s',
                      position: 'relative'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '14px' }}>{fx.icon}</span>
                      <span style={{
                        fontSize: '10px',
                        padding: '1px 6px',
                        borderRadius: '4px',
                        background: isActive ? '#10b981' : 'rgba(255,255,255,0.06)',
                        color: isActive ? '#fff' : 'var(--color-text-sub)',
                        fontWeight: '700'
                      }}>
                        {isActive ? '✓ 已生效' : '未开启'}
                      </span>
                    </div>

                    <div style={{ fontSize: '11.5px', fontWeight: '700', color: isActive ? '#818cf8' : '#ffffff', marginTop: '2px' }}>
                      {fx.name}
                    </div>

                    <div style={{ fontSize: '10.5px', color: 'var(--color-text-sub)', lineHeight: '1.3' }}>
                      {fx.desc}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Transition Config Panel when Transition is Active */}
            {activeTransition !== 'none' && (
              <div style={{
                background: 'rgba(168, 85, 247, 0.08)',
                border: '1px solid rgba(168, 85, 247, 0.3)',
                borderRadius: '8px',
                padding: '10px 12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                fontSize: '11.5px',
                color: 'var(--color-text-sub)'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontWeight: '700', color: '#c084fc' }}>
                    🔄 转场参数调节 (当前: {activeTransition})
                  </span>
                  <button 
                    type="button" 
                    onClick={() => setActiveTransition('none')}
                    style={{ background: 'none', border: 'none', color: '#f43f5e', fontSize: '11px', cursor: 'pointer' }}
                  >
                    ✕ 取消转场
                  </button>
                </div>

                <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                  <span>转场时长: <b style={{ color: '#fff' }}>{transDuration}s</b></span>
                  <input 
                    type="range"
                    min="0.3"
                    max="2.0"
                    step="0.1"
                    value={transDuration}
                    onChange={(e) => setTransDuration(parseFloat(e.target.value))}
                    style={{ flex: 1, accentColor: '#a855f7' }}
                  />
                  <div style={{ display: 'flex', gap: '4px' }}>
                    {['intro_outro', 'intro_only', 'outro_only'].map(mode => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setTransTiming(mode)}
                        style={{
                          border: 'none',
                          background: transTiming === mode ? '#a855f7' : 'rgba(255,255,255,0.06)',
                          color: transTiming === mode ? '#fff' : '#94a3b8',
                          padding: '2px 6px',
                          borderRadius: '4px',
                          fontSize: '10.5px',
                          fontWeight: '600',
                          cursor: 'pointer'
                        }}
                      >
                        {mode === 'intro_outro' ? '头尾双转场' : mode === 'intro_only' ? '仅开头' : '仅结尾'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Additional Vignette Input if relevant */}
            {vignetteStrength > 0 && (
              <div style={{
                background: 'rgba(255,255,255,0.02)',
                padding: '8px 12px',
                borderRadius: '8px',
                border: '1px solid var(--color-border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                fontSize: '11.5px',
                color: 'var(--color-text-sub)'
              }}>
                <span>🎬 暗角聚光强度: <b style={{ color: '#fff' }}>{vignetteStrength}%</b></span>
                <input 
                  type="range"
                  min="5"
                  max="100"
                  value={vignetteStrength}
                  onChange={(e) => setVignetteStrength(parseInt(e.target.value))}
                  style={{ flex: 1, accentColor: '#6366f1' }}
                />
              </div>
            )}

          </div>

        </div>

      </div>

      {/* RESULT HISTORY LIST */}
      {historyResults.length > 0 && (
        <div className="glass-panel" style={{ padding: '20px' }}>
          <h3 style={{ fontSize: '15px', fontWeight: '800', color: '#fff', marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            🎉 特效剪辑与画中画成片历史 ({historyResults.length} 个)
          </h3>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
            {historyResults.map(res => (
              <div 
                key={res.id}
                style={{
                  background: '#0a0c13',
                  borderRadius: '12px',
                  border: '1px solid var(--color-border)',
                  padding: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}
              >
                <div style={{ height: '180px', borderRadius: '8px', overflow: 'hidden', background: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <video src={res.url} controls style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                </div>

                <div style={{ fontSize: '13px', fontWeight: '700', color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={res.name}>
                  {res.name}
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'var(--color-text-sub)' }}>
                  <span>📐 {res.width} × {res.height}</span>
                  <span>⏱️ {res.duration.toFixed(1)}s · {formatFileSize(res.size)}</span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                  <button 
                    className="btn btn-primary btn-sm"
                    onClick={() => handleDownloadResult(res)}
                    style={{ fontSize: '11px', padding: '6px' }}
                    title="下载 100% 原画成片"
                  >
                    💾 下载原画
                  </button>
                  <button 
                    className="btn btn-secondary btn-sm"
                    onClick={() => onSendToCompressor && onSendToCompressor(res)}
                    style={{ fontSize: '11px', padding: '6px', color: '#34d399', borderColor: 'rgba(16, 185, 129, 0.4)' }}
                    title="送入压缩中心做二次瘦身"
                  >
                    ⚡ 送去压缩
                  </button>
                  <button 
                    className="btn btn-secondary btn-sm"
                    onClick={() => handlePushWriter(res)}
                    style={{ fontSize: '11px', padding: '6px', color: '#818cf8', borderColor: 'rgba(99, 102, 241, 0.4)' }}
                    title="存入 SEO 写作媒体库"
                  >
                    🚀 存写作库
                  </button>
                  <button 
                    className="btn btn-secondary btn-sm"
                    onClick={() => handlePushPinterest(res)}
                    style={{ fontSize: '11px', padding: '6px', color: '#ff4d6d', borderColor: 'rgba(230, 0, 35, 0.4)' }}
                    title="推送至 Pinterest 视频发帖中心"
                  >
                    📌 送去发帖
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Mobile Floating Corner PiP Window (可手指任意拖拽移动 + 自动磁吸边缘，绝不挡住按钮) */}
      {mainVideo && isScrolledPast && isMiniFloatOpen && (
        <div 
          style={{
            position: 'fixed',
            left: floatPos.x !== null ? `${floatPos.x}px` : 'auto',
            right: floatPos.x !== null ? 'auto' : '12px',
            top: floatPos.y !== null ? `${floatPos.y}px` : 'auto',
            bottom: floatPos.y !== null ? 'auto' : '76px',
            zIndex: 950,
            width: '135px',
            background: 'rgba(10, 12, 19, 0.96)',
            border: isDraggingFloat ? '2px solid #a855f7' : '2px solid #6366f1',
            borderRadius: '12px',
            boxShadow: isDraggingFloat ? '0 16px 50px rgba(168, 85, 247, 0.6)' : '0 12px 40px rgba(0, 0, 0, 0.85)',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            touchAction: 'none',
            transition: isDraggingFloat ? 'none' : 'left 0.2s cubic-bezier(0.4, 0, 0.2, 1)'
          }}
        >
          {/* Mini Header - Draggable Area */}
          <div 
            onMouseDown={handleFloatDragStart}
            onTouchStart={handleFloatDragStart}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '4px 8px',
              background: 'rgba(99, 102, 241, 0.25)',
              borderBottom: '1px solid rgba(99, 102, 241, 0.3)',
              cursor: isDraggingFloat ? 'grabbing' : 'grab',
              userSelect: 'none'
            }}
          >
            <span style={{ fontSize: '10px', color: '#fff', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '3px' }}>
              <span style={{ opacity: 0.6 }}>⠿</span> 🎬 悬浮 (可拖动)
            </span>
            <button 
              type="button" 
              onClick={(e) => { e.stopPropagation(); setIsMiniFloatOpen(false); }}
              style={{ background: 'none', border: 'none', color: '#f43f5e', fontSize: '11px', cursor: 'pointer', padding: 0, fontWeight: 'bold' }}
              title="关闭小窗"
            >
              ✕
            </button>
          </div>

          {/* Canvas Video Stream (Draggable or tap to scroll to top) */}
          <div 
            onMouseDown={handleFloatDragStart}
            onTouchStart={handleFloatDragStart}
            onClick={() => {
              if (!floatDragStartRef.current.hasMoved) {
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}
            style={{ cursor: isDraggingFloat ? 'grabbing' : 'grab', lineHeight: 0, background: '#000', userSelect: 'none' }}
            title="按住可随意拖拽位置，点击返回顶部"
          >
            <canvas ref={miniCanvasRef} style={{ width: '100%', height: 'auto', display: 'block', pointerEvents: 'none' }} />
          </div>

          {/* Mini Controls Bar */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '4px 8px',
            background: 'rgba(0,0,0,0.85)',
            fontSize: '10px'
          }}>
            <button
              type="button"
              onClick={togglePlay}
              style={{ background: 'none', border: 'none', color: isPlaying ? '#ef4444' : '#10b981', fontSize: '11px', cursor: 'pointer', padding: 0, fontWeight: 'bold' }}
            >
              {isPlaying ? '⏸️' : '▶️'}
            </button>
            <span style={{ color: '#94a3b8', fontFamily: 'monospace', fontSize: '9px' }}>
              {currentTime.toFixed(1)}s
            </span>
            <span 
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              style={{ color: '#818cf8', cursor: 'pointer', fontSize: '9px', fontWeight: '600' }}
            >
              🔝 回顶
            </span>
          </div>
        </div>
      )}

    </div>
  );
}
