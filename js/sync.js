(function (global) {
  'use strict';

  const BFF = (global.BFF = global.BFF || {});

  const TRIP_ROW_ID = 'bff-chengdu-2027';

  let client = null;
  let currentUser = null;
  let channel = null;
  let pushTimer = null;
  let status = {
    mode: 'local', // local | offline | auth_required | synced | syncing | error
    message: '本地自动保存',
    email: ''
  };
  const statusListeners = [];

  function setStatus(next) {
    status = Object.assign({}, status, next);
    statusListeners.forEach(function (fn) {
      try { fn(status); } catch (e) {}
    });
  }

  function onStatusChange(fn) {
    statusListeners.push(fn);
    fn(status);
  }

  function getStatus() {
    return status;
  }

  function isConfigured() {
    const s = BFF.store.getSettings();
    return Boolean(s.supabaseUrl && s.supabaseAnonKey);
  }

  async function init() {
    if (!navigator.onLine) {
      setStatus({ mode: 'offline', message: '离线模式（恢复网络后自动同步）' });
      return;
    }
    const s = BFF.store.getSettings();
    if (!s.supabaseUrl || !s.supabaseAnonKey) {
      setStatus({ mode: 'local', message: '本地自动保存（未连接云端）', email: '' });
      return;
    }
    if (!global.supabase || typeof global.supabase.createClient !== 'function') {
      setStatus({ mode: 'local', message: '本地模式（云端 SDK 未加载）' });
      return;
    }

    try {
      const cleanUrl = s.supabaseUrl.trim().replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
      client = global.supabase.createClient(cleanUrl, s.supabaseAnonKey.trim());
      const res = await client.auth.getSession();
      const session = res && res.data && res.data.session;
      if (session && session.user) {
        currentUser = session.user;
        setStatus({ mode: 'syncing', message: '正在同步云端资料...', email: currentUser.email || '' });
        await pullAndSubscribe();
      } else {
        currentUser = null;
        setStatus({ mode: 'auth_required', message: '云端已配置 · 请登录三人账号', email: '' });
      }
    } catch (err) {
      setStatus({ mode: 'error', message: '云端连接失败：' + (err.message || err) });
    }
  }

  async function signIn(email, password) {
    if (!client) await init();
    if (!client) throw new Error('请先在设置中填写 Supabase URL 和 Anon Key');
    const res = await client.auth.signInWithPassword({ email: email.trim(), password: password });
    if (res.error) throw res.error;
    currentUser = res.data.user;
    setStatus({ mode: 'syncing', message: '登录成功，正在同步...', email: currentUser.email || '' });
    await pullAndSubscribe();
    return currentUser;
  }

  async function signOut() {
    if (channel && client) {
      try { await client.removeChannel(channel); } catch (e) {}
      channel = null;
    }
    if (client) {
      try { await client.auth.signOut(); } catch (e) {}
    }
    currentUser = null;
    setStatus({ mode: 'auth_required', message: '已退出登录（本地数据仍保留）', email: '' });
  }

  async function pullAndSubscribe() {
    if (!client || !currentUser) return;
    try {
      const res = await client
        .from('trip_state')
        .select('payload, updated_at')
        .eq('id', TRIP_ROW_ID)
        .maybeSingle();

      if (res.error) throw res.error;

      if (res.data && res.data.payload) {
        BFF.store.mergeWithRemote(res.data.payload);
        if (BFF.store.getOfflineQueue().length > 0) {
          await pushNow('合并离线修改');
        }
      } else {
        // 云端尚未初始化，上传本地初始状态
        await pushNow('初始化云端旅行数据');
      }

      subscribeRealtime();
      setStatus({ mode: 'synced', message: '三人云端已同步', email: currentUser.email || '' });
    } catch (err) {
      setStatus({ mode: 'error', message: '同步失败（请检查数据库权限）' });
      console.error('Supabase pull error:', err);
    }
  }

  function subscribeRealtime() {
    if (!client || channel) return;
    channel = client
      .channel('trip-state-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'trip_state', filter: 'id=eq.' + TRIP_ROW_ID },
        function (payload) {
          if (payload && payload.new && payload.new.payload) {
            const remote = payload.new.payload;
            const local = BFF.store.getState();
            if (!local.updatedAt || (remote.updatedAt && remote.updatedAt > local.updatedAt)) {
              BFF.store.mergeWithRemote(remote);
            }
          }
        }
      )
      .subscribe();
  }

  async function pushNow(summary) {
    if (!client || !currentUser || !navigator.onLine) return;
    setStatus({ mode: 'syncing', message: '正在同步...' });
    try {
      const state = BFF.store.getState();
      const res = await client.from('trip_state').upsert({
        id: TRIP_ROW_ID,
        payload: state,
        updated_at: state.updatedAt || new Date().toISOString(),
        updated_by: currentUser.email || BFF.store.getSettings().currentMember
      });
      if (res.error) throw res.error;
      BFF.store.clearOfflineQueue();
      setStatus({ mode: 'synced', message: '三人云端已同步' });
    } catch (err) {
      setStatus({ mode: 'error', message: '同步失败：' + (err.message || '网络错误') });
    }
  }

  function schedulePush(summary) {
    if (!client || !currentUser) return;
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(function () {
      pushNow(summary);
    }, 600);
  }

  global.addEventListener('online', function () {
    if (isConfigured()) {
      init();
    } else {
      setStatus({ mode: 'local', message: '网络已恢复 · 本地自动保存' });
    }
  });

  global.addEventListener('offline', function () {
    setStatus({ mode: 'offline', message: '离线模式（修改已暂存本地）' });
  });

  BFF.sync = {
    init: init,
    signIn: signIn,
    signOut: signOut,
    pushNow: pushNow,
    schedulePush: schedulePush,
    getStatus: getStatus,
    onStatusChange: onStatusChange,
    isConfigured: isConfigured,
    getCurrentUser: function () { return currentUser; }
  };
})(window);
