import React, { useState, useEffect } from 'react';
import HeaderNav from './components/HeaderNav';
import UploadDropzone from './components/UploadDropzone';
import TaskQueueManager from './components/TaskQueueManager';
import PromptResultCard from './components/PromptResultCard';
import ApiSettingsModal from './components/ApiSettingsModal';
import { extractVideoFrames, processImageFile } from './utils/videoFrameExtractor';
import { extractPromptFromMedia, TARGET_ENGINES } from './utils/promptApi';

export function getAutomaticFrameLimit(duration, availableFrames) {
  let limit;
  if (duration <= 6) limit = 8;
  else if (duration < 15) limit = 12;
  else if (duration <= 30) limit = 14;
  else if (duration <= 60) limit = 16;
  else if (duration <= 180) limit = 18;
  else limit = 20;
  return Math.min(limit, availableFrames);
}

function selectAutomaticFrameIndexes(sampled) {
  const count = sampled.frameDataUrls?.length || 0;
  const limit = getAutomaticFrameLimit(sampled.duration || 0, count);
  if (count <= limit) return Array.from({ length: count }, (_, index) => index);

  // 抽帧阶段先完成全局视觉去重；这里的数量规则仅作为上限，绝不补帧凑数。
  // 超出上限时首尾保留，其余按时间分段选择视觉新颖度/变化度最高的画面。
  const selected = new Set([0, count - 1]);
  const noveltyScores = sampled.frameNoveltyScores || [];
  const changeScores = sampled.frameScores || [];
  const interiorCount = count - 2;
  const slots = Math.max(0, limit - 2);

  for (let slot = 0; slot < slots; slot++) {
    const start = 1 + Math.floor(slot * interiorCount / slots);
    const end = 1 + Math.floor((slot + 1) * interiorCount / slots);
    let bestIndex = start;
    let bestScore = -1;

    for (let index = start; index < end; index++) {
      const novelty = Number(noveltyScores[index]) || 0;
      const change = Number(changeScores[index]) || 0;
      const score = novelty * 0.7 + change * 0.3;
      if (score > bestScore) {
        bestScore = score;
        bestIndex = index;
      }
    }
    selected.add(bestIndex);
  }

  return [...selected].sort((a, b) => a - b).slice(0, limit);
}

