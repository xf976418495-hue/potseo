// IndexedDB Persistence Layer for GSC Traffic Boost Datasets & Opportunities
const DB_NAME = 'potseo_gsc_boost_db';
const DB_VERSION = 1;
const DATASETS_STORE = 'datasets';

function openBoostDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(DATASETS_STORE)) {
        const store = db.createObjectStore(DATASETS_STORE, { keyPath: 'id', autoIncrement: true });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function listDatasets() {
  const db = await openBoostDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DATASETS_STORE, 'readonly');
    const req = tx.objectStore(DATASETS_STORE).getAll();
    req.onsuccess = () => {
      const list = Array.isArray(req.result) ? req.result : [];
      list.sort((a, b) => (b.id || 0) - (a.id || 0));
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveDataset(dataset) {
  const db = await openBoostDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DATASETS_STORE, 'readwrite');
    const store = tx.objectStore(DATASETS_STORE);
    const record = {
      name: dataset.name || 'GSC 诊断数据集',
      sourceType: dataset.sourceType || 'csv', // 'demo' | 'csv' | 'gsc_sync'
      windowDays: Number(dataset.windowDays) || 90,
      totalAnalyzedPairs: Number(dataset.totalAnalyzedPairs) || 0,
      topSitePages: Array.isArray(dataset.topSitePages) ? dataset.topSitePages : [],
      opportunities: Array.isArray(dataset.opportunities) ? dataset.opportunities : [],
      createdAt: dataset.createdAt || new Date().toISOString().replace('T', ' ').slice(0, 19),
      ...(dataset.id ? { id: Number(dataset.id) } : {})
    };
    const req = record.id ? store.put(record) : store.add(record);
    req.onsuccess = () => resolve({ ...record, id: req.result });
    req.onerror = () => reject(req.error);
  });
}

export async function getDataset(id) {
  const db = await openBoostDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DATASETS_STORE, 'readonly');
    const req = tx.objectStore(DATASETS_STORE).get(Number(id));
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteDataset(id) {
  const db = await openBoostDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DATASETS_STORE, 'readwrite');
    const req = tx.objectStore(DATASETS_STORE).delete(Number(id));
    req.onsuccess = () => resolve(true);
    req.onerror = () => reject(req.error);
  });
}
