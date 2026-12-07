(function () {
  'use strict';
  var policy = window.CMPackagePolicy;
  if (!policy) return;
  // The dedicated strong notice also serves the channel page's existing warning entry.
  window.CMPackagePolicyAlert = true;
  var shownKeys = new Set(), openSignature = '', layer, banner, origin, background, previousInert, previousOverflow;
  var params = new URLSearchParams(window.location.search);
  var isChannelPage = document.body.getAttribute('data-cm-page') === 'channels';
  var skipInitial = isChannelPage && params.get('entry') === 'repack';
  function esc(value) { return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }
  function warningKey(row) { return JSON.stringify([row.channel.id, row.link.id, row.package.id, row.actualVersion, row.package.minCompatibleVersion]); }
  function signature(rows) { return rows.map(warningKey).sort().join('|'); }
  function latestRows() { return policy.affected(policy.read()); }
  function destination(row) { return '新渠道管理.html?view=channels&channel=' + encodeURIComponent(row.channel.id) + '&link=' + encodeURIComponent(row.link.id) + '&entry=repack'; }
  function close() {
    if (!layer) return;
    layer.remove(); layer = null; openSignature = '';
    if (background) background.inert = previousInert;
    document.body.style.overflow = previousOverflow;
    if (origin && document.contains(origin)) origin.focus();
  }
  function go(row) {
    close();
    if (isChannelPage && window.CM && window.CMLinks) {
      if (window.CM.refreshPackagePolicy) window.CM.refreshPackagePolicy();
      window.CM.go('channels', {channelId: row.channel.id, linkId: row.link.id, entry: 'repack'});
      window.CMLinks.open(row.channel.id, {media: row.link.media, focusLinkId: row.link.id});
    } else window.location.href = destination(row);
  }
  function strongAlert(rows) {
    if (layer || !rows.length) return;
    rows.forEach(function (row) { shownKeys.add(warningKey(row)); });
    openSignature = signature(rows);
    origin = document.activeElement;
    background = document.getElementById('cm-app') || document.getElementById('base');
    previousInert = background && background.inert;
    if (background) background.inert = true;
    previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    layer = document.createElement('div');
    layer.className = 'cm-policy-layer';
    layer.innerHTML = '<section class="cm-policy-dialog" role="alertdialog" aria-modal="true" aria-labelledby="cm-policy-title" aria-describedby="cm-policy-description">' +
      '<header class="cm-policy-header"><span class="cm-policy-icon" aria-hidden="true">!</span><div class="cm-policy-heading"><h2 id="cm-policy-title">渠道包版本过低</h2><p id="cm-policy-description">共影响 ' + rows.length + ' 条推广链接</p></div><button type="button" class="cm-policy-close" data-policy-close aria-label="关闭提醒">×</button></header>' +
      '<ul class="cm-policy-summary">' + rows.map(function (row, index) {
        return '<li class="cm-policy-item"><div class="cm-policy-item-info"><strong>' + esc(row.channel.name) + ' · ' + esc(row.link.linkName) + '</strong><p>' + esc(row.package.name) + '（' + esc(row.package.id) + '）</p><p class="cm-policy-versions">成品包 <b>' + esc(row.actualVersion) + '</b><span aria-hidden="true"> / </span>最低兼容版本 <strong>' + esc(row.package.minCompatibleVersion) + '</strong></p></div><button type="button" class="cm-policy-primary" data-policy-row="' + index + '">前往重新打包</button></li>';
      }).join('') + '</ul><footer class="cm-policy-footer"><p>关闭后仍可从渠道主表处理。</p><button type="button" class="cm-policy-secondary" data-policy-close>稍后处理</button></footer></section>';
    document.body.appendChild(layer);
    layer.addEventListener('click', function (event) {
      if (event.target.closest('[data-policy-close]')) { close(); return; }
      var button = event.target.closest('[data-policy-row]');
      var row = button && rows[Number(button.getAttribute('data-policy-row'))];
      if (row) go(row);
    });
    layer.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); return; }
      if (event.key !== 'Tab') return;
      var buttons = layer.querySelectorAll('button'), first = buttons[0], last = buttons[buttons.length - 1];
      if (event.shiftKey && (document.activeElement === first || !layer.contains(document.activeElement))) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    });
    layer.querySelector('[data-policy-close]').focus();
  }
  function review() {
    var rows = latestRows(), current = signature(rows);
    var keys = rows.map(warningKey);
    shownKeys = new Set(keys.filter(function (key) { return shownKeys.has(key); }));
    if (!rows.length) {
      close();
      if (banner) banner.remove();
      banner = null;
      return;
    }
    if (isChannelPage) {
      if (!banner) {
        banner = document.createElement('section'); banner.className = 'cm-policy-banner'; banner.setAttribute('role', 'status');
        banner.innerHTML = '<span class="cm-policy-icon" aria-hidden="true">!</span><strong></strong><button type="button" class="cm-policy-primary">查看详情</button>';
        var app = document.getElementById('cm-app'); app.insertBefore(banner, app.firstChild);
        banner.querySelector('button').addEventListener('click', function () { strongAlert(latestRows()); });
      }
      var label = banner.querySelector('strong'), message = rows.length + ' 条渠道链接需重新打包';
      if (label.textContent !== message) label.textContent = message;
    }
    if (skipInitial) { shownKeys = new Set(keys); skipInitial = false; return; }
    var modal = document.getElementById('cm-modal');
    if (modal && !modal.hidden) return; // Keep open forms and their unsaved values intact.
    if (layer ? current !== openSignature : keys.some(function (key) { return !shownKeys.has(key); })) { close(); strongAlert(rows); }
  }
  function refresh() { if (window.CM && window.CM.refreshPackagePolicy) window.CM.refreshPackagePolicy(); review(); }
  function init() {
    review();
    if (isChannelPage && params.get('entry') === 'repack' && params.get('channel') && window.CMLinks) window.CMLinks.open(params.get('channel'), {focusLinkId: params.get('link') || ''});
    window.addEventListener('storage', function (event) { if (event.key === policy.key || event.key === 'business.channel-management.v1' || event.key === null) refresh(); });
    window.addEventListener('focus', refresh);
    document.addEventListener('cm-build-updated', review);
    document.addEventListener('cm-policy-ready', function () { window.setTimeout(refresh, 0); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