export default function App() {
  const [items, setItems] = useState([]);
  const [activeFilter, setActiveFilter] = useState('all');
  const [targetModel, setTargetModel] = useState('gpt_image'); // Default image model
  const [customEngineName, setCustomEngineName] = useState('');
  const [isApiModalOpen, setIsApiModalOpen] = useState(false);

  // File Upload Handler (With Smart AI Engine Auto-Switching)
  const handleFilesSelected = (files) => {
    const hasVideo = files.some(f => f.type.startsWith('video/'));
    const hasImage = files.some(f => f.type.startsWith('image/'));

    // Auto-switch target engine based on uploaded file type if current mode doesn't match and not custom
    const currentEngineType = TARGET_ENGINES[targetModel]?.type || 'image';
    if (targetModel !== 'custom') {
      if (hasVideo && currentEngineType !== 'video') {
        setTargetModel('wan_3_0'); // Auto switch to video model (Wan 3.0)
      } else if (!hasVideo && hasImage && currentEngineType !== 'image') {
        setTargetModel('gpt_image'); // Auto switch to image model (GPT Image)
      }
    }

    const newItems = files.map(file => {
      const isVideo = file.type.startsWith('video/');
      return {
        id: `task_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
        file,
        filename: file.name,
        type: isVideo ? 'video' : 'image',
        status: 'pending',
        previewUrl: null,
        dataUrl: null,
        result: null,
        errorMessage: null
      };
    });

    setItems(prev => [...newItems, ...prev]);
  };

  // Queue Processing Effect (Concurrency = 3)
  useEffect(() => {
    const pendingItems = items.filter(i => i.status === 'pending');
    const processingItems = items.filter(i => i.status === 'processing');

    if (pendingItems.length === 0 || processingItems.length >= 3) {
      return;
    }

    const itemToProcess = pendingItems[0];
    processItem(itemToProcess);
  }, [items, targetModel, customEngineName]);

  const processItem = async (item) => {
    setItems(prev => prev.map(i => i.id === item.id ? { ...i, status: 'processing', phase: 'extracting' } : i));

    try {
      let previewUrl = null;
      let dataUrlForAi = null;
      let frameDataUrls = null;
      let frameTimestamps = null;
      let framesCount = null;

      if (item.type === 'video') {
        const sampled = await extractVideoFrames(item.file);
        previewUrl = sampled.previewThumbnail;
        dataUrlForAi = sampled.compositeGridDataUrl;
        frameDataUrls = sampled.frameDataUrls;
        frameTimestamps = sampled.frameTimestamps;
        framesCount = sampled.framesCount;

        const selectedFrameIndexes = selectAutomaticFrameIndexes(sampled);
        const selectedFrames = selectedFrameIndexes.map(index => sampled.frameDataUrls[index]);
        const selectedFrameTimestamps = selectedFrameIndexes.map(index => sampled.frameTimestamps[index]);
        const automaticFrameLimit = getAutomaticFrameLimit(sampled.duration || 0, sampled.frameDataUrls.length);

        setItems(prev => prev.map(i => i.id === item.id ? {
          ...i,
          status: 'processing',
          phase: 'analyzing',
          previewUrl,
          dataUrl: dataUrlForAi,
          frameDataUrls,
          frameTimestamps,
          frameScores: sampled.frameScores,
          frameNoveltyScores: sampled.frameNoveltyScores,
          videoDuration: sampled.duration,
          framesCount,
          scannedFramesCount: sampled.scannedFramesCount,
          duplicateFramesRemoved: sampled.duplicateFramesRemoved,
          overviewFrameCount: sampled.overviewFrameCount,
          selectedFrameIndexes,
          automaticFrameIndexes: selectedFrameIndexes,
          automaticFrameLimit,
          selectedFramesCount: selectedFrames.length
        } : i));

        const promptResult = await extractPromptFromMedia(
          {
            id: item.id,
            type: 'video',
            filename: item.filename,
            dataUrl: dataUrlForAi,
            frameDataUrls: selectedFrames,
            frameTimestamps: selectedFrameTimestamps,
            frameIndexes: selectedFrameIndexes,
            videoDuration: sampled.duration,
            overviewFrameCount: sampled.overviewFrameCount
          },
          { targetModelPreference: targetModel, customEngineName }
        );

        setItems(prev => prev.map(i => i.id === item.id ? {
          ...i,
          status: 'success',
          phase: null,
          result: promptResult
        } : i));
        return;
      } else {
        const sampled = await processImageFile(item.file);
        previewUrl = sampled.dataUrl;
        dataUrlForAi = sampled.dataUrl;
      }

      setItems(prev => prev.map(i => i.id === item.id ? {
        ...i,
        previewUrl,
        dataUrl: dataUrlForAi,
        frameDataUrls,
        frameTimestamps,
        framesCount
      } : i));

      const promptResult = await extractPromptFromMedia(
        { id: item.id, type: item.type, filename: item.filename, dataUrl: dataUrlForAi, frameDataUrls },
        { targetModelPreference: targetModel, customEngineName }
      );

      setItems(prev => prev.map(i => i.id === item.id ? {
        ...i,
        status: 'success',
        result: promptResult
      } : i));
    } catch (err) {
      console.error(`[Task Process Error] Failed processing ${item.filename}:`, err);
      setItems(prev => prev.map(i => i.id === item.id ? {
        ...i,
        status: 'error',
        errorMessage: err.message || '反推解构失败，请重试'
      } : i));
    }
  };

  const handleDeleteItem = (id) => {
    setItems(prev => prev.filter(i => i.id !== id));
  };

  const handleRetryItem = (id) => {
    setItems(prev => prev.map(i => i.id === id ? { ...i, status: 'pending', errorMessage: null } : i));
  };

  const handleReanalyzeFrames = async (id, selectedFrameIndexes) => {
    const item = items.find(current => current.id === id);
    if (!item?.frameDataUrls?.length || selectedFrameIndexes.length === 0) return;

    const selectionLimit = getAutomaticFrameLimit(item.videoDuration || 0, item.frameDataUrls.length);
    const limitedFrameIndexes = selectedFrameIndexes.slice(0, selectionLimit);
    const selectedFrames = limitedFrameIndexes.map(index => item.frameDataUrls[index]).filter(Boolean);
    const selectedFrameTimestamps = limitedFrameIndexes.map(index => item.frameTimestamps[index]);
    setItems(prev => prev.map(current => current.id === id ? {
      ...current,
      status: 'processing',
      phase: 'analyzing',
      errorMessage: null,
      selectedFrameIndexes: limitedFrameIndexes,
      selectedFramesCount: selectedFrames.length
    } : current));

    try {
      const promptResult = await extractPromptFromMedia(
        {
          id: item.id,
          type: 'video',
          filename: item.filename,
          frameDataUrls: selectedFrames,
          frameTimestamps: selectedFrameTimestamps,
          frameIndexes: limitedFrameIndexes,
          videoDuration: item.videoDuration,
          overviewFrameCount: item.overviewFrameCount,
          dataUrl: item.dataUrl
        },
        { targetModelPreference: targetModel, customEngineName }
      );
      setItems(prev => prev.map(current => current.id === id ? {
        ...current,
        status: 'success',
        phase: null,
        result: promptResult
      } : current));
    } catch (err) {
      setItems(prev => prev.map(current => current.id === id ? {
        ...current,
        status: 'error',
        errorMessage: err.message || '按所选关键帧重新分析失败'
      } : current));
    }
  };

  const handleClearAll = () => {
    setItems([]);
  };

  const handleRetryFailed = () => {
    setItems(prev => prev.map(i => i.status === 'error' ? { ...i, status: 'pending', errorMessage: null } : i));
  };

  const handleExportAllTxt = () => {
    const successItems = items.filter(i => i.status === 'success' && i.result);
    if (successItems.length === 0) return;

    let content = `====================================================\n`;
    content += `🎨 AI 图像/视频完整生成提示词报告 (共 ${successItems.length} 项)\n`;
    content += `生成时间: ${new Date().toLocaleString()}\n`;
    content += `====================================================\n\n`;

    successItems.forEach((item, index) => {
      const r = item.result;
      content += `----------------------------------------------------\n`;
      content += `[${index + 1}] 文件名称: ${item.filename} (${item.type.toUpperCase()})\n`;
      content += `目标适配引擎: ${r.targetEngineName || r.modelUsed}\n`;
      content += `反推算力来源: ${r.modelUsed}\n\n`;
      content += `📜 完整生成提示词:\n- EN: ${r.fullDeconstructionEn || r.positivePromptEn}\n- ZH: ${r.fullDeconstructionZh || r.positivePromptZh}\n\n`;
      content += `✅ 关键内容核对（中文）:\n${(r.keyElementsZh || []).map(s => `- ${s}`).join('\n')}\n\n`;
      content += `✅ Key Content Checklist (English):\n${(r.keyElementsEn || []).map(s => `- ${s}`).join('\n')}\n\n`;
      content += `💡 提示词扩展与优化建议 (中文):\n${(r.enhancementSuggestionsZh || []).map(s => `- ${s}`).join('\n')}\n\n`;
      content += `💡 Enhancement Suggestions (English):\n${(r.enhancementSuggestionsEn || []).map(s => `- ${s}`).join('\n')}\n\n`;
      content += `🚫 推荐负面提示词:\n${r.negativePrompt}\n\n`;
    });

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Prompt_Extractor_Complete_${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportAllJson = () => {
    const successItems = items.filter(i => i.status === 'success' && i.result);
    if (successItems.length === 0) return;

    const data = successItems.map(item => ({
      filename: item.filename,
      type: item.type,
      targetEngineName: item.result.targetEngineName,
      modelUsed: item.result.modelUsed,
      fullPromptEn: item.result.fullDeconstructionEn || item.result.positivePromptEn,
      fullPromptZh: item.result.fullDeconstructionZh || item.result.positivePromptZh,
      keyElementsEn: item.result.keyElementsEn || [],
      keyElementsZh: item.result.keyElementsZh || [],
      enhancementSuggestionsZh: item.result.enhancementSuggestionsZh,
      enhancementSuggestionsEn: item.result.enhancementSuggestionsEn,
      negativePrompt: item.result.negativePrompt
    }));

    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Prompt_Extractor_Complete_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredItems = items.filter(item => {
    if (activeFilter === 'image') return item.type === 'image';
    if (activeFilter === 'video') return item.type === 'video';
    if (activeFilter === 'success') return item.status === 'success';
    return true;
  });

  const successCount = items.filter(i => i.status === 'success').length;

  return (
    <div className="app-container">
      {/* Top Navbar */}
      <HeaderNav 
        totalExtracted={successCount} 
        onOpenApiSettings={() => setIsApiModalOpen(true)} 
      />

      {/* Upload Dropzone */}
      <UploadDropzone 
        onFilesSelected={handleFilesSelected} 
        isProcessing={items.some(i => i.status === 'processing')}
      />

      {/* Queue Toolbar */}
      <TaskQueueManager
        items={items}
        activeFilter={activeFilter}
        setActiveFilter={setActiveFilter}
        targetModel={targetModel}
        setTargetModel={setTargetModel}
        customEngineName={customEngineName}
        setCustomEngineName={setCustomEngineName}
        onClearAll={handleClearAll}
        onExportAllJson={handleExportAllJson}
        onExportAllTxt={handleExportAllTxt}
        onRetryFailed={handleRetryFailed}
      />

      {/* Results List */}
      {filteredItems.length > 0 ? (
        <div className="results-grid">
          {filteredItems.map(item => (
            <PromptResultCard
              key={item.id}
              item={item}
              onDelete={handleDeleteItem}
              onRetry={handleRetryItem}
              onReanalyzeFrames={handleReanalyzeFrames}
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="glass-panel empty-placeholder">
          <div className="empty-icon">🎨</div>
          <h3 style={{ fontSize: '16px', fontWeight: 700, marginBottom: '6px', color: 'var(--color-text-main)' }}>
            暂无处理任务
          </h3>
          <p style={{ fontSize: '13px', color: 'var(--color-text-sub)' }}>
            拖拽包含画面细节的图片或视频文件到上方区域，系统将自动识别图片/视频并切换至对应引擎秒级提取。
          </p>
        </div>
      ) : null}

      {/* Global API Settings Modal */}
      <ApiSettingsModal
        isOpen={isApiModalOpen}
        onClose={() => setIsApiModalOpen(false)}
      />
    </div>
  );
}
