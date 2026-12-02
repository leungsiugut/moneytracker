const SUPPORTED_CURRENCIES = [
  { code: 'CAD', name: 'CAD' },
  { code: 'USD', name: 'USD' },
  { code: 'HKD', name: 'HKD' },
  { code: 'EUR', name: 'EUR' },
  { code: 'JPY', name: 'JPY' },
  { code: 'GBP', name: 'GBP' },
  { code: 'AED', name: 'AED' },
  { code: 'AUD', name: 'AUD' },
  { code: 'CNY', name: 'CNY' },
  { code: 'TWD', name: 'TWD' },
  { code: 'CHF', name: 'CHF' },
  { code: 'SGD', name: 'SGD' }
];

const THEME_PALETTES = [
  { key: 'pink', bg: '#FAD2E1', name: '櫻花蜜桃粉' },
  { key: 'mint', bg: '#D8F3DC', name: '薄荷開心果' },
  { key: 'blue', bg: '#D0E1FD', name: '薰衣草霧藍' },
  { key: 'cream', bg: '#FFF1C5', name: '雲呢拿暖杏' },
  { key: 'purple', bg: '#E2D4F0', name: '香芋淺紫' },
  { key: 'grey', bg: '#E5E7EB', name: '莫蘭迪霧灰' }
];

let fxRatesCache = JSON.parse(localStorage.getItem('wiz_fx_cache')) || {
  'CAD': {
    'CAD': 1, 'USD': 0.74, 'HKD': 5.80, 'EUR': 0.68,
    'JPY': 110.5, 'GBP': 0.58, 'AED': 2.72, 'AUD': 1.12,
    'CNY': 5.25, 'TWD': 23.5, 'CHF': 0.64, 'SGD': 0.99
  }
};

const DEFAULT_SCRIPT_URL = "";
let SCRIPT_URL = localStorage.getItem('wiz_gas_url') || DEFAULT_SCRIPT_URL;

let baseCurrency = localStorage.getItem('wiz_base_currency') || 'CAD';

const DEFAULT_CATEGORIES = [
  { id: 'cat-exp-auto', flowType: 'expense', name: 'Automobile', icon: '🚗', parentId: null },
  { id: 'cat-exp-auto-loan', flowType: 'expense', name: 'Car Loan', icon: '🚙', parentId: 'cat-exp-auto' },
  { id: 'cat-exp-auto-gas', flowType: 'expense', name: 'Gas/Fuel', icon: '⛽', parentId: 'cat-exp-auto' },
  { id: 'cat-exp-auto-ins', flowType: 'expense', name: 'Car Insurance', icon: '🛡️', parentId: 'cat-exp-auto' },
  { id: 'cat-exp-bills', flowType: 'expense', name: 'Bills', icon: '📅', parentId: null },
  { id: 'cat-exp-bills-util', flowType: 'expense', name: 'Utilities', icon: '⚡', parentId: 'cat-exp-bills' },
  { id: 'cat-exp-food', flowType: 'expense', name: 'Food & Dining', icon: '☕', parentId: null },
  { id: 'cat-exp-food-dine', flowType: 'expense', name: 'Restaurants', icon: '🍽️', parentId: 'cat-exp-food' },
  { id: 'cat-exp-food-groc', flowType: 'expense', name: 'Groceries', icon: '🛒', parentId: 'cat-exp-food' },
  { id: 'cat-inc-sal', flowType: 'income', name: 'Salary & Wages', icon: '💼', parentId: null },
  { id: 'cat-inc-int', flowType: 'income', name: 'Interest', icon: '📈', parentId: null },
  { id: 'cat-inc-div', flowType: 'income', name: 'Dividend', icon: '📊', parentId: null },
  { id: 'cat-inc-other', flowType: 'income', name: 'Other Income', icon: '💰', parentId: null }
];

const DEFAULT_GROUPS = [
  { id: 'grp-1', name: 'Credit Cards', theme: 'pink', currency: 'CAD', icon: '💳' },
  { id: 'grp-2', name: 'Bank & Cash', theme: 'mint', currency: 'CAD', icon: '🏦' },
  { id: 'grp-3', name: 'Brokerage', theme: 'blue', currency: 'CAD', icon: '📈' }
];

const DEFAULT_ACCOUNTS = [
  { id: 'acc-1', name: 'Amex Cobalt', currency: 'CAD', groupId: 'grp-1', type: 'credit', initialBalance: 0 },
  { id: 'acc-2', name: 'Checking Account', currency: 'CAD', groupId: 'grp-2', type: 'checking', initialBalance: 5000 },
  { id: 'acc-3', name: 'Wealthsimple Trade', currency: 'CAD', groupId: 'grp-3', type: 'investment', initialBalance: 2000 }
];

let categories = JSON.parse(localStorage.getItem('wiz_cats_cloud')) || DEFAULT_CATEGORIES;
let groups = JSON.parse(localStorage.getItem('wiz_grps_cloud')) || DEFAULT_GROUPS;
let accounts = JSON.parse(localStorage.getItem('wiz_accs_cloud')) || DEFAULT_ACCOUNTS;
// === A 方案（2026-11-13）：交易歷史唔再成份存 localStorage ===
// 歷史以 Sheet 為準，開 app 拉落嚟放記憶體用；本地只留結餘快照 + 未同步改動（pending ops）。
// 舊版留低嘅 wiz_txs_cloud 只會喺今次載入讀多最後一次（遷移），之後由 finalizeTxCacheMigration 清走。
let transactions = [];
let txDataComplete = false;   // 記憶體入面係唔係完整歷史（嚟自舊 cache 或已完成 pull）— 未完整唔准 push
let txLoadedFromCache = false; // 今次係靠舊 wiz_txs_cloud 載入（遷移中）
let balanceSnapshot = null;    // { at, balances: {accId:{cash,total}}, foldedIds: [] } 未載入完成時用嚟顯示結餘
try { balanceSnapshot = JSON.parse(localStorage.getItem('wiz_balance_snapshot')) || null; } catch (e) { balanceSnapshot = null; }
try {
  const cachedTxs = localStorage.getItem('wiz_txs_cloud');
  if (cachedTxs) {
    transactions = JSON.parse(cachedTxs) || [];
    txDataComplete = true;
    txLoadedFromCache = true;
  }
} catch (e) { transactions = []; txDataComplete = false; txLoadedFromCache = false; }
// 未同步改動入面嘅交易先入返記憶體：離線重開都睇到嗰幾筆、結餘計得返（pull 完成後會正式合併）
try {
  const pendingRaw = JSON.parse(localStorage.getItem('wiz_pending_uploads')) || [];
  if (Array.isArray(pendingRaw)) {
    pendingRaw.forEach(o => {
      if (o && o.op === 'upsert' && o.tx && o.tx.id && !transactions.some(t => t.id === o.tx.id)) {
        transactions.push(o.tx);
      }
    });
  }
} catch (e) {}
let stockPriceCache = JSON.parse(localStorage.getItem('wiz_stock_cache_cloud')) || { 'HXT.TO': 98.50, 'AAPL': 225.00 };

let collapsedGroups = JSON.parse(localStorage.getItem('wiz_collapsed_groups')) || {};
let collapsedCatParents = JSON.parse(localStorage.getItem('wiz_collapsed_cats')) || {};

let currentAccountId = accounts.length > 0 ? accounts[0].id : null;
let currentTxType = 'expense';
let currentInvestSubTab = 'holdings';
let currentCatSettingsTab = 'expense';
let currentMainTab = 'accounts';
let previousActiveTab = 'accounts';
let searchKeyword = '';
let chartInstance = null;

// =======================
// 最近使用分類管理 (Recent Categories)
// =======================
function getRecentCategoryIds() {
  try {
    return JSON.parse(localStorage.getItem('wiz_recent_cat_ids')) || [];
  } catch (e) {
    return [];
  }
}

function recordRecentCategory(catId) {
  if (!catId) return;
  let recents = getRecentCategoryIds();
  recents = recents.filter(id => id !== catId);
  recents.unshift(catId);
  recents = recents.slice(0, 5);
  localStorage.setItem('wiz_recent_cat_ids', JSON.stringify(recents));
}

// =======================
// 編輯模式狀態管理 (Edit Mode)
// =======================
window.isEditMode = false;
window.toggleEditMode = function() {
  window.isEditMode = !window.isEditMode;
  const btn = document.getElementById('btn-toggle-edit-mode');
  const txt = document.getElementById('txt-edit-mode');
  
  if (btn && txt) {
    if (window.isEditMode) {
      btn.classList.add('active-edit-mode');
      btn.querySelector('.btn-icon').innerHTML = uiIcon('check', 15);
      txt.innerText = '完成';
    } else {
      btn.classList.remove('active-edit-mode');
      btn.querySelector('.btn-icon').innerHTML = uiIcon('pencil', 15);
      txt.innerText = '編輯';
    }
  }
  renderAccountsView();
};

// =======================
// 待同步佇列 (Pending Outbox)
// =======================
// A 方案：pending 佇列升級做「未同步改動記錄」（ops）— upsert 存成條交易、delete 存 id、touch 只係 dirty 標記。
// 舊格式（純 id 字串）讀嗰陣自動當 touch，唔會唔見。改動喺 saveData嗰陣即刻記低，
// 就算 push 失敗 + 重開 app，pull 之後 applyPendingOpsToTransactions 會合併返再補推。
function getPendingUploads() {
  try {
    const raw = JSON.parse(localStorage.getItem('wiz_pending_uploads')) || [];
    if (!Array.isArray(raw)) return [];
    return raw
      .map(o => (typeof o === 'string' ? { op: 'touch', id: o } : o))
      .filter(o => o && typeof o === 'object');
  } catch (e) { return []; }
}

function savePendingOps(ops) {
  try {
    if (ops.length > 0) localStorage.setItem('wiz_pending_uploads', JSON.stringify(ops));
    else localStorage.removeItem('wiz_pending_uploads');
  } catch (e) { console.error('待同步佇列寫入失敗：', e); }
}

function recordPendingOpFor(txId) {
  const ops = getPendingUploads();
  const tx = txId ? transactions.find(t => t.id === txId) : null;
  if (tx) {
    const filtered = ops.filter(o => o.id !== txId);
    filtered.push({ op: 'upsert', id: txId, tx: JSON.parse(JSON.stringify(tx)) });
    savePendingOps(filtered);
  } else if (txId) {
    // 交易唔喺記憶體：可能係刪除（deleteCurrentTx 會另外記 delete op）或其他模組嘅改動 — 留個 touch 標記確保會補推
    if (!ops.some(o => o.id === txId)) {
      ops.push({ op: 'touch', id: txId });
      savePendingOps(ops);
    }
  } else if (!ops.some(o => o.op === 'touch' && !o.id)) {
    ops.push({ op: 'touch', id: '' });
    savePendingOps(ops);
  }
}

// 刪除交易專用：即刻記低 delete op，唔好等 saveData（嗰陣交易已經唔喺記憶體，認唔返係刪除）
window.notePendingTxDelete = function(txId) {
  if (!txId) return;
  const ops = getPendingUploads().filter(o => o.id !== txId);
  ops.push({ op: 'delete', id: txId });
  savePendingOps(ops);
};

function addPendingUpload(txId) {
  recordPendingOpFor(txId);
  updateSyncStatusUI();
}

// pull 成功後，將未同步改動套返入啱啱拉落嚟嘅完整歷史（upsert 蓋／加、delete 移除；touch 唔掂資料但代表有嘢要補推）
function applyPendingOpsToTransactions() {
  const ops = getPendingUploads();
  if (ops.length === 0) return false;
  ops.forEach(o => {
    if (!o) return;
    if (o.op === 'upsert' && o.tx && o.tx.id) {
      const idx = transactions.findIndex(t => t.id === o.tx.id);
      if (idx >= 0) transactions[idx] = o.tx;
      else transactions.push(o.tx);
    } else if (o.op === 'delete' && o.id) {
      transactions = transactions.filter(t => t.id !== o.id);
    }
  });
  return true;
}

// 舊 wiz_txs_cloud 遷移完成（資料已推上 Sheet 或已合併入 pull 結果）→ 清走嗰支大 key，本地即刻瘦身
function finalizeTxCacheMigration() {
  if (!txLoadedFromCache) return;
  try { localStorage.removeItem('wiz_txs_cloud'); } catch (e) {}
  txLoadedFromCache = false;
}

function clearPendingUploads() {
  localStorage.removeItem('wiz_pending_uploads');
  updateSyncStatusUI();
}

// 支援頂部 Header 與帳戶明細指示圓點連動更新
function updateSyncStatusUI(customState = null, msg = null) {
  const btn = document.getElementById('btn-manual-sync');
  const icon = document.getElementById('sync-icon');
  const text = document.getElementById('sync-text');
  const dot = document.getElementById('detail-sync-dot');

  const pending = getPendingUploads();

  let currentStatus = 'synced';
  let defaultTitle = '已同步';

  if (customState === 'syncing') {
    currentStatus = 'syncing';
    defaultTitle = msg || '正在同步...';
  } else if (customState === 'error') {
    currentStatus = 'error';
    defaultTitle = msg || '同步失敗';
  } else if (pending.length > 0) {
    currentStatus = 'pending-sync';
    defaultTitle = `未同步 (${pending.length} 筆待上傳)`;
  }

  // 1. 更新主頁頂部 Header 按鈕
  if (btn && icon && text) {
    if (currentStatus === 'syncing') {
      btn.className = 'sync-status syncing';
      icon.innerHTML = uiIcon('refresh', 14);
      text.innerText = defaultTitle;
    } else if (currentStatus === 'error') {
      btn.className = 'sync-status error';
      icon.innerHTML = uiIcon('alert', 14);
      text.innerText = defaultTitle;
    } else if (currentStatus === 'pending-sync') {
      btn.className = 'sync-status pending-sync';
      icon.innerHTML = uiIcon('cloud', 15);
      text.innerText = defaultTitle;
    } else {
      btn.className = 'sync-status synced';
      icon.innerHTML = uiIcon('cloud', 15);
      text.innerText = '已同步';
    }
  }

  // 2. 更新帳戶明細頂部微型圓點指示燈
  if (dot) {
    dot.className = `sync-dot-indicator ${currentStatus}`;
    dot.title = defaultTitle;
  }
}

// 電腦版選單控制
window.toggleDesktopMenu = function(forceState = null) {
  const menu = document.getElementById('desktop-nav-dropdown');
  if (!menu) return;
  if (forceState !== null) {
    menu.style.display = forceState ? 'flex' : 'none';
  } else {
    menu.style.display = (menu.style.display === 'none' || !menu.style.display) ? 'flex' : 'none';
  }
};

document.addEventListener('click', (e) => {
  const container = document.querySelector('.desktop-menu-container');
  if (container && !container.contains(e.target)) {
    window.toggleDesktopMenu(false);
  }
});

function getGroupDefaultIcon(grp) {
  // v2: 主頁不再顯示儲存落嚟嘅 emoji icon，改依分組名推導線條 icon（資料冇改，只改呈現）
  return uiIcon(getGroupIconKind(grp));
}

function getBalanceColorClass(amt) {
  const num = parseFloat(amt);
  if (isNaN(num) || Math.abs(num) < 0.005) return 'bal-zero';
  return num > 0 ? 'bal-positive' : 'bal-negative';
}

