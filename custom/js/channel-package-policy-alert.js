(function () {
  'use strict';
  var policy = window.CMPackagePolicy;
  if (!policy) return;
  // The dedicated strong notice also serves the channel page's existing warning entry.
  window.CMPackagePolicyAlert = true;
  var shownSignature = '', layer, banner, origin, background, previousInert, previousOverflow;
  var params = new URLSearchParams(window.location.search);
  var isChannelPage = document.body.getAttribute('data-cm-page') === 'channels';
  var skipInitial = isChannelPage && params.get('entry') === 'repack';
  function esc(value) { return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }
  function signature(rows) { return rows.map(function (row) { return [row.channel.id, row.link.id, row.package.id, row.actualVersion, row.package.minCompatibleVersion].join(':'); }).sort().join('|'); }
  function latestRows() { return policy.affected(policy.read()); }
  function destination(row) { return '新渠道管理.html?view=channels&channel=' + encodeURIComponent(row.channel.id) + '&link=' + encodeURIComponent(row.link.id) + '&entry=repack'; }
  function close() {
    if (!layer) return;
    layer.remove(); layer = null;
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
    origin = document.activeElement;
    background = document.getElementById('cm-app') || document.getElementById('base');
    previousInert = background && background.inert;
    if (background) background.inert = true;
    previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    layer = document.createElement('div');
    layer.className = 'cm-policy-layer';
    layer.innerHTML = '<section class="cm-policy-dialog" role="alertdialog" aria-modal="true" aria-labelledby="cm-policy-title" aria-describedby="cm-policy-description" tabindex="-1"><h2 id="cm-policy-title">渠道包版本过低，必须重新打包</h2><p id="cm-policy-description">以下成品包低于平台最低兼容版本。完成重新打包后，提醒才会解除。</p><div class="cm-policy-summary">' + rows.map(function (row, index) { return '<article><strong>' + esc(row.channel.name) + ' · ' + esc(row.link.linkName) + '</strong><p>' + esc(row.package.name) + '（' + esc(row.package.id) + '）</p><p>实际成品 <b>' + esc(row.actualVersion) + '</b> → 最低兼容 <b>' + esc(row.package.minCompatibleVersion) + '</b></p><button type="button" data-policy-row="' + index + '">前往重新打包</button></article>'; }).join('') + '</div></section>';
    document.body.appendChild(layer);
    layer.addEventListener('click', function (event) { var button = event.target.closest('[data-policy-row]'); if (button) go(rows[Number(button.getAttribute('data-policy-row'))]); });
    layer.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); }
      if (event.key !== 'Tab') return;
      var buttons = layer.querySelectorAll('button'), first = buttons[0], last = buttons[buttons.length - 1];
      if (event.shiftKey && (document.activeElement === first || !layer.contains(document.activeElement))) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    });
    layer.querySelector('button').focus();
  }
  function review() {
    var rows = latestRows(), current = signature(rows);
    if (banner) banner.remove();
    banner = null;
    if (!rows.length) { close(); shownSignature = ''; return; }
    if (isChannelPage) {
      banner = document.createElement('section'); banner.className = 'cm-policy-banner'; banner.setAttribute('role', 'alert');
      banner.innerHTML = '<div><strong>' + rows.length + ' 条渠道链接必须重新打包</strong><p>已成功打包的成品低于最低兼容版本；处理中和失败不会清除提醒。</p></div><button type="button">查看并重新打包</button>';
      var app = document.getElementById('cm-app'); app.insertBefore(banner, app.firstChild);
      banner.querySelector('button').addEventListener('click', function () { strongAlert(latestRows()); });
    }
    if (skipInitial) { shownSignature = current; skipInitial = false; return; }
    var modal = document.getElementById('cm-modal');
    if (modal && !modal.hidden) return; // Keep open forms and their unsaved values intact.
    if (current !== shownSignature) { close(); shownSignature = current; strongAlert(rows); }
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
