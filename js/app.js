(function (global) {
  'use strict';

  document.addEventListener('DOMContentLoaded', function () {
    if (global.BFF && global.BFF.ui) {
      global.BFF.ui.init();
    }
  });
})(window);