// ===== v2 線條 icon 系統 (Lucide 風格, stroke=currentColor) — 取代 UI emoji =====
const UI_ICON_PATHS = {
  bank: '<path d="M3 21h18"/><path d="M5 21v-8"/><path d="M9.5 21v-8"/><path d="M14.5 21v-8"/><path d="M19 21v-8"/><path d="m12 3 9 5H3l9-5z"/>',
  card: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>',
  chart: '<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  coin: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.2c.6-.4 1.5-.6 2.5-.6 1.4 0 2.4.7 2.4 1.7 0 1.2-1.1 1.7-2.4 1.7-1 0-1.9-.2-2.5-.6"/><path d="M9.5 14.8c.6-.4 1.5-.6 2.5-.6 1.4 0 2.4.7 2.4 1.7 0 1-1 1.7-2.4 1.7-1 0-1.9-.2-2.5-.6"/>',
  folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  wallet: '<path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4Z"/>',
  cash: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 12h.01M18 12h.01"/>',
  pencil: '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  cloud: '<path d="M17.5 19a4.5 4.5 0 0 0 .42-8.98 6.5 6.5 0 0 0-12.6 1.74A4 4 0 0 0 6 19h11.5z"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.7 9.7 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.7 9.7 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 8v5"/><path d="M12 16.5h.01"/>'
};
function uiIcon(name, size = 19) {
  const d = UI_ICON_PATHS[name] || UI_ICON_PATHS.folder;
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
}
Object.assign(UI_ICON_PATHS, {
  car: '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
  coffee: '<path d="M17 8h1a4 4 0 1 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"/>',
  utensils: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
  bag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
  briefcase: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
  home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
  heart: '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3.4 1-4.5 2.1C10.9 4 9.3 3 7.5 3A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z"/>',
  plane: '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
  receipt: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M8 7h8"/><path d="M8 11h8"/><path d="M8 15h5"/>',
  tag: '<path d="M12.6 2.7 21.3 11.4a2 2 0 0 1 0 2.8l-7.2 7.2a2 2 0 0 1-2.8 0L2.6 12.7A2 2 0 0 1 2 11.3V4a2 2 0 0 1 2-2h7.3a2 2 0 0 1 1.3.7Z"/><circle cx="7.5" cy="7.5" r="1" fill="currentColor"/>',
  ticket: '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/>',
  phone: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M12 18h.01"/>',
  bus: '<path d="M8 6v6"/><path d="M15 6v6"/><path d="M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><path d="M9 18h5"/><circle cx="16" cy="18" r="2"/>',
  zap: '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.7 9a.6.6 0 0 1-.6 0C7.5 20.5 4 18 4 13V6a1 1 0 0 1 .7-1c2.9-.8 5.2-1.9 6.8-3.2a1 1 0 0 1 1.2 0C14.3 3.1 16.6 4.2 19.5 5a1 1 0 0 1 .5 1z"/>',
  scale: '<path d="m16 16 3-8 3 8c-.9.7-1.9 1-3 1s-2.1-.3-3-1Z"/><path d="m2 16 3-8 3 8c-.9.7-1.9 1-3 1s-2.1-.3-3-1Z"/><path d="M7 21h10"/><path d="M12 3v18"/><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/>',
  repeat: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  exchange: '<path d="M8 3 4 7l4 4"/><path d="M4 7h16"/><path d="m16 21 4-4-4-4"/><path d="M20 17H4"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M9 13h6"/><path d="M9 17h6"/>',
  flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M10 11v6"/><path d="M14 11v6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  chartDown: '<path d="m3 7 6 6 4-4 8 8"/><path d="M21 11v6h-6"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a15 15 0 0 1 0 18 15 15 0 0 1 0-18z"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  maple: '<path d="M12 2.5c.3 1.2.8 2.2 1.5 3.1.7-.8 1.7-1.5 2.8-1.8.2.8.2 1.7 0 2.5 1.1-.3 2.2-.3 3.2 0-.3.9-.9 1.7-1.7 2.2 1 .3 1.9.9 2.5 1.7-1 .5-2.1.7-3.2.5.4 1 .5 2.1.2 3.1-.9-.4-1.8-1-2.5-1.8-.1 1.2-.5 2.3-1.2 3.2-.8-.8-1.4-1.8-1.6-3-.2 1.2-.8 2.2-1.6 3-.7-.9-1.1-2-1.2-3.2-.7.8-1.6 1.4-2.5 1.8-.3-1-.2-2.1.2-3.1-1.1.2-2.2 0-3.2-.5.6-.8 1.5-1.4 2.5-1.7-.8-.5-1.4-1.3-1.7-2.2 1-.3 2.1-.3 3.2 0-.2-.8-.2-1.7 0-2.5 1.1.3 2.1 1 2.8 1.8.7-.9 1.2-1.9 1.5-3.1Z"/><path d="M12 17.5V22"/>'
});
function getCategoryIconKind(cat) {
  if (!cat) return 'tag';
  const parent = cat.parentId ? categories.find(c => c.id === cat.parentId) : null;
  const s = ((parent ? parent.name + ' ' : '') + (cat.name || '')).toLowerCase();
  if (/(auto|car|vehicle|loan)/.test(s)) return 'car';
  if (/(gas|fuel)/.test(s)) return 'zap';
  if (/(insurance)/.test(s)) return 'shield';
  if (/(bill|utilities|utility|tax)/.test(s)) return 'receipt';
  if (/(food|dining|restaurant|grocer|coffee)/.test(s)) return 'coffee';
  if (/(salary|wage|income|job)/.test(s)) return 'briefcase';
  if (/(interest|dividend|invest|stock)/.test(s)) return 'chart';
  if (/(leisure|entertainment|movie|game|hobby)/.test(s)) return 'ticket';
  if (/(digital|phone|internet|software|subscription)/.test(s)) return 'phone';
  if (/(transport|transit|travel|flight|trip)/.test(s)) return s.includes('travel') || s.includes('flight') || s.includes('trip') ? 'plane' : 'bus';
  if (/(hous|home|rent|mortgage)/.test(s)) return 'home';
  if (/(health|medical|care)/.test(s)) return 'heart';
  if (/(shop|retail|cloth)/.test(s)) return 'bag';
  if (/(gift)/.test(s)) return 'gift';
  if (/(music)/.test(s)) return 'music';
  return 'tag';
}
function catIcon(cat, size = 17) { return uiIcon(getCategoryIconKind(cat), size); }

function getGroupIconKind(grp) {
  const name = ((grp && grp.name) || '').toLowerCase();
  if (name.includes('credit') || name.includes('card')) return 'card';
  if (name.includes('stock') || name.includes('invest') || name.includes('broker') || name.includes('alternative')) return 'chart';
  if (name.includes('crypto')) return 'coin';
  if (name.includes('usd') || name.includes('cash')) return 'wallet';
  if (name.includes('bank')) return 'bank';
  if (name.includes('closed') || name.includes('rarely')) return 'folder';
  return 'folder';
}

function getAccountTypeIcon(type) {
  const t = (type || '').toLowerCase();
  switch (t) {
    case 'credit_card':
    case 'credit':
      return uiIcon('card', 18);
    case 'investment':
    case 'brokerage':
      return uiIcon('chart', 18);
    case 'crypto':
      return uiIcon('coin', 18);
    case 'checking':
      return uiIcon('wallet', 18);
    case 'savings':
      return uiIcon('bank', 18);
    case 'cash':
      return uiIcon('cash', 18);
    default:
      return uiIcon('wallet', 18);
  }
}

function initCurrencyDropdowns() {
  const selects = [
    document.getElementById('setting-base-currency'),
    document.getElementById('group-currency'),
    document.getElementById('acc-currency')
  ];

  selects.forEach(select => {
    if (!select) return;
    const currentVal = select.value;
    select.innerHTML = '';
    SUPPORTED_CURRENCIES.forEach(c => {
      const opt = document.createElement('option');
      opt.value = c.code;
      opt.innerText = c.code;
      select.appendChild(opt);
    });
    if (currentVal) select.value = currentVal;
  });
}

window.initColorSwatches = function(selectedKey = 'pink') {
  const container = document.getElementById('group-swatch-picker');
  if (!container) return;
  container.innerHTML = '';

  const palettes = [
    { key: 'pink', name: '櫻花粉', bg: '#FAD2E1' },
    { key: 'mint', name: '薄荷綠', bg: '#D8F3DC' },
    { key: 'blue', name: '霧灰藍', bg: '#D0E1FD' },
    { key: 'cream', name: '暖杏黃', bg: '#FFF1C5' },
    { key: 'purple', name: '薰衣草紫', bg: '#E2D4F0' },
    { key: 'grey', name: '冷灰', bg: '#E5E7EB' }
  ];

  palettes.forEach(p => {
    const item = document.createElement('div');
    item.className = `color-swatch-item ${p.key === selectedKey ? 'active' : ''}`;
    item.style.backgroundColor = p.bg;
    item.title = p.name;
    item.onclick = () => {
      document.querySelectorAll('.color-swatch-item').forEach(el => el.classList.remove('active'));
      item.classList.add('active');
      const themeInput = document.getElementById('group-theme');
      if (themeInput) themeInput.value = p.key;
    };
    if (p.key === selectedKey) item.innerText = '✓';
    container.appendChild(item);
  });

  const themeInput = document.getElementById('group-theme');
  if (themeInput) themeInput.value = selectedKey;
};

async function updateFXRates(base = 'CAD') {
  try {
    const res = await fetch(`https://open.er-api.com/v6/latest/${base}`);
    if (res.ok) {
      const data = await res.json();
      if (data && data.rates) {
        fxRatesCache[base] = data.rates;
        localStorage.setItem('wiz_fx_cache', JSON.stringify(fxRatesCache));
      }
    }
  } catch (e) {
    console.warn('FX Rates fetch error:', e);
  }
}

function convertAmount(amt, fromCur, toCur) {
  if (!amt || isNaN(amt)) return 0;
  fromCur = (fromCur || 'CAD').toUpperCase();
  toCur = (toCur || 'CAD').toUpperCase();
  if (fromCur === toCur) return Number(amt);

  const cadRates = fxRatesCache['CAD'] || {};
  const rateFromToCAD = fromCur === 'CAD' ? 1 : (1 / (cadRates[fromCur] || 1));
  const rateCADToTarget = toCur === 'CAD' ? 1 : (cadRates[toCur] || 1);

  const totalInCAD = Number(amt) * rateFromToCAD;
  return totalInCAD * rateCADToTarget;
}

// 核心金額格式化函式（消除 -0.00 負零現象 & 徹底移除 $ 符號）
function fmtCur(amt, cur = 'CAD') {
  let num = Number(amt) || 0;
  // 1. 微小值歸零防護（消除浮點數微負數導致的 -0.00 現象）
  if (Math.abs(num) < 0.005) {
    num = 0;
  }
  
  const sign = num < 0 ? '-' : '';
  const absAmt = Math.abs(num);
  const isZeroDecimal = ['JPY', 'TWD', 'KRW'].includes(cur);
  const formatted = absAmt.toLocaleString('en-US', {
    minimumFractionDigits: isZeroDecimal ? 0 : 2,
    maximumFractionDigits: isZeroDecimal ? 0 : 2
  });
  
  // 2. 徹底移除 $ 符號：純粹輸出 符號 + 數值 + 幣種
  return `${sign}${formatted} ${cur}`;
}

// ==========================================
// 雙向同步核心流程加固（先 Push 後 Pull）
// ==========================================
// 帳單清單同步轉換：送上去嗰陣剔走 txIds（陣列唔入得 Sheets 儲存格，靠每條數嘅 statementId 隨時砌返），
// 只保留 Statement tab 要嘅欄位，順序即係 tab 嘅欄位順序
function serializeStatementsForSync(list) {
  return (list || []).map(s => ({
    id: s.id,
    accountId: s.accountId,
    name: s.name,
    dueDate: s.dueDate || '',
    targetAmount: s.targetAmount || 0,
    isPaid: !!s.isPaid,
    paidDate: s.paidDate || ''
  }));
}

// 拉返落嚟嗰陣將 Sheet 嘅行還原成帳單物件，並靠 transactions 嘅 statementId 砌返 txIds
function deserializeStatementsFromSync(rows) {
  return (rows || []).map(row => ({
    id: row.id,
    accountId: row.accountId,
    name: row.name,
    dueDate: row.dueDate ? normalizeDateString(row.dueDate) : '',
    targetAmount: parseFloat(row.targetAmount) || 0,
    txIds: transactions.filter(t => t.statementId === row.id).map(t => t.id),
    isPaid: row.isPaid === true || row.isPaid === 'TRUE' || row.isPaid === 'Yes',
    paidDate: row.paidDate ? normalizeDateString(row.paidDate) : ''
  }));
}

window.pushToGoogleSheet = async function() {
  if (!SCRIPT_URL) return false;
  try {
    const rawDebtRepayments = JSON.parse(localStorage.getItem('wiz_debt_repayments')) || [];
    // 一樣補齊每條借貸記錄嘅 type／currency 欄位（冇 type 當 repay、冇 currency 留空字串），
    // 等 DebtRepayments tab 穩定有呢兩欄，唔會因為第一條記錄冇呢啲 key 而漏欄；已有嘅值原封不動
    const debtRepayments = rawDebtRepayments
      .filter(r => r && typeof r === 'object')
      .map(r => ({
        ...r,
        type: String(r.type || '').trim().toLowerCase() === 'adjust' ? 'adjust' : 'repay',
        currency: r.currency || ''
      }));
    const creditStatements = serializeStatementsForSync(JSON.parse(localStorage.getItem('wiz_credit_statements')) || []);
    const tfsaTransactions = JSON.parse(localStorage.getItem('wiz_tfsa_txs')) || [];
    const newSymbols = window.pendingNewSymbols || [];
    // 送上去之前補齊每條數嘅 statementId／isPaid 欄位（冇值都俾空字串／false），
    // 等 Transactions tab 嘅欄位齊全 — Apps Script 係用第一條數嘅 key 做欄名，唔補齊會漏欄
    const syncTransactions = transactions.map(t => ({
      ...t,
      statementId: t.statementId || '',
      isPaid: t.isPaid === true || String(t.isPaid).trim().toUpperCase() === 'TRUE'
    }));
    const payload = { accounts, groups, categories, transactions: syncTransactions, debtRepayments, creditStatements, tfsaTransactions, newSymbols };
    await fetch(SCRIPT_URL, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    window.pendingNewSymbols = [];
    return true;
  } catch (err) {
    console.error('Push failed:', err);
    return false;
  }
};

window.pullFromGoogleSheet = async function() {
  if (!SCRIPT_URL) return false;
  const res = await fetch(SCRIPT_URL);
  if (!res.ok) throw new Error('Network response was not ok');
  const data = await res.json();
  
  if (data.accounts && data.accounts.length > 0) accounts = data.accounts;
  if (data.groups && data.groups.length > 0) groups = data.groups;
  if (data.categories && data.categories.length > 0) categories = data.categories;
  const prePullTxs = txLoadedFromCache ? transactions : null;
  if (data.transactions) transactions = data.transactions;
  // 遷移救援：舊本地副本有、Sheet 冇嘅交易，可能係以前未上傳成功過嘅改動 — 救返入記憶體 + 記 op 等補推，唔好靜靜唔見
  if (prePullTxs && Array.isArray(data.transactions)) {
    const pulledIds = new Set(data.transactions.map(t => t.id));
    prePullTxs.filter(t => t && t.id && !pulledIds.has(t.id)).forEach(t => {
      transactions.push(t);
      const ops = getPendingUploads().filter(o => o.id !== t.id);
      ops.push({ op: 'upsert', id: t.id, tx: JSON.parse(JSON.stringify(t)) });
      savePendingOps(ops);
    });
  }
  if (data.debtRepayments && Array.isArray(data.debtRepayments)) {
    localStorage.setItem('wiz_debt_repayments', JSON.stringify(data.debtRepayments));
  }

  if (data.creditStatements && Array.isArray(data.creditStatements) && data.creditStatements.length > 0) {
    const rebuiltStatements = deserializeStatementsFromSync(data.creditStatements);
    creditStatements = rebuiltStatements;
    localStorage.setItem('wiz_credit_statements', JSON.stringify(rebuiltStatements));
  }

  if (data.tfsaTransactions && Array.isArray(data.tfsaTransactions)) {
    localStorage.setItem('wiz_tfsa_txs', JSON.stringify(data.tfsaTransactions));
    if (typeof window.renderTFSATrackerView === 'function' && currentMainTab === 'tfsa') {
      window.renderTFSATrackerView();
    }
  }

  if (data.stockPrices && Array.isArray(data.stockPrices)) {
    data.stockPrices.forEach(row => {
      const sym = (row.symbol || '').toString().trim().toUpperCase();
      const p = parseFloat(row.price);
      if (sym && !isNaN(p) && p > 0) {
        stockPriceCache[sym] = p;
      }
    });
    localStorage.setItem('wiz_stock_cache_cloud', JSON.stringify(stockPriceCache));
  }

  if (accounts.length > 0 && !accounts.some(a => a.id === currentAccountId)) {
    currentAccountId = accounts[0].id;
  }

  if (Array.isArray(data.transactions)) {
    // 合併未同步改動入啱啱拉落嚟嘅完整歷史，跟住先標記載入完成 + 存快照；有改動就即刻補推
    const hadPendingOps = applyPendingOpsToTransactions();
    txDataComplete = true;
    finalizeTxCacheMigration();
    saveLocalDataOnly();
    if (hadPendingOps || window.hasLocalChanges) {
      try {
        const pushOk = await pushToGoogleSheet();
        if (pushOk) {
          clearPendingUploads();
          window.hasLocalChanges = false;
        }
      } catch (e) {
        console.error('載入後補推失敗（改動保留喺待同步佇列）：', e);
      }
      updateSyncStatusUI();
    }
  } else {
    saveLocalDataOnly();
  }
  return true;
};

window.manualSyncTrigger = async function() {
  if (!SCRIPT_URL) {
    alert('請先在設定頁面填入 Google Apps Script URL！');
    switchMainTab('settings');
    return;
  }
  
  updateSyncStatusUI('syncing', '正在同步...');

  // 未載入完整歷史嗰陣：只准 pull（pull 入面會合併 pending ops 再補推），唔好 push 唔完整嘅記憶體上去蓋過 Sheet
  if (!txDataComplete) {
    try {
      await pullFromGoogleSheet();
      updateSyncStatusUI();
    } catch (err) {
      console.error('同步失敗：', err);
      updateSyncStatusUI('error', '連線失敗');
      setTimeout(() => updateSyncStatusUI(), 3000);
      alert('⚠️ 網絡連線不穩，未能載入最新資料！你嘅改動已經記低，連線恢復後開 app 會自動合併同步。');
    }
    return;
  }

  try {
    const pendingList = getPendingUploads();
    if (pendingList.length > 0 || window.hasLocalChanges) {
      const pushSuccess = await pushToGoogleSheet();
      if (!pushSuccess) throw new Error('Push failed');
      clearPendingUploads();
      window.hasLocalChanges = false;
      finalizeTxCacheMigration();
    }

    await pullFromGoogleSheet();
    updateSyncStatusUI();
  } catch (err) {
    console.error('同步失敗：', err);
    updateSyncStatusUI('error', '連線失敗');
    setTimeout(() => updateSyncStatusUI(), 3000);
    alert('⚠️ 網絡連線不穩，同步失敗！本機資料已妥善保存，稍後連線恢復將自動重試。');
  }
};

async function handleAfterTxSave(txId) {
  window.hasLocalChanges = true;
  // 未載入完整歷史嗰陣唔准 push：記憶體得返今次 session 嘅交易，
  // 推上去會用唔完整嘅資料蓋過成個 Sheet。改動已經記入 pending ops，完成載入後會自動合併補推。
  if (!txDataComplete) {
    updateSyncStatusUI();
    return;
  }
  updateSyncStatusUI('syncing', '正在上傳...');

  try {
    const success = await pushToGoogleSheet();
    if (success) {
      window.hasLocalChanges = false;
      clearPendingUploads();
      finalizeTxCacheMigration();
    }
    // 失敗唔使再加 pending：saveData嗰陣已經記低咗 op，狀態 UI 會顯示待同步
  } catch (e) {
    console.error('上傳失敗（改動已記入待同步佇列）：', e);
  }
  updateSyncStatusUI();
}

// 結餘快照：每次存檔順手記低每個戶口嘅現金結餘 + 總值，
// 等下次開 app 未拉到 Sheet 之前（或者離線嗰陣）都顯示到啱嘅結餘。
// foldedIds = 已經摺入快照數字入面嘅交易 id；未載入完成嗰陣計結餘會跳過佢哋，唔會重複計。
function buildBalanceSnapshot() {
  const balances = {};
  accounts.forEach(acc => {
    balances[acc.id] = { cash: getAccountCashBalance(acc.id), total: getAccountTotalValue(acc.id) };
  });
  let foldedIds = getPendingUploads().filter(o => o.op === 'upsert').map(o => o.id);
  if (!txDataComplete) {
    const prev = balanceSnapshot && Array.isArray(balanceSnapshot.foldedIds) ? balanceSnapshot.foldedIds : [];
    foldedIds = [...new Set([...prev, ...transactions.map(t => t.id), ...foldedIds])];
  }
  const snap = { at: new Date().toISOString(), balances, foldedIds };
  balanceSnapshot = snap;
  return snap;
}

function saveLocalDataOnly() {
  // 寫入次序：交易行先（最重要）；每支 key 分開 try/catch。
  // 2026-11-12 根治：Lok 部機 localStorage 滿咗（QuotaExceededError），
  // 以前第一支 setItem 一爆就成個 saveData 死埋 → 冇上傳、冇閂頁、重開 app 改動消失。
  // 而家：寫唔入唔好拖死成條鏈 — 清走可自動重建嘅 cache（股價／匯率）騰位再試，
  // 都唔得先彈窗講明邊支 key 寫唔入 + 每支 key 佔幾多位；雲端同步同 renderApp 照常行。
  const entries = [
    ['wiz_accs_cloud', accounts],
    ['wiz_cats_cloud', categories],
    ['wiz_grps_cloud', groups],
    ['wiz_balance_snapshot', buildBalanceSnapshot()],
    ['wiz_stock_cache_cloud', stockPriceCache]
  ];
  const writeOne = (key, val) => {
    try { localStorage.setItem(key, JSON.stringify(val)); return true; }
    catch (e) { console.error('本地儲存寫入失敗（' + key + '）：', e); return false; }
  };
  let failed = entries.filter(([k, v]) => !writeOne(k, v)).map(([k]) => k);
  if (failed.length > 0) {
    try { localStorage.removeItem('wiz_stock_cache_cloud'); } catch (e) {}
    try { localStorage.removeItem('wiz_fx_cache'); } catch (e) {}
    // 股價 cache 刪咗就算（下次更新股價會寫返）；其他 key 騰位後重試
    failed = failed.filter(k => k !== 'wiz_stock_cache_cloud' && !writeOne(k, (entries.find(en => en[0] === k) || [])[1]));
  }
  if (failed.length > 0 && !window.__quotaAlerted) {
    window.__quotaAlerted = true;
    let report = '';
    try {
      const sizes = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.indexOf('wiz_') === 0) sizes.push([k, (localStorage.getItem(k) || '').length]);
      }
      sizes.sort((a, b) => b[1] - a[1]);
      report = sizes.map(s => s[0] + '：' + Math.round(s[1] / 1024) + ' KB').join('\n');
    } catch (e) {}
    alert('⚠️ 電話本地儲存空間已滿（雲端同步會照常進行，資料以 Sheet 為準）：\n寫唔入：' + failed.join('、') + (report ? '\n\n各項佔用：\n' + report : '') + '\n\n麻煩影低呢個畫面話返俾小黃知 🙏');
  }
  renderApp();
}

