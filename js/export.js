(function (global) {
  'use strict';

  const BFF = (global.BFF = global.BFF || {});

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 100);
  }

  function csvEscape(val) {
    const s = String(val == null ? '' : val);
    if (/[",\r\n]/.test(s)) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  function buildExpenseRows(state) {
    const headers = [
      '日期',
      '费用名称',
      '类别',
      '原始币种',
      '原始金额',
      '汇率 (1 SGD = ? CNY)',
      '折合 SGD',
      '折合 CNY',
      '付款人 (Paid by)',
      '分摊成员 (Included)',
      '备注'
    ];
    const rows = (state.expenses || []).map(function (e) {
      const rate = Number(e.exchangeRate) || state.exchangeRate || 5.5;
      const sgdCents =
        typeof e.sgdCents === 'number'
          ? e.sgdCents
          : BFF.finance.convertToSgdCents(e.amount, e.currency, rate);
      const cnyCents =
        typeof e.cnyCents === 'number'
          ? e.cnyCents
          : BFF.finance.convertToCnyCents(e.amount, e.currency, rate);
      return [
        e.date || '',
        e.name || '',
        e.category || 'Others',
        e.currency || 'SGD',
        Number(e.amount || 0).toFixed(2),
        rate.toFixed(4),
        BFF.finance.centsToAmount(sgdCents),
        BFF.finance.centsToAmount(cnyCents),
        e.paidBy || '',
        (e.included || []).join(' / '),
        e.notes || ''
      ];
    });
    return { headers: headers, rows: rows };
  }

  function exportExpensesCSV(state) {
    const data = buildExpenseRows(state);
    const lines = [data.headers.map(csvEscape).join(',')].concat(
      data.rows.map(function (r) {
        return r.map(csvEscape).join(',');
      })
    );
    // 加 UTF-8 BOM，确保 Excel 打开中文不乱码
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
      type: 'text/csv;charset=utf-8;'
    });
    downloadBlob(blob, 'BFF成都旅行_费用记录.csv');
    return true;
  }

  function exportExpensesExcel(state) {
    const data = buildExpenseRows(state);
    if (global.XLSX && global.XLSX.utils) {
      const aoa = [data.headers].concat(data.rows);
      const ws = global.XLSX.utils.aoa_to_sheet(aoa);
      const wb = global.XLSX.utils.book_new();
      global.XLSX.utils.book_append_sheet(wb, ws, '费用记录');
      global.XLSX.writeFile(wb, 'BFF成都旅行_费用记录.xlsx');
      return true;
    }
    // 离线降级方案：生成 Excel 可直接打开的 HTML 表格 (.xls)
    const tableRows = [data.headers].concat(data.rows)
      .map(function (r, idx) {
        const tag = idx === 0 ? 'th' : 'td';
        return (
          '<tr>' +
          r.map(function (cell) {
            return '<' + tag + '>' + String(cell).replace(/</g, '&lt;') + '</' + tag + '>';
          }).join('') +
          '</tr>'
        );
      })
      .join('');
    const html =
      '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">' +
      '<head><meta charset="UTF-8"></head><body><table border="1">' +
      tableRows +
      '</table></body></html>';
    const blob = new Blob(['\uFEFF' + html], {
      type: 'application/vnd.ms-excel;charset=utf-8;'
    });
    downloadBlob(blob, 'BFF成都旅行_费用记录.xls');
    return true;
  }

  function exportItinerary(state) {
    const lines = [
      'BFF成都旅行 | 行程总表 (2027/09/22 - 2027/09/26)',
      '成员：' + BFF.MEMBERS.join(' · '),
      '去程航班：' + state.flights.outbound.date + ' ' + state.flights.outbound.flightNumber,
      '回程航班：' + state.flights.inbound.date + ' ' + state.flights.inbound.flightNumber,
      '============================================================',
      ''
    ];
    BFF.TRIP_DAYS.forEach(function (day) {
      lines.push('【' + day.label + '】');
      const items = (state.itinerary[day.key] || []);
      if (!items.length) {
        lines.push('  （暂无安排）');
      } else {
        items.forEach(function (it, idx) {
          lines.push('  ' + (idx + 1) + '. [' + (it.time || '--:--') + '] ' + (it.activity || '未命名活动'));
          if (it.location) lines.push('     地点：' + it.location + (it.address ? ' (' + it.address + ')' : ''));
          if (it.notes) lines.push('     备注：' + it.notes);
          lines.push('     Google Maps：' + BFF.maps.buildGoogleMapsUrl(it));
          lines.push('     高德地图：' + BFF.maps.buildAmapUrl(it));
        });
      }
      lines.push('');
    });
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
      type: 'text/plain;charset=utf-8;'
    });
    downloadBlob(blob, 'BFF成都旅行_每日行程.txt');
    return true;
  }

  function backupAllData(state) {
    const payload = {
      exportedAt: new Date().toISOString(),
      project: 'BFF成都旅行',
      members: BFF.MEMBERS,
      data: state
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8;'
    });
    downloadBlob(blob, 'BFF成都旅行_完整备份_' + new Date().toISOString().slice(0, 10) + '.json');
    return true;
  }

  function parseBackupFile(fileText) {
    const parsed = JSON.parse(fileText);
    if (parsed && parsed.data && typeof parsed.data === 'object') {
      return parsed.data;
    }
    if (parsed && parsed.itinerary && Array.isArray(parsed.expenses)) {
      return parsed;
    }
    throw new Error('备份文件格式不正确');
  }

  BFF.exporter = {
    exportExpensesCSV: exportExpensesCSV,
    exportExpensesExcel: exportExpensesExcel,
    exportItinerary: exportItinerary,
    backupAllData: backupAllData,
    parseBackupFile: parseBackupFile
  };
})(window);
