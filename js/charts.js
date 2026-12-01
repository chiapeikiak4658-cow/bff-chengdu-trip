(function (global) {
  'use strict';

  const BFF = (global.BFF = global.BFF || {});

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatDisplay(sgdCents, displayCurrency, rate) {
    if (displayCurrency === 'CNY') {
      const cny = (sgdCents / 100) * rate;
      return 'CNY ' + cny.toFixed(2);
    }
    return 'SGD ' + (sgdCents / 100).toFixed(2);
  }

  function renderBarList(items, displayCurrency, rate, emptyText, altColor) {
    if (!items.length) {
      return '<div class="empty-state">' + esc(emptyText) + '</div>';
    }
    const maxVal = items.reduce(function (m, it) {
      return Math.max(m, it.cents);
    }, 1);

    return items
      .map(function (it) {
        const pct = Math.max(2, Math.round((it.cents / maxVal) * 100));
        return (
          '<div class="bar-row">' +
            '<div class="bar-row-head">' +
              '<span>' + esc(it.label) + '</span>' +
              '<strong>' + esc(formatDisplay(it.cents, displayCurrency, rate)) + '</strong>' +
            '</div>' +
            '<div class="bar-track">' +
              '<div class="bar-fill' + (altColor ? ' alt' : '') + '" style="width:' + pct + '%"></div>' +
            '</div>' +
          '</div>'
        );
      })
      .join('');
  }

  function renderCharts(stats, displayCurrency) {
    const rate = stats.displayRate || 5.5;

    // 1. 每天花费
    const dailyItems = Object.keys(stats.byDateSgdCents)
      .sort()
      .map(function (d) {
        return { label: d, cents: stats.byDateSgdCents[d] };
      });

    // 2. 每个人支付 vs 应承担
    const paidCents = stats.settlement.paidCents;
    const owedCents = stats.settlement.owedCents;
    const maxMember = BFF.MEMBERS.reduce(function (m, name) {
      return Math.max(m, paidCents[name] || 0, owedCents[name] || 0);
    }, 1);

    const memberHtml = stats.count === 0
      ? '<div class="empty-state">添加费用后自动显示成员对比</div>'
      : BFF.MEMBERS.map(function (name) {
          const p = paidCents[name] || 0;
          const o = owedCents[name] || 0;
          const pPct = p > 0 ? Math.max(3, Math.round((p / maxMember) * 100)) : 0;
          const oPct = o > 0 ? Math.max(3, Math.round((o / maxMember) * 100)) : 0;
          return (
            '<div class="bar-row">' +
              '<div class="bar-row-head">' +
                '<strong>' + esc(name) + '</strong>' +
                '<span>付 ' + esc(formatDisplay(p, displayCurrency, rate)) + ' · 摊 ' + esc(formatDisplay(o, displayCurrency, rate)) + '</span>' +
              '</div>' +
              '<div class="bar-track" style="margin-bottom:4px" title="实际支付">' +
                '<div class="bar-fill" style="width:' + pPct + '%"></div>' +
              '</div>' +
              '<div class="bar-track" title="应该承担">' +
                '<div class="bar-fill alt" style="width:' + oPct + '%"></div>' +
              '</div>' +
            '</div>'
          );
        }).join('') +
        '<div style="font-size:11px;color:var(--text-muted);margin-top:6px;">深绿：实际支付 ｜ 浅绿：应该承担</div>';

    // 3. 按费用类别统计
    const catItems = BFF.CATEGORIES
      .map(function (c) {
        return { label: BFF.CATEGORY_LABELS[c] || c, cents: stats.byCategorySgdCents[c] || 0 };
      })
      .filter(function (it) { return it.cents > 0; })
      .sort(function (a, b) { return b.cents - a.cents; });

    return {
      dailyHtml: renderBarList(dailyItems, displayCurrency, rate, '暂无每日花费记录', false),
      memberHtml: memberHtml,
      categoryHtml: renderBarList(catItems, displayCurrency, rate, '暂无分类花费记录', true)
    };
  }

  BFF.charts = {
    renderCharts: renderCharts,
    formatDisplay: formatDisplay
  };
})(window);