window.saveData = function(txId = null) {
  // 先記低未同步改動（upsert 存成條交易），先至存本地同嘗試上傳 — 就算 push 失敗，改動都唔會唔見
  if (txId) recordPendingOpFor(txId);
  saveLocalDataOnly();
  handleAfterTxSave(txId || ('tx-' + Date.now()));
};

function normalizeDateString(dateStr) {
  if (!dateStr) return new Date().toISOString().split('T')[0];
  dateStr = dateStr.toString().trim().replace(/"/g, '');
  if (dateStr.includes('T')) {
    dateStr = dateStr.split('T')[0];
  }

  if (/^\d{4}[\/-]\d{1,2}[\/-]\d{1,2}$/.test(dateStr)) {
    const parts = dateStr.split(/[\/-]/);
    return `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
  }

  if (/^\d{1,2}[\/-]\d{1,2}[\/-]\d{4}$/.test(dateStr)) {
    const parts = dateStr.split(/[\/-]/);
    return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
  }

  return dateStr;
}

// 底部拍照按鈕喚起與處理
window.triggerBottomCamera = function() {
  const fileInput = document.getElementById('bottom-camera-input');
  if (fileInput) fileInput.click();
};

window.handleBottomCameraUpload = async function(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  if (typeof handleOCRImageSelected === 'function') {
    await handleOCRImageSelected(event);
  }
  event.target.value = '';
};

// ==========================================================================
// Apple Wallet 截圖 OCR 雙保險與地圖雜訊過濾演算法
// ==========================================================================
window.handleOCRImageSelected = async function(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;

  updateSyncStatusUI('syncing', '正在辨識截圖...');

  try {
    const worker = await Tesseract.createWorker('eng');
    const ret = await worker.recognize(file);
    await worker.terminate();

    const fullText = ret.data.text || '';
    const rawLines = fullText.split('\n').map(l => l.trim()).filter(l => l.length > 0);

    let amount = '';
    let amtLineIdx = -1;
    for (let i = 0; i < rawLines.length; i++) {
      const match = rawLines[i].match(/(?:CA)?\$\s*(\d+[\.,]\d{2})/i);
      if (match) {
        amount = match[1].replace(',', '.');
        amtLineIdx = i;
        break;
      }
    }

    const isNoise = (text) => {
      if (!text || text.length < 2) return true;
      if (/^[\\\/\|\sA-Za-z]{1,4}$/.test(text) && (text.includes('\\') || text.includes('/'))) return true;
      const lower = text.toLowerCase();
      // 短語類：用 includes 安全（唔會誤傷商戶名入面嘅字）
      const phraseList = [
        'apple card', 'apple pay', 'wealthsimple', 'approved', 'declined',
        'status:', '狀態', '已批核', '總計', 'total', 'done', '完成', '聯絡', '報告'
      ];
      if (phraseList.some(k => lower.includes(k))) return true;
      // 街道尾綴／地圖詞：一定要成個字先算數
      // （舊版用 includes 會誤殺 Dave（a-ve）、Buster's（bu-st-er）、PRESTO、Starbucks、Costco 呢啲正經商戶名）
      const wordList = [
        'ave', 'avenue', 'rd', 'road', 'st', 'street', 'blvd',
        'kennedy', 'church', 'baptist', 'merchant', 'report', 'incorrect', 'contact'
      ];
      return wordList.some(k => new RegExp('\\b' + k + '\\b').test(lower));
    };

    // ==== 商戶名文字質素閘：擋 OCR 亂碼、日期時間、純金額 ====
    const isPlausibleTitle = (text) => {
      if (!text) return false;
      const t = text.trim();
      if (t.length < 2 || t.length > 60) return false;
      if (isNoise(t)) return false;
      if (/[=|»«<>~^`\\]/.test(t)) return false;                    // OCR 亂碼符號
      if (/\d{1,2}[:\/]\d{2}/.test(t)) return false;               // 時間／日期片段
      if (/^\d[\d\s.,\/-]*$/.test(t)) return false;                // 純數字日期金額殘段
      if (/\$\s*\d/.test(t)) return false;                          // 含金額
      const compact = t.replace(/\s/g, '');
      const letterCount = (compact.match(/[A-Za-z\u4e00-\u9fff]/g) || []).length;
      if (letterCount / compact.length < 0.6) return false;          // 字母比例太低
      if (!/[A-Za-z]{2,}|[\u4e00-\u9fff]{2,}/.test(t)) return false; // 至少一個似樣嘅字
      return true;
    };
    const cleanCandidate = (line) => line ? line.split(',')[0].trim() : '';
    const normalizeName = (s) => s.toLowerCase().replace(/\s+/g, ' ').replace(/[.\u3002]+$/, '').trim();

    let guessedTitle = '';

    // 策略一（最優先）：重複出現嘅名
    // Apple Wallet 版面入面，同一個商戶名會出現兩次 — 地圖圖釘標籤 + 地圖下面嗰行黑字；
    // 附近其他舖頭名（戲院、傢俬舖嗰啲地圖標籤）只會出現一次，靠重複就可以分辨真商戶。
    if (!guessedTitle) {
      const seen = new Map();
      rawLines.forEach((line, idx) => {
        const c = cleanCandidate(line);
        if (!isPlausibleTitle(c)) return;
        const key = normalizeName(c);
        if (!seen.has(key)) seen.set(key, { text: c, count: 0, lastIdx: -1 });
        const rec = seen.get(key);
        rec.count++;
        rec.lastIdx = idx;
      });
      let best = null;
      seen.forEach((rec) => {
        if (rec.count >= 2 && (!best || rec.lastIdx > best.lastIdx)) best = rec;
      });
      if (best) guessedTitle = best.text;
    }

    // 策略二：由「聯絡／報告」行向上掃 — 地圖下面嗰行黑字商戶名就喺呢啲掣嘅上面
    if (!guessedTitle) {
      let anchor = -1;
      for (let i = 0; i < rawLines.length; i++) {
        const l = rawLines[i];
        if (l.includes('聯絡') || l.includes('報告') || /contact|report/i.test(l)) { anchor = i; break; }
      }
      if (anchor > 0) {
        for (let i = anchor - 1; i >= 0 && i >= anchor - 4; i--) {
          const c = cleanCandidate(rawLines[i]);
          if (isPlausibleTitle(c)) { guessedTitle = c; break; }
        }
      }
    }

    // 策略三（後備）：金額嗰行之後向前掃 — 灰字商戶行
    // 冇地圖嘅交易靠呢個（例如交通卡增值）；第一行唔合格會繼續掃，唔會死攬亂碼行
    if (!guessedTitle && amtLineIdx !== -1) {
      for (let i = amtLineIdx + 1; i < rawLines.length && i <= amtLineIdx + 4; i++) {
        const c = cleanCandidate(rawLines[i]);
        if (isPlausibleTitle(c)) { guessedTitle = c; break; }
      }
    }

    // 策略四（最後後備）：狀態區之後掃描（舊策略，加咗質素閘）
    if (!guessedTitle) {
      let statusSeen = false;
      for (let i = 0; i < rawLines.length; i++) {
        const line = rawLines[i];
        if (line.includes('狀態') || line.includes('已批核') || line.toLowerCase().includes('status')) {
          statusSeen = true;
          continue;
        }
        if (statusSeen) {
          if (line.includes('聯絡') || line.includes('報告') || line.toLowerCase().includes('contact')) {
            break;
          }
          const c = cleanCandidate(line);
          if (isPlausibleTitle(c)) { guessedTitle = c; break; }
        }
      }
    }

    // 全部策略都搵唔到就留空，唔再填「Wallet 交易」假名俾用家刪

    let guessedDate = new Date().toISOString().split('T')[0];
    const dateMatch = fullText.match(/\b(\d{4}[-\/]\d{1,2}[-\/]\d{1,2})\b/) || fullText.match(/\b(\d{1,2}[-\/]\d{1,2}[-\/]\d{4})\b/);
    if (dateMatch) {
      guessedDate = normalizeDateString(dateMatch[1]);
    }

    updateSyncStatusUI();

    let targetAccId = (typeof currentAccountId !== 'undefined') ? currentAccountId : null;
    if (!targetAccId && typeof accounts !== 'undefined' && accounts.length > 0) {
      targetAccId = accounts[0].id;
    }

    openTxPage(null);
    switchTxTab('expense');

    const amtInput = document.getElementById('tx-amount');
    const titleInput = document.getElementById('tx-title');
    const dateInput = document.getElementById('tx-date');
    const accSelect = document.getElementById('tx-from-acc');

    if (amtInput && amount) amtInput.value = amount;
    if (titleInput && guessedTitle) titleInput.value = guessedTitle;
    if (dateInput && guessedDate) dateInput.value = guessedDate;

    if (accSelect && targetAccId) {
      accSelect.value = targetAccId;
      handleFromAccountChange();
    }

  } catch (err) {
    console.error('OCR 解析失敗：', err);
    updateSyncStatusUI('error', 'OCR 辨識失敗');
    setTimeout(() => updateSyncStatusUI(), 3000);
    alert('截圖辨識未能成功，請直接手動輸入。');
  } finally {
    event.target.value = '';
  }
};

window.fetchQuote = function(symbol) {
  if (!symbol) return null;
  const querySym = symbol.trim().toUpperCase();
  return stockPriceCache[querySym] || null;
};

window.fetchQuoteForInput = function() {
  const sym = document.getElementById('tx-stock-symbol').value.trim().toUpperCase();
  if (!sym) { alert('請先輸入 Symbol！'); return; }
  
  const price = fetchQuote(sym);
  if (price) {
    document.getElementById('tx-stock-price').value = Number(price).toFixed(2);
    calcStockTotal();
  } else {
    alert(`在 StockPrices 表中尚未有 ${sym} 的快取報價，請直接輸入市價，系統將自動同步並計算！`);
  }
};

window.refreshLiveStockPrices = async function() {
  const btn = document.getElementById('btn-refresh-prices') || event?.target;
  const originalText = btn ? btn.innerText : '更新市價';

  if (btn) {
    btn.innerText = '⏳ 正在更新市價...';
    btn.disabled = true;
    btn.style.opacity = '0.6';
    btn.style.cursor = 'not-allowed';
  }

  try {
    await manualSyncTrigger();
    renderApp();
    alert('✅ 持倉市價已更新');
  } catch (err) {
    alert('⚠️ 更新市價失敗，請檢查網絡連線！');
  } finally {
    if (btn) {
      btn.innerText = originalText;
      btn.disabled = false;
      btn.style.opacity = '1';
      btn.style.cursor = 'pointer';
    }
  }
};

// ==========================================================================
// 核心現金結餘計算（包含買賣股票扣除與實收標準會計邏輯）
// ==========================================================================
function getAccountCashBalance(accId) {
  const acc = accounts.find(a => a.id === accId);
  if (!acc) return 0;
  // 未載入完整歷史嗰陣：用結餘快照做底，只疊加未摺入快照嘅今次 session 交易，
  // 唔好由期初結餘計起（咁會少咗成段歷史，結餘會錯）
  if (!txDataComplete && balanceSnapshot && balanceSnapshot.balances && balanceSnapshot.balances[accId]) {
    const folded = new Set(balanceSnapshot.foldedIds || []);
    const sessionTxs = transactions.filter(t => !folded.has(t.id));
    return balanceSnapshot.balances[accId].cash + sumTxEffects(acc, accId, sessionTxs);
  }
  return Number(acc.initialBalance || 0) + sumTxEffects(acc, accId, transactions);
}

// 將一列交易對戶口現金結餘嘅影響加總（唔包期初結餘）
function sumTxEffects(acc, accId, txList) {
  let balance = 0;

  txList.forEach(t => {
    const txCur = t.currency || acc.currency;

    if (t.type === 'adjust' && t.accountId === accId) {
      const amt = (txCur === acc.currency) ? Number(t.amount) : convertAmount(Number(t.amount), txCur, acc.currency);
      balance += amt;
    }

    if (t.type === 'expense' && t.accountId === accId) {
      const comm = Number(t.commission) || 0;
      const amt = (txCur === acc.currency) ? Number(t.amount) : convertAmount(Number(t.amount), txCur, acc.currency);
      balance -= (amt + comm);
    }

    if (t.type === 'income' && t.accountId === accId) {
      const amt = (txCur === acc.currency) ? Number(t.amount) : convertAmount(Number(t.amount), txCur, acc.currency);
      balance += amt;
    }

    if (t.type === 'transfer') {
      const comm = Number(t.commission) || 0;
      if (t.accountId === accId) {
        const outCur = t.currency || acc.currency;
        const amt = (outCur === acc.currency) ? Number(t.amount) : convertAmount(Number(t.amount), outCur, acc.currency);
        balance -= (amt + comm);
      }
      if (t.toAccountId === accId) {
        const inAmt = Number(t.toAmount || t.amount);
        const inCur = t.toCurrency || acc.currency;
        const amtConverted = (inCur === acc.currency) ? inAmt : convertAmount(inAmt, inCur, acc.currency);
        balance += amtConverted;
      }
    }

    if (t.type === 'exchange') {
      const comm = Number(t.commission) || 0;
      if (t.accountId === accId) {
        const outCur = t.currency || acc.currency;
        const outAmt = (outCur === acc.currency) ? Number(t.amount) : convertAmount(Number(t.amount), outCur, acc.currency);
        balance -= (outAmt + comm);
      }
      if (t.toAccountId === accId) {
        const inCur = t.toCurrency || acc.currency;
        const inAmt = (inCur === acc.currency) ? Number(t.toAmount) : convertAmount(Number(t.toAmount), inCur, acc.currency);
        balance += inAmt;
      }
    }

    // 買入證券：扣除 (總價 + 佣金)
    if (t.type === 'buy' && t.accountId === accId) {
      balance -= (Number(t.amount) + (Number(t.commission) || 0));
    }

    // 賣出證券：實收 = 總價(amount) - 佣金(commission)
    if (t.type === 'sell' && t.accountId === accId) {
      balance += (Number(t.amount) - (Number(t.commission) || 0));
    }

    // 股息照常計入現金
    if (t.type === 'dividend' && t.accountId === accId) {
      balance += Number(t.amount);
    }
  });

  return balance;
}

