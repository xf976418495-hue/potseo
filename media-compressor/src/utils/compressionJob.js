import { videoUploadError } from './videoUploadError.js';

export async function waitForCompressionJob(jobId, { fetchImpl = fetch, pause = ms => new Promise(resolve => setTimeout(resolve, ms)), timeoutMs = 60 * 60 * 1000 } = {}) {
  if (!/^[a-f0-9-]{36}$/.test(jobId || '')) throw new Error('服务器返回了无效的压缩任务编号，请确认前后端已同时更新');
  const path = `/api/media/compression-jobs/${jobId}`;
  const deadline = Date.now() + timeoutMs;
  let failures = 0;
  while (Date.now() < deadline) {
    await pause(2000);
    let response;
    try {
      response = await fetchImpl(path, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
    } catch (error) {
      if (++failures >= 5) throw new Error(`查询压缩进度时网络中断，请检查连接：${error.message}`);
      continue;
    }
    if (response.status >= 500 && ++failures < 5) continue;
    if (!response.ok) throw await videoUploadError(response, '任务查询');
    failures = 0;
    const job = await response.json();
    if (job.status === 'failed') throw new Error(job.error || '服务器视频压缩失败');
    if (job.status === 'done') {
      const result = await fetchImpl(`${path}/result`, { cache: 'no-store' });
      if (!result.ok) throw await videoUploadError(result, '下载');
      return result;
    }
    if (job.status !== 'processing') throw new Error('服务器返回了未知的压缩任务状态');
  }
  throw new Error('等待压缩结果超过一小时，请检查服务器日志');
}
