export async function videoUploadError(response, action = '压缩') {
  let detail = '';
  try {
    const payload = await response.json();
    if (typeof payload?.error === 'string') detail = payload.error;
  } catch {
    // Proxies often return an HTML error page.
  }
  if (response.status === 413) {
    return new Error(`视频上传被拒绝（HTTP 413）：文件超过当前上传限制。请检查反向代理/CDN 的请求体限制及服务器 MAX_VIDEO_UPLOAD_BYTES 配置。${detail ? `（${detail}）` : ''}`);
  }
  if ([520, 522, 524, 502, 504].includes(response.status)) {
    const ray = response.headers.get('cf-ray');
    return new Error(`视频服务连接异常（HTTP ${response.status}），请检查源站进程及代理日志${ray ? `，请求编号 ${ray}` : ''}。${detail ? `（${detail}）` : ''}`);
  }
  return new Error(detail || `服务器视频${action}失败（HTTP ${response.status}）`);
}