function getHoldings(accId) {
  const holdingsMap = {};
  const accTxs = transactions
    .filter(t => t.accountId === accId && (t.type === 'buy' || t.type === 'sell' || t.type === 'dividend'))
    .sort((a, b) => new Date(a.date) - new Date(b.date));

  accTxs.forEach(t => {
    const sym = (t.symbol || '').toString().trim().toUpperCase();
    if (!sym) return;

    if (!holdingsMap[sym]) {
      holdingsMap[sym] = { shares: 0, totalCost: 0, totalDividends: 0 };
    }
    const h = holdingsMap[sym];
    const shares = parseFloat(t.shares) || 0;
    const amount = parseFloat(t.amount) || 0;
    const commission = parseFloat(t.commission) || 0;

    if (t.type === 'buy') {
      const buyCost = amount + commission;
      h.shares += shares;
      h.totalCost += buyCost;
    } else if (t.type === 'sell') {
      const currentShares = h.shares;
      const avgCost = currentShares > 0 ? (h.totalCost / currentShares) : 0;
      h.shares = Math.max(0, currentShares - shares);
      h.totalCost = Math.max(0, h.totalCost - (avgCost * Math.min(currentShares, shares)));
    } else if (t.type === 'dividend') {
      h.totalDividends += amount;
    }
  });

  const list = [];
  for (const [sym, data] of Object.entries(holdingsMap)) {
    if (data.shares > 0.0001) {
      const avgCost = data.shares > 0 ? (data.totalCost / data.shares) : 0;
      const currentPrice = stockPriceCache[sym] || avgCost;
      const marketValue = data.shares * currentPrice;
      const capitalGL = marketValue - data.totalCost;
      const totalGL = capitalGL + data.totalDividends;
      const totalGLPercent = data.totalCost > 0 ? (totalGL / data.totalCost) * 100 : 0;

      list.push({
        symbol: sym,
        shares: data.shares,
        avgCost,
        currentPrice,
        marketValue,
        capitalGL,
        totalGL,
        totalGLPercent,
        totalDividends: data.totalDividends
      });
    }
  }

  list.sort((a, b) => a.symbol.localeCompare(b.symbol));
  return list;
}

function getAccountTotalValue(accId) {
  const acc = accounts.find(a => a.id === accId);
  if (!acc) return 0;
  // 未載入完整歷史：用快照總值做底，調整今次 session 嘅現金變動（持倉市值嗰部分要等同步完成先更新返）
  if (!txDataComplete && balanceSnapshot && balanceSnapshot.balances && balanceSnapshot.balances[accId]) {
    const snap = balanceSnapshot.balances[accId];
    return snap.total + (getAccountCashBalance(accId) - snap.cash);
  }
  const cash = getAccountCashBalance(accId);
  if (acc.type === 'investment' || acc.type === 'crypto') {
    const holdings = getHoldings(accId);
    const holdingsValue = holdings.reduce((sum, h) => sum + h.marketValue, 0);
    return cash + holdingsValue;
  }
  return cash;
}

// 帳戶主頁分組渲染
window.renderAccountsView = function() {
  const container = document.getElementById('account-groups-container');
  if (!container) return;
  container.innerHTML = '';

  if (typeof collapsedGroups === 'undefined') window.collapsedGroups = {};

  groups.forEach(grp => {
    const isCollapsed = collapsedGroups[grp.id] !== false;
    const grpAccounts = accounts.filter(a => a.groupId === grp.id);

    let grpTotal = 0;
    grpAccounts.forEach(acc => {
      const b = (typeof getAccountTotalValue === 'function') ? getAccountTotalValue(acc.id) : getAccountCashBalance(acc.id);
      grpTotal += convertAmount(b, acc.currency, grp.currency || baseCurrency);
    });

    const grpIcon = getGroupDefaultIcon(grp);
    const balColorClass = getBalanceColorClass(grpTotal);

    const groupCard = document.createElement('div');
    groupCard.className = `ios-group-card ${window.isEditMode ? 'is-edit-mode' : ''}`;

    const headerRow = document.createElement('div');
    headerRow.className = 'group-header-row';
    if (!isCollapsed && !window.isEditMode) {
      headerRow.style.paddingBottom = '10px';
      headerRow.style.borderBottom = '0.5px solid #F0F1F5';
    }

    headerRow.onclick = () => {
      if (window.isEditMode) {
        openEditGroupModal(grp.id);
      } else {
        toggleGroupCollapse(grp.id);
      }
    };

    headerRow.innerHTML = `
      <div style="display:flex; align-items:center; gap:8px;">
        <span class="group-chev">${window.isEditMode ? uiIcon('pencil', 13) : (isCollapsed ? '›' : '⌄')}</span>
        <span class="group-icon-tile group-badge-${grp.theme || 'grey'}">${grpIcon}</span>
        <span style="font-size:15px; font-weight:700; color:#1C1C1E;">${grp.name}</span>
      </div>
      <div style="display:flex; align-items:center; gap:6px;">
        <span class="${balColorClass} group-bal-text" style="font-size:15px; font-feature-settings:'tnum' 1; font-variant-numeric:tabular-nums;">${fmtCur(grpTotal, grp.currency || baseCurrency)}</span>
      </div>
    `;
    groupCard.appendChild(headerRow);

    const accList = document.createElement('div');
    accList.style.display = (isCollapsed || window.isEditMode) ? 'none' : 'block';

    if (grpAccounts.length === 0) {
      accList.innerHTML = '<div style="font-size:12px; color:var(--text-muted); padding:10px 0; text-align:center;">此分組尚無帳戶</div>';
    } else {
      grpAccounts.forEach((acc) => {
        const bal = (typeof getAccountTotalValue === 'function') ? getAccountTotalValue(acc.id) : getAccountCashBalance(acc.id);
        const itemBalClass = getBalanceColorClass(bal);

        const row = document.createElement('div');
        row.className = 'group-account-item';
        row.onclick = (e) => {
          e.stopPropagation();
          selectAccount(acc.id);
        };

        row.innerHTML = `
          <div>
            <div style="font-size:14.5px; font-weight:600; color:#1C1C1E;">${acc.name}</div>
          </div>
          <div style="display:flex; align-items:center; gap:6px;">
            <span class="${itemBalClass}" style="font-size:14px; font-feature-settings:'tnum' 1; font-variant-numeric:tabular-nums;">${fmtCur(bal, acc.currency)}</span>
            <span style="color:#C7C7CC; font-size:14px;">›</span>
          </div>
        `;
        accList.appendChild(row);
      });
    }

    groupCard.appendChild(accList);
    container.appendChild(groupCard);
  });
};

window.toggleGroupCollapse = function(grpId) {
  if (typeof collapsedGroups === 'undefined') window.collapsedGroups = {};
  const currentState = collapsedGroups[grpId] !== false;
  collapsedGroups[grpId] = !currentState;
  localStorage.setItem('wiz_collapsed_groups', JSON.stringify(collapsedGroups));
  // 記住捲動位置：renderAccountsView 會成個 list 重建，唔留返 scrollTop 會彈返去頂
  // （2026-11-11 修訂：唔再用 scrollIntoView 跳位，淨係還原返原來捲動位置；
  //   展開後睇唔睇到底部戶口，交返俾 .sidebar 正常捲動處理）
  const sidebarEl = document.querySelector('.sidebar');
  const prevScrollTop = sidebarEl ? sidebarEl.scrollTop : 0;
  renderAccountsView();
  if (sidebarEl) sidebarEl.scrollTop = prevScrollTop;
};

