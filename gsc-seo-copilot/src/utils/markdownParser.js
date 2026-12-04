function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

function isSafeUrl(value, { image = false } = {}) {
  const normalized = String(value || '').trim();
  if (/^(https?:|mailto:|tel:|\/|#)/i.test(normalized)) return true;
  if (image && /^data:image\/(?:png|jpe?g|gif|webp);base64,/i.test(normalized)) return true;
  if (!image && /^data:video\/(?:mp4|webm|ogg);base64,/i.test(normalized)) return true;
  return false;
}

/**
 * A lightweight, dependency-free Markdown to HTML parser
 * suitable for real-time preview and safe rendering.
 */
export function parseMarkdown(md) {
  if (!md) return '';
  
  let html = escapeHtml(md);

  // Render headings
  html = html.replace(/^###### (.*$)/gim, '<h6>$1</h6>');
  html = html.replace(/^##### (.*$)/gim, '<h5>$1</h5>');
  html = html.replace(/^#### (.*$)/gim, '<h4>$1</h4>');
  html = html.replace(/^### (.*$)/gim, '<h3>$1</h3>');
  html = html.replace(/^## (.*$)/gim, '<h2>$1</h2>');
  html = html.replace(/^# (.*$)/gim, '<h1>$1</h1>');

  // Render blockquotes
  html = html.replace(/^>\s+(.*$)/gim, '<blockquote>$1</blockquote>');

  // Render bold
  html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/__(.*?)__/g, '<strong>$1</strong>');

  // Render italic
  html = html.replace(/\*(.*?)\*/g, '<em>$1</em>');
  html = html.replace(/_(.*?)_/g, '<em>$1</em>');

  // Render inline code
  html = html.replace(/`(.*?)`/g, '<code>$1</code>');

  // Render images: ![alt](url) - must be parsed before links
  html = html.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (match, alt, url) => (
    isSafeUrl(url, { image: true })
      ? `<img src="${url}" alt="${alt}" class="preview-image" style="max-width:100%; border-radius: 8px;" />`
      : `<span class="unsafe-media">[已拦截不安全图片地址：${alt || '图片'}]</span>`
  ));

  // Render links: [text](url)
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (match, text, url) => (
    isSafeUrl(url)
      ? `<a href="${url}" target="_blank" rel="noopener noreferrer">${text}</a>`
      : `${text} <span class="unsafe-link">[不安全链接已拦截]</span>`
  ));

  // Render list items (simple approach)
  html = html.replace(/^\s*[*-]\s+(.*$)/gim, '<li>$1</li>');

  // Paragraph processing:
  const paragraphs = html.split(/\n{2,}/);
  const processedParagraphs = paragraphs.map(p => {
    const trimmed = p.trim();
    if (!trimmed) return '';
    
    if (/^<(h[1-6]|li|blockquote|ol|ul|code|video|iframe|img|div)/i.test(trimmed)) {
      return trimmed;
    }
    
    return `<p>${trimmed.replace(/\n/g, '<br />')}</p>`;
  });

  return processedParagraphs.join('\n');
}

/**
 * Converts rich-text HTML from clipboard to Markdown format.
 */
export function convertHtmlToMarkdown(htmlString) {
  if (!htmlString) return '';

  const parser = new DOMParser();
  const doc = parser.parseFromString(htmlString, 'text/html');
  const body = doc.body;

  function nodeToMarkdown(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      return node.textContent;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) {
      return '';
    }

    const tagName = node.tagName.toLowerCase();
    let childrenMarkdown = '';

    node.childNodes.forEach(child => {
      childrenMarkdown += nodeToMarkdown(child);
    });

    switch (tagName) {
      case 'h1':
        return `\n\n# ${childrenMarkdown.trim()}\n\n`;
      case 'h2':
        return `\n\n## ${childrenMarkdown.trim()}\n\n`;
      case 'h3':
        return `\n\n### ${childrenMarkdown.trim()}\n\n`;
      case 'h4':
        return `\n\n#### ${childrenMarkdown.trim()}\n\n`;
      case 'h5':
        return `\n\n##### ${childrenMarkdown.trim()}\n\n`;
      case 'h6':
        return `\n\n###### ${childrenMarkdown.trim()}\n\n`;
      case 'p':
        return `\n\n${childrenMarkdown.trim()}\n\n`;
      case 'br':
        return `\n`;
      case 'strong':
      case 'b':
        return childrenMarkdown.trim() ? `**${childrenMarkdown.trim()}**` : '';
      case 'em':
      case 'i':
        return childrenMarkdown.trim() ? `*${childrenMarkdown.trim()}*` : '';
      case 'code':
        return `\`${childrenMarkdown}\``;
      case 'pre':
        return `\n\`\`\`\n${childrenMarkdown}\n\`\`\`\n`;
      case 'blockquote':
        return `\n\n> ${childrenMarkdown.trim().replace(/\n/g, '\n> ')}\n\n`;
      case 'a':
        const href = node.getAttribute('href') || '';
        return childrenMarkdown.trim() && isSafeUrl(href) ? `[${childrenMarkdown.trim()}](${href})` : childrenMarkdown.trim();
      case 'img':
        const src = node.getAttribute('src') || '';
        const alt = node.getAttribute('alt') || '图片';
        return isSafeUrl(src, { image: true }) ? `\n![${alt}](${src})\n` : `\n[已拦截不安全图片：${alt}]\n`;
      case 'video':
        const vSrc = node.getAttribute('src') || '';
        return isSafeUrl(vSrc) ? `\n[视频](${vSrc})\n` : '\n[已拦截不安全视频地址]\n';
      case 'iframe':
        const iSrc = node.getAttribute('src') || '';
        return isSafeUrl(iSrc) ? `\n[嵌入内容](${iSrc})\n` : '\n[已拦截不安全嵌入内容]\n';
      case 'li':
        return `\n* ${childrenMarkdown.trim()}`;
      case 'ul':
      case 'ol':
        return `\n${childrenMarkdown}\n`;
      case 'div':
      case 'section':
      case 'article':
        return `\n${childrenMarkdown}\n`;
      default:
        return childrenMarkdown;
    }
  }

  let md = nodeToMarkdown(body);
  md = md.replace(/\n{3,}/g, '\n\n');
  return md.trim();
}

/**
 * Strips all Markdown syntax characters to return clean plain text.
 */
export function stripMarkdown(md) {
  if (!md) return '';
  let str = md;
  
  // 1. Headings (e.g. # title, ## title -> title)
  str = str.replace(/^#{1,6}\s+(.*)$/gim, '$1');
  
  // 2. Bold and Italic (**bold**, *italic* -> bold, italic)
  str = str.replace(/\*\*(.*?)\*\*/g, '$1');
  str = str.replace(/__(.*?)__/g, '$1');
  str = str.replace(/\*(.*?)\*/g, '$1');
  str = str.replace(/_(.*?)_/g, '$1');
  
  // 3. Inline code (`code` -> code)
  str = str.replace(/`(.*?)`/g, '$1');
  
  // 4. Blockquotes (> text -> text)
  str = str.replace(/^>\s+(.*)$/gim, '$1');
  
  // 5. Images (![alt](url) -> alt)
  str = str.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '$1');
  
  // 6. Links ([text](url) -> text)
  str = str.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1');
  
  // 7. Bullet lists (* item, - item -> item)
  str = str.replace(/^\s*[*-]\s+(.*)$/gim, '$1');
  
  return str.trim();
}
