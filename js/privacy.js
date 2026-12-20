(function () {
  var LOGGER = 'https://site-api.white-violet-b3e7.workers.dev/';

  function init() {
    var statusEl = document.getElementById('optout-status');
    var button = document.getElementById('optout-btn');
    var resultEl = document.getElementById('optout-result');
    if (!statusEl || !button || !resultEl) return;

    function showResult(text) {
      resultEl.textContent = text;
      resultEl.hidden = !text;
    }

    function forgetRecent() {
      var failText = '自動刪除沒有成功。如需刪除紀錄，請寄信到第一點的聯絡信箱。';
      if (!/^https?:\/\//.test(LOGGER) || !window.fetch) {
        showResult(failText);
        return;
      }
      showResult('正在刪除您最近的造訪紀錄…');
      fetch(LOGGER.replace(/\/+$/, '') + '/forget', { method: 'POST', body: '{}' })
        .then(function (res) { return res.json(); })
        .then(function (data) {
          if (!data || !data.ok) throw new Error('failed');
          var minutes = data.minutes || 30;
          showResult(data.deleted > 0
            ? '已刪除您最近 ' + minutes + ' 分鐘內的 ' + data.deleted + ' 筆造訪紀錄。'
            : '最近 ' + minutes + ' 分鐘內沒有您的造訪紀錄。');
        })
        .catch(function () { showResult(failText); });
    }

    function isOff() {
      try {
        return localStorage.getItem('nolog') === '1';
      } catch (e) {
        return null;
      }
    }

    function render() {
      var off = isOff();
      if (off === null) {
        statusEl.textContent = '這個瀏覽器無法儲存設定。請改用關閉 JavaScript 或阻擋外掛的方式拒絕記錄。';
        button.hidden = true;
        return;
      }
      statusEl.textContent = off
        ? '目前狀態：這個瀏覽器的造訪不會被記錄。'
        : '目前狀態：這個瀏覽器的造訪會被記錄。';
      button.textContent = off ? '恢復記錄' : '停止記錄我的造訪';
      button.hidden = false;
    }

    button.addEventListener('click', function () {
      var turningOff = !isOff();
      try {
        if (turningOff) localStorage.setItem('nolog', '1');
        else localStorage.removeItem('nolog');
      } catch (e) {}
      render();
      if (turningOff) forgetRecent();
      else showResult('');
    });

    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