window.renderApp = function() {
  // 每段 render 分開行 + 分開 try/catch：任何一段出 error 都唔好拖死成個 renderApp，
  // 否則 saveData 會跟住爆，搞到儲存／刪除之後個畫面收唔到（2026-11-12 隔離修復）。
  // 出事嗰段會記錄低，每個 session 最多彈一次 alert 講明邊段出事，俾 Lok 影低回報。
  const sectionErrors = [];
  const runSection = (name, fn) => {
    try { fn(); } catch (e) {
      console.error('render 失敗（' + name + '）：', e);
      sectionErrors.push(name + '：' + (e && e.message ? e.message : e));
    }
  };

  runSection('淨值標題', () => {
    let totalNetWorthInBase = 0;
    accounts.forEach(acc => {
      const accVal = getAccountTotalValue(acc.id);
      totalNetWorthInBase += convertAmount(accVal, acc.currency || 'CAD', baseCurrency);
    });

    const titleEl = document.getElementById('header-networth-title');
    const amtEl = document.getElementById('total-net-worth');
    if (titleEl) titleEl.innerText = `Net Worth (${baseCurrency})`;
    // 移除 $ 符號
    if (amtEl) amtEl.innerText = `${totalNetWorthInBase.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  });

  if (typeof window.renderAccountsView === 'function') runSection('戶口清單', () => window.renderAccountsView());
  runSection('戶口明細', renderDetailView);
  if (window.renderDebtTrackerView) runSection('借貸頁', () => window.renderDebtTrackerView());
  runSection('分類樹', renderCategoryTree);
  runSection('同步狀態', updateSyncStatusUI);

  if (sectionErrors.length > 0 && !window.__renderErrorAlerted) {
    window.__renderErrorAlerted = true;
    alert('⚠️ 畫面有一部分更新失敗（資料冇事，儲存／刪除照常完成）：\n' + sectionErrors.join('\n') + '\n麻煩影低呢個畫面話返俾小黃知 🙏');
  }
};

window.selectAccount = function(accId) {
  currentAccountId = accId;
  document.body.classList.add('mobile-view-detail');
  document.body.classList.add('hide-header');
  renderApp();
};

window.goBackToList = function() {
  document.body.classList.remove('mobile-view-detail');
  document.body.classList.remove('hide-header');
  switchMainTab('accounts');
};

window.switchInvestSubTab = function(tab) {
  currentInvestSubTab = tab;
  const hBtn = document.getElementById('tab-btn-holdings');
  const tBtn = document.getElementById('tab-btn-txs');
  if (hBtn) hBtn.classList.toggle('active', tab === 'holdings');
  if (tBtn) tBtn.classList.toggle('active', tab === 'transactions');
  renderDetailView();
};

window.handleSearchInput = function(val) {
  searchKeyword = val.trim().toLowerCase();
  renderDetailView();
};

window.switchMainTab = function(tabName) {
  currentMainTab = tabName;

  const viewAccs = document.getElementById('view-accounts');
  const viewDebts = document.getElementById('view-debt-tracker') || document.getElementById('view-debts');
  const viewTfsa = document.getElementById('view-tfsa');
  const viewSettings = document.getElementById('view-settings');
  const viewForm = document.getElementById('view-tx-form');

  if (viewAccs) viewAccs.style.display = 'none';
  if (viewDebts) viewDebts.style.display = 'none';
  if (viewTfsa) viewTfsa.style.display = 'none';
  if (viewSettings) viewSettings.style.display = 'none';
  if (viewForm) viewForm.style.display = 'none';

  document.querySelectorAll('.ios-tab-bar .tab-item').forEach(el => el.classList.remove('active'));

  if (tabName === 'accounts') {
    if (viewAccs) viewAccs.style.display = 'flex';
    const tabBtn = document.getElementById('tab-btn-accounts');
    if (tabBtn) tabBtn.classList.add('active');
    if (!document.body.classList.contains('mobile-view-detail')) {
      document.body.classList.remove('hide-header');
    }
    if (typeof window.renderAccountsView === 'function') window.renderAccountsView();
  } else if (tabName === 'debts') {
    if (viewDebts) viewDebts.style.display = 'flex';
    const tabBtn = document.getElementById('tab-btn-debts');
    if (tabBtn) tabBtn.classList.add('active');
    document.body.classList.add('hide-header');
    if (typeof window.renderDebtTrackerView === 'function') window.renderDebtTrackerView();
  } else if (tabName === 'tfsa') {
    if (viewTfsa) viewTfsa.style.display = 'flex';
    const tabBtn = document.getElementById('tab-btn-tfsa');
    if (tabBtn) tabBtn.classList.add('active');
    document.body.classList.add('hide-header');
    if (typeof window.renderTFSATrackerView === 'function') window.renderTFSATrackerView();
  } else if (tabName === 'settings') {
    if (viewSettings) viewSettings.style.display = 'flex';
    const tabBtn = document.getElementById('tab-btn-settings');
    if (tabBtn) tabBtn.classList.add('active');
    document.body.classList.add('hide-header');
    
    const baseCur = document.getElementById('setting-base-currency');
    const cloudUrl = document.getElementById('setting-cloud-url');
    if (baseCur) baseCur.value = baseCurrency;
    if (cloudUrl) cloudUrl.value = SCRIPT_URL;
    renderCategoryTree();
  }
};

delete window.renderAllTransactionsView;
delete window.handleAllTxSearch;
delete window.allTxSearchQuery;

// ==========================================================================
// 分類選取器 (含 Recent 5 儲存與渲染)
// ==========================================================================
function selectCategoryFromPicker(cat) {
  const catInput = document.getElementById('tx-category');
  const catDisplay = document.getElementById('tx-cat-display-name');
  if (catInput) catInput.value = cat.id;
  if (catDisplay) catDisplay.innerHTML = `<span style="display:inline-flex;align-items:center;gap:8px;">${catIcon(cat, 17)}<span>${cat.name}</span></span>`;

  recordRecentCategory(cat.id);
  closeModal('cat-picker-drawer');
}

window.openCatPicker = function() {
  const searchInput = document.getElementById('cat-picker-search');
  if (searchInput) searchInput.value = '';
  renderPickerCategories(currentTxType, '');
  openModal('cat-picker-drawer');
};

window.renderPickerCategories = function(flowType, keyword = '') {
  const container = document.getElementById('cat-picker-list');
  if (!container) return;
  container.innerHTML = '';
  const kw = (keyword || '').toLowerCase().trim();

  if (!kw) {
    const recentIds = getRecentCategoryIds();
    const validRecents = recentIds
      .map(id => categories.find(c => c.id === id && (c.flowType === flowType || !c.flowType)))
      .filter(Boolean);

    if (validRecents.length > 0) {
      const section = document.createElement('div');
      section.className = 'recent-cats-section';
      section.innerHTML = `<div class="recent-cats-title">最近使用</div>`;

      const wrap = document.createElement('div');
      wrap.className = 'recent-cats-wrap';

      validRecents.forEach(cat => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'recent-cat-chip';
        chip.innerHTML = `<span style="display:inline-flex;">${catIcon(cat, 15)}</span><span>${cat.name}</span>`;
        chip.onclick = () => {
          selectCategoryFromPicker(cat);
        };
        wrap.appendChild(chip);
      });

      section.appendChild(wrap);
      container.appendChild(section);
    }
  }

  const parents = categories.filter(c => (!c.flowType || c.flowType === flowType) && !c.parentId);
  parents.forEach(p => {
    const children = categories.filter(c => c.parentId === p.id);
    const matchedChildren = children.filter(ch => ch.name.toLowerCase().includes(kw));
    const parentMatches = p.name.toLowerCase().includes(kw);

    if (kw && !parentMatches && matchedChildren.length === 0) return;

    const showChildren = kw ? matchedChildren : children;

    const pHeader = document.createElement('div');
    pHeader.style.cssText = 'font-size:11.5px; font-weight:700; color:#8E8E93; padding:10px 8px 4px 8px; text-transform:uppercase;';
    pHeader.innerHTML = `<span style="display:inline-flex;align-items:center;gap:6px;">${catIcon(p, 14)}<span>${p.name}</span></span>`;
    container.appendChild(pHeader);

    showChildren.forEach(ch => {
      const row = document.createElement('div');
      row.className = 'picker-cat-row';
      row.style.cssText = 'display:flex; align-items:center; gap:10px; padding:10px 8px; border-radius:10px; cursor:pointer;';
      row.innerHTML = `<span class="cat-icon-tile-sm">${catIcon(ch, 16)}</span><span style="font-size:13.5px; font-weight:600; color:#1C1C1E;">${ch.name}</span>`;
      row.onclick = () => {
        selectCategoryFromPicker(ch);
      };
      container.appendChild(row);
    });
  });
};

window.filterPickerCategories = function(kw) {
  renderPickerCategories(currentTxType, kw);
};

window.openTxPage = function(txId = null) {
  previousActiveTab = currentMainTab || 'accounts';
  
  const viewAccs = document.getElementById('view-accounts');
  const viewDebts = document.getElementById('view-debt-tracker') || document.getElementById('view-debts');
  const viewSettings = document.getElementById('view-settings');
  
  if (viewAccs) viewAccs.style.display = 'none';
  if (viewDebts) viewDebts.style.display = 'none';
  if (viewSettings) viewSettings.style.display = 'none';
  
  const tabBar = document.querySelector('.ios-tab-bar');
  if (tabBar) tabBar.style.display = 'none';

  document.body.classList.add('hide-header');

  const txPage = document.getElementById('view-tx-form');
  if (txPage) txPage.style.display = 'flex';

  if (txId) {
    const titleEl = document.getElementById('tx-page-title');
    const delBtn = document.getElementById('btn-delete-tx-page');
    if (titleEl) titleEl.innerText = '編輯交易';
    if (delBtn) delBtn.style.display = 'block';
    setupEditTxForm(txId);
  } else {
    const titleEl = document.getElementById('tx-page-title');
    const delBtn = document.getElementById('btn-delete-tx-page');
    if (titleEl) titleEl.innerText = '記一筆交易';
    if (delBtn) delBtn.style.display = 'none';
    resetTxForm();
  }
};

window.closeTxPage = function() {
  const txPage = document.getElementById('view-tx-form');
  if (txPage) txPage.style.display = 'none';
  
  const tabBar = document.querySelector('.ios-tab-bar');
  if (tabBar && window.innerWidth <= 768) {
    tabBar.style.display = 'flex';
  }
  
  switchMainTab(previousActiveTab);
};

window.saveTransactionFromPage = function() {
  // 加 try/catch：如果儲存過程有任何 error，彈出錯誤內容俾 Lok 影低回報，
  // 好過畫面靜靜凍結乜都冇（2026-11-12 診斷用；正常路徑行為完全冇變）
  try {
    const success = saveTransaction();
    if (success !== false) {
      closeTxPage();
    }
  } catch (e) {
    console.error('儲存交易失敗：', e);
    alert('⚠️ 儲存嗰陣出咗錯，條交易可能已經存咗但畫面未更新。\n錯誤：' + (e && e.name ? e.name + '：' : '') + (e && e.message ? e.message : e) + '\n麻煩影低呢個畫面話返俾小黃知 🙏');
  }
};

window.deleteCurrentTxFromPage = function() {
  if (confirm('確定刪除此交易？')) {
    deleteCurrentTx();
    closeTxPage();
  }
};

function resetTxForm() {
  const defaultAcc = accounts.find(a => a.id === currentAccountId) || accounts[0];
  const isInvest = defaultAcc && (defaultAcc.type === 'investment' || defaultAcc.type === 'crypto');

  ['tx-id', 'tx-title', 'tx-amount', 'tx-latest-balance', 'tx-foreign-amount', 'tx-base-amount', 
   'tx-foreign-rate', 'tx-expense-commission', 'tx-from-amount', 'tx-to-amount', 
   'tx-exchange-rate', 'tx-commission', 'tx-stock-symbol', 'tx-stock-shares', 
   'tx-stock-price', 'tx-stock-total', 'tx-stock-commission'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  
  const pendingEl = document.getElementById('tx-is-pending');
  if (pendingEl) pendingEl.checked = false;
  
  const dateEl = document.getElementById('tx-date');
  if (dateEl) dateEl.value = new Date().toISOString().split('T')[0];

  const catInput = document.getElementById('tx-category');
  const catDisplay = document.getElementById('tx-cat-display-name');
  if (catInput) catInput.value = '';
  if (catDisplay) catDisplay.innerText = '點擊選擇分類';

  setupModalTypeTabs(isInvest);
  populateTransferAccountSelects(defaultAcc ? defaultAcc.id : null);

  const targetAcc = accounts.find(a => a.id !== (defaultAcc ? defaultAcc.id : '')) || defaultAcc;
  if (defaultAcc) {
    populateCurrencyOptions(document.getElementById('tx-from-currency'), defaultAcc.currency);
  }
  if (targetAcc) {
    populateCurrencyOptions(document.getElementById('tx-to-currency'), targetAcc.currency);
  }

  // 強制重設外幣區塊顯示，預設對齊本幣
  const standardAmtBox = document.getElementById('f-group-amount');
  const foreignAmtBox = document.getElementById('f-group-foreign-expense');
  if (standardAmtBox) standardAmtBox.style.display = 'flex';
  if (foreignAmtBox) foreignAmtBox.style.display = 'none';

  switchTxTab(isInvest ? 'buy' : 'expense');
}

function setupEditTxForm(txId) {
  const tx = transactions.find(t => t.id === txId);
  if (!tx) return;
  const acc = accounts.find(a => a.id === tx.accountId) || accounts[0];
  const isInvest = acc && (acc.type === 'investment' || acc.type === 'crypto');

  ['tx-id', 'tx-title', 'tx-amount', 'tx-latest-balance', 'tx-foreign-amount', 'tx-base-amount', 
   'tx-foreign-rate', 'tx-expense-commission', 'tx-from-amount', 'tx-to-amount', 
   'tx-exchange-rate', 'tx-commission', 'tx-stock-symbol', 'tx-stock-shares', 
   'tx-stock-price', 'tx-stock-total', 'tx-stock-commission'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });

  document.getElementById('tx-id').value = tx.id;
  const pendingEl = document.getElementById('tx-is-pending');
  if (pendingEl) {
    pendingEl.checked = (tx.isPending === true || String(tx.isPending).trim().toUpperCase() === 'TRUE');
  }
  const paidEl = document.getElementById('tx-is-paid');
  if (paidEl) {
    paidEl.checked = (tx.isPaid === true || String(tx.isPaid).trim().toUpperCase() === 'TRUE');
  }
  
  setupModalTypeTabs(isInvest);
  populateTransferAccountSelects(tx.accountId, tx.toAccountId);

  const fromAcc = accounts.find(a => a.id === tx.accountId);
  const toAcc = accounts.find(a => a.id === tx.toAccountId);
  
  // 優先還原交易外幣，若無則還原基準扣款幣
  const currentTxCur = tx.foreignCurrency || tx.currency || fromAcc?.currency || 'CAD';
  populateCurrencyOptions(document.getElementById('tx-from-currency'), currentTxCur);
  populateCurrencyOptions(document.getElementById('tx-to-currency'), tx.toCurrency || toAcc?.currency || 'CAD');

  switchTxTab(tx.type);

  if (tx.type === 'adjust') {
    document.getElementById('tx-title').value = tx.title || '餘額調整';
    document.getElementById('tx-amount').value = tx.amount;
    // 編輯緊呢筆調整嗰陣，「最新結餘」預填返現時實際結餘（即已計入呢筆調整），
    // 咁一開版金額同最新結餘就對得返；之後改最新結餘會用「未計呢筆」嘅結餘嚟重算金額
    const latestEl = document.getElementById('tx-latest-balance');
    if (latestEl && acc) {
      const curBal = getAccountCashBalance(tx.accountId);
      latestEl.value = Number(curBal.toFixed(2));
    }
    if (typeof window.refreshAdjustBalanceUI === 'function') window.refreshAdjustBalanceUI(false);
  } else if (tx.type === 'expense' || tx.type === 'income') {
    document.getElementById('tx-title').value = tx.title || '';
    document.getElementById('tx-category').value = tx.categoryId || '';
    const cat = categories.find(c => c.id === tx.categoryId);
    const catDisplay = document.getElementById('tx-cat-display-name');
    if (catDisplay) {
      catDisplay.innerHTML = cat ? `<span style="display:inline-flex;align-items:center;gap:8px;">${catIcon(cat, 17)}<span>${cat.name}</span></span>` : '點擊選擇分類';
    }

    if (tx.type === 'expense') {
      const baseCur = fromAcc ? fromAcc.currency : 'CAD';
      const isForeign = tx.foreignCurrency && tx.foreignCurrency !== baseCur;
      
      if (isForeign) {
        document.getElementById('tx-from-currency').value = tx.foreignCurrency;
        handleExpenseCurrencyChange();
        document.getElementById('tx-foreign-amount').value = tx.foreignAmount || '';
        document.getElementById('tx-base-amount').value = tx.amount || '';
        document.getElementById('tx-foreign-rate').value = tx.rate || '';
        document.getElementById('tx-expense-commission').value = tx.commission || '';
      } else {
        document.getElementById('tx-from-currency').value = tx.currency || baseCur;
        handleExpenseCurrencyChange();
        document.getElementById('tx-amount').value = tx.amount || '';
      }
    } else {
      document.getElementById('tx-amount').value = tx.amount || '';
    }
  } else if (tx.type === 'transfer') {
    document.getElementById('tx-commission').value = tx.commission || '';
    const activeFromCur = document.getElementById('tx-from-currency').value;
    const activeToCur = document.getElementById('tx-to-currency').value;

    if (activeFromCur !== activeToCur) {
      document.getElementById('tx-from-amount').value = tx.amount;
      document.getElementById('tx-to-amount').value = tx.toAmount || tx.amount;
      document.getElementById('tx-exchange-rate').value = tx.rate || ((tx.toAmount || tx.amount) / tx.amount).toFixed(4);
    } else {
      document.getElementById('tx-amount').value = tx.amount;
    }
  } else if (tx.type === 'exchange') {
    document.getElementById('tx-from-amount').value = tx.amount;
    document.getElementById('tx-to-amount').value = tx.toAmount;
    document.getElementById('tx-exchange-rate').value = tx.rate;
    document.getElementById('tx-commission').value = tx.commission || '';
  } else if (tx.type === 'buy' || tx.type === 'sell') {
    document.getElementById('tx-stock-symbol').value = tx.symbol || '';
    document.getElementById('tx-stock-shares').value = tx.shares || '';
    document.getElementById('tx-stock-price').value = tx.price || '';
    document.getElementById('tx-stock-total').value = tx.amount || '';
    document.getElementById('tx-stock-commission').value = tx.commission || '';
  } else if (tx.type === 'dividend') {
    document.getElementById('tx-stock-symbol').value = tx.symbol || '';
    document.getElementById('tx-stock-total').value = tx.amount || '';
  }

  const dateInput = document.getElementById('tx-date');
  if (dateInput) dateInput.value = normalizeDateString(tx.date);
}

function renderDetailView() {
  const currentAcc = accounts.find(a => a.id === currentAccountId);
  const nameEl = document.getElementById('current-account-name');
  const balEl = document.getElementById('current-account-balance');
  const container = document.getElementById('content-container');
  const investTabs = document.getElementById('invest-subtabs');

  if (window.checkStatementButtonVisibility) {
    window.checkStatementButtonVisibility(currentAcc);
  }

  if (!container) return;

  if (!currentAcc) {
    if (nameEl) nameEl.innerText = '請先建立帳戶';
    if (balEl) balEl.innerText = '0.00';
    container.innerHTML = '<p style="color:var(--text-muted); text-align:center; padding: 40px 0;">未有選定帳戶</p>';
    if (investTabs) investTabs.style.display = 'none';
    return;
  }

  const icon = getAccountTypeIcon(currentAcc.type);
  if (nameEl) nameEl.innerHTML = `<span style="margin-right: 6px;">${icon}</span>${currentAcc.name}`;
  
  const totalVal = getAccountTotalValue(currentAcc.id);
  const cashBal = getAccountCashBalance(currentAcc.id);

  if (currentAcc.type === 'investment' || currentAcc.type === 'crypto') {
    if (investTabs) investTabs.style.display = 'flex';
    if (balEl) balEl.innerText = `總市值: ${fmtCur(totalVal, currentAcc.currency)} (現金: ${fmtCur(cashBal, currentAcc.currency)})`;
    if (currentInvestSubTab === 'holdings') {
      renderHoldings(currentAcc);
      return;
    }
  } else {
    if (investTabs) investTabs.style.display = 'none';
    if (balEl) balEl.innerText = `${fmtCur(cashBal, currentAcc.currency)}`;
  }

  renderTransactions(currentAcc);
}

function renderHoldings(currentAcc) {
  const container = document.getElementById('content-container');
  if (!container) return;
  const holdings = getHoldings(currentAcc.id);
  container.innerHTML = '<div style="padding: 14px 20px;"></div>';
  const wrapper = container.firstElementChild;

  if (holdings.length === 0) {
    wrapper.innerHTML = '<p style="color:var(--text-muted); text-align:center; padding: 40px 0;">目前無任何持倉。請撳「+ 記一筆」並選擇 Buy 買入股票</p>';
    return;
  }

  holdings.forEach(h => {
    const card = document.createElement('div');
    card.className = 'holding-card';
    const isPos = h.totalGL >= 0;
    const displayShares = parseFloat(Number(h.shares).toFixed(4));

    card.innerHTML = `
      <div>
        <div class="holding-symbol">${h.symbol}</div>
        <div class="holding-shares">${displayShares} 股 • 均價 ${h.avgCost.toFixed(2)} (市價 ${h.currentPrice.toFixed(2)})</div>
        ${h.totalDividends > 0 ? `<div class="holding-div-badge">累積股息: +${h.totalDividends.toFixed(2)}</div>` : ''}
      </div>
      <div>
        <div class="holding-val">${fmtCur(h.marketValue, currentAcc.currency)}</div>
        <div class="holding-gl ${isPos ? 'pos' : 'neg'}">
          ${isPos ? '+' : ''}${fmtCur(h.totalGL, currentAcc.currency)} (${isPos ? '+' : ''}${h.totalGLPercent.toFixed(2)}%)
        </div>
      </div>
    `;
    wrapper.appendChild(card);
  });
}

function renderTransactions(currentAcc) {
  const container = document.getElementById('content-container');
  if (!container) return;
  let accTxs = transactions.filter(t => t.accountId === currentAcc.id || t.toAccountId === currentAcc.id);

  if (searchKeyword) {
    const isDatePattern = /^\d{4}[-/]\d{1,2}/.test(searchKeyword) || /^\d{2}[-/]\d{2}/.test(searchKeyword);
    accTxs = accTxs.filter(t => {
      const txDate = normalizeDateString(t.date);
      if (isDatePattern) {
        return txDate.includes(searchKeyword.replace('/', '-'));
      }
      const title = (t.title || '').toLowerCase();
      const sym = (t.symbol || '').toLowerCase();
      const cat = categories.find(c => c.id === t.categoryId);
      const catName = cat ? cat.name.toLowerCase() : '';
      const amt = (t.amount || '').toString();
      return title.includes(searchKeyword) || sym.includes(searchKeyword) || catName.includes(searchKeyword) || amt.includes(searchKeyword);
    });
  }

  accTxs.sort((a,b) => new Date(b.date) - new Date(a.date));

  const isPendingTx = (t) => t.isPending === true || String(t.isPending).trim().toUpperCase() === 'TRUE';

  const pendingTxs = accTxs.filter(isPendingTx);
  const regularTxs = accTxs.filter(t => !isPendingTx(t));

  container.innerHTML = '';

  if (accTxs.length === 0) {
    container.innerHTML = '<p style="color:var(--text-muted); text-align:center; padding: 40px 0;">未有符合條件的交易紀錄</p>';
    return;
  }

  if (pendingTxs.length > 0) {
    const pHeader = document.createElement('div');
    pHeader.className = 'tx-section-header';
    pHeader.innerText = `待還 / Pending 項目 (${pendingTxs.length})`;
    container.appendChild(pHeader);

    const pList = document.createElement('div');
    pList.className = 'tx-list';
    pendingTxs.forEach(t => pList.appendChild(createTxElement(t, currentAcc)));
    container.appendChild(pList);
  }

  const monthsMap = {};
  regularTxs.forEach(t => {
    const rawDate = normalizeDateString(t.date);
    const ym = (rawDate || '').slice(0, 7) || 'Other';
    if (!monthsMap[ym]) monthsMap[ym] = [];
    monthsMap[ym].push(t);
  });

  const sortedMonths = Object.keys(monthsMap).sort().reverse();

  sortedMonths.forEach(ym => {
    const monthTxs = monthsMap[ym];
    let monthTitle = ym;
    if (/^\d{4}-\d{2}$/.test(ym)) {
      const [y, m] = ym.split('-');
      monthTitle = `${y} 年 ${m} 月`;
    }

    const div = document.createElement('div');
    div.className = 'month-divider';
    div.innerHTML = `<span style="display:inline-flex;align-items:center;gap:6px;">${uiIcon('calendar', 13)} ${monthTitle}</span><span>${monthTxs.length} 筆明細</span>`;
    container.appendChild(div);

    const list = document.createElement('div');
    list.className = 'tx-list';
    monthTxs.forEach(t => list.appendChild(createTxElement(t, currentAcc)));
    container.appendChild(list);
  });
}

function createTxElement(tx, currentAcc) {
  const isPending = tx.isPending === true || String(tx.isPending).trim().toUpperCase() === 'TRUE';
  const item = document.createElement('div');
  item.className = `tx-item ${isPending ? 'pending-item' : ''}`;

  let icon = uiIcon('file', 18);
  let title = tx.title || '交易';
  const cleanDate = normalizeDateString(tx.date);
  let catBadgeHtml = '';
  let amtClass = 'expense';
  let amtStr = '';

  const displayCur = (tx.accountId === currentAcc.id 
    ? (tx.currency || currentAcc.currency) 
    : (tx.toCurrency || currentAcc.currency));

  if (tx.type === 'adjust') {
    icon = uiIcon('scale', 18);
    title = tx.title || '餘額調整';
    catBadgeHtml = `<span class="tx-cat-chip">調整項目</span>`;
    const numAmt = Number(tx.amount) || 0;
    if (numAmt >= 0) {
      amtClass = 'income';
      amtStr = `+${fmtCur(numAmt, displayCur)}`;
    } else {
      amtClass = 'expense';
      amtStr = `-${fmtCur(Math.abs(numAmt), displayCur)}`;
    }
  } else if (tx.type === 'expense' || tx.type === 'income') {
    const cat = categories.find(c => c.id === tx.categoryId);
    if (cat) {
      icon = catIcon(cat, 18);
      const parent = cat.parentId ? categories.find(p => p.id === cat.parentId) : null;
      const catFullName = `${parent ? parent.name + ' > ' : ''}${cat.name}`;
      catBadgeHtml = `<span class="tx-cat-chip">${catFullName}</span>`;
    }
    amtClass = tx.type;

    if (tx.type === 'expense') {
      const comm = Number(tx.commission) || 0;
      const totalOut = Number(tx.amount) + comm;
      amtStr = `-${fmtCur(totalOut, displayCur)}`;

      // 外幣支出審計展示（徹底移除 $）
      if (tx.foreignAmount && tx.foreignCurrency && tx.foreignCurrency !== displayCur) {
        const commStr = comm > 0 ? ` + 手續費 ${comm.toFixed(2)}` : '';
        const fxInfo = `包含 ${tx.foreignCurrency} ${Number(tx.foreignAmount).toFixed(2)} @ ${Number(tx.rate || 1).toFixed(4)}${commStr}`;
        catBadgeHtml += `<span class="tx-cat-chip">${fxInfo}</span>`;
      } else if (comm > 0) {
        catBadgeHtml += `<span class="tx-cat-chip">含手續費 ${fmtCur(comm, displayCur)}</span>`;
      }
    } else {
      amtStr = `+${fmtCur(Number(tx.amount), displayCur)}`;
    }
  } else if (tx.type === 'transfer') {
    icon = uiIcon('repeat', 18);
    const toAcc = accounts.find(a => a.id === tx.toAccountId);
    const fromAcc = accounts.find(a => a.id === tx.accountId);
    const comm = Number(tx.commission) || 0;
    
    if (tx.accountId === currentAcc.id) {
      title = `轉帳至 ${toAcc ? toAcc.name : ''}`;
      amtClass = 'expense';
      amtStr = `-${fmtCur(Number(tx.amount) + comm, displayCur)}`;
      let note = comm > 0 ? `含手續費 ${fmtCur(comm, displayCur)}` : '';
      if (tx.toCurrency && tx.toCurrency !== tx.currency) {
        note += (note ? ' • ' : '') + `實收 ${fmtCur(Number(tx.toAmount || tx.amount), tx.toCurrency)}`;
      }
      if (note) catBadgeHtml = `<span class="tx-cat-chip">${note}</span>`;
    } else {
      title = `由 ${fromAcc ? fromAcc.name : ''} 轉入`;
      amtClass = 'income';
      const incomingAmt = Number(tx.toAmount || tx.amount);
      amtStr = `+${fmtCur(incomingAmt, displayCur)}`;
      if (tx.currency && tx.currency !== tx.toCurrency) {
        catBadgeHtml = `<span class="tx-cat-chip">轉出 ${fmtCur(Number(tx.amount), tx.currency)}</span>`;
      }
    }
  } else if (tx.type === 'exchange') {
    icon = uiIcon('exchange', 18);
    const toAcc = accounts.find(a => a.id === tx.toAccountId);
    const fromAcc = accounts.find(a => a.id === tx.accountId);
    const comm = Number(tx.commission) || 0;
    const isSameAcc = (tx.accountId === tx.toAccountId);

    if (isSameAcc) {
      title = `貨幣兌換 (${tx.currency || '原幣'} ➔ ${tx.toCurrency || '目標幣'})`;
      amtClass = 'transfer';
      amtStr = `-${fmtCur(Number(tx.amount) + comm, tx.currency)} ➔ +${fmtCur(Number(tx.toAmount), tx.toCurrency)}`;
      catBadgeHtml = `<span class="tx-cat-chip">💱 匯率 ${tx.rate || '-'}${comm > 0 ? ' • 手續費 ' + fmtCur(comm, tx.currency) : ''}</span>`;
    } else {
      if (tx.accountId === currentAcc.id) {
        title = `兌換至 ${toAcc ? toAcc.name : ''}`;
        amtClass = 'transfer';
        amtStr = `-${fmtCur(Number(tx.amount) + comm, displayCur)}`;
        catBadgeHtml = `<span class="tx-cat-chip">💱 匯率 ${tx.rate || '-'}${comm > 0 ? ' • 手續費 ' + fmtCur(comm, displayCur) : ''}</span>`;
      } else {
        title = `由 ${fromAcc ? fromAcc.name : ''} 存入`;
        amtClass = 'income';
        amtStr = `+${fmtCur(Number(tx.toAmount), displayCur)}`;
      }
    }
  } else if (tx.type === 'buy') {
    icon = uiIcon('chart', 18);
    // 徹底移除 $
    title = `買入 ${tx.symbol} (${tx.shares} 股 @ ${tx.price})`;
    amtClass = 'expense';
    amtStr = `-${fmtCur(Number(tx.amount) + (Number(tx.commission) || 0), displayCur)}`;
    catBadgeHtml = `<span class="tx-cat-chip">證券買入</span>`;
  } else if (tx.type === 'sell') {
    icon = uiIcon('chartDown', 18);
    const comm = Number(tx.commission) || 0;
    // 徹底移除 $
    title = `賣出 ${tx.symbol} (${tx.shares} 股 @ ${tx.price})${comm > 0 ? ' • 佣金 ' + comm : ''}`;
    const netProceeds = Number(tx.amount) - comm;
    amtClass = 'income';
    amtStr = `+${fmtCur(netProceeds, displayCur)}`;
    catBadgeHtml = `<span class="tx-cat-chip">證券賣出</span>`;
  } else if (tx.type === 'dividend') {
    icon = uiIcon('chart', 18);
    title = `收到 ${tx.symbol} 現金股息`;
    amtClass = 'income';
    amtStr = `+${fmtCur(Number(tx.amount), displayCur)}`;
    catBadgeHtml = `<span class="tx-cat-chip">股息入帳</span>`;
  }

  item.innerHTML = `
    <div class="tx-left" onclick="openTxPage('${tx.id}')">
      <div class="tx-tag">${icon}</div>
      <div class="tx-content">
        <div class="tx-title">${title}</div>
        <div class="tx-sub-date">${cleanDate}</div>
        ${catBadgeHtml ? `<div class="tx-sub-cat">${catBadgeHtml}</div>` : ''}
      </div>
    </div>
    <div style="display: flex; align-items: center; gap: 8px;">
      <div class="tx-amt ${amtClass}">${amtStr}</div>
      <button class="flag-toggle-btn ${isPending ? 'flagged' : ''}" title="切換待還狀態" onclick="event.stopPropagation(); toggleTxFlag('${tx.id}')">${uiIcon('flag', 15)}</button>
    </div>
  `;
  return item;
}

window.toggleTxFlag = function(txId) {
  const tx = transactions.find(t => t.id === txId);
  if (tx) {
    const curPending = tx.isPending === true || String(tx.isPending).trim().toUpperCase() === 'TRUE';
    tx.isPending = !curPending;
    if (tx.linkedTxId) {
      const linked = transactions.find(t => t.id === tx.linkedTxId);
      if (linked) linked.isPending = tx.isPending;
    }
    saveData(tx.id);
  }
};

window.setupModalTypeTabs = function(isInvest) {
  const tabContainer = document.getElementById('modal-type-tabs');
  if (!tabContainer) return;
  tabContainer.innerHTML = '';
  const standardTypes = ['expense', 'income', 'transfer', 'exchange', 'adjust'];
  const investTypes = ['expense', 'income', 'buy', 'sell', 'dividend', 'transfer', 'exchange', 'adjust'];
  const typesToRender = isInvest ? investTypes : standardTypes;

  typesToRender.forEach(type => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `type-tab ${currentTxType === type ? 'active' : ''}`;
    btn.innerText = type.charAt(0).toUpperCase() + type.slice(1);
    btn.onclick = () => switchTxTab(type);
    tabContainer.appendChild(btn);
  });
};

// ==========================================================================
// 幣種切換與動態折算（手動優先反推）
// ==========================================================================
window.handleExpenseCurrencyChange = function() {
  const accId = document.getElementById('tx-from-acc')?.value || currentAccountId;
  const acc = accounts.find(a => a.id === accId);
  const baseCur = acc ? acc.currency : 'CAD';
  const chosenCur = document.getElementById('tx-from-currency')?.value || baseCur;

  const isTransfer = (currentTxType === 'transfer');
  const isExchange = (currentTxType === 'exchange');

  if (isTransfer || isExchange) {
    updateTransferOrExchangeUI();
    syncExchangeValuesOnAccountChange();
    return;
  }

  const standardAmtBox = document.getElementById('f-group-amount');
  const foreignAmtBox = document.getElementById('f-group-foreign-expense');

  if (currentTxType === 'expense' && chosenCur !== baseCur) {
    if (standardAmtBox) standardAmtBox.style.display = 'none';
    if (foreignAmtBox) foreignAmtBox.style.display = 'flex';
    const lForeign = document.getElementById('label-foreign-amount');
    const lBase = document.getElementById('label-base-amount');
    if (lForeign) lForeign.innerText = `金額 (${chosenCur})`;
    if (lBase) lBase.innerText = `金額 (${baseCur})`;
    fetchLiveExpenseFX(true);
  } else {
    if (standardAmtBox) standardAmtBox.style.display = (currentTxType === 'expense' || currentTxType === 'income') ? 'flex' : 'none';
    if (foreignAmtBox) foreignAmtBox.style.display = 'none';
    document.getElementById('tx-foreign-amount').value = '';
    document.getElementById('tx-base-amount').value = '';
    document.getElementById('tx-foreign-rate').value = '';
    document.getElementById('tx-expense-commission').value = '';
    const lAmt = document.getElementById('label-amount');
    if (lAmt) lAmt.innerText = '金額';
  }
};

window.handleExpenseAmountInput = function(source) {
  const accId = document.getElementById('tx-from-acc')?.value || currentAccountId;
  const acc = accounts.find(a => a.id === accId);
  const baseCur = acc ? acc.currency : 'CAD';
  const foreignCur = document.getElementById('tx-from-currency')?.value || baseCur;
  if (foreignCur === baseCur) return;

  const fAmt = parseFloat(document.getElementById('tx-foreign-amount').value) || 0;
  const bAmt = parseFloat(document.getElementById('tx-base-amount').value) || 0;
  const rateInput = document.getElementById('tx-foreign-rate');

  if (source === 'foreign') {
    const currentRate = parseFloat(rateInput.value) || 0;
    if (currentRate > 0) {
      document.getElementById('tx-base-amount').value = (fAmt * currentRate).toFixed(2);
    } else {
      fetchLiveExpenseFX(true);
    }
  } else if (source === 'base') {
    // 手動輸入本幣金額，優先反推匯率
    if (fAmt > 0 && bAmt > 0) {
      rateInput.value = (bAmt / fAmt).toFixed(4);
    }
  }
};

window.handleExpenseRateInput = function() {
  const fAmt = parseFloat(document.getElementById('tx-foreign-amount').value) || 0;
  const rate = parseFloat(document.getElementById('tx-foreign-rate').value) || 0;
  if (fAmt > 0 && rate > 0) {
    document.getElementById('tx-base-amount').value = (fAmt * rate).toFixed(2);
  }
};

window.fetchLiveExpenseFX = async function(silent = false) {
  const accId = document.getElementById('tx-from-acc')?.value || currentAccountId;
  const acc = accounts.find(a => a.id === accId);
  const baseCur = acc ? acc.currency : 'CAD';
  const foreignCur = document.getElementById('tx-from-currency')?.value || baseCur;
  if (foreignCur === baseCur) return;

  try {
    const res = await fetch(`https://open.er-api.com/v6/latest/${foreignCur}`);
    const data = await res.json();
    const rate = data.rates[baseCur];
    if (rate) {
      document.getElementById('tx-foreign-rate').value = rate.toFixed(4);
      const fAmt = parseFloat(document.getElementById('tx-foreign-amount').value) || 0;
      if (fAmt > 0) {
        document.getElementById('tx-base-amount').value = (fAmt * rate).toFixed(2);
      }
    }
  } catch (e) {
    if (!silent) alert('取得即時匯率失敗，請手動輸入匯率。');
  }
};

// ==========================================================================
// 嚴格隔離的 switchTxTab（杜絕 Transfer 欄位殘留至 Expense）
// ==========================================================================
window.switchTxTab = function(type) {
  currentTxType = type;
  document.querySelectorAll('#modal-type-tabs .type-tab').forEach(tab => {
    tab.classList.toggle('active', tab.innerText.toLowerCase() === type);
  });

  const isTransfer = (type === 'transfer');
  const isExchange = (type === 'exchange');
  const isTransferOrExchange = (isTransfer || isExchange);
  const isAdjust = (type === 'adjust');
  const isExpense = (type === 'expense');
  const isIncome = (type === 'income');
  const isStock = (type === 'buy' || type === 'sell' || type === 'dividend');

  // 1. 轉出 / 帳戶標籤與目標帳戶控制
  const labelFrom = document.getElementById('label-from-acc');
  if (labelFrom) labelFrom.innerText = isTransferOrExchange ? '轉出戶口' : '帳戶';
  
  const targetContainer = document.getElementById('f-group-target-container');
  if (targetContainer) targetContainer.style.display = isTransferOrExchange ? 'block' : 'none';

  // 2. 幣種選單：僅在 Expense、Transfer、Exchange 顯示
  const curGroup = document.getElementById('f-group-tx-currency');
  if (curGroup) {
    curGroup.style.display = (isExpense || isTransferOrExchange) ? 'flex' : 'none';
  }

  // 3. 標題與分類
  const fTitle = document.getElementById('f-group-title');
  if (fTitle) fTitle.style.display = (isExpense || isIncome || isAdjust) ? 'flex' : 'none';

  const fCat = document.getElementById('f-group-category');
  if (fCat) fCat.style.display = (isExpense || isIncome) ? 'flex' : 'none';

  // 4. 股票群組控制
  const fStock = document.getElementById('f-group-stock');
  if (fStock) fStock.style.display = isStock ? 'flex' : 'none';

  const isDiv = (type === 'dividend');
  const sShares = document.getElementById('stock-shares-box');
  const sPrice = document.getElementById('stock-price-box');
  const sComm = document.getElementById('stock-commission-box');
  if (sShares) sShares.style.display = isDiv ? 'none' : 'flex';
  if (sPrice) sPrice.style.display = isDiv ? 'none' : 'flex';
  if (sComm) sComm.style.display = isDiv ? 'none' : 'flex';

  // 5. 核心金額與換匯欄位重設（杜絕 Transfer 欄位殘留至 Expense）
  const fAmount = document.getElementById('f-group-amount');
  const fExchange = document.getElementById('f-group-exchange');
  const fCommission = document.getElementById('f-group-commission');
  const foreignAmtBox = document.getElementById('f-group-foreign-expense');
  const fLatest = document.getElementById('f-group-latest-balance');
  const labelAmt = document.getElementById('label-amount');
  const labelT = document.getElementById('label-title');

  // 先預設隱藏轉帳外匯欄位
  if (fExchange) fExchange.style.display = 'none';
  if (fCommission) fCommission.style.display = 'none';
  if (fLatest) fLatest.style.display = isAdjust ? 'flex' : 'none';

  if (isAdjust) {
    if (fAmount) fAmount.style.display = 'flex';
    if (foreignAmtBox) foreignAmtBox.style.display = 'none';
    if (labelAmt) labelAmt.innerText = '調整金額（正數增加 +，負數減少 -）';
    if (labelT) labelT.innerText = '調整原因';
    const txT = document.getElementById('tx-title');
    if (txT && !txT.value.trim()) txT.value = '餘額調整';
  } else {
    if (labelT) labelT.innerText = '標題 / 商戶';
  }

  if (isTransferOrExchange) {
    if (foreignAmtBox) foreignAmtBox.style.display = 'none';
    populateTransferAccountSelects();
    updateTransferOrExchangeUI();
  } else if (isExpense) {
    handleExpenseCurrencyChange();
  } else if (isIncome) {
    if (fAmount) fAmount.style.display = 'flex';
    if (labelAmt) labelAmt.innerText = '金額';
    if (foreignAmtBox) foreignAmtBox.style.display = 'none';
  } else if (isAdjust) {
    // 【Bug fix】以前冇呢個分支：adjust 會跌落最後 else，啱啱喺上面開返嘅金額欄
    // 即刻又俾人熄返（display:none），所以調整版面完全見唔到金額輸入欄。
    if (fAmount) fAmount.style.display = 'flex';
    if (foreignAmtBox) foreignAmtBox.style.display = 'none';
    if (typeof window.refreshAdjustBalanceUI === 'function') window.refreshAdjustBalanceUI(false);
  } else {
    if (fAmount) fAmount.style.display = 'none';
    if (foreignAmtBox) foreignAmtBox.style.display = 'none';
  }
};

// ==========================================================================
// 調整交易：最新結餘 → 自動計調整金額
// 調整金額 = 最新結餘 − 目前結餘（未計今次呢筆調整）
// 「目前結餘」用現金結餘（getAccountCashBalance，調整本身就係加減現金結餘）；
// 編輯緊一筆舊調整嗰陣，要先扣返嗰筆舊金額，唔好重複計。
// 最新結餘留空 = 唔用自動計，照舊用人手入嘅調整金額（向後相容）。
// ==========================================================================
window.getAdjustBaseBalance = function(accId) {
  const acc = accounts.find(a => a.id === accId);
  if (!acc) return 0;
  let bal = getAccountCashBalance(accId);
  const editingIdEl = document.getElementById('tx-id');
  const editingId = editingIdEl ? editingIdEl.value : '';
  if (editingId) {
    const old = transactions.find(t => t.id === editingId && t.type === 'adjust' && t.accountId === accId);
    if (old) {
      const txCur = old.currency || acc.currency;
      const oldAmt = Number(old.amount) || 0;
      bal -= (txCur === acc.currency) ? oldAmt : convertAmount(oldAmt, txCur, acc.currency);
    }
  }
  return bal;
};

window.refreshAdjustBalanceUI = function(recalcIfLatestFilled = false) {
  const hintEl = document.getElementById('tx-current-balance-hint');
  const labelLatest = document.getElementById('label-latest-balance');
  const accId = document.getElementById('tx-from-acc')?.value || currentAccountId;
  const acc = accounts.find(a => a.id === accId);
  if (!acc) { if (hintEl) hintEl.innerText = ''; return; }
  if (labelLatest) labelLatest.innerText = `最新結餘 (${acc.currency})`;
  const baseBal = window.getAdjustBaseBalance(accId);
  if (hintEl) hintEl.innerText = `目前結餘（未計今次調整）：${fmtCur(baseBal, acc.currency)}`;
  if (recalcIfLatestFilled) window.handleAdjustLatestBalanceInput();
};

window.handleAdjustLatestBalanceInput = function() {
  const latestEl = document.getElementById('tx-latest-balance');
  const amtEl = document.getElementById('tx-amount');
  if (!latestEl || !amtEl) return;
  if (latestEl.value === '' || latestEl.value === null) return; // 留空唔郁金額，保留手動入數
  const latest = parseFloat(latestEl.value);
  if (isNaN(latest)) return;
  const accId = document.getElementById('tx-from-acc')?.value || currentAccountId;
  const baseBal = window.getAdjustBaseBalance(accId);
  amtEl.value = (latest - baseBal).toFixed(2);
};

function populateGroupedAccountSelect(selectEl, selectedId = null, excludeAccId = null) {
  if (!selectEl) return;
  selectEl.innerHTML = '';

  groups.forEach(grp => {
    const grpAccounts = accounts.filter(a => a.groupId === grp.id && a.id !== excludeAccId);
    if (grpAccounts.length === 0) return;

    const optGroup = document.createElement('optgroup');
    optGroup.label = grp.name;

    grpAccounts.forEach(acc => {
      const opt = document.createElement('option');
      opt.value = acc.id;
      opt.innerText = `${acc.name}    ${acc.currency}`;
      if (selectedId === acc.id) opt.selected = true;
      optGroup.appendChild(opt);
    });

    selectEl.appendChild(optGroup);
  });
}

function populateTransferAccountSelects(selectedFromId = null, selectedToId = null) {
  const fromSelect = document.getElementById('tx-from-acc');
  const toSelect = document.getElementById('tx-target-acc');
  if (!fromSelect || !toSelect) return;

  const activeFrom = selectedFromId || fromSelect.value || currentAccountId || (accounts[0] ? accounts[0].id : '');
  populateGroupedAccountSelect(fromSelect, activeFrom, null);
  if (activeFrom) fromSelect.value = activeFrom;

  rebuildToAccountOptions(selectedToId);
}

function rebuildToAccountOptions(preferredToId = null) {
  const fromSelect = document.getElementById('tx-from-acc');
  const toSelect = document.getElementById('tx-target-acc');
  if (!fromSelect || !toSelect) return;

  const currentFromId = fromSelect.value;
  const currentToId = preferredToId || toSelect.value;

  const excludeId = (currentTxType === 'exchange') ? null : currentFromId;
  populateGroupedAccountSelect(toSelect, currentToId, excludeId);

  const availableOptions = Array.from(toSelect.querySelectorAll('option'));
  if (availableOptions.some(opt => opt.value === currentToId)) {
    toSelect.value = currentToId;
  } else if (availableOptions.length > 0) {
    toSelect.value = (currentTxType === 'exchange' && availableOptions.some(opt => opt.value === currentFromId))
      ? currentFromId 
      : availableOptions[0].value;
  }
}

function populateCurrencyOptions(selectEl, selectedCode) {
  if (!selectEl) return;
  selectEl.innerHTML = '';
  SUPPORTED_CURRENCIES.forEach(c => {
    const opt = document.createElement('option');
    opt.value = c.code;
    opt.innerText = c.code;
    if (c.code === selectedCode) opt.selected = true;
    selectEl.appendChild(opt);
  });
  if (selectedCode) selectEl.value = selectedCode;
}

function updateTransferOrExchangeUI() {
  const fromAccId = document.getElementById('tx-from-acc').value;
  const toAccId = document.getElementById('tx-target-acc').value;
  const fromAcc = accounts.find(a => a.id === fromAccId);
  const toAcc = accounts.find(a => a.id === toAccId);

  const fromCurSelect = document.getElementById('tx-from-currency');
  const toCurSelect = document.getElementById('tx-to-currency');

  const fComm = document.getElementById('f-group-commission');
  if (fComm) fComm.style.display = 'flex';

  if (!fromCurSelect.value) {
    populateCurrencyOptions(fromCurSelect, fromAcc?.currency || 'CAD');
  }
  if (!toCurSelect.value) {
    populateCurrencyOptions(toCurSelect, toAcc?.currency || 'CAD');
  }

  const activeFromCur = fromCurSelect.value || fromAcc?.currency || 'CAD';
  const activeToCur = toCurSelect.value || toAcc?.currency || 'CAD';
  const isSameCurrency = (activeFromCur === activeToCur);

  const fAmt = document.getElementById('f-group-amount');
  const fEx = document.getElementById('f-group-exchange');
  const lAmt = document.getElementById('label-amount');
  const lFromAmt = document.getElementById('label-from-amount');
  const lToAmt = document.getElementById('label-to-amount');

  if (currentTxType === 'transfer') {
    if (isSameCurrency) {
      if (fAmt) fAmt.style.display = 'flex';
      if (lAmt) lAmt.innerText = `金額 (${activeFromCur})`;
      if (fEx) fEx.style.display = 'none';
    } else {
      if (fAmt) fAmt.style.display = 'none';
      if (fEx) fEx.style.display = 'flex';
      if (lFromAmt) lFromAmt.innerText = `轉出金額 (${activeFromCur})`;
      if (lToAmt) lToAmt.innerText = `轉入金額 (${activeToCur})`;
    }
  } else if (currentTxType === 'exchange') {
    if (fAmt) fAmt.style.display = 'none';
    if (fEx) fEx.style.display = 'flex';
    if (lFromAmt) lFromAmt.innerText = `轉出金額 (${activeFromCur})`;
    if (lToAmt) lToAmt.innerText = `轉入金額 (${activeToCur})`;
  }
}

window.handleFromAccountChange = function() {
  const fromAccId = document.getElementById('tx-from-acc').value;
  const fromAcc = accounts.find(a => a.id === fromAccId);
  rebuildToAccountOptions();
  
  if (currentTxType === 'expense') {
    populateCurrencyOptions(document.getElementById('tx-from-currency'), fromAcc?.currency || 'CAD');
    handleExpenseCurrencyChange();
  } else if (currentTxType === 'adjust') {
    // 轉咗帳戶：目前結餘跟住轉，最新結餘有填就用新帳戶結餘重算調整金額
    if (typeof window.refreshAdjustBalanceUI === 'function') window.refreshAdjustBalanceUI(true);
  } else {
    populateCurrencyOptions(document.getElementById('tx-from-currency'), fromAcc?.currency || 'CAD');
    updateTransferOrExchangeUI();
    syncExchangeValuesOnAccountChange();
  }
};

window.handleToAccountChange = function() {
  const toAccId = document.getElementById('tx-target-acc').value;
  const toAcc = accounts.find(a => a.id === toAccId);
  populateCurrencyOptions(document.getElementById('tx-to-currency'), toAcc?.currency || 'CAD');
  updateTransferOrExchangeUI();
  syncExchangeValuesOnAccountChange();
};

window.handleFromCurrencyChange = function() {
  updateTransferOrExchangeUI();
  syncExchangeValuesOnAccountChange();
};

window.handleToCurrencyChange = function() {
  updateTransferOrExchangeUI();
  syncExchangeValuesOnAccountChange();
};

async function syncExchangeValuesOnAccountChange() {
  const fromVal = parseFloat(document.getElementById('tx-from-amount').value);
  const toVal = parseFloat(document.getElementById('tx-to-amount').value);
  const rateVal = parseFloat(document.getElementById('tx-exchange-rate').value);

  if ((toVal && toVal > 0) || (rateVal && rateVal > 0)) {
    if (fromVal > 0 && toVal > 0) {
      document.getElementById('tx-exchange-rate').value = (toVal / fromVal).toFixed(4);
    }
    return;
  }

  if (fromVal && fromVal > 0) {
    await fetchLiveExchangeRate(false);
  }
}

// ==========================================================================
// 交易儲存（安全加固與向後相容）
// ==========================================================================
window.saveTransaction = function() {
  const id = document.getElementById('tx-id').value;
  const date = normalizeDateString(document.getElementById('tx-date').value);
  const isPending = document.getElementById('tx-is-pending').checked;
  const isPaidEl = document.getElementById('tx-is-paid');
  const isPaid = isPaidEl ? isPaidEl.checked : false;
  
  const activeAccountId = document.getElementById('tx-from-acc').value || currentAccountId || (accounts[0] ? accounts[0].id : '');
  const activeAcc = accounts.find(a => a.id === activeAccountId);
  const baseCur = activeAcc ? activeAcc.currency : 'CAD';

  let txData = { 
    id: id || 'tx-' + Date.now(), 
    type: currentTxType, 
    accountId: activeAccountId, 
    currency: baseCur,
    date, 
    isPending,
    isPaid
  };

  if (currentTxType === 'adjust') {
    // 最新結餘有填就以佢為準重算一次（防轉帳戶／手改金額後金額欄未更新）；留空先用手入金額
    const latestEl = document.getElementById('tx-latest-balance');
    const latestRaw = latestEl ? latestEl.value : '';
    let adjAmt;
    if (latestRaw !== '' && latestRaw !== null) {
      const latest = parseFloat(latestRaw);
      if (isNaN(latest)) { alert('請填寫有效最新結餘！'); return false; }
      adjAmt = parseFloat((latest - window.getAdjustBaseBalance(activeAccountId)).toFixed(2));
      const amtEl = document.getElementById('tx-amount');
      if (amtEl) amtEl.value = adjAmt.toFixed(2);
    } else {
      adjAmt = parseFloat(document.getElementById('tx-amount').value);
    }
    if (isNaN(adjAmt)) { alert('請填寫有效調整金額！'); return false; }
    const title = document.getElementById('tx-title').value.trim() || '餘額調整';
    txData = { ...txData, title, amount: adjAmt };
  } else if (currentTxType === 'expense') {
    const title = document.getElementById('tx-title').value.trim() || '未命名支出';
    const categoryId = document.getElementById('tx-category').value;
    const chosenCur = document.getElementById('tx-from-currency')?.value || baseCur;

    if (chosenCur !== baseCur) {
      const foreignAmt = parseFloat(document.getElementById('tx-foreign-amount').value) || 0;
      const baseAmt = parseFloat(document.getElementById('tx-base-amount').value) || 0;
      const rate = parseFloat(document.getElementById('tx-foreign-rate').value) || (foreignAmt > 0 ? (baseAmt / foreignAmt) : 1);
      const comm = parseFloat(document.getElementById('tx-expense-commission').value) || 0;

      if (baseAmt <= 0 && foreignAmt <= 0) { alert('請填寫有效金額！'); return; }

      txData = {
        ...txData,
        title,
        categoryId,
        amount: baseAmt,              // 扣除本幣核心金額
        currency: baseCur,            // 基準幣種
        foreignAmount: foreignAmt,    // 原始外幣金額
        foreignCurrency: chosenCur,  // 外幣代號
        rate: rate,                   // 匯率
        commission: comm              // 海外手續費
      };
    } else {
      const amount = parseFloat(document.getElementById('tx-amount').value) || 0;
      if (amount <= 0) { alert('請填寫有效金額！'); return; }
      txData = {
        ...txData,
        title,
        categoryId,
        amount: amount,
        currency: baseCur,
        commission: 0
      };
    }
  } else if (currentTxType === 'income') {
    const title = document.getElementById('tx-title').value.trim() || '未命名收入';
    const amount = parseFloat(document.getElementById('tx-amount').value);
    const categoryId = document.getElementById('tx-category').value;
    if (isNaN(amount) || amount <= 0) { alert('請填寫有效金額！'); return false; }
    txData = { ...txData, title, amount, categoryId };
  } else if (currentTxType === 'transfer') {
    const toAccountId = document.getElementById('tx-target-acc').value;
    if (!activeAccountId || !toAccountId || activeAccountId === toAccountId) {
      alert('轉出與轉入帳戶不能相同！');
      return false;
    }

    const fromAcc = accounts.find(a => a.id === activeAccountId);
    const toAcc = accounts.find(a => a.id === toAccountId);
    
    const fromCur = document.getElementById('tx-from-currency').value || fromAcc.currency;
    const toCur = document.getElementById('tx-to-currency').value || toAcc.currency;
    const isDiffCurrency = (fromCur !== toCur);
    const commission = parseFloat(document.getElementById('tx-commission').value) || 0;

    let amount = 0;
    let toAmount = 0;
    let rate = 1;

    if (!isDiffCurrency) {
      amount = parseFloat(document.getElementById('tx-amount').value);
      toAmount = amount;
      rate = 1;
    } else {
      amount = parseFloat(document.getElementById('tx-from-amount').value);
      toAmount = parseFloat(document.getElementById('tx-to-amount').value);
      rate = parseFloat(document.getElementById('tx-exchange-rate').value) || (toAmount / amount);
    }

    if (isNaN(amount) || amount <= 0 || isNaN(toAmount) || toAmount <= 0) {
      alert('請填寫有效轉帳金額！');
      return false;
    }

    txData = {
      ...txData,
      toAccountId,
      amount,
      toAmount,
      rate,
      commission,
      currency: fromCur,
      toCurrency: toCur,
      title: `轉帳至 ${toAcc ? toAcc.name : ''}`
    };

  } else if (currentTxType === 'exchange') {
    const toAccountId = document.getElementById('tx-target-acc').value || activeAccountId;
    const fromAmt = parseFloat(document.getElementById('tx-from-amount').value);
    const toAmt = parseFloat(document.getElementById('tx-to-amount').value);
    const rate = parseFloat(document.getElementById('tx-exchange-rate').value) || (toAmt / fromAmt);
    const commission = parseFloat(document.getElementById('tx-commission').value) || 0;
    const fromCurrency = document.getElementById('tx-from-currency').value;
    const toCurrency = document.getElementById('tx-to-currency').value;

    if (isNaN(fromAmt) || isNaN(toAmt) || fromAmt <= 0 || toAmt <= 0) {
      alert('請填寫完整且有效的兌換金額！');
      return false;
    }
    if (fromCurrency === toCurrency && activeAccountId === toAccountId) {
      alert('同帳戶兌換之轉出與轉入幣種不能相同！');
      return false;
    }

    const toAcc = accounts.find(a => a.id === toAccountId);
    const isSameAcc = (activeAccountId === toAccountId);
    const title = isSameAcc 
      ? `貨幣兌換 (${fromCurrency} ➔ ${toCurrency})`
      : `兌換至 ${toAcc ? toAcc.name : ''}`;

    txData = { 
      ...txData, 
      toAccountId, 
      amount: fromAmt, 
      toAmount: toAmt, 
      rate, 
      commission,
      currency: fromCurrency,
      toCurrency: toCurrency,
      title
    };
  } else if (currentTxType === 'buy' || currentTxType === 'sell') {
    const symbol = document.getElementById('tx-stock-symbol').value.trim().toUpperCase();
    const shares = parseFloat(document.getElementById('tx-stock-shares').value);
    const price = parseFloat(document.getElementById('tx-stock-price').value);
    const amount = parseFloat(document.getElementById('tx-stock-total').value);
    const commission = parseFloat(document.getElementById('tx-stock-commission').value) || 0;
    if (!symbol || isNaN(shares) || isNaN(price) || isNaN(amount)) { alert('請填寫完整股票明細！'); return false; }
    txData = { ...txData, symbol, shares, price, amount, commission };

    if (currentTxType === 'buy' && symbol) {
      const knownSymbols = Object.keys(stockPriceCache);
      if (!knownSymbols.includes(symbol)) {
        window.pendingNewSymbols = window.pendingNewSymbols || [];
        if (!window.pendingNewSymbols.includes(symbol)) {
          window.pendingNewSymbols.push(symbol);
        }
      }
    }
  } else if (currentTxType === 'dividend') {
    const symbol = document.getElementById('tx-stock-symbol').value.trim().toUpperCase();
    const amount = parseFloat(document.getElementById('tx-stock-total').value);
    if (!symbol || isNaN(amount) || amount <= 0) { alert('請填寫股票代號及派息金額！'); return false; }
    txData = { ...txData, symbol, amount };
  }

  if (id) {
    const idx = transactions.findIndex(t => t.id === id);
    if (idx !== -1) transactions[idx] = txData;
  } else {
    transactions.push(txData);
  }

  saveData(txData.id);
  return true;
};

window.deleteCurrentTx = function() {
  const id = document.getElementById('tx-id').value;
  if (!id) return;

  const txToDelete = transactions.find(t => t.id === id);
  if (txToDelete && txToDelete.linkedTxId) {
    transactions = transactions.filter(t => t.id !== id && t.id !== txToDelete.linkedTxId);
  } else {
    transactions = transactions.filter(t => t.id !== id);
  }

  // 先記低 delete op（連 linked 交易嗰筆）：就算之後 push 失敗 + 重開 app，刪除都唔會翻生
  if (window.notePendingTxDelete) {
    window.notePendingTxDelete(id);
    if (txToDelete && txToDelete.linkedTxId) window.notePendingTxDelete(txToDelete.linkedTxId);
  }

  saveData(id);
};

window.handleExchangeInput = function(source) {
  const from = parseFloat(document.getElementById('tx-from-amount').value);
  const to = parseFloat(document.getElementById('tx-to-amount').value);
  const rateInput = document.getElementById('tx-exchange-rate');
  const rate = parseFloat(rateInput.value);

  if (source === 'from' || source === 'to') {
    if (from > 0 && to > 0) {
      rateInput.value = (to / from).toFixed(4);
    }
  } else if (source === 'rate') {
    if (from > 0 && rate > 0) {
      document.getElementById('tx-to-amount').value = (from * rate).toFixed(2);
    }
  }
};

window.fetchLiveExchangeRate = async function(isManualClick = false) {
  const fromCur = document.getElementById('tx-from-currency').value || 'CAD';
  const toCur = document.getElementById('tx-to-currency').value || 'CAD';

  const fromVal = parseFloat(document.getElementById('tx-from-amount').value);
  const toVal = parseFloat(document.getElementById('tx-to-amount').value);
  const rateVal = parseFloat(document.getElementById('tx-exchange-rate').value);

  if (!isManualClick && ((toVal && toVal > 0) || (rateVal && rateVal > 0))) {
    return;
  }

  try {
    const res = await fetch(`https://open.er-api.com/v6/latest/${fromCur}`);
    const data = await res.json();
    const rate = data.rates[toCur];
    if (rate) {
      document.getElementById('tx-exchange-rate').value = rate.toFixed(4);
      if (fromVal > 0) {
        document.getElementById('tx-to-amount').value = (fromVal * rate).toFixed(2);
      }
    }
  } catch (e) {
    if (isManualClick) alert('取得匯率失敗，請手動輸入。');
  }
};

function calcStockTotal() {
  const shares = parseFloat(document.getElementById('tx-stock-shares').value) || 0;
  const price = parseFloat(document.getElementById('tx-stock-price').value) || 0;
  document.getElementById('tx-stock-total').value = (shares * price).toFixed(2);
}

window.handleMainScroll = function(el) {
  const btn = document.getElementById('btn-back-to-top');
  if (!btn) return;
  if (el.scrollTop > 280) {
    btn.style.display = 'flex';
  } else {
    btn.style.display = 'none';
  }
};

window.scrollToTop = function() {
  const el = document.getElementById('main-detail-scroll');
  if (el) el.scrollTo({ top: 0, behavior: 'smooth' });
};

window.changeBaseCurrency = function(cur) {
  baseCurrency = cur;
  localStorage.setItem('wiz_base_currency', baseCurrency);
  updateFXRates(baseCurrency);
  renderApp();
};

window.saveCloudConfigFromSettings = function() {
  const url = document.getElementById('setting-cloud-url').value.trim();
  SCRIPT_URL = url;
  localStorage.setItem('wiz_gas_url', SCRIPT_URL);
  alert('已更新 Google Sheets URL 並嘗試同步！');
  manualSyncTrigger();
};

window.switchCatViewType = function(type) {
  currentCatSettingsTab = type;
  const tabExp = document.getElementById('tab-cat-exp');
  const tabInc = document.getElementById('tab-cat-inc');
  if (tabExp) tabExp.classList.toggle('active', type === 'expense');
  if (tabInc) tabInc.classList.toggle('active', type === 'income');
  renderCategoryTree();
};

window.toggleCatParentCollapse = function(parentId) {
  collapsedCatParents[parentId] = !collapsedCatParents[parentId];
  localStorage.setItem('wiz_collapsed_cats', JSON.stringify(collapsedCatParents));
  renderCategoryTree();
};

function renderCategoryTree() {
  const container = document.getElementById('cat-tree-container');
  if (!container) return;
  container.innerHTML = '';
  const parents = categories.filter(c => c.flowType === currentCatSettingsTab && !c.parentId);

  parents.forEach(p => {
    const children = categories.filter(c => c.parentId === p.id);
    const isCollapsed = !!collapsedCatParents[p.id];
    const item = document.createElement('div');
    item.className = 'cat-tree-item';

    let childRows = '';
    children.forEach(ch => {
      childRows += `
        <div class="cat-child-row">
          <span style="display:inline-flex;align-items:center;gap:8px;"><span class="cat-icon-tile-sm">${catIcon(ch, 15)}</span>${ch.name}</span>
          <button class="btn-action btn-secondary" style="padding: 2px 7px; font-size: 11px;" onclick="openEditCategoryModal('${ch.id}')">${uiIcon('pencil', 12)}</button>
        </div>
      `;
    });

    item.innerHTML = `
      <div class="cat-parent-row">
        <div onclick="toggleCatParentCollapse('${p.id}')" style="display: flex; align-items: center; gap: 6px; user-select: none;">
          <span style="font-size: 10px; transition: transform 0.2s; ${isCollapsed ? 'transform: rotate(-90deg);' : ''}">▼</span>
          <span style="display:inline-flex;align-items:center;gap:8px;"><span class="cat-icon-tile-sm">${catIcon(p, 15)}</span>${p.name}</span>
          <span style="font-size: 11px; color: var(--text-muted);">(${children.length})</span>
        </div>
        <div style="display: flex; gap: 5px;">
          <button class="btn-action btn-secondary" style="padding: 2px 7px; font-size: 11px;" onclick="openAddCategoryModal('${p.id}')">+ 子類別</button>
          <button class="btn-action btn-secondary" style="padding: 2px 7px; font-size: 11px;" onclick="openEditCategoryModal('${p.id}')">${uiIcon('pencil', 12)}</button>
        </div>
      </div>
      ${children.length > 0 ? `<div class="cat-child-list" style="display: ${isCollapsed ? 'none' : 'block'};">${childRows}</div>` : ''}
    `;
    container.appendChild(item);
  });
}

window.openAddCategoryModal = function(parentId = null) {
  document.getElementById('edit-cat-id').value = '';
  document.getElementById('edit-cat-parent-id').value = parentId || '';
  document.getElementById('edit-cat-flow-type').value = currentCatSettingsTab;
  document.getElementById('cat-edit-modal-title').innerText = parentId ? '新增子類別' : '新增父類別';
  document.getElementById('edit-cat-name').value = '';
  document.getElementById('edit-cat-icon').value = '🏷️';
  document.getElementById('btn-delete-cat').style.display = 'none';
  openModal('cat-edit-modal');
};

window.openEditCategoryModal = function(catId) {
  const cat = categories.find(c => c.id === catId);
  if (!cat) return;
  document.getElementById('edit-cat-id').value = cat.id;
  document.getElementById('edit-cat-parent-id').value = cat.parentId || '';
  document.getElementById('edit-cat-flow-type').value = cat.flowType;
  document.getElementById('cat-edit-modal-title').innerText = '編輯分類';
  document.getElementById('edit-cat-name').value = cat.name;
  document.getElementById('edit-cat-icon').value = cat.icon || '🏷️';
  document.getElementById('btn-delete-cat').style.display = 'inline-block';
  openModal('cat-edit-modal');
};

window.saveCategory = function() {
  const id = document.getElementById('edit-cat-id').value;
  const parentId = document.getElementById('edit-cat-parent-id').value || null;
  const flowType = document.getElementById('edit-cat-flow-type').value;
  const name = document.getElementById('edit-cat-name').value.trim();
  const icon = document.getElementById('edit-cat-icon').value.trim() || '🏷️';

  if (!name) { alert('請填寫分類名稱！'); return; }

  if (id) {
    const idx = categories.findIndex(c => c.id === id);
    if (idx !== -1) categories[idx] = { ...categories[idx], name, icon };
  } else {
    categories.push({ id: 'cat-' + Date.now(), flowType, name, icon, parentId });
  }

  closeModal('cat-edit-modal');
  saveData();
  renderCategoryTree();
};

window.deleteCurrentCategory = function() {
  const id = document.getElementById('edit-cat-id').value;
  const hasChildren = categories.some(c => c.parentId === id);
  if (hasChildren) { alert('此父類別下尚有子類別，請先刪除子類別！'); return; }
  if (!confirm('確定刪除此分類？')) return;
  categories = categories.filter(c => c.id !== id);
  closeModal('cat-edit-modal');
  saveData();
  renderCategoryTree();
};

window.openReportModal = function() {
  document.getElementById('report-modal-title').innerText = `Net Worth Over Time (${baseCurrency})`;
  openModal('report-modal');
  renderNetWorthChart();
};

function renderNetWorthChart() {
  const sortedTxs = [...transactions].sort((a,b) => new Date(a.date) - new Date(b.date));
  const dates = [];
  const netWorthValues = [];
  
  let runningNetWorth = accounts.reduce((sum, a) => {
    return sum + convertAmount(Number(a.initialBalance || 0), a.currency || 'CAD', baseCurrency);
  }, 0);

  sortedTxs.forEach(t => {
    const acc = accounts.find(a => a.id === t.accountId);
    const cur = t.currency || (acc ? acc.currency : 'CAD') || 'CAD';

    if (t.type === 'adjust') {
      runningNetWorth += convertAmount(Number(t.amount), cur, baseCurrency);
    } else if (t.type === 'income' || t.type === 'dividend') {
      runningNetWorth += convertAmount(Number(t.amount), cur, baseCurrency);
    } else if (t.type === 'expense') {
      const comm = Number(t.commission) || 0;
      runningNetWorth -= convertAmount(Number(t.amount) + comm, cur, baseCurrency);
    } else if (t.type === 'transfer' && t.commission) {
      runningNetWorth -= convertAmount(Number(t.commission), cur, baseCurrency);
    } else if (t.type === 'buy') {
      runningNetWorth -= convertAmount(Number(t.commission) || 0, cur, baseCurrency);
    } else if (t.type === 'sell') {
      runningNetWorth -= convertAmount(Number(t.commission) || 0, cur, baseCurrency);
    } else if (t.type === 'exchange' && t.commission) {
      runningNetWorth -= convertAmount(Number(t.commission), cur, baseCurrency);
    }

    dates.push(normalizeDateString(t.date));
    netWorthValues.push(runningNetWorth);
  });

  if (dates.length === 0) {
    dates.push(new Date().toISOString().split('T')[0]);
    netWorthValues.push(runningNetWorth);
  }

  const chartEl = document.getElementById('netWorthChart');
  if (!chartEl) return;
  const ctx = chartEl.getContext('2d');
  if (chartInstance) chartInstance.destroy();

  chartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels: dates,
      datasets: [{
        label: `Net Worth (${baseCurrency})`,
        data: netWorthValues,
        borderColor: '#2B5C8F',
        backgroundColor: 'rgba(208, 225, 253, 0.4)',
        fill: true,
        tension: 0.35,
        pointRadius: 4
      }]
    },
    options: {
      responsive: true,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { display: false } },
        // 移除走勢圖 Y 軸刻度硬編碼之 $ 符號
        y: { ticks: { callback: v => v.toLocaleString() } }
      }
    }
  });
}

