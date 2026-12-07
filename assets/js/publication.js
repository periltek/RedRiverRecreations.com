/* The Red - browser reader for a publication package mirrored from the app. */
(function () {
  'use strict';

  var index = window.RED_PUBLICATIONS || { packages: [] };
  var packages = Array.isArray(index.packages) ? index.packages : [];

  function $(selector) { return document.querySelector(selector); }

  function formatBytes(bytes) {
    var value = Number(bytes) || 0;
    if (value <= 0) { return ''; }
    if (value < 1024) { return value + ' B'; }
    if (value < 1024 * 1024) { return (value / 1024).toFixed(1) + ' KB'; }
    return (value / (1024 * 1024)).toFixed(1) + ' MB';
  }

  var LABELS = { feature: 'Newsletter', guide: 'Guide', events: 'Events', promo: 'Offers' };

  var id = new URLSearchParams(window.location.search).get('id');
  var pkg = packages.filter(function (entry) { return entry.id === id; })[0];

  if (!pkg) {
    $('#reader-empty').hidden = false;
    $('#reader-frame').hidden = true;
    $('#reader-tag').textContent = 'Not found';
    $('#reader-title').textContent = 'Publication unavailable';
    return;
  }

  var path = pkg.webPath || ('publications/' + pkg.id + '/' + (pkg.entryPoint || 'index.html'));
  var label = pkg.label || LABELS[pkg.layout] || 'Publication';

  document.title = pkg.title + ' - The Red';
  $('#reader-tag').textContent = label;
  $('#reader-title').textContent = pkg.title;
  $('#reader-summary').textContent = pkg.summary || '';

  var meta = ['v' + (pkg.version || 1)];
  var size = formatBytes(pkg.sizeBytes);
  if (size) { meta.push(size); }
  if (pkg.updatedUtc) {
    var date = new Date(pkg.updatedUtc);
    if (!isNaN(date.getTime())) {
      meta.push(date.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' }));
    }
  }
  $('#reader-meta').textContent = meta.join(' \u00b7 ');

  var frame = $('#reader-frame');
  frame.title = pkg.title;
  frame.src = path;

  var open = $('#reader-open');
  open.href = path;
})();
