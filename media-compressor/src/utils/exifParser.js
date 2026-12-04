/**
 * EXIF Date Parser & Formatter Utility
 * Lightweight, zero-dependency browser-compatible EXIF DateTime extraction
 */

/**
 * Extract EXIF Date from a File or Blob
 * @param {File|Blob} file 
 * @returns {Promise<Date|null>}
 */
export async function extractExifDate(file) {
  if (!file) return null;

  // Fallback: If not JPEG/TIFF, or parsing fails, return file's lastModified
  const fallbackDate = file.lastModified ? new Date(file.lastModified) : new Date();

  try {
    const buffer = await file.slice(0, 128 * 1024).arrayBuffer(); // Read first 128KB which contains EXIF
    const view = new DataView(buffer);

    // Check for JPEG SOI (0xFFD8)
    if (view.getUint16(0, false) !== 0xFFD8) {
      return fallbackDate;
    }

    let offset = 2;
    const length = view.byteLength;

    while (offset < length - 4) {
      const marker = view.getUint16(offset, false);
      offset += 2;

      // APP1 Marker (0xFFE1) contains EXIF
      if (marker === 0xFFE1) {
        const app1Length = view.getUint16(offset, false);
        offset += 2;

        // Check for 'Exif\0\0' header (0x45786966 0x0000)
        if (view.getUint32(offset, false) === 0x45786966 && view.getUint16(offset + 4, false) === 0x0000) {
          const tiffStart = offset + 6;
          const isLittleEndian = view.getUint16(tiffStart, false) === 0x4949; // 'II' = little endian, 'MM' = big endian

          const firstIfdOffset = view.getUint32(tiffStart + 4, isLittleEndian);
          if (firstIfdOffset < 0 || firstIfdOffset > app1Length) return fallbackDate;

          const dateStr = searchDateInIfd(view, tiffStart, tiffStart + firstIfdOffset, isLittleEndian);
          if (dateStr) {
            const parsed = parseExifDateString(dateStr);
            if (parsed && !isNaN(parsed.getTime())) {
              return parsed;
            }
          }
        }
        break;
      } else if ((marker & 0xFF00) === 0xFF00 && marker !== 0xFFD8 && marker !== 0xFFD9) {
        // Skip other markers
        const markerLength = view.getUint16(offset, false);
        offset += markerLength;
      } else {
        break;
      }
    }
  } catch (err) {
    console.warn('EXIF parse warning:', err);
  }

  return fallbackDate;
}

function searchDateInIfd(view, tiffStart, ifdOffset, isLittleEndian) {
  try {
    if (ifdOffset + 2 > view.byteLength) return null;
    const entriesCount = view.getUint16(ifdOffset, isLittleEndian);
    let exifSubIfdOffset = 0;
    let foundDateStr = null;

    for (let i = 0; i < entriesCount; i++) {
      const entryOffset = ifdOffset + 2 + i * 12;
      if (entryOffset + 12 > view.byteLength) break;
      const tag = view.getUint16(entryOffset, isLittleEndian);

      // Tag 0x0132 = DateTime (IFD0)
      // Tag 0x9003 = DateTimeOriginal (Exif IFD)
      // Tag 0x9004 = DateTimeDigitized (Exif IFD)
      // Tag 0x8769 = Exif IFD Pointer
      if (tag === 0x9003 || tag === 0x9004 || tag === 0x0132) {
        const valOffset = view.getUint32(entryOffset + 8, isLittleEndian);
        const strPos = tiffStart + valOffset;
        if (strPos + 19 <= view.byteLength) {
          let s = '';
          for (let c = 0; c < 19; c++) {
            s += String.fromCharCode(view.getUint8(strPos + c));
          }
          if (s && s.length >= 10) {
            foundDateStr = s;
            if (tag === 0x9003) return foundDateStr; // DateTimeOriginal is priority
          }
        }
      } else if (tag === 0x8769) {
        exifSubIfdOffset = view.getUint32(entryOffset + 8, isLittleEndian);
      }
    }

    if (foundDateStr) return foundDateStr;

    // Search inside Exif SubIFD if present
    if (exifSubIfdOffset > 0 && tiffStart + exifSubIfdOffset + 2 <= view.byteLength) {
      const subOffset = tiffStart + exifSubIfdOffset;
      const subEntriesCount = view.getUint16(subOffset, isLittleEndian);

      for (let i = 0; i < subEntriesCount; i++) {
        const entryOffset = subOffset + 2 + i * 12;
        if (entryOffset + 12 > view.byteLength) break;
        const tag = view.getUint16(entryOffset, isLittleEndian);

        if (tag === 0x9003 || tag === 0x9004 || tag === 0x0132) {
          const valOffset = view.getUint32(entryOffset + 8, isLittleEndian);
          const strPos = tiffStart + valOffset;
          if (strPos + 19 <= view.byteLength) {
            let s = '';
            for (let c = 0; c < 19; c++) {
              s += String.fromCharCode(view.getUint8(strPos + c));
            }
            if (s && s.length >= 10) return s;
          }
        }
      }
    }
  } catch (e) {
    // Ignore error and fallback
  }
  return null;
}

function parseExifDateString(str) {
  // Format is usually "YYYY:MM:DD HH:MM:SS"
  if (!str) return null;
  const parts = str.trim().split(/[\s:]+/);
  if (parts.length >= 3) {
    const y = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10) - 1;
    const d = parseInt(parts[2], 10);
    const hh = parts.length > 3 ? parseInt(parts[3], 10) : 12;
    const mm = parts.length > 4 ? parseInt(parts[4], 10) : 0;
    const ss = parts.length > 5 ? parseInt(parts[5], 10) : 0;
    return new Date(y, m, d, hh, mm, ss);
  }
  return null;
}

/**
 * Format a Date object into various user-facing styles
 * @param {Date} date 
 * @param {string} format 'YYYY-MM-DD' | 'YYYY/MM/DD' | 'YYYY.MM.DD' | 'YYYY年MM月DD日' | 'retro_camera' | 'full_datetime' | 'time_only' | 'retro_camera_time' | 'date_and_time'
 * @returns {string}
 */
export function formatDate(date, format = 'YYYY-MM-DD') {
  if (!(date instanceof Date) || isNaN(date.getTime())) {
    date = new Date();
  }

  const y = date.getFullYear();
  const yy = String(y).slice(-2);
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');

  switch (format) {
    case 'YYYY-MM-DD':
      return `${y}-${m}-${d}`;
    case 'YYYY/MM/DD':
      return `${y}/${m}/${d}`;
    case 'YYYY.MM.DD':
      return `${y}.${m}.${d}`;
    case 'YYYY年MM月DD日':
      return `${y}年${m}月${d}日`;
    case 'retro_camera':
      return `'${yy} ${m} ${d}`;
    case 'retro_camera_time':
      return `'${yy} ${m} ${d} ${hh}:${mm}`;
    case 'full_datetime':
      return `${y}-${m}-${d} ${hh}:${mm}:${ss}`;
    case 'time_only':
      return `${hh}:${mm}:${ss}`;
    case 'date_and_time':
      return `${y}-${m}-${d} ${hh}:${mm}`;
    default:
      return `${y}-${m}-${d}`;
  }
}
