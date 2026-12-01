(function (global) {
  'use strict';

  const BFF = (global.BFF = global.BFF || {});

  let selectedPlanDay = BFF.TRIP_DAYS[0].key;
  let selectedViewDay = BFF.TRIP_DAYS[0].key;
  let activeExtraTab = 'hotels';
  let toastTimer = null;

  function $(id) {
    return document.getElementById(id);
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(msg) {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.remove('show');
    }, 2600);
  }

  /* ==================== 1. 实时倒数计时 (新加坡 GMT+8) ==================== */
  function startCountdown() {
    const targetMs = new Date(BFF.DEPARTURE_ISO_SGT).getTime();

    function tick() {
      const nowMs = Date.now();
      const diff = targetMs - nowMs;
      const grid = $('countdown-display');
      const started = $('countdown-started');
      if (!grid || !started) return;

      if (diff <= 0) {
        grid.classList.add('hidden');
        started.classList.remove('hidden');
        return;
      }

      grid.classList.remove('hidden');
      started.classList.add('hidden');

      const totalSec = Math.floor(diff / 1000);
      const days = Math.floor(totalSec / 86400);
      const hours = Math.floor((totalSec % 86400) / 3600);
      const minutes = Math.floor((totalSec % 3600) / 60);
      const seconds = totalSec % 60;

      $('cd-days').textContent = String(days);
      $('cd-hours').textContent = String(hours).padStart(2, '0');
      $('cd-minutes').textContent = String(minutes).padStart(2, '0');
      $('cd-seconds').textContent = String(seconds).padStart(2, '0');
    }

    tick();
    setInterval(tick, 1000);
  }

  /* ==================== 2. 航班资料渲染与编辑 ==================== */
  function renderFlights(state) {
    ['outbound', 'inbound'].forEach(function (key) {
      const fl = state.flights[key];
      const el = $('flight-card-' + key);
      if (!el || !fl) return;

      const hasTimes = fl.departureTime || fl.arrivalTime;
      const statusText = hasTimes
        ? (fl.departureTime || '--:--') + ' → ' + (fl.arrivalTime || '--:--')
        : '起降时间待确认填写';

      el.innerHTML =
        '<div class="flight-top">' +
          '<div class="flight-summary">' +
            '<span class="flight-icon">' + (key === 'outbound' ? '🛫' : '🛬') + '</span>' +
            '<span class="flight-label">' + esc(fl.direction) + '</span>' +
            '<span class="flight-code">' + esc(fl.date) + ' · ' + esc(fl.flightNumber) + '</span>' +
            '<span class="flight-status">' + esc(statusText) + '</span>' +
          '</div>' +
          '<button type="button" class="btn btn-outline btn-xs" data-edit-flight="' + key + '">✏ 编辑</button>' +
        '</div>' +
        '<div class="flight-details">' +
          '<div><span class="flight-field-label">起飞机场</span><span class="flight-field-val">' + esc(fl.departureAirport || '待填写') + '</span></div>' +
          '<div><span class="flight-field-label">抵达机场</span><span class="flight-field-val">' + esc(fl.arrivalAirport || '待填写') + '</span></div>' +
          '<div><span class="flight-field-label">航站楼</span><span class="flight-field-val">' + esc(fl.terminal || '待填写') + '</span></div>' +
          '<div><span class="flight-field-label">起飞时间</span><span class="flight-field-val">' + esc(fl.departureTime || '待填写') + '</span></div>' +
          '<div><span class="flight-field-label">抵达时间</span><span class="flight-field-val">' + esc(fl.arrivalTime || '待填写') + '</span></div>' +
          '<div><span class="flight-field-label">备注</span><span class="flight-field-val">' + esc(fl.notes || '-') + '</span></div>' +
        '</div>';
    });
  }

  function openFlightModal(key) {
    const fl = BFF.store.getState().flights[key];
    if (!fl) return;
    $('flight-edit-key').value = key;
    $('flight-modal-title').textContent = '编辑' + fl.direction + '航班（' + fl.date + '）';
    $('fl-number').value = fl.flightNumber || '';
    $('fl-dep-airport').value = fl.departureAirport || '';
    $('fl-arr-airport').value = fl.arrivalAirport || '';
    $('fl-dep-time').value = fl.departureTime || '';
    $('fl-arr-time').value = fl.arrivalTime || '';
    $('fl-terminal').value = fl.terminal || '';
    $('fl-notes').value = fl.notes || '';
    $('modal-flight').classList.add('open');
  }

  /* ==================== 3. 行程规划 & 每日行程 ==================== */
  function renderDateDots(containerId, activeDayKey, state, attrName) {
    const el = $(containerId);
    if (!el) return;
    el.innerHTML = BFF.TRIP_DAYS.map(function (day) {
      const count = (state.itinerary[day.key] || []).length;
      const active = day.key === activeDayKey ? ' active' : '';
      return (
        '<button type="button" class="date-dot-btn' + active + '" ' + attrName + '="' + day.key + '">' +
          '<span class="date-dot-circle"></span>' +
          '<span>' + esc(day.short) + '</span>' +
          (count > 0 ? '<span class="date-count-badge">' + count + '</span>' : '') +
        '</button>'
      );
    }).join('');
  }

  function renderItinerary(state) {
    renderDateDots('plan-date-dots', selectedPlanDay, state, 'data-plan-day');
    renderDateDots('view-date-dots', selectedViewDay, state, 'data-view-day');

    const dayMeta = BFF.TRIP_DAYS.find(function (d) { return d.key === selectedViewDay; }) || BFF.TRIP_DAYS[0];
    const items = state.itinerary[selectedViewDay] || [];

    $('view-day-heading').textContent = dayMeta.label;
    $('view-day-count').textContent = items.length + ' 个行程';

    const container = $('timeline-container');
    if (!items.length) {
      container.innerHTML =
        '<div class="empty-state" style="margin-bottom:14px;">' +
          '这一天还没有安排行程，请在左侧「安排每一天」添加。' +
        '</div>';
    } else {
      container.innerHTML =
        '<div class="timeline">' +
        items.map(function (it, idx) {
          const gUrl = BFF.maps.buildGoogleMapsUrl(it);
          const aUrl = BFF.maps.buildAmapUrl(it);
          return (
            '<div class="timeline-item">' +
              '<span class="timeline-dot"></span>' +
              '<div class="timeline-top">' +
                '<div>' +
                  '<span class="timeline-time">' + esc(it.time || '--:--') + '</span>' +
                  '<span class="timeline-activity">' + esc(it.activity) + '</span>' +
                '</div>' +
                '<div style="display:flex;gap:3px;flex-shrink:0;">' +
                  '<button type="button" class="btn btn-outline btn-xs" data-itin-up="' + it.id + '" title="上移"' + (idx === 0 ? ' disabled' : '') + '>↑</button>' +
                  '<button type="button" class="btn btn-outline btn-xs" data-itin-down="' + it.id + '" title="下移"' + (idx === items.length - 1 ? ' disabled' : '') + '>↓</button>' +
                  '<button type="button" class="btn btn-outline btn-xs" data-itin-edit="' + it.id + '">编辑</button>' +
                  '<button type="button" class="btn btn-danger-ghost btn-xs" data-itin-del="' + it.id + '">删除</button>' +
                '</div>' +
              '</div>' +
              (it.location
                ? '<div class="timeline-location">📍 ' + esc(it.location) + (it.address ? ' <span style="color:var(--text-muted);font-size:11.5px;">(' + esc(it.address) + ')</span>' : '') + '</div>'
                : '') +
              (it.notes ? '<div class="timeline-notes">📝 ' + esc(it.notes) + '</div>' : '') +
              '<div class="timeline-actions">' +
                '<a class="btn btn-outline btn-xs" href="' + esc(gUrl) + '" target="_blank" rel="noopener">🗺 Google Maps</a>' +
                '<a class="btn btn-secondary btn-xs" href="' + esc(aUrl) + '" target="_blank" rel="noopener">🧭 高德地图</a>' +
              '</div>' +
            '</div>'
          );
        }).join('') +
        '</div>';
    }

    // 更新地图预览区与多点导航链接
    const pinsEl = $('map-pins-list');
    const locItems = items.filter(function (it) { return it.location || it.address; });
    if (locItems.length) {
      pinsEl.innerHTML = locItems.map(function (it, i) {
        return '<span class="map-pin-chip"><strong>' + (i + 1) + '.</strong> ' + esc(it.location || it.address) + '</span>';
      }).join('');
    } else {
      pinsEl.innerHTML = '<span class="map-pin-chip">📍 添加带地点的行程后，这里会显示当天路线标记</span>';
    }

    $('btn-open-gmaps').href = BFF.maps.buildDayGoogleRouteUrl(items);
    $('btn-open-amap').href = BFF.maps.buildDayAmapUrl(items);
    $('places-badge').textContent = BFF.maps.isGoogleLoaded() ? 'Google Places 已启用' : '手动输入可用';

    BFF.maps.renderDayMap($('google-map-canvas'), $('map-fallback-view'), items);
  }

  function resetItineraryForm() {
    $('itin-edit-id').value = '';
    $('itin-time').value = '09:00';
    $('itin-location').value = '';
    $('itin-activity').value = '';
    $('itin-notes').value = '';
    $('btn-itin-submit').textContent = '＋ 加入当天行程';
    $('btn-itin-cancel').classList.add('hidden');
    BFF.maps.clearSelectedPlaceMeta();
  }

  /* ==================== 4. 花费与分摊 + 统计 Dashboard ==================== */
  function updateExpensePreview() {
    const rate = Number($('exchange-rate-input').value) || BFF.store.getState().exchangeRate || 5.5;
    const currency = $('exp-currency').value;
    const amount = Number($('exp-amount').value) || 0;
    const previewEl = $('exp-converted-preview');

    if (currency === 'CNY') {
      const sgdCents = BFF.finance.convertToSgdCents(amount, 'CNY', rate);
      previewEl.textContent = '≈ SGD ' + BFF.finance.centsToAmount(sgdCents);
    } else {
      const cnyCents = BFF.finance.convertToCnyCents(amount, 'SGD', rate);
      previewEl.textContent = '≈ CNY ' + BFF.finance.centsToAmount(cnyCents);
    }
  }

  function getSelectedIncludedMembers() {
    const boxes = document.querySelectorAll('#exp-included-group input[type="checkbox"]:checked');
    return Array.prototype.map.call(boxes, function (b) { return b.value; });
  }

  function resetExpenseForm() {
    $('exp-edit-id').value = '';
    $('exp-name').value = '';
    $('exp-category').value = 'Food';
    $('exp-date').value = '2027-09-22';
    $('exp-currency').value = 'CNY';
    $('exp-amount').value = '';
    $('exp-notes').value = '';
    $('exp-paid-by').value = BFF.MEMBERS[0];
    document.querySelectorAll('#exp-included-group input[type="checkbox"]').forEach(function (cb) {
      cb.checked = true;
    });
    $('btn-exp-submit').textContent = '＋ 添加记录';
    $('btn-exp-cancel').classList.add('hidden');
    updateExpensePreview();
  }

  function renderExpensesAndStats(state, settings) {
    // 同步汇率输入框（仅在未聚焦时更新，避免打断用户输入）
    const rateInput = $('exchange-rate-input');
    if (document.activeElement !== rateInput) {
      rateInput.value = Number(state.exchangeRate || 5.5).toFixed(2);
    }
    updateExpensePreview();

    const stats = BFF.finance.computeDashboardStats(
      state.expenses,
      state.settledTransfers,
      state.exchangeRate
    );
    const settlement = stats.settlement;
    const dispCur = settings.displayCurrency || 'SGD';
    const rate = state.exchangeRate || 5.5;

    // 1. 分摊结算面板
    $('settlement-unsettled-badge').textContent =
      '未结清 SGD ' + BFF.finance.centsToAmount(settlement.totalUnsettledCents);

    $('member-balance-list').innerHTML = BFF.MEMBERS.map(function (member) {
      const av = BFF.MEMBER_AVATARS[member];
      const net = settlement.netCents[member] || 0;
      const paid = settlement.paidCents[member] || 0;
      const owed = settlement.owedCents[member] || 0;
      let badgeHtml = '<span class="balance-badge badge-even">已结清</span>';
      if (net > 0) badgeHtml = '<span class="balance-badge badge-receive">应收</span>';
      else if (net < 0) badgeHtml = '<span class="balance-badge badge-pay">应付</span>';

      return (
        '<div class="member-balance-card">' +
          '<div class="member-info">' +
            '<span class="avatar ' + av.cls + '">' + av.initial + '</span>' +
            '<div>' +
              '<strong>' + esc(member) + '</strong>' +
              '<div class="member-meta">实付 SGD ' + BFF.finance.centsToAmount(paid) + ' · 应摊 SGD ' + BFF.finance.centsToAmount(owed) + '</div>' +
            '</div>' +
          '</div>' +
          '<div style="text-align:right;">' +
            badgeHtml +
            '<span class="balance-amount">SGD ' + BFF.finance.centsToAmount(Math.abs(net)) + '</span>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    // 建议转账（Pending） + 已结清转账（Settled）
    let transferHtml = '';
    if (!settlement.pendingTransfers.length && !settlement.settledTransfers.length) {
      transferHtml = '<div style="font-size:12.5px;color:var(--text-muted);text-align:center;padding:6px;">目前没有需要转账的项目 🎉</div>';
    } else {
      settlement.pendingTransfers.forEach(function (tr) {
        const key = encodeURIComponent(JSON.stringify(tr));
        transferHtml +=
          '<div class="transfer-item">' +
            '<span class="transfer-text">' + esc(tr.from) + ' → ' + esc(tr.to) + '：SGD ' + BFF.finance.centsToAmount(tr.amountSgdCents) + '</span>' +
            '<button type="button" class="status-tag pending" data-mark-settled="' + key + '" title="点击标记为已结清">Pending · 标记已结</button>' +
          '</div>';
      });
      settlement.settledTransfers.forEach(function (tr) {
        transferHtml +=
          '<div class="transfer-item settled">' +
            '<span class="transfer-text">' + esc(tr.from) + ' → ' + esc(tr.to) + '：SGD ' + BFF.finance.centsToAmount(tr.amountSgdCents) + '</span>' +
            '<button type="button" class="status-tag settled" data-unmark-settled="' + esc(tr.id) + '" title="点击恢复为 Pending">Settled · 撤销</button>' +
          '</div>';
      });
    }
    $('transfer-list').innerHTML = transferHtml;

    // 2. 筛选后的费用表格
    const fDate = $('filter-date').value;
    const fCat = $('filter-category').value;
    const fPaid = $('filter-paidby').value;

    const filtered = state.expenses.filter(function (e) {
      if (fDate && e.date !== fDate) return false;
      if (fCat && e.category !== fCat) return false;
      if (fPaid && e.paidBy !== fPaid) return false;
      return true;
    });

    const tbody = $('expense-table-body');
    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;color:var(--text-muted);padding:22px;">暂无符合条件的费用记录</td></tr>';
    } else {
      tbody.innerHTML = filtered.map(function (e) {
        const sgdCents = typeof e.sgdCents === 'number'
          ? e.sgdCents
          : BFF.finance.convertToSgdCents(e.amount, e.currency, e.exchangeRate);
        const includedLabel = (e.included || []).length === BFF.MEMBERS.length
          ? '三人均摊 (' + e.included.join(' · ') + ')'
          : (e.included || []).join(' · ');

        return (
          '<tr>' +
            '<td>' + esc(e.date || '-') + '</td>' +
            '<td><strong>' + esc(e.name) + '</strong>' + (e.notes ? '<div style="font-size:11.5px;color:var(--text-muted);">' + esc(e.notes) + '</div>' : '') + '</td>' +
            '<td><span class="cat-pill">' + esc(e.category || 'Others') + '</span></td>' +
            '<td>' + esc(e.currency) + '</td>' +
            '<td style="font-variant-numeric:tabular-nums;">' + esc(e.currency) + ' ' + Number(e.amount).toFixed(2) + '<div style="font-size:11px;color:var(--text-muted);">汇率 ' + Number(e.exchangeRate).toFixed(2) + '</div></td>' +
            '<td style="font-weight:700;color:var(--forest);font-variant-numeric:tabular-nums;">SGD ' + BFF.finance.centsToAmount(sgdCents) + '</td>' +
            '<td>' + esc(e.paidBy) + '</td>' +
            '<td style="font-size:12px;">' + esc(includedLabel) + '</td>' +
            '<td style="white-space:nowrap;">' +
              '<button type="button" class="btn btn-outline btn-xs" data-exp-edit="' + esc(e.id) + '">编辑</button> ' +
              '<button type="button" class="btn btn-danger-ghost btn-xs" data-exp-del="' + esc(e.id) + '">删除</button>' +
            '</td>' +
          '</tr>'
        );
      }).join('');
    }

    // 3. 统计 Dashboard
    $('btn-disp-sgd').className = 'btn btn-sm ' + (dispCur === 'SGD' ? 'btn-primary' : 'btn-outline');
    $('btn-disp-cny').className = 'btn btn-sm ' + (dispCur === 'CNY' ? 'btn-primary' : 'btn-outline');

    const totalDisplay = dispCur === 'CNY'
      ? 'CNY ' + BFF.finance.centsToAmount(stats.totalCnyCents)
      : 'SGD ' + BFF.finance.centsToAmount(stats.totalSgdCents);

    const unsettledDisplay = BFF.charts.formatDisplay(settlement.totalUnsettledCents, dispCur, rate);

    $('stats-kpi-grid').innerHTML =
      '<div class="kpi-card">' +
        '<div class="kpi-label">总费用 Total Expenses (' + stats.count + ' 笔)</div>' +
        '<div class="kpi-value">' + esc(totalDisplay) + '</div>' +
        '<div class="kpi-sub">折合 SGD ' + BFF.finance.centsToAmount(stats.totalSgdCents) + ' / CNY ' + BFF.finance.centsToAmount(stats.totalCnyCents) + '</div>' +
      '</div>' +
      '<div class="kpi-card">' +
        '<div class="kpi-label">SGD 原始支付合计</div>' +
        '<div class="kpi-value">SGD ' + BFF.finance.centsToAmount(stats.originalSgdCents) + '</div>' +
        '<div class="kpi-sub">以新币付款的记录总和</div>' +
      '</div>' +
      '<div class="kpi-card">' +
        '<div class="kpi-label">CNY 原始支付合计</div>' +
        '<div class="kpi-value">CNY ' + BFF.finance.centsToAmount(stats.originalCnyCents) + '</div>' +
        '<div class="kpi-sub">以人民币付款的记录总和</div>' +
      '</div>' +
      '<div class="kpi-card">' +
        '<div class="kpi-label">未结清金额 Unsettled</div>' +
        '<div class="kpi-value">' + esc(unsettledDisplay) + '</div>' +
        '<div class="kpi-sub">已结清 ' + settlement.settledTransfers.length + ' 笔转账</div>' +
      '</div>';

    const chartHtml = BFF.charts.renderCharts(stats, dispCur);
    $('chart-daily').innerHTML = chartHtml.dailyHtml;
    $('chart-members').innerHTML = chartHtml.memberHtml;
    $('chart-categories').innerHTML = chartHtml.categoryHtml;
  }

  /* ==================== 5. 酒店、清单、修改历史 ==================== */
  function renderHotels(state) {
    $('hotels-count-pill').textContent = state.hotels.length + ' 间 ›';
    const list = $('hotels-list');
    if (!state.hotels.length) {
      list.innerHTML = '<div class="empty-state" style="grid-column:1/-1;">尚未添加酒店预订资料，请在上方表单添加。</div>';
      return;
    }
    list.innerHTML = state.hotels.map(function (h) {
      const mapUrl = h.mapsUrl || BFF.maps.buildGoogleMapsUrl({ location: h.name, address: h.address });
      const amapUrl = BFF.maps.buildAmapUrl({ location: h.name, address: h.address });
      return (
        '<div class="hotel-card">' +
          '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">' +
            '<strong style="font-size:15px;color:var(--forest);">🏨 ' + esc(h.name) + '</strong>' +
            '<div style="display:flex;gap:4px;">' +
              '<button type="button" class="btn btn-outline btn-xs" data-hotel-edit="' + esc(h.id) + '">编辑</button>' +
              '<button type="button" class="btn btn-danger-ghost btn-xs" data-hotel-del="' + esc(h.id) + '">删除</button>' +
            '</div>' +
          '</div>' +
          '<div style="font-size:12.5px;color:var(--text-secondary);">📅 入住 ' + esc(h.checkIn) + ' → 退房 ' + esc(h.checkOut) + '</div>' +
          (h.bookingRef ? '<div style="font-size:12.5px;">🔖 预订编号：<strong>' + esc(h.bookingRef) + '</strong></div>' : '') +
          (h.address ? '<div style="font-size:12.5px;color:var(--text-secondary);">📍 ' + esc(h.address) + '</div>' : '') +
          (h.notes ? '<div style="font-size:12px;color:var(--text-muted);">📝 ' + esc(h.notes) + '</div>' : '') +
          '<div style="display:flex;gap:6px;margin-top:4px;flex-wrap:wrap;">' +
            '<a class="btn btn-outline btn-xs" href="' + esc(mapUrl) + '" target="_blank" rel="noopener">🗺 Google Maps 导航</a>' +
            '<a class="btn btn-secondary btn-xs" href="' + esc(amapUrl) + '" target="_blank" rel="noopener">🧭 高德地图</a>' +
          '</div>' +
        '</div>'
      );
    }).join('');
  }

  function renderChecklist(state) {
    const items = state.checklist || [];
    const doneCount = items.filter(function (i) { return i.done; }).length;
    const total = items.length;
    const pct = total ? Math.round((doneCount / total) * 100) : 0;

    $('checklist-count-pill').textContent = doneCount + '/' + total + ' ›';
    $('checklist-progress-text').textContent = doneCount + ' / ' + total + ' 已完成 (' + pct + '%)';
    $('checklist-progress-fill').style.width = pct + '%';

    const el = $('checklist-items');
    if (!items.length) {
      el.innerHTML = '<div class="empty-state">清单为空，添加你们出发前需要准备的物品吧！</div>';
      return;
    }
    el.innerHTML = items.map(function (it) {
      return (
        '<div class="checklist-item' + (it.done ? ' done' : '') + '">' +
          '<label class="checkbox-label" style="flex:1;">' +
            '<input type="checkbox" data-chk-toggle="' + esc(it.id) + '"' + (it.done ? ' checked' : '') + ' />' +
            '<span class="checklist-text">' + esc(it.text) + '</span>' +
          '</label>' +
          '<div style="display:flex;gap:4px;">' +
            '<button type="button" class="btn btn-outline btn-xs" data-chk-edit="' + esc(it.id) + '">编辑</button>' +
            '<button type="button" class="btn btn-danger-ghost btn-xs" data-chk-del="' + esc(it.id) + '">删除</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');
  }

  function renderHistory(state) {
    const el = $('history-list');
    if (!el) return;
    if (!state.history || !state.history.length) {
      el.innerHTML = '<div class="empty-state">暂无修改记录，添加行程或费用后会自动记录修改人与时间。</div>';
      return;
    }
    el.innerHTML = state.history.slice(0, 30).map(function (h) {
      const t = h.time ? new Date(h.time).toLocaleString('zh-CN', { hour12: false }) : '';
      return (
        '<div class="history-item">' +
          '<div><strong>' + esc(h.actor) + '</strong> · ' + esc(h.detail) + '</div>' +
          '<span style="color:var(--text-muted);font-size:11.5px;">' + esc(t) + '</span>' +
        '</div>'
      );
    }).join('');
  }

  function switchExtraTab(tab) {
    activeExtraTab = tab;
    ['hotels', 'checklist', 'sync'].forEach(function (t) {
      const card = $('card-tab-' + t);
      const panel = $('panel-' + t);
      if (card) card.classList.toggle('active', t === tab);
      if (panel) panel.classList.toggle('hidden', t !== tab);
    });
  }

  function renderSyncStatus(status) {
    const dot = $('sync-status-dot');
    const text = $('sync-status-text');
    const panelNotice = $('sync-panel-status');
    const loggedInBox = $('auth-logged-in-box');
    const loginForm = $('auth-login-form');

    if (text) text.textContent = status.message || '本地自动保存';
    if (dot) {
      dot.className = 'status-dot';
      if (status.mode === 'offline' || status.mode === 'error') dot.classList.add('offline');
      else if (status.mode === 'local' || status.mode === 'auth_required') dot.classList.add('local');
    }
    if (panelNotice) {
      const qLen = BFF.store.getOfflineQueue().length;
      panelNotice.textContent =
        '状态：' + status.message +
        (status.email ? '（当前账号：' + status.email + '）' : '') +
        (qLen > 0 ? ' · 有 ' + qLen + ' 条离线修改待恢复网络后自动合并' : '');
    }
    if (loggedInBox && loginForm) {
      if (status.email) {
        loggedInBox.classList.remove('hidden');
        loginForm.classList.add('hidden');
        $('auth-user-email').textContent = '已登录：' + status.email;
      } else {
        loggedInBox.classList.add('hidden');
        loginForm.classList.remove('hidden');
      }
    }
  }

  /* ==================== 6. 初始化下拉框与事件绑定 ==================== */
  function populateStaticControls() {
    // 类别下拉框
    $('exp-category').innerHTML = BFF.CATEGORIES.map(function (c) {
      return '<option value="' + c + '">' + (BFF.CATEGORY_LABELS[c] || c) + '</option>';
    }).join('');

    $('filter-category').innerHTML =
      '<option value="">全部类别</option>' +
      BFF.CATEGORIES.map(function (c) {
        return '<option value="' + c + '">' + c + '</option>';
      }).join('');

    // 付款人下拉框 & 筛选 & 当前成员
    const memberOpts = BFF.MEMBERS.map(function (m) {
      return '<option value="' + m + '">' + m + '</option>';
    }).join('');
    $('exp-paid-by').innerHTML = memberOpts;
    $('set-current-member').innerHTML = memberOpts;
    $('filter-paidby').innerHTML = '<option value="">全部付款人</option>' + memberOpts;

    // 参与分摊 Checkbox
    $('exp-included-group').innerHTML = BFF.MEMBERS.map(function (m) {
      return (
        '<label class="checkbox-label">' +
          '<input type="checkbox" value="' + m + '" checked />' +
          '<span>' + m + '</span>' +
        '</label>'
      );
    }).join('');
  }

  function bindEvents() {
    // 顶部 & 手机底部导航跳转
    document.querySelectorAll('[data-nav]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const targetId = btn.getAttribute('data-nav');
        const tab = btn.getAttribute('data-tab');
        if (tab) switchExtraTab(tab);
        const target = $(targetId);
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });

    // 打开设置弹窗
    function openSettingsModal() {
      const s = BFF.store.getSettings();
      $('set-current-member').value = s.currentMember || BFF.MEMBERS[0];
      $('set-gmaps-key').value = s.googleMapsApiKey || '';
      $('set-sb-url').value = s.supabaseUrl || '';
      $('set-sb-key').value = s.supabaseAnonKey || '';
      $('modal-settings').classList.add('open');
    }

    $('btn-open-settings').addEventListener('click', openSettingsModal);
    $('btn-mobile-settings').addEventListener('click', openSettingsModal);
    $('btn-sync-open-settings').addEventListener('click', openSettingsModal);
    $('sync-status-pill').addEventListener('click', function () {
      switchExtraTab('sync');
      $('section-extras').scrollIntoView({ behavior: 'smooth' });
    });

    // 关闭弹窗
    document.querySelectorAll('[data-close-modal]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        $(btn.getAttribute('data-close-modal')).classList.remove('open');
      });
    });
    document.querySelectorAll('.modal-backdrop').forEach(function (bg) {
      bg.addEventListener('click', function (e) {
        if (e.target === bg) bg.classList.remove('open');
      });
    });

    // 保存设置
    $('btn-save-settings').addEventListener('click', function () {
      const next = {
        currentMember: $('set-current-member').value,
        googleMapsApiKey: $('set-gmaps-key').value.trim(),
        supabaseUrl: $('set-sb-url').value.trim(),
        supabaseAnonKey: $('set-sb-key').value.trim()
      };
      BFF.store.saveSettings(next);
      if (next.googleMapsApiKey) {
        BFF.maps.loadGoogleMapsApi(next.googleMapsApiKey, function () {
          BFF.maps.attachAutocomplete($('itin-location'));
          renderItinerary(BFF.store.getState());
          showToast('Google Places & Maps 已启用');
        });
      }
      BFF.sync.init();
      showToast('设置已保存');
    });

    // Supabase 登录 / 退出
    $('auth-login-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      try {
        await BFF.sync.signIn($('auth-email').value, $('auth-password').value);
        $('auth-password').value = '';
        showToast('云端登录成功，已同步三人资料！');
      } catch (err) {
        showToast('登录失败：' + (err.message || err));
      }
    });

    $('btn-auth-logout').addEventListener('click', async function () {
      await BFF.sync.signOut();
      showToast('已退出云端账号');
    });

    $('btn-sync-now').addEventListener('click', async function () {
      if (!BFF.sync.isConfigured()) {
        openSettingsModal();
        return;
      }
      await BFF.sync.init();
      await BFF.sync.pushNow('手动同步');
      showToast('已完成同步');
    });

    // 航班编辑提交
    $('flight-edit-form').addEventListener('submit', function (e) {
      e.preventDefault();
      const key = $('flight-edit-key').value;
      BFF.store.mutate(function (st) {
        const fl = st.flights[key];
        fl.flightNumber = $('fl-number').value.trim() || fl.flightNumber;
        fl.departureAirport = $('fl-dep-airport').value.trim();
        fl.arrivalAirport = $('fl-arr-airport').value.trim();
        fl.departureTime = $('fl-dep-time').value;
        fl.arrivalTime = $('fl-arr-time').value;
        fl.terminal = $('fl-terminal').value.trim();
        fl.notes = $('fl-notes').value.trim();
      }, '更新' + (key === 'outbound' ? '去程' : '回程') + '航班资料');
      $('modal-flight').classList.remove('open');
      showToast('航班资料已自动保存');
    });

    // 行程添加 / 编辑
    $('itinerary-form').addEventListener('submit', function (e) {
      e.preventDefault();
      const editId = $('itin-edit-id').value;
      const time = $('itin-time').value || '09:00';
      const locationText = $('itin-location').value.trim();
      const activity = $('itin-activity').value.trim();
      const notes = $('itin-notes').value.trim();
      if (!activity) return;

      const placeMeta = BFF.maps.consumeSelectedPlaceMeta();
      const dayKey = selectedPlanDay;

      BFF.store.mutate(function (st) {
        const list = st.itinerary[dayKey] || (st.itinerary[dayKey] = []);
        if (editId) {
          const item = list.find(function (x) { return x.id === editId; });
          if (item) {
            item.time = time;
            item.activity = activity;
            item.location = (placeMeta && placeMeta.location) || locationText;
            if (placeMeta) {
              item.address = placeMeta.address;
              item.lat = placeMeta.lat;
              item.lng = placeMeta.lng;
              item.mapsUrl = placeMeta.mapsUrl;
            }
            item.notes = notes;
            item.updatedAt = new Date().toISOString();
          }
        } else {
          list.push({
            id: BFF.store.uid('itin'),
            time: time,
            activity: activity,
            location: (placeMeta && placeMeta.location) || locationText,
            address: (placeMeta && placeMeta.address) || '',
            lat: placeMeta ? placeMeta.lat : null,
            lng: placeMeta ? placeMeta.lng : null,
            mapsUrl: (placeMeta && placeMeta.mapsUrl) || '',
            notes: notes,
            updatedAt: new Date().toISOString()
          });
        }
        // 默认按时间自动排序
        list.sort(function (a, b) {
          return (a.time || '').localeCompare(b.time || '');
        });
      }, (editId ? '编辑' : '添加') + '行程（' + dayKey + ' ' + time + ' ' + activity + '）');

      selectedViewDay = dayKey;
      resetItineraryForm();
      showToast(editId ? '行程已更新' : '已加入当天行程');
    });

    $('btn-itin-cancel').addEventListener('click', resetItineraryForm);

    $('btn-sort-time').addEventListener('click', function () {
      BFF.store.mutate(function (st) {
        (st.itinerary[selectedViewDay] || []).sort(function (a, b) {
          return (a.time || '').localeCompare(b.time || '');
        });
      }, '按时间自动排序行程（' + selectedViewDay + '）');
      showToast('已按时间排序');
    });

    // 汇率修改
    $('exchange-rate-input').addEventListener('input', function () {
      const val = Number($('exchange-rate-input').value);
      if (Number.isFinite(val) && val > 0) {
        BFF.store.mutate(function (st) {
          st.exchangeRate = val;
        });
        updateExpensePreview();
      }
    });

    $('exp-currency').addEventListener('change', updateExpensePreview);
    $('exp-amount').addEventListener('input', updateExpensePreview);

    // 添加 / 编辑费用
    $('expense-form').addEventListener('submit', function (e) {
      e.preventDefault();
      const included = getSelectedIncludedMembers();
      if (included.length === 0) {
        showToast('请至少选择 1 位参与分摊的成员！');
        return;
      }
      const amount = Number($('exp-amount').value);
      if (!Number.isFinite(amount) || amount <= 0) {
        showToast('请输入大于 0 的有效金额');
        return;
      }

      const editId = $('exp-edit-id').value;
      const name = $('exp-name').value.trim();
      const category = $('exp-category').value;
      const date = $('exp-date').value;
      const currency = $('exp-currency').value;
      const paidBy = $('exp-paid-by').value;
      const notes = $('exp-notes').value.trim();
      const currentRate = Number($('exchange-rate-input').value) || BFF.store.getState().exchangeRate || 5.5;

      BFF.store.mutate(function (st) {
        if (editId) {
          const item = st.expenses.find(function (x) { return x.id === editId; });
          if (item) {
            // 保留该记录原汇率，除非汇率无效
            const useRate = Number(item.exchangeRate) > 0 ? Number(item.exchangeRate) : currentRate;
            item.name = name;
            item.category = category;
            item.date = date;
            item.currency = currency;
            item.amount = amount;
            item.exchangeRate = useRate;
            item.sgdCents = BFF.finance.convertToSgdCents(amount, currency, useRate);
            item.cnyCents = BFF.finance.convertToCnyCents(amount, currency, useRate);
            item.paidBy = paidBy;
            item.included = included;
            item.notes = notes;
            item.updatedAt = new Date().toISOString();
          }
        } else {
          st.expenses.unshift({
            id: BFF.store.uid('exp'),
            name: name,
            category: category,
            date: date,
            currency: currency,
            amount: amount,
            exchangeRate: currentRate,
            sgdCents: BFF.finance.convertToSgdCents(amount, currency, currentRate),
            cnyCents: BFF.finance.convertToCnyCents(amount, currency, currentRate),
            paidBy: paidBy,
            included: included,
            notes: notes,
            updatedAt: new Date().toISOString()
          });
        }
      }, (editId ? '编辑' : '添加') + '费用：' + name + ' (' + currency + ' ' + amount.toFixed(2) + ')');

      resetExpenseForm();
      showToast(editId ? '费用已更新并重新结算' : '费用已添加并自动结算');
    });

    $('btn-exp-cancel').addEventListener('click', resetExpenseForm);

    // 筛选 & 显示币种切换
    ['filter-date', 'filter-category', 'filter-paidby'].forEach(function (id) {
      $(id).addEventListener('change', function () {
        renderExpensesAndStats(BFF.store.getState(), BFF.store.getSettings());
      });
    });

    $('btn-reset-filters').addEventListener('click', function () {
      $('filter-date').value = '';
      $('filter-category').value = '';
      $('filter-paidby').value = '';
      renderExpensesAndStats(BFF.store.getState(), BFF.store.getSettings());
    });

    $('btn-disp-sgd').addEventListener('click', function () {
      BFF.store.saveSettings({ displayCurrency: 'SGD' });
    });
    $('btn-disp-cny').addEventListener('click', function () {
      BFF.store.saveSettings({ displayCurrency: 'CNY' });
    });

    // 导出与备份
    function doExportExcel() {
      BFF.exporter.exportExpensesExcel(BFF.store.getState());
      showToast('已导出 Excel 费用表');
    }
    function doExportCsv() {
      BFF.exporter.exportExpensesCSV(BFF.store.getState());
      showToast('已导出 CSV 费用表');
    }
    $('btn-export-excel').addEventListener('click', doExportExcel);
    $('btn-backup-excel').addEventListener('click', doExportExcel);
    $('btn-export-csv').addEventListener('click', doExportCsv);
    $('btn-backup-csv').addEventListener('click', doExportCsv);

    $('btn-backup-itinerary').addEventListener('click', function () {
      BFF.exporter.exportItinerary(BFF.store.getState());
      showToast('已导出全部每日行程');
    });

    $('btn-backup-all').addEventListener('click', function () {
      BFF.exporter.backupAllData(BFF.store.getState());
      showToast('已下载完整数据备份 (.json)');
    });

    $('input-restore-backup').addEventListener('change', function (e) {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function () {
        try {
          const restored = BFF.exporter.parseBackupFile(reader.result);
          BFF.store.replaceState(restored, '从备份文件恢复完整数据');
          showToast('备份已成功恢复！');
        } catch (err) {
          showToast('恢复失败：' + err.message);
        }
        e.target.value = '';
      };
      reader.readAsText(file);
    });

    // 底部 3 个功能标签切换
    document.querySelectorAll('[data-extra-tab]').forEach(function (card) {
      card.addEventListener('click', function () {
        switchExtraTab(card.getAttribute('data-extra-tab'));
      });
    });

    // 酒店添加 / 编辑
    $('hotel-form').addEventListener('submit', function (e) {
      e.preventDefault();
      const editId = $('hotel-edit-id').value;
      const payload = {
        name: $('hotel-name').value.trim(),
        checkIn: $('hotel-checkin').value,
        checkOut: $('hotel-checkout').value,
        bookingRef: $('hotel-booking-ref').value.trim(),
        address: $('hotel-address').value.trim(),
        mapsUrl: $('hotel-maps-url').value.trim(),
        notes: $('hotel-notes').value.trim(),
        updatedAt: new Date().toISOString()
      };
      if (!payload.name) return;

      BFF.store.mutate(function (st) {
        if (editId) {
          const h = st.hotels.find(function (x) { return x.id === editId; });
          if (h) Object.assign(h, payload);
        } else {
          st.hotels.push(Object.assign({ id: BFF.store.uid('hotel') }, payload));
        }
      }, (editId ? '编辑' : '添加') + '酒店：' + payload.name);

      $('hotel-edit-id').value = '';
      $('hotel-form').reset();
      $('hotel-checkin').value = '2027-09-22';
      $('hotel-checkout').value = '2027-09-24';
      $('btn-hotel-submit').textContent = '＋ 添加酒店订单';
      $('btn-hotel-cancel').classList.add('hidden');
      showToast(editId ? '酒店信息已更新' : '酒店订单已保存');
    });

    $('btn-hotel-cancel').addEventListener('click', function () {
      $('hotel-edit-id').value = '';
      $('hotel-form').reset();
      $('btn-hotel-submit').textContent = '＋ 添加酒店订单';
      $('btn-hotel-cancel').classList.add('hidden');
    });

    // 行前清单添加
    $('checklist-form').addEventListener('submit', function (e) {
      e.preventDefault();
      const text = $('checklist-input').value.trim();
      if (!text) return;
      BFF.store.mutate(function (st) {
        st.checklist.push({
          id: BFF.store.uid('chk'),
          text: text,
          done: false,
          updatedAt: new Date().toISOString()
        });
      }, '添加行前清单：' + text);
      $('checklist-input').value = '';
      showToast('已加入行前清单');
    });

    // 全局事件委托（处理动态渲染按钮）
    document.addEventListener('click', function (e) {
      const btn = e.target.closest('button');
      if (!btn) return;

      if (btn.hasAttribute('data-edit-flight')) {
        openFlightModal(btn.getAttribute('data-edit-flight'));
        return;
      }

      if (btn.hasAttribute('data-plan-day')) {
        selectedPlanDay = btn.getAttribute('data-plan-day');
        selectedViewDay = selectedPlanDay;
        renderItinerary(BFF.store.getState());
        return;
      }

      if (btn.hasAttribute('data-view-day')) {
        selectedViewDay = btn.getAttribute('data-view-day');
        selectedPlanDay = selectedViewDay;
        renderItinerary(BFF.store.getState());
        return;
      }

      if (btn.hasAttribute('data-itin-up') || btn.hasAttribute('data-itin-down')) {
        const isUp = btn.hasAttribute('data-itin-up');
        const id = btn.getAttribute(isUp ? 'data-itin-up' : 'data-itin-down');
        BFF.store.mutate(function (st) {
          const list = st.itinerary[selectedViewDay] || [];
          const idx = list.findIndex(function (x) { return x.id === id; });
          const targetIdx = isUp ? idx - 1 : idx + 1;
          if (idx !== -1 && targetIdx >= 0 && targetIdx < list.length) {
            const tmp = list[idx];
            list[idx] = list[targetIdx];
            list[targetIdx] = tmp;
          }
        }, '调整行程顺序（' + selectedViewDay + '）');
        return;
      }

      if (btn.hasAttribute('data-itin-edit')) {
        const id = btn.getAttribute('data-itin-edit');
        const item = (BFF.store.getState().itinerary[selectedViewDay] || []).find(function (x) { return x.id === id; });
        if (item) {
          selectedPlanDay = selectedViewDay;
          $('itin-edit-id').value = item.id;
          $('itin-time').value = item.time || '09:00';
          $('itin-location').value = item.location || '';
          $('itin-activity').value = item.activity || '';
          $('itin-notes').value = item.notes || '';
          $('btn-itin-submit').textContent = '💾 保存行程修改';
          $('btn-itin-cancel').classList.remove('hidden');
          $('itinerary-form').scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        return;
      }

      if (btn.hasAttribute('data-itin-del')) {
        const id = btn.getAttribute('data-itin-del');
        BFF.store.mutate(function (st) {
          st.itinerary[selectedViewDay] = (st.itinerary[selectedViewDay] || []).filter(function (x) { return x.id !== id; });
        }, '删除行程（' + selectedViewDay + '）');
        showToast('已删除该行程');
        return;
      }

      if (btn.hasAttribute('data-exp-edit')) {
        const id = btn.getAttribute('data-exp-edit');
        const exp = BFF.store.getState().expenses.find(function (x) { return x.id === id; });
        if (exp) {
          $('exp-edit-id').value = exp.id;
          $('exp-name').value = exp.name;
          $('exp-category').value = exp.category || 'Others';
          $('exp-date').value = exp.date || '2027-09-22';
          $('exp-currency').value = exp.currency;
          $('exp-amount').value = exp.amount;
          $('exp-paid-by').value = exp.paidBy;
          $('exp-notes').value = exp.notes || '';
          document.querySelectorAll('#exp-included-group input[type="checkbox"]').forEach(function (cb) {
            cb.checked = (exp.included || []).indexOf(cb.value) !== -1;
          });
          $('btn-exp-submit').textContent = '💾 保存费用修改';
          $('btn-exp-cancel').classList.remove('hidden');
          updateExpensePreview();
          $('expense-form').scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        return;
      }

      if (btn.hasAttribute('data-exp-del')) {
        const id = btn.getAttribute('data-exp-del');
        BFF.store.mutate(function (st) {
          st.expenses = st.expenses.filter(function (x) { return x.id !== id; });
          if (st.expenses.length === 0) {
            st.settledTransfers = [];
          }
        }, '删除费用记录');
        showToast('费用已删除并重新结算');
        return;
      }

      if (btn.hasAttribute('data-mark-settled')) {
        const tr = JSON.parse(decodeURIComponent(btn.getAttribute('data-mark-settled')));
        BFF.store.mutate(function (st) {
          st.settledTransfers.push({
            id: BFF.store.uid('settle'),
            from: tr.from,
            to: tr.to,
            amountSgdCents: tr.amountSgdCents,
            settledAt: new Date().toISOString(),
            settledBy: BFF.store.getSettings().currentMember
          });
        }, '标记结算已结清：' + tr.from + ' → ' + tr.to + ' SGD ' + BFF.finance.centsToAmount(tr.amountSgdCents));
        showToast('已标记为 Settled（不重复计算）');
        return;
      }

      if (btn.hasAttribute('data-unmark-settled')) {
        const id = btn.getAttribute('data-unmark-settled');
        BFF.store.mutate(function (st) {
          st.settledTransfers = st.settledTransfers.filter(function (x) { return x.id !== id; });
        }, '撤销已结清状态（恢复 Pending）');
        showToast('已恢复为 Pending');
        return;
      }

      if (btn.hasAttribute('data-hotel-edit')) {
        const id = btn.getAttribute('data-hotel-edit');
        const h = BFF.store.getState().hotels.find(function (x) { return x.id === id; });
        if (h) {
          $('hotel-edit-id').value = h.id;
          $('hotel-name').value = h.name;
          $('hotel-checkin').value = h.checkIn || '2027-09-22';
          $('hotel-checkout').value = h.checkOut || '2027-09-24';
          $('hotel-booking-ref').value = h.bookingRef || '';
          $('hotel-address').value = h.address || '';
          $('hotel-maps-url').value = h.mapsUrl || '';
          $('hotel-notes').value = h.notes || '';
          $('btn-hotel-submit').textContent = '💾 保存酒店修改';
          $('btn-hotel-cancel').classList.remove('hidden');
        }
        return;
      }

      if (btn.hasAttribute('data-hotel-del')) {
        const id = btn.getAttribute('data-hotel-del');
        BFF.store.mutate(function (st) {
          st.hotels = st.hotels.filter(function (x) { return x.id !== id; });
        }, '删除酒店订单');
        showToast('已删除酒店订单');
        return;
      }

      if (btn.hasAttribute('data-chk-edit')) {
        const id = btn.getAttribute('data-chk-edit');
        const item = BFF.store.getState().checklist.find(function (x) { return x.id === id; });
        if (item) {
          const nextText = global.prompt('修改清单项目名称：', item.text);
          if (nextText && nextText.trim()) {
            BFF.store.mutate(function (st) {
              const target = st.checklist.find(function (x) { return x.id === id; });
              if (target) {
                target.text = nextText.trim();
                target.updatedAt = new Date().toISOString();
              }
            }, '修改行前清单项目：' + nextText.trim());
          }
        }
        return;
      }

      if (btn.hasAttribute('data-chk-del')) {
        const id = btn.getAttribute('data-chk-del');
        BFF.store.mutate(function (st) {
          st.checklist = st.checklist.filter(function (x) { return x.id !== id; });
        }, '删除行前清单项目');
        return;
      }
    });

    // 清单勾选事件
    document.addEventListener('change', function (e) {
      if (e.target && e.target.hasAttribute('data-chk-toggle')) {
        const id = e.target.getAttribute('data-chk-toggle');
        const checked = e.target.checked;
        BFF.store.mutate(function (st) {
          const item = st.checklist.find(function (x) { return x.id === id; });
          if (item) {
            item.done = checked;
            item.updatedAt = new Date().toISOString();
          }
        }, (checked ? '勾选完成' : '取消完成') + '行前清单项目');
      }
    });
  }

  function renderAll(state, settings) {
    renderFlights(state);
    renderItinerary(state);
    renderExpensesAndStats(state, settings);
    renderHotels(state);
    renderChecklist(state);
    renderHistory(state);
  }

  BFF.ui = {
    init: function () {
      populateStaticControls();
      bindEvents();
      startCountdown();

      const state = BFF.store.loadState();
      const settings = BFF.store.getSettings();
      renderAll(state, settings);

      BFF.store.subscribe(renderAll);
      BFF.sync.onStatusChange(renderSyncStatus);

      if (settings.googleMapsApiKey) {
        BFF.maps.loadGoogleMapsApi(settings.googleMapsApiKey, function () {
          BFF.maps.attachAutocomplete($('itin-location'));
          renderItinerary(BFF.store.getState());
        });
      }
      BFF.sync.init();
    },
    switchExtraTab: switchExtraTab,
    showToast: showToast
  };
})(window);