window.openModal = function(id) { 
  const modal = document.getElementById(id);
  if (modal) modal.classList.add('open'); 
};

window.closeModal = function(id) { 
  const modal = document.getElementById(id);
  if (modal) modal.classList.remove('open'); 
};

function populateGroupSelect(selectedId = null) {
  const select = document.getElementById('acc-group-id');
  if (!select) return;
  select.innerHTML = '';
  groups.forEach(grp => {
    const opt = document.createElement('option');
    opt.value = grp.id;
    opt.innerText = grp.name;
    if (selectedId === grp.id) opt.selected = true;
    select.appendChild(opt);
  });
}

window.openAccountModal = function() {
  if (groups.length === 0) { alert('請先建立至少一個 Account Group！'); return; }
  populateGroupSelect();
  document.getElementById('acc-id').value = '';
  document.getElementById('account-modal-title').innerText = '新增帳戶';
  document.getElementById('acc-name').value = '';
  document.getElementById('acc-type').value = 'checking';
  document.getElementById('acc-currency').value = baseCurrency;
  document.getElementById('acc-initial-balance').value = '0';
  document.getElementById('btn-delete-acc').style.display = 'none';
  openModal('account-modal');
};

window.openEditAccountModal = function() {
  const acc = accounts.find(a => a.id === currentAccountId);
  if (!acc) return;
  populateGroupSelect(acc.groupId);
  document.getElementById('acc-id').value = acc.id;
  document.getElementById('account-modal-title').innerText = '編輯帳戶';
  document.getElementById('acc-name').value = acc.name;
  document.getElementById('acc-type').value = acc.type;
  document.getElementById('acc-currency').value = acc.currency || 'CAD';
  document.getElementById('acc-initial-balance').value = acc.initialBalance;
  document.getElementById('btn-delete-acc').style.display = 'inline-block';
  openModal('account-modal');
};

