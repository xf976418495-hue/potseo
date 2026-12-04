// IndexedDB Persistence Layer for Site & GEO Health Check Module
const DB_NAME = 'potseo_health_check_db';
const DB_VERSION = 1;
const SCANS_STORE = 'scans';
const ARTICLES_STORE = 'articles';

function openHealthDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(SCANS_STORE)) {
        const scanStore = db.createObjectStore(SCANS_STORE, { keyPath: 'id', autoIncrement: true });
        scanStore.createIndex('created_at', 'created_at', { unique: false });
      }
      if (!db.objectStoreNames.contains(ARTICLES_STORE)) {
        const artStore = db.createObjectStore(ARTICLES_STORE, { keyPath: 'id', autoIncrement: true });
        artStore.createIndex('scan_id', 'scan_id', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function listScans() {
  const db = await openHealthDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SCANS_STORE, 'readonly');
    const req = tx.objectStore(SCANS_STORE).getAll();
    req.onsuccess = () => {
      const items = Array.isArray(req.result) ? req.result : [];
      items.sort((a, b) => (b.id || 0) - (a.id || 0));
      resolve(items);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function createScanRecord(scanData) {
  const db = await openHealthDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SCANS_STORE, 'readwrite');
    const record = {
      title: scanData.title || '未命名健检报告',
      target: scanData.target || '',
      mode: scanData.mode || 'sitemap',
      use_ai: Boolean(scanData.use_ai),
      provider: scanData.provider || '',
      model: scanData.model || '',
      status: scanData.status || 'running',
      total_urls: Number(scanData.total_urls) || 0,
      completed_urls: Number(scanData.completed_urls) || 0,
      site_signals: scanData.site_signals || {},
      created_at: scanData.created_at || new Date().toISOString().replace('T', ' ').slice(0, 19),
      finished_at: scanData.finished_at || ''
    };
    const req = tx.objectStore(SCANS_STORE).add(record);
    req.onsuccess = () => resolve({ ...record, id: req.result });
    req.onerror = () => reject(req.error);
  });
}

export async function updateScanRecord(scanId, patch) {
  const db = await openHealthDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SCANS_STORE, 'readwrite');
    const store = tx.objectStore(SCANS_STORE);
    const getReq = store.get(Number(scanId));
    getReq.onsuccess = () => {
      const existing = getReq.result;
      if (!existing) {
        resolve(null);
        return;
      }
      const updated = { ...existing, ...patch, id: Number(scanId) };
      const putReq = store.put(updated);
      putReq.onsuccess = () => resolve(updated);
      putReq.onerror = () => reject(putReq.error);
    };
    getReq.onerror = () => reject(getReq.error);
  });
}

export async function getScanWithArticles(scanId) {
  const db = await openHealthDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([SCANS_STORE, ARTICLES_STORE], 'readonly');
    const scanReq = tx.objectStore(SCANS_STORE).get(Number(scanId));
    const artIdx = tx.objectStore(ARTICLES_STORE).index('scan_id');
    const artsReq = artIdx.getAll(IDBKeyRange.only(Number(scanId)));

    let scan = null;
    let articles = [];
    scanReq.onsuccess = () => { scan = scanReq.result || null; };
    artsReq.onsuccess = () => { articles = Array.isArray(artsReq.result) ? artsReq.result : []; };
    tx.oncomplete = () => {
      if (!scan) {
        resolve(null);
        return;
      }
      articles.sort((a, b) => (a.id || 0) - (b.id || 0));
      resolve({ scan, articles });
    };
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveArticleRecord(articleData) {
  const db = await openHealthDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(ARTICLES_STORE, 'readwrite');
    const store = tx.objectStore(ARTICLES_STORE);
    const req = articleData.id ? store.put(articleData) : store.add(articleData);
    req.onsuccess = () => resolve({ ...articleData, id: req.result });
    req.onerror = () => reject(req.error);
  });
}

export async function getArticleRecord(articleId) {
  const db = await openHealthDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(ARTICLES_STORE, 'readonly');
    const req = tx.objectStore(ARTICLES_STORE).get(Number(articleId));
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteScanRecord(scanId) {
  const db = await openHealthDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([SCANS_STORE, ARTICLES_STORE], 'readwrite');
    tx.objectStore(SCANS_STORE).delete(Number(scanId));
    const artStore = tx.objectStore(ARTICLES_STORE);
    const cursorReq = artStore.index('scan_id').openCursor(IDBKeyRange.only(Number(scanId)));
    cursorReq.onsuccess = (e) => {
      const cursor = e.target.result;
      if (cursor) {
        cursor.delete();
        cursor.continue();
      }
    };
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}
