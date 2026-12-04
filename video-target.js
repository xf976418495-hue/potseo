export function planVideoTarget({ targetBytes, duration, width, height, maxWidth = 0 }) {
  if (!Number.isFinite(targetBytes) || targetBytes < 10000 || !Number.isFinite(duration) || duration <= 0) {
    throw new Error('目标大小至少为 0.01 MB，且视频必须有有效时长');
  }
  const totalBitrate = Math.floor(targetBytes * 8 * 0.88 / duration);
  const audioBitrate = Math.min(96000, Math.max(16000, Math.floor(totalBitrate * 0.15)));
  const videoBitrate = totalBitrate - audioBitrate;
  if (videoBitrate < 24000) throw new Error('目标大小过小，无法保留完整视频和音频，请提高目标 MB');
  const pixelBudget = videoBitrate / (24 * 0.08);
  const scale = Math.min(1, Math.sqrt(pixelBudget / (width * height)), maxWidth > 0 ? maxWidth / width : 1);
  return {
    videoBitrate, audioBitrate,
    width: Math.max(2, Math.floor(width * scale / 2) * 2),
    height: Math.max(2, Math.floor(height * scale / 2) * 2)
  };
}
