(function (global) {
  'use strict';

  const BFF = (global.BFF = global.BFF || {});

  const STORAGE_KEY = 'bff_chengdu_trip_state_v1';
  const SETTINGS_KEY = 'bff_chengdu_trip_settings_v1';
  const OFFLINE_QUEUE_KEY = 'bff_chengdu_trip_offline_queue_v1';

  let state = null;
  let settings = null;
  const listeners = [];

  function uid(prefix) {
    return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  }

  const DEFAULT_SUPABASE_URL = 'https://zircfwchexloehmkfgtu.supabase.co';
  const DEFAULT_SUPABASE_KEY = 'sb_publishable_5tSunMMjoaT01aA0Gi6sMw_GmozUxeM';

  function loadSettings() {
    const defaults = {
      currentMember: 'Pei Kiak',
      googleMapsApiKey: '',
      supabaseUrl: DEFAULT_SUPABASE_URL,
      supabaseAnonKey: DEFAULT_SUPABASE_KEY,
      displayCurrency: 'SGD'
    };
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const merged = Object.assign({}, defaults, parsed);
        if (!merged.supabaseUrl) merged.supabaseUrl = DEFAULT_SUPABASE_URL;
        if (!merged.supabaseAnonKey) merged.supabaseAnonKey = DEFAULT_SUPABASE_KEY;
        return merged;
      }
    } catch (e) {
      // ignore storage errors
    }
    return defaults;
  }

  function saveSettings(next) {
    settings = Object.assign({}, settings || loadSettings(), next);
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch (e) {
      // ignore
    }
    notify();
  }

  function getSettings() {
    if (!settings) settings = loadSettings();
    return settings;
  }

  function normalizeState(raw) {
    const base = BFF.createInitialState();
    if (!raw || typeof raw !== 'object') return base;
    const merged = Object.assign({}, base, raw);
    merged.flights = {
      outbound: Object.assign({}, base.flights.outbound, (raw.flights && raw.flights.outbound) || {}),
      inbound: Object.assign({}, base.flights.inbound, (raw.flights && raw.flights.inbound) || {})
    };
    merged.itinerary = Object.assign({}, base.itinerary, raw.itinerary || {});
    BFF.TRIP_DAYS.forEach(function (d) {
      if (!Array.isArray(merged.itinerary[d.key])) merged.itinerary[d.key] = [];
    });
    if (!Array.isArray(merged.expenses)) merged.expenses = [];
    if (!Array.isArray(merged.settledTransfers)) merged.settledTransfers = [];
    if (!Array.isArray(merged.hotels)) merged.hotels = [];
    if (!Array.isArray(merged.checklist)) merged.checklist = base.checklist;
    if (!Array.isArray(merged.history)) merged.history = [];
    if (!(Number(merged.exchangeRate) > 0)) merged.exchangeRate = 5.5;
    return merged;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        state = normalizeState(JSON.parse(raw));
        return state;
      }
    } catch (e) {
      // ignore
    }
    state = BFF.createInitialState();
    persistLocal();
    return state;
  }

  function persistLocal() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      // ignore quota errors
    }
  }

  function getState() {
    if (!state) loadState();
    return state;
  }

  function subscribe(fn) {
    listeners.push(fn);
    return function () {
      const idx = listeners.indexOf(fn);
      if (idx !== -1) listeners.splice(idx, 1);
    };
  }

  function notify() {
    listeners.forEach(function (fn) {
      try {
        fn(state, getSettings());
      } catch (e) {
        console.error('State listener error:', e);
      }
    });
  }

  function getOfflineQueue() {
    try {
      const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function setOfflineQueue(q) {
    try {
      localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(q));
    } catch (e) {
      // ignore
    }
  }

  function enqueueOfflineChange(summary) {
    const q = getOfflineQueue();
    q.push({
      id: uid('q'),
      summary: summary,
      timestamp: new Date().toISOString()
    });
    setOfflineQueue(q);
  }

  function clearOfflineQueue() {
    setOfflineQueue([]);
  }

  /**
   * 统一修改状态入口：自动记录修改历史 + 自动保存本地 + 触发云端同步
   */
  function mutate(mutatorFn, historyMessage) {
    const current = getState();
    mutatorFn(current);
    current.updatedAt = new Date().toISOString();

    if (historyMessage) {
      const actor = getSettings().currentMember || 'Pei Kiak';
      current.history.unshift({
        id: uid('hist'),
        actor: actor,
        time: new Date().toISOString(),
        detail: historyMessage
      });
      if (current.history.length > 80) {
        current.history = current.history.slice(0, 80);
      }
    }

    persistLocal();
    notify();

    if (BFF.sync && typeof BFF.sync.schedulePush === 'function') {
      if (navigator.onLine) {
        BFF.sync.schedulePush(historyMessage || '更新资料');
      } else {
        enqueueOfflineChange(historyMessage || '离线更新资料');
      }
    }
  }

  /**
   * 从远程同步或备份恢复时合并数据（尽量避免覆盖其他成员的新增记录）
   */
  function replaceState(newState, logMessage) {
    state = normalizeState(newState);
    if (logMessage) {
      state.history.unshift({
        id: uid('hist'),
        actor: getSettings().currentMember || 'Pei Kiak',
        time: new Date().toISOString(),
        detail: logMessage
      });
    }
    persistLocal();
    notify();
  }

  function mergeById(localArr, remoteArr) {
    const map = {};
    (remoteArr || []).forEach(function (item) {
      if (item && item.id) map[item.id] = item;
    });
    (localArr || []).forEach(function (item) {
      if (item && item.id) {
        const existing = map[item.id];
        if (!existing || (item.updatedAt && (!existing.updatedAt || item.updatedAt > existing.updatedAt))) {
          map[item.id] = item;
        }
      }
    });
    return Object.keys(map).map(function (k) { return map[k]; });
  }

  function mergeWithRemote(remoteState) {
    const local = getState();
    const remote = normalizeState(remoteState);
    if (!getOfflineQueue().length) {
      // 没有本地未同步的离线修改时，直接采用云端最新
      replaceState(remote);
      return;
    }
    // 有离线修改时，按记录 ID 安全合并
    const merged = normalizeState(remote);
    BFF.TRIP_DAYS.forEach(function (d) {
      merged.itinerary[d.key] = mergeById(local.itinerary[d.key], remote.itinerary[d.key]);
    });
    merged.expenses = mergeById(local.expenses, remote.expenses);
    merged.hotels = mergeById(local.hotels, remote.hotels);
    merged.checklist = mergeById(local.checklist, remote.checklist);
    merged.settledTransfers = mergeById(local.settledTransfers, remote.settledTransfers);
    merged.history = mergeById(local.history, remote.history)
      .sort(function (a, b) { return (b.time || '').localeCompare(a.time || ''); })
      .slice(0, 80);
    merged.updatedAt = new Date().toISOString();
    replaceState(merged);
  }

  BFF.store = {
    uid: uid,
    loadState: loadState,
    getState: getState,
    getSettings: getSettings,
    saveSettings: saveSettings,
    mutate: mutate,
    replaceState: replaceState,
    mergeWithRemote: mergeWithRemote,
    subscribe: subscribe,
    getOfflineQueue: getOfflineQueue,
    clearOfflineQueue: clearOfflineQueue,
    STORAGE_KEY: STORAGE_KEY
  };
})(window);
