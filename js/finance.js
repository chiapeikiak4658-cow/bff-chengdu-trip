(function (global) {
  'use strict';

  const BFF = (global.BFF = global.BFF || {});

  /**
   * 精确货币换算（以分为单位，避免浮点误差）
   * rate 表示：1 SGD = rate CNY
   */
  function toCents(amount) {
    const num = Number(amount);
    if (!Number.isFinite(num) || num < 0) return 0;
    return Math.round(num * 100);
  }

  function centsToAmount(cents) {
    return (Number(cents || 0) / 100).toFixed(2);
  }

  function convertToSgdCents(amount, currency, rate) {
    const r = Number(rate);
    const val = Number(amount);
    if (!Number.isFinite(val) || val <= 0 || !Number.isFinite(r) || r <= 0) {
      return 0;
    }
    if (currency === 'SGD') {
      return Math.round(val * 100);
    }
    // CNY -> SGD
    return Math.round((val / r) * 100);
  }

  function convertToCnyCents(amount, currency, rate) {
    const r = Number(rate);
    const val = Number(amount);
    if (!Number.isFinite(val) || val <= 0 || !Number.isFinite(r) || r <= 0) {
      return 0;
    }
    if (currency === 'CNY') {
      return Math.round(val * 100);
    }
    // SGD -> CNY
    return Math.round(val * r * 100);
  }

  /**
   * 将总额（整数分）合理分配给参与成员，确保分摊总额 === 原始总额
   * 无法整除时按固定顺序把余数（1分）依次分配
   */
  function splitExpenseCents(totalCents, includedMembers) {
    const members = Array.isArray(includedMembers)
      ? includedMembers.filter(function (m) {
          return BFF.MEMBERS.indexOf(m) !== -1;
        })
      : [];
    const shares = {};
    if (members.length === 0 || totalCents <= 0) {
      return shares;
    }
    const base = Math.floor(totalCents / members.length);
    let remainder = totalCents - base * members.length;
    members.forEach(function (member) {
      shares[member] = base + (remainder > 0 ? 1 : 0);
      if (remainder > 0) remainder -= 1;
    });
    return shares;
  }

  /**
   * 自动费用结算：
   * 1. 计算每人实际支付、每人应承担
   * 2. 扣除已结清（Settled）转账，避免重复计算，同时保留原始费用记录
   * 3. 用最少转账次数生成 Pending 建议转账列表
   */
  function calculateSettlements(expenses, settledTransfers) {
    const paidCents = {};
    const owedCents = {};
    const netRawCents = {};
    const netAfterSettledCents = {};

    BFF.MEMBERS.forEach(function (m) {
      paidCents[m] = 0;
      owedCents[m] = 0;
      netRawCents[m] = 0;
      netAfterSettledCents[m] = 0;
    });

    (expenses || []).forEach(function (exp) {
      const sgdCents =
        typeof exp.sgdCents === 'number'
          ? exp.sgdCents
          : convertToSgdCents(exp.amount, exp.currency, exp.exchangeRate);

      if (paidCents[exp.paidBy] !== undefined) {
        paidCents[exp.paidBy] += sgdCents;
      }

      const shares = splitExpenseCents(sgdCents, exp.included);
      Object.keys(shares).forEach(function (member) {
        if (owedCents[member] !== undefined) {
          owedCents[member] += shares[member];
        }
      });
    });

    BFF.MEMBERS.forEach(function (m) {
      netRawCents[m] = paidCents[m] - owedCents[m];
      netAfterSettledCents[m] = netRawCents[m];
    });

    // 应用已结清的转账：from 已付给 to，所以 from 的净额增加，to 的净额减少
    const settledList = Array.isArray(settledTransfers) ? settledTransfers : [];
    settledList.forEach(function (tr) {
      const amt = Math.round(Number(tr.amountSgdCents || 0));
      if (amt <= 0) return;
      if (netAfterSettledCents[tr.from] !== undefined) {
        netAfterSettledCents[tr.from] += amt;
      }
      if (netAfterSettledCents[tr.to] !== undefined) {
        netAfterSettledCents[tr.to] -= amt;
      }
    });

    // 最少转账次数算法（贪心匹配最大债权人和最大债务人）
    const creditors = [];
    const debtors = [];
    BFF.MEMBERS.forEach(function (m) {
      const bal = netAfterSettledCents[m];
      if (bal > 0) creditors.push({ member: m, cents: bal });
      else if (bal < 0) debtors.push({ member: m, cents: -bal });
    });

    creditors.sort(function (a, b) { return b.cents - a.cents; });
    debtors.sort(function (a, b) { return b.cents - a.cents; });

    const pendingTransfers = [];
    let ci = 0;
    let di = 0;
    while (ci < creditors.length && di < debtors.length) {
      const c = creditors[ci];
      const d = debtors[di];
      const transferCents = Math.min(c.cents, d.cents);
      if (transferCents > 0) {
        pendingTransfers.push({
          from: d.member,
          to: c.member,
          amountSgdCents: transferCents
        });
      }
      c.cents -= transferCents;
      d.cents -= transferCents;
      if (c.cents === 0) ci += 1;
      if (d.cents === 0) di += 1;
    }

    const totalUnsettledCents = pendingTransfers.reduce(function (sum, t) {
      return sum + t.amountSgdCents;
    }, 0);

    return {
      paidCents: paidCents,
      owedCents: owedCents,
      netRawCents: netRawCents,
      netCents: netAfterSettledCents,
      pendingTransfers: pendingTransfers,
      settledTransfers: settledList,
      totalUnsettledCents: totalUnsettledCents
    };
  }

  /**
   * 费用统计 Dashboard（每笔费用只计一次，按其保存的历史汇率折算）
   */
  function computeDashboardStats(expenses, settledTransfers, currentRate) {
    const rate = Number(currentRate) > 0 ? Number(currentRate) : 5.5;
    let totalSgdCents = 0;
    let totalCnyCents = 0;
    let originalSgdCents = 0;
    let originalCnyCents = 0;

    const byDateSgdCents = {};
    const byCategorySgdCents = {};
    BFF.CATEGORIES.forEach(function (c) {
      byCategorySgdCents[c] = 0;
    });

    (expenses || []).forEach(function (exp) {
      const expRate = Number(exp.exchangeRate) > 0 ? Number(exp.exchangeRate) : rate;
      const sgdCents =
        typeof exp.sgdCents === 'number'
          ? exp.sgdCents
          : convertToSgdCents(exp.amount, exp.currency, expRate);
      const cnyCents =
        typeof exp.cnyCents === 'number'
          ? exp.cnyCents
          : convertToCnyCents(exp.amount, exp.currency, expRate);

      totalSgdCents += sgdCents;
      totalCnyCents += cnyCents;

      if (exp.currency === 'SGD') {
        originalSgdCents += toCents(exp.amount);
      } else {
        originalCnyCents += toCents(exp.amount);
      }

      const dKey = exp.date || '未指定日期';
      byDateSgdCents[dKey] = (byDateSgdCents[dKey] || 0) + sgdCents;

      const cat = exp.category || 'Others';
      byCategorySgdCents[cat] = (byCategorySgdCents[cat] || 0) + sgdCents;
    });

    const settlement = calculateSettlements(expenses, settledTransfers);

    return {
      count: (expenses || []).length,
      totalSgdCents: totalSgdCents,
      totalCnyCents: totalCnyCents,
      originalSgdCents: originalSgdCents,
      originalCnyCents: originalCnyCents,
      byDateSgdCents: byDateSgdCents,
      byCategorySgdCents: byCategorySgdCents,
      settlement: settlement,
      displayRate: rate
    };
  }

  BFF.finance = {
    toCents: toCents,
    centsToAmount: centsToAmount,
    convertToSgdCents: convertToSgdCents,
    convertToCnyCents: convertToCnyCents,
    splitExpenseCents: splitExpenseCents,
    calculateSettlements: calculateSettlements,
    computeDashboardStats: computeDashboardStats
  };
})(window);