window.saveAccount = function() {
  const id = document.getElementById('acc-id').value;
  const name = document.getElementById('acc-name').value.trim();
  const groupId = document.getElementById('acc-group-id').value;
  const type = document.getElementById('acc-type').value;
  const currency = document.getElementById('acc-currency').value;
  const initialBalance = parseFloat(document.getElementById('acc-initial-balance').value) || 0;

  if (!name) { alert('請填寫帳戶名稱！'); return; }

  if (id) {
    const index = accounts.findIndex(a => a.id === id);
    if (index !== -1) accounts[index] = { ...accounts[index], name, groupId, type, currency, initialBalance };
  } else {
    const newId = 'acc-' + Date.now();
    accounts.push({ id: newId, name, groupId, type, currency, initialBalance });
    currentAccountId = newId;
  }

  closeModal('account-modal');
  saveData();
};

window.deleteCurrentAccount = function() {
  const id = document.getElementById('acc-id').value;
  if (!confirm('確定刪除呢個帳戶？連帶交易亦會被刪除！')) return;
  accounts = accounts.filter(a => a.id !== id);
  transactions = transactions.filter(t => t.accountId !== id && t.toAccountId !== id);
  currentAccountId = accounts.length > 0 ? accounts[0].id : null;
  closeModal('account-modal');
  saveData();
};

