/**
 * Remote URL Fetching Utility with Portal CORS Proxy Fallback
 */

export async function fetchFileFromUrl(targetUrl) {
  let trimmedUrl = targetUrl.trim();
  if (!trimmedUrl) {
    throw new Error('URL 不能为空');
  }

  // Ensure protocol
  if (!trimmedUrl.startsWith('http://') && !trimmedUrl.startsWith('https://')) {
    trimmedUrl = 'https://' + trimmedUrl;
  }

  let response;
  try {
    // Try direct fetch first
    response = await fetch(trimmedUrl);
  } catch (err) {
    // Fall back to server CORS proxy
    const proxyUrl = `/api/media/fetch-url?url=${encodeURIComponent(trimmedUrl)}`;
    response = await fetch(proxyUrl);
  }

  if (!response.ok) {
    throw new Error(`网络抓取失败 (状态码: ${response.status})`);
  }

  const blob = await response.blob();

  // Extract filename from URL path
  let fileName = 'remote-media';
  try {
    const parsed = new URL(trimmedUrl);
    const pathname = parsed.pathname;
    const segments = pathname.split('/').filter(Boolean);
    if (segments.length > 0) {
      fileName = decodeURIComponent(segments[segments.length - 1]);
    }
  } catch (e) {
    // ignore
  }

  // Ensure filename has valid extension if missing
  if (!fileName.includes('.')) {
    if (blob.type.startsWith('image/')) {
      const ext = blob.type.split('/')[1] || 'jpg';
      fileName += `.${ext}`;
    } else if (blob.type.startsWith('video/')) {
      const ext = blob.type.split('/')[1] || 'mp4';
      fileName += `.${ext}`;
    }
  }

  // Return a File object
  return new File([blob], fileName, { type: blob.type || 'application/octet-stream' });
}
