import React, { useState, useEffect, useRef } from 'react';
import HeaderNav from './components/HeaderNav';
import HomePortal from './components/HomePortal';
import ImportPanel from './components/ImportPanel';
import BatchSettings from './components/BatchSettings';
import MediaTable from './components/MediaTable';
import ExportPanel from './components/ExportPanel';
import CompareModal from './components/CompareModal';
import VideoCoversModal from './components/VideoCoversModal';
import ImageCropModal from './components/ImageCropModal';
import VideoSpliceStudio from './components/VideoSpliceStudio';
import VideoCropStudio from './components/VideoCropStudio';
import VideoGridStudio from './components/VideoGridStudio';
import VideoFxPipStudio from './components/VideoFxPipStudio';
import WatermarkStudio from './components/WatermarkStudio';

import { compressImage } from './utils/imageCompressor';
import { compressVideo } from './utils/videoCompressor';
import { recognizeMediaKeyword } from './utils/aiVisionService';
import { getDroppedFiles } from './utils/dropFiles';
import { getOriginalExtension, isVideoFile } from './utils/mediaTypes';

export default function App() {
  const [activeTab, setActiveTab] = useState('home'); // 'home' | 'compressor' | 'watermark' | 'video_grid' | 'video_cropper' | 'video_splicer' | 'video_fx'
  const [allItems, setItems] = useState([]);
  const [compressionType, setCompressionType] = useState('image');
  const [isProcessing, setIsProcessing] = useState(false);
  const [inspectItem, setInspectItem] = useState(null);
  const [coverItem, setCoverItem] = useState(null);
  const [cropItem, setCropItem] = useState(null);
  const [watermarkMedia, setWatermarkMedia] = useState(null);
  const [spliceStudioVideo, setSpliceStudioVideo] = useState(null);
  const [cropStudioMedia, setCropStudioMedia] = useState(null);
  const [fxStudioVideo, setFxStudioVideo] = useState(null);

  const [imageSettings, setImageSettings] = useState({ format: 'webp', quality: 0.9, maxEdge: 0, keyword: '', namingRule: 'keyword_seq' });
  const [videoSettings, setVideoSettings] = useState({
    format: 'mp4',
    quality: 0.90,
    maxWidth: 0,
    targetMB: '',
    videoMode: 'quality',
    speed: 'fast',
    keyword: '',
    namingRule: 'keyword_seq'
  });

  const settings = compressionType === 'image' ? imageSettings : videoSettings;
  const items = allItems.filter(item => item.isVideo === (compressionType === 'video'));

  const windowDragCounterRef = useRef(0);

  const handleUpdateSettings = (newPartial) => {
    const update = compressionType === 'image' ? setImageSettings : setVideoSettings;
    update(prev => ({ ...prev, ...newPartial }));
  };

  // 全局拖拽拦截与智能分发
  useEffect(() => {
    const handleWindowDragEnter = (e) => {
      e.preventDefault();
      windowDragCounterRef.current += 1;
    };

    const handleWindowDragOver = (e) => {
      e.preventDefault();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'copy';
      }
    };

    const handleWindowDragLeave = (e) => {
      e.preventDefault();
      windowDragCounterRef.current -= 1;
      if (windowDragCounterRef.current <= 0) {
        windowDragCounterRef.current = 0;
      }
    };

    const handleWindowDrop = async (e) => {
      // A child dropzone calls preventDefault before the event reaches window.
      // Remember that state before preventing the browser's default navigation here.
      const handledByChild = e.defaultPrevented;
      e.preventDefault();
      windowDragCounterRef.current = 0;

      // 如果拖拽事件已经由内部子组件处理，则不重复追加文件。
      if (handledByChild) {
        return;
      }

      const files = await getDroppedFiles(e.dataTransfer);
      if (files.length === 0) return;

      // 在批量压缩中心时，用户无论把文件拖到表格上还是空白处，均直接追加到压缩列表中
      if (activeTab === 'compressor') {
        handleAddFiles(files);
      }
    };

    window.addEventListener('dragenter', handleWindowDragEnter);
    window.addEventListener('dragover', handleWindowDragOver);
    window.addEventListener('dragleave', handleWindowDragLeave);
    window.addEventListener('drop', handleWindowDrop);

    return () => {
      window.removeEventListener('dragenter', handleWindowDragEnter);
      window.removeEventListener('dragover', handleWindowDragOver);
      window.removeEventListener('dragleave', handleWindowDragLeave);
      window.removeEventListener('drop', handleWindowDrop);
    };
  }, [activeTab, compressionType]);

  // Add files to queue
  const handleAddFiles = (newFiles) => {
    if (newFiles.length) setCompressionType(isVideoFile(newFiles[0]) ? 'video' : 'image');
    const newItems = newFiles.map((file, index) => {
      const isVideo = isVideoFile(file);
      const isVector = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name);
      const previewUrl = URL.createObjectURL(file);

      return {
        id: `${Date.now()}_${index}_${Math.random().toString(36).substr(2, 5)}`,
        file,
        name: file.name,
        type: file.type,
        originalSize: file.size,
        isVideo,
        isVector,
        previewUrl,
        status: 'pending', // 'pending' | 'processing' | 'done' | 'error'
        progress: 0,
        resultBlob: null,
        resultUrl: null,
        compressedSize: 0,
        savedRatio: 0,
        resultExt: '',
        resultFormat: '',
        resultMimeType: '',
        errorMessage: '',
        aiStatus: 'analyzing', // 'analyzing' | 'done' | 'error'
        customKeyword: ''
      };
    });

    setItems(prev => [...prev, ...newItems]);

    // 静默后台异步识图（不阻塞 UI）
    void (async () => {
      for (const item of newItems) {
        try {
          const source = item.file || item.previewUrl;
          const aiKeyword = await recognizeMediaKeyword(source);
          if (aiKeyword) {
            setItems(prev => prev.map(i => i.id === item.id ? { ...i, customKeyword: aiKeyword, aiStatus: 'done' } : i));
          }
        } catch (err) {
          console.warn('Auto AI Vision failed for item:', item.name, err);
          setItems(prev => prev.map(i => i.id === item.id ? { ...i, aiStatus: 'error' } : i));
        }
      }
    })();
  };

  // 首页拖拽分发处理
  const handleLaunchWithFiles = (files, targetTab) => {
    if (targetTab === 'compressor') {
      handleAddFiles(files);
      setActiveTab('compressor');
    } else if (targetTab === 'watermark') {
      const firstFile = files[0];
      if (firstFile) {
        const isVideo = isVideoFile(firstFile);
        setWatermarkMedia({
          file: firstFile,
          name: firstFile.name,
          previewUrl: URL.createObjectURL(firstFile),
          isVideo,
          size: firstFile.size
        });
      }
      setActiveTab('watermark');
    } else if (targetTab === 'video_cropper') {
      const firstFile = files[0];
      if (firstFile) {
        const isVideo = isVideoFile(firstFile);
        setCropStudioMedia({
          file: firstFile,
          name: firstFile.name,
          previewUrl: URL.createObjectURL(firstFile),
          isVideo,
          size: firstFile.size
        });
      }
      setActiveTab('video_cropper');
    } else if (targetTab === 'video_splicer') {
      const firstFile = files[0];
      if (firstFile) {
        setSpliceStudioVideo({
          file: firstFile,
          name: firstFile.name,
          previewUrl: URL.createObjectURL(firstFile),
          size: firstFile.size
        });
      }
      setActiveTab('video_splicer');
    } else if (targetTab === 'video_fx') {
      const firstFile = files[0];
      if (firstFile) {
        setFxStudioVideo({
          file: firstFile,
          name: firstFile.name,
          previewUrl: URL.createObjectURL(firstFile),
          size: firstFile.size
        });
      }
      setActiveTab('video_fx');
    } else {
      setActiveTab(targetTab);
    }
  };

  // Update single item custom keyword
  const handleUpdateItemKeyword = (id, customKeyword) => {
    setItems(prev => prev.map(i => i.id === id ? { ...i, customKeyword } : i));
  };

  // Remove item
  const handleRemoveItem = (id) => {
    setItems(prev => {
      const target = prev.find(i => i.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      if (target?.resultUrl) URL.revokeObjectURL(target.resultUrl);
      return prev.filter(i => i.id !== id);
    });
  };

  // Clear all
  const handleClearAll = () => {
    items.forEach(i => {
      if (i.previewUrl) URL.revokeObjectURL(i.previewUrl);
      if (i.resultUrl) URL.revokeObjectURL(i.resultUrl);
    });
    setItems(prev => prev.filter(item => item.isVideo !== (compressionType === 'video')));
  };

  // Handle applied crop
  const handleApplyCrop = (itemId, croppedBlob, croppedUrl, cropW, cropH) => {
    const targetItem = items.find(i => i.id === itemId);
    if (!targetItem) return;

    const fileName = targetItem.name || 'cropped-image.jpg';
    const croppedFile = new File([croppedBlob], fileName, { type: croppedBlob.type || 'image/jpeg' });

    if (targetItem.previewUrl && targetItem.previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(targetItem.previewUrl);
    }
    if (targetItem.resultUrl && targetItem.resultUrl.startsWith('blob:')) {
      URL.revokeObjectURL(targetItem.resultUrl);
    }

    const updatedItem = {
      ...targetItem,
      file: croppedFile,
      previewUrl: croppedUrl,
      originalSize: croppedBlob.size,
      status: 'pending',
      progress: 0,
      resultBlob: null,
      resultUrl: null,
      compressedSize: 0,
      savedRatio: 0
    };

    setItems(prev => prev.map(i => i.id === itemId ? updatedItem : i));

    setTimeout(() => {
      compressSingleItem(updatedItem);
    }, 60);
  };

  // Single file compress
  const compressSingleItem = async (itemToProcess, currentSettings = itemToProcess.isVideo ? videoSettings : imageSettings) => {
    if (itemToProcess.resultUrl) {
      try {
        URL.revokeObjectURL(itemToProcess.resultUrl);
      } catch (e) {
        console.warn('Revoke old object URL failed:', e);
      }
    }

    setItems(prev => prev.map(i => i.id === itemToProcess.id ? { 
      ...i, 
      status: 'processing', 
      progress: 10,
      resultBlob: null,
      resultUrl: null,
      errorMessage: ''
    } : i));

    try {
      let res;
      if (currentSettings.format === 'original') {
        const fallbackExt = itemToProcess.isVideo ? '.video' : '.img';
        res = {
          blob: itemToProcess.file,
          url: URL.createObjectURL(itemToProcess.file),
          originalSize: itemToProcess.file.size,
          compressedSize: itemToProcess.file.size,
          savedRatio: 0,
          mimeType: itemToProcess.file.type || 'application/octet-stream',
          ext: getOriginalExtension(itemToProcess.file, fallbackExt)
        };
      } else if (itemToProcess.isVideo) {
        let videoTargetFormat = currentSettings.format;
        // 图片格式对视频无意义。混合批次选择图片格式时，视频使用兼容性优先的 MP4。
        videoTargetFormat = videoTargetFormat === 'webm' ? 'webm' : 'mp4';
        res = await compressVideo(itemToProcess.file, {
          quality: currentSettings.quality,
          format: videoTargetFormat,
          maxWidth: currentSettings.videoMode === 'size' ? 0 : currentSettings.maxWidth,
          targetMB: currentSettings.videoMode === 'size' ? Number(currentSettings.targetMB) || 0 : 0,
          speed: currentSettings.speed
        }, (prog) => {
          setItems(prev => prev.map(i => i.id === itemToProcess.id ? { ...i, progress: prog } : i));
        });
      } else {
        res = await compressImage(itemToProcess.file, {
          quality: currentSettings.quality,
          maxEdge: currentSettings.maxEdge ?? 0,
          format: currentSettings.format
        });
      }

      setItems(prev => prev.map(i => i.id === itemToProcess.id ? {
        ...i,
        status: 'done',
        progress: 100,
        resultBlob: res.blob,
        resultUrl: res.url,
        compressedSize: res.compressedSize,
        savedRatio: res.savedRatio,
        resultExt: res.ext,
        resultFormat: res.ext?.replace(/^\./, '') || '',
        resultMimeType: res.mimeType || res.blob?.type || '',
        errorMessage: ''
      } : i));
    } catch (err) {
      console.error('Failed to compress item', itemToProcess.name, err);
      setItems(prev => prev.map(i => i.id === itemToProcess.id ? {
        ...i,
        status: 'error',
        progress: 0,
        errorMessage: err?.message || '媒体处理失败'
      } : i));
    }
  };

  // Run Batch Compression
  const handleRunBatchCompress = async (forceRecompress = false) => {
    setIsProcessing(true);
    const itemsToCompress = [...items];
    for (const item of itemsToCompress) {
      if (forceRecompress || item.status !== 'done') {
        await compressSingleItem(item, settings);
      }
    }
    setIsProcessing(false);
  };

  // Push to SEO Writer PWA storage
  const handlePushToWriter = (item) => {
    if (!item.resultBlob && !item.blob) return;
    const blobToSave = item.resultBlob || item.blob;

    const reader = new FileReader();
    reader.onloadend = () => {
      const base64Data = reader.result;
      const mediaEntry = {
        id: `media_${Date.now()}`,
        name: item.name,
        type: item.isVideo ? 'video' : 'image',
        dataUrl: base64Data,
        size: item.compressedSize || item.size || blobToSave.size,
        createdAt: new Date().toISOString()
      };

      try {
        const existing = JSON.parse(localStorage.getItem('seo_writer_media_library') || '[]');
        existing.unshift(mediaEntry);
        localStorage.setItem('seo_writer_media_library', JSON.stringify(existing));

        alert(`✅ 成功将【${item.name}】存入写文系统媒体库！您可以直接在 SEO 写作编辑器中引用该图片/视频。`);
      } catch (err) {
        alert('无法保存至浏览器 LocalStorage: ' + err.message);
      }
    };
    reader.readAsDataURL(blobToSave);
  };

  // Seamless jump to studios
  const handleSendToWatermark = (item) => {
    const mediaSource = item.file || item.resultBlob;
    if (!mediaSource) return;
    const previewUrl = item.previewUrl || URL.createObjectURL(mediaSource);
    setWatermarkMedia({
      file: mediaSource,
      name: item.name,
      previewUrl: previewUrl,
      isVideo: item.isVideo,
      size: item.originalSize || mediaSource.size
    });
    setActiveTab('watermark');
  };

  const handleSendToCropper = (item) => {
    const mediaSource = item.file || item.resultBlob;
    if (!mediaSource) return;
    const previewUrl = item.previewUrl || URL.createObjectURL(mediaSource);
    setCropStudioMedia({
      file: mediaSource,
      name: item.name,
      previewUrl: previewUrl,
      isVideo: item.isVideo,
      size: item.originalSize || mediaSource.size
    });
    setActiveTab('video_cropper');
  };

  const handleSendToSplicer = (item) => {
    const videoSource = item.file || item.resultBlob;
    if (!videoSource) return;
    const previewUrl = item.previewUrl || URL.createObjectURL(videoSource);
    setSpliceStudioVideo({
      file: videoSource,
      name: item.name,
      previewUrl: previewUrl,
      size: item.originalSize || videoSource.size
    });
    setActiveTab('video_splicer');
  };

  const handleSendToFxStudio = (item) => {
    const videoSource = item.file || item.resultBlob;
    if (!videoSource) return;
    const previewUrl = item.previewUrl || URL.createObjectURL(videoSource);
    setFxStudioVideo({
      file: videoSource,
      name: item.name,
      previewUrl: previewUrl,
      size: item.originalSize || videoSource.size
    });
    setActiveTab('video_fx');
  };

  const handleSendToCompressor = (res) => {
    if (!res?.blob) return;
    const isVideo = res.isVideo ?? (res.name?.endsWith('.mp4') || res.name?.endsWith('.webm'));
    const defaultMime = isVideo ? 'video/mp4' : 'image/jpeg';
    const file = new File([res.blob], res.name, { type: res.blob.type || defaultMime });
    handleAddFiles([file]);
    setActiveTab('compressor');
  };

  return (
    <div className="container">
      {/* 顶部统一导航栏（包含首页大厅直达与所有工坊标签） */}
      <HeaderNav activeTab={activeTab} onTabChange={setActiveTab} />
      
      {/* Tab 0: 首页门面轮播与搜索大厅层 (HomePortal) */}
      {activeTab === 'home' && (
        <HomePortal 
          onSelectTab={setActiveTab}
          onLaunchWithFiles={handleLaunchWithFiles}
          itemsCount={items.length}
        />
      )}

      {/* Tab 1: 媒体智能压缩中心（包含上传拖拽区、批量参数设置、文件列表与操作面板） */}
      <div style={{ display: activeTab === 'compressor' ? 'block' : 'none' }}>
        {/* 1. Import (File Upload + URL Fetch) */}
        <div role="group" aria-label="压缩媒体类型" style={{ display: 'flex', gap: '12px', marginBottom: '20px' }}>
          {[['image', '图片压缩'], ['video', '视频压缩']].map(([type, label]) => (
            <button key={type} type="button" disabled={isProcessing} aria-pressed={compressionType === type} className={`btn ${compressionType === type ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setCompressionType(type)}>{label}（{allItems.filter(item => item.isVideo === (type === 'video')).length}）</button>
          ))}
        </div>
        <ImportPanel key={compressionType} mediaType={compressionType} onAddFiles={handleAddFiles} />

        {/* 2. Batch Settings */}
        <BatchSettings 
          mediaType={compressionType}
          settings={settings}
          items={items}
          onUpdateSettings={handleUpdateSettings}
          onRunBatchCompress={handleRunBatchCompress}
          isProcessing={isProcessing}
          totalCount={items.length}
        />

        {/* 3. File Queue Table */}
        <MediaTable 
          items={items} 
          settings={settings}
          onRemoveItem={handleRemoveItem}
          onSingleCompress={(item) => compressSingleItem(item, settings)}
          onCompare={(item) => setInspectItem(item)}
          onPushToWriter={handlePushToWriter}
          onExtractCovers={(item) => setCoverItem(item)}
          onUpdateItemKeyword={handleUpdateItemKeyword}
          onCropItem={(item) => setCropItem(item)}
          onSendToCropper={handleSendToCropper}
          onSendToSplicer={handleSendToSplicer}
          onSendToFxStudio={handleSendToFxStudio}
          onSendToWatermark={handleSendToWatermark}
        />

        {/* 4. Export & Summary */}
        <ExportPanel 
          items={items} 
          settings={settings}
          onClearAll={handleClearAll}
        />
      </div>

      {/* Tab 2: 智能去水印工坊 */}
      <div style={{ display: activeTab === 'watermark' ? 'block' : 'none' }}>
        <WatermarkStudio 
          onPushToWriter={handlePushToWriter}
          onSendToCompressor={handleSendToCompressor}
          externalMedia={watermarkMedia}
        />
      </div>

      {/* Tab 3: 多宫格拼图与多分屏工坊 */}
      <div style={{ display: activeTab === 'video_grid' ? 'block' : 'none' }}>
        <VideoGridStudio 
          onPushToWriter={handlePushToWriter}
          onSendToCompressor={handleSendToCompressor}
        />
      </div>

      {/* Tab 4: 空间比例与构图裁剪工坊 */}
      <div style={{ display: activeTab === 'video_cropper' ? 'block' : 'none' }}>
        <VideoCropStudio 
          onPushToWriter={handlePushToWriter}
          onSendToCompressor={handleSendToCompressor}
          externalMedia={cropStudioMedia}
        />
      </div>

      {/* Tab 5: 多视频裁切与序列拼接工坊 */}
      <div style={{ display: activeTab === 'video_splicer' ? 'block' : 'none' }}>
        <VideoSpliceStudio 
          onPushToWriter={handlePushToWriter}
          onSendToCompressor={handleSendToCompressor}
          externalVideo={spliceStudioVideo}
        />
      </div>

      {/* Tab 6: 视频智能特效与画中画工坊 */}
      <div style={{ display: activeTab === 'video_fx' ? 'block' : 'none' }}>
        <VideoFxPipStudio 
          onPushToWriter={handlePushToWriter}
          onSendToCompressor={handleSendToCompressor}
          externalVideo={fxStudioVideo}
        />
      </div>

      {/* 模态弹窗组件 */}
      {inspectItem && (
        <CompareModal 
          item={inspectItem}
          onClose={() => setInspectItem(null)}
        />
      )}

      {coverItem && (
        <VideoCoversModal
          item={coverItem}
          settings={settings}
          onClose={() => setCoverItem(null)}
          onPushToWriter={handlePushToWriter}
        />
      )}

      {cropItem && (
        <ImageCropModal
          item={cropItem}
          onClose={() => setCropItem(null)}
          onApplyCrop={handleApplyCrop}
        />
      )}
    </div>
  );
}