window.openGroupModal = function() {
  const modal = document.getElementById('group-modal');
  if (!modal) {
    console.error('找不到 #group-modal 元素');
    return;
  }
  document.getElementById('group-id').value = '';
  document.getElementById('group-modal-title').innerText = '新增帳戶分組';
  document.getElementById('group-name').value = '';
  
  const curSelect = document.getElementById('group-currency');
  if (curSelect) {
    curSelect.value = (typeof baseCurrency !== 'undefined' ? baseCurrency : 'CAD');
  }
  
  initColorSwatches('pink');
  
  const delBtn = document.getElementById('btn-delete-group');
  if (delBtn) delBtn.style.display = 'none';
  
  openModal('group-modal');
};

window.openEditGroupModal = function(grpId) {
  const grp = groups.find(g => g.id === grpId);
  if (!grp) return;
  document.getElementById('group-id').value = grp.id;
  document.getElementById('group-modal-title').innerText = '編輯帳戶分組';
  document.getElementById('group-name').value = grp.name;
  
  const curSelect = document.getElementById('group-currency');
  if (curSelect) {
    curSelect.value = grp.currency || (typeof baseCurrency !== 'undefined' ? baseCurrency : 'CAD');
  }
  
  initColorSwatches(grp.theme || 'pink');
  
  const delBtn = document.getElementById('btn-delete-group');
  if (delBtn) delBtn.style.display = 'inline-block';
  
  openModal('group-modal');
};

window.saveGroup = function() {
  const id = document.getElementById('group-id').value;
  const name = document.getElementById('group-name').value.trim();
  const currency = document.getElementById('group-currency').value;
  const theme = document.getElementById('group-theme').value || 'pink';
  
  if (!name) {
    alert('請填寫分組名稱！');
    return;
  }
  
  if (id) {
    const idx = groups.findIndex(g => g.id === id);
    if (idx !== -1) groups[idx] = { ...groups[idx], name, currency, theme };
  } else {
    groups.push({ id: 'grp-' + Date.now(), name, currency, theme });
  }
  
  closeModal('group-modal');
  saveData();
};

window.deleteCurrentGroup = function() {
  const id = document.getElementById('group-id').value;
  const hasAccounts = accounts.some(a => a.groupId === id);
  if (hasAccounts) {
    alert('此分組內仍有帳戶，請先將帳戶移至其他分組再刪除！');
    return;
  }
  if (!confirm('確定刪除呢個分組？')) return;
  groups = groups.filter(g => g.id !== id);
  closeModal('group-modal');
  saveData();
};

// ==========================================================================
// 底部安全初始化區塊
// ==========================================================================
try {
  if (typeof initCurrencyDropdowns === 'function') initCurrencyDropdowns();
  if (typeof updateFXRates === 'function') updateFXRates(typeof baseCurrency !== 'undefined' ? baseCurrency : 'CAD');
  if (typeof window.renderAccountsView === 'function') window.renderAccountsView();
  if (typeof renderApp === 'function') renderApp();

  const savedGasUrl = localStorage.getItem('wiz_gas_url') || "";
  if (savedGasUrl && typeof manualSyncTrigger === 'function') {
    manualSyncTrigger();
  } else if (typeof updateSyncStatusUI === 'function') {
    updateSyncStatusUI();
  }
} catch (e) {
  console.error('初始化失敗：', e);
}