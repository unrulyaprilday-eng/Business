(function (global) {
  'use strict';

  var instances = new WeakMap();
  var nextId = 0;
  var palette = ['#3979c8', '#c27c42', '#34877e', '#806caf', '#bd6176'];
  var ns = 'http://www.w3.org/2000/svg';

  function node(tag, attrs, parent) {
    var el = document.createElementNS(ns, tag);
    Object.keys(attrs || {}).forEach(function (key) { el.setAttribute(key, attrs[key]); });
    if (parent) parent.appendChild(el);
    return el;
  }

  function niceStep(raw) {
    if (!isFinite(raw) || raw <= 0) return 1;
    var power = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10));
    var fraction = raw / power;
    var nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10;
    return nice * power;
  }

  // The harmonic tangents stay inside each adjacent pair's values. Missing data
  // is split into separate segments before this function is called.
  function curve(points, x, y) {
    var slopes = points.map(function (p, i) {
      var before = i ? y(p.v) - y(points[i - 1].v) : 0;
      var after = i < points.length - 1 ? y(points[i + 1].v) - y(p.v) : 0;
      if (!i) return after;
      if (i === points.length - 1) return before;
      return before * after > 0 ? 2 * before * after / (before + after) : 0;
    });
    return points.map(function (p, i) {
      if (!i) return 'M' + x(p.i) + ' ' + y(p.v);
      var previous = points[i - 1], span = (x(p.i) - x(previous.i)) / 3;
      return ' C' + (x(previous.i) + span) + ' ' + (y(previous.v) + slopes[i - 1] / 3) +
        ' ' + (x(p.i) - span) + ' ' + (y(p.v) - slopes[i] / 3) + ' ' + x(p.i) + ' ' + y(p.v);
    }).join('');
  }

  function draw(host, options) {
    if (!host || !host.ownerDocument) throw new TypeError('MultiSiteTrend.draw requires a host element');
    var old = instances.get(host);
    if (old) old.destroy();
    options = options || {};
    var labels = Array.isArray(options.labels) ? options.labels.slice(0, 366) : [];
    var tips = Array.isArray(options.tips) ? options.tips : [];
    var series = (Array.isArray(options.series) ? options.series : []).slice(0, 5).map(function (item, index) {
      return {
        name: String(item && item.name != null ? item.name : ''),
        color: /^#[0-9a-f]{6}$/i.test(item && item.color || '') ? item.color : palette[index],
        values: labels.map(function (_, i) {
          var v = item && Array.isArray(item.values) ? item.values[i] : null;
          return typeof v === 'number' && isFinite(v) ? v : null;
        }),
        dashed: !!(item && item.dashed)
      };
    });
    var format = typeof options.format === 'function' ? options.format : function (v) { return String(v) + (options.percent ? '%' : ''); };
    var height = typeof options.height === 'number' && isFinite(options.height) ? Math.max(120, options.height) : 225;
    var metric = options.metric == null ? '趋势' : String(options.metric);
    var percent = !!options.percent;
    var bars = options.type === 'bar';
    var singleBars = bars && labels.length === 1;
    var comparison = series.length === 2 && /^(本期|当期)$/.test(series[0].name) && /^(上期|同期)$/.test(series[1].name);
    var singleSites = !bars && labels.length === 1 && !comparison;
    var requestedHeight = height;
    var idPrefix = 'ms-trend-' + (++nextId);
    var doc = host.ownerDocument;
    var activeIndex = -1;
    var destroyed = false;
    var chartLeft = 54;
    var chartPlotWidth = 0;
    var layout = null;
    var guide = null;
    var guidePoints = [];
    var keyboardMode = false;
    var renderedWidth = -1;
    var root = doc.createElement('div');
    root.className = 'ms-trend' + (singleSites ? ' ms-trend-single-sites' : '');
    root.setAttribute('role', 'group');
    root.setAttribute('aria-label', metric + (bars ? '站点柱状图' : '趋势图'));
    if (labels.length) root.setAttribute('tabindex', '0');
    root.setAttribute('aria-roledescription', bars ? '交互式柱状图' : '交互式折线图');
    root.setAttribute('aria-description', (singleSites ? '当前只有一个时段，各站圆点位于同一时刻，标签列出各站数值。' : '') + '左右方向键切换数据，Home 和 End 跳到起止位置，Escape 隐藏提示。');
    root.style.height = height + 'px';
    var svg = node('svg', { class: 'ms-trend-svg', 'aria-hidden': 'true' });
    var tip = doc.createElement('div');
    tip.className = 'ms-trend-tip';
    tip.setAttribute('role', 'status');
    tip.setAttribute('aria-live', 'polite');
    tip.hidden = true;
    root.appendChild(svg);
    root.appendChild(tip);
    host.classList.add('ms-plot');
    host.replaceChildren(root);

    function render() {
      if (destroyed || !root.isConnected) return;
      var width = Math.max(240, Math.round(host.clientWidth || host.getBoundingClientRect().width || 600));
      if (width === renderedWidth) return;
      renderedWidth = width;
      // Narrow single-period labels use one column; leave enough vertical room
      // for every site's name and exact value without moving the data points.
      if (singleSites) {
        height = Math.max(requestedHeight, (width < 420 ? series.length : Math.ceil(series.length / 2)) * 36 + 62);
        root.style.height = height + 'px';
      }
      var wasVisible = !tip.hidden;
      var left = 54;
      var right = 12;
      var top = singleBars ? 26 : height >= 180 ? 24 : 12;
      var bottom = singleBars ? 42 : 29;
      var plotW = Math.max(80, width - left - right);
      var plotH = Math.max(55, height - top - bottom);
      var nums = [];
      series.forEach(function (s) { s.values.forEach(function (v) { if (v !== null) nums.push(v); }); });
      var min = nums.length ? Math.min.apply(Math, nums) : 0;
      var max = nums.length ? Math.max.apply(Math, nums) : 1;
      if (nums.length && min === max) {
        var pad = Math.abs(max) * 0.12 || 1;
        min -= pad;
        max += pad;
      } else if (nums.length) {
        var extra = (max - min) * 0.1;
        min -= extra;
        max += extra;
      }
      if (nums.length && Math.min.apply(Math, nums) < 0) max = Math.max(0, max);
      if (nums.length && Math.min.apply(Math, nums) >= 0) min = !percent || bars ? 0 : Math.max(0, min);
      if (bars) { min = Math.min(0, min); max = Math.max(0, max); }
      var step = niceStep((max - min) / (height < 180 ? 3 : 4));
      var axisMin = Math.floor(min / step) * step;
      var axisMax = Math.ceil(max / step) * step;
      if (axisMin === axisMax) axisMax = axisMin + step;
      function x(i) {
        if (bars) return left + (i + .5) * plotW / labels.length;
        return labels.length <= 1 ? left + plotW * (singleSites && width < 420 ? .18 : .5) : left + i * plotW / (labels.length - 1);
      }
      function y(v) { return top + (axisMax - v) * plotH / (axisMax - axisMin); }
      function barX(i, si) {
        if (singleBars) return left + (si + .5) * plotW / Math.max(1, series.length);
        var groupWidth = Math.min(62, plotW / labels.length * .76);
        return x(i) - groupWidth / 2 + (si + .5) * groupWidth / Math.max(1, series.length);
      }
      function tickText(value) {
        value = Math.abs(value) < step * 1e-8 ? 0 : value;
        var digits = Math.min(10, Math.max(0, -Math.floor(Math.log(step) / Math.LN10) + 1));
        var abs = Math.abs(value);
        if (percent) return Number(value.toFixed(digits)).toString() + '%';
        if (abs >= 100000000 && abs < 1e12) return Number((value / 100000000).toFixed(2)) + '亿';
        if (abs >= 10000 && abs < 100000000) return Number((value / 10000).toFixed(2)) + '万';
        if (abs >= 1e12 || (abs > 0 && abs < 0.00001)) return value.toExponential(3).replace('e+', 'e');
        return value.toLocaleString('en-US', { maximumFractionDigits: digits });
      }
      var widest = 0;
      for (var tick = axisMin, tickGuard = 0; tick <= axisMax + step * 0.001 && tickGuard < 12; tick += step, tickGuard++) widest = Math.max(widest, tickText(tick).length);
      left = Math.min(Math.max(40, width * 0.3), Math.max(38, widest * 6.5 + 13));
      chartLeft = left;
      chartPlotWidth = Math.max(80, width - left - right);
      plotW = chartPlotWidth;
      layout = { width: width, x: x, barX: barX, y: y, top: top, bottom: top + plotH };
      svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
      svg.setAttribute('height', String(height));
      svg.replaceChildren();
      var defs = node('defs', {}, svg);
      series.forEach(function (s, i) {
        var fill = node('linearGradient', { id: idPrefix + '-fill-' + i, x1: 0, x2: 0, y1: 0, y2: 1 }, defs);
        node('stop', { offset: 0, 'stop-color': s.color, 'stop-opacity': bars ? '.98' : '.19' }, fill);
        node('stop', { offset: 1, 'stop-color': s.color, 'stop-opacity': bars ? '.34' : '.008' }, fill);
      });
      var grid = node('g', { class: 'ms-trend-grid' }, svg);
      for (var val = axisMin, guard = 0; val <= axisMax + step * 0.001 && guard < 12; val += step, guard++) {
        var yy = y(val);
        node('line', { x1: left, y1: yy, x2: width - right, y2: yy, class: Math.abs(val) < step * 1e-8 ? 'ms-trend-zero' : '' }, grid);
        var text = node('text', { x: left - 8, y: yy + 4, 'text-anchor': 'end', class: 'ms-trend-ylabel' }, grid);
        text.textContent = tickText(val);
      }
      var labelGroup = node('g', { class: 'ms-trend-labels' }, svg);
      if (labels.length && !singleBars) {
        var longest = Math.max.apply(Math, labels.map(function (label) { return String(label).length; }));
        var labelWidth = Math.max(60, Math.min(145, longest * 6.2 + 12));
        var slots = Math.min(labels.length, Math.max(2, Math.floor(plotW / labelWidth) + 1));
        var indices = labels.length === 1 ? [0] : Array.from({ length: slots }, function (_, slot) { return Math.round(slot * (labels.length - 1) / (slots - 1)); });
        indices.forEach(function (i) {
          var anchor = bars || labels.length === 1 ? 'middle' : i === 0 ? 'start' : i === labels.length - 1 ? 'end' : 'middle';
          var tx = bars ? Math.min(width - labelWidth / 2, Math.max(left + labelWidth / 2, x(i))) : x(i);
          var text = node('text', { x: tx, y: height - 7, 'text-anchor': anchor, class: 'ms-trend-xlabel' }, labelGroup);
          text.textContent = String(labels[i]);
        });
      }
      var lines = node('g', { class: 'ms-trend-lines' }, svg);
      series.forEach(function (s, si) {
        if (singleSites) return;
        if (bars) {
          var groupWidth = Math.min(62, plotW / labels.length * .76);
          var column = singleBars ? Math.min(62, plotW / Math.max(1, series.length) * .38) : groupWidth / Math.max(1, series.length);
          s.values.forEach(function (v, i) {
            var center = barX(i, si);
            if (singleBars) {
              var slot = plotW / Math.max(1, series.length);
              var chars = Math.max(2, Math.floor((slot - 9) / 11));
              var caption = s.name.length > chars ? s.name.slice(0, chars - 1) + '…' : s.name;
              var name = node('text', { x: center, y: height - 8, 'text-anchor': 'middle', class: 'ms-trend-xlabel ms-trend-bar-name' }, labelGroup);
              name.textContent = caption;
              if (caption !== s.name) node('title', {}, name).textContent = s.name;
              var printed = v === null ? '—' : String(format(v));
              var direct = printed.length * 6.6 < slot - 8;
              if (direct) {
                var number = node('text', { x: center, y: v !== null && v < 0 ? y(v) + 17 : y(v === null ? 0 : v) - 10,
                  'text-anchor': 'middle', fill: s.color, class: 'ms-trend-bar-value' }, lines);
                number.textContent = printed;
              }
            }
            if (v === null) return;
            if (v === 0) {
              node('line', { x1: center - column / 2, x2: center + column / 2, y1: y(0), y2: y(0), stroke: s.color, 'stroke-width': 2, 'stroke-linecap': 'round' }, lines);
              return;
            }
            var rect = node('rect', {
              x: center - column / 2, y: Math.min(y(0), y(v)),
              width: Math.max(1, column - (singleBars ? 0 : Math.min(1.5, column * .15))), height: Math.abs(y(0) - y(v)),
              rx: Math.min(singleBars ? 4 : 2, column / 4, Math.abs(y(0) - y(v)) / 2), fill: 'url(#' + idPrefix + '-fill-' + si + ')'
            }, lines);
            var periodLabel = tips[i] ? tips[i].dates[si] + (tips[i].title ? ' ' + tips[i].title : '') : labels[i];
            node('title', {}, rect).textContent = s.name + ' · ' + periodLabel + ' · ' + String(format(v));
          });
          return;
        }
        var segments = [];
        var segment = [];
        s.values.forEach(function (v, i) {
          if (v === null) { if (segment.length) segments.push(segment); segment = []; }
          else segment.push({ i: i, v: v });
        });
        if (segment.length) segments.push(segment);
        segments.forEach(function (points) {
          var path = curve(points, x, y);
          if (!si && (series.length === 1 || series[1].dashed) && points.length > 1) {
            var zeroY = axisMin <= 0 && axisMax >= 0 ? y(0) : top + plotH;
            node('path', { d: path + ' L' + x(points[points.length - 1].i) + ' ' + zeroY + ' L' + x(points[0].i) + ' ' + zeroY + ' Z', fill: 'url(#' + idPrefix + '-fill-' + si + ')', class: 'ms-trend-area' }, lines);
          }
          node('path', { d: path, fill: 'none', stroke: s.color, 'stroke-width': s.dashed ? '1.8' : comparison && !si ? '2.7' : '2.2', 'stroke-dasharray': s.dashed ? '5 5' : '', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', class: 'ms-trend-line' }, lines);
          if (comparison && !si && height >= 180 && points.length > 1) {
            node('path', { d: path, fill: 'none', stroke: '#b5e3ff', 'stroke-width': '.8', 'stroke-opacity': '.76',
              transform: 'translate(0 .8)', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', class: 'ms-trend-polish' }, lines);
          }
          points.forEach(function (p) {
            if (labels.length === 1 && comparison) {
              // 两期共享同一时间点，在左右两侧分别标值，不把不同系列连成一条线。
              var valueText = String(format(p.v));
              var caption = s.name + '  ' + valueText;
              if (caption.length * 7 + 22 > plotW / 2) caption = valueText;
              if (caption.length * 7 + 14 < plotW / 2) {
                node('text', { x: x(p.i) + (si ? 12 : -12), y: y(p.v) + 4,
                  'text-anchor': si ? 'start' : 'end', fill: si ? '#536c89' : '#215fd3',
                  class: 'ms-trend-single-label' }, lines).textContent = caption;
              }
            }
            if (points.length === 1 || labels.length <= 4) node('circle', { cx: x(p.i), cy: y(p.v), r: points.length === 1 ? 3.6 : 2.4, fill: '#fff', stroke: s.color, 'stroke-width': '1.7', class: 'ms-trend-point' }, lines);
          });
        });
      });
      if (singleSites && nums.length) {
        var singleLayer = node('g', { class: 'ms-trend-site-labels' }, svg);
        var narrow = width < 420;
        var centerX = x(0);
        var items = series.map(function (s, si) {
          var value = s.values[0];
          return { series: s, index: si, value: value, actualY: value === null ? top + plotH - 15 : y(value) };
        }).sort(function (a, b) { return a.actualY - b.actualY || a.index - b.index; });
        items.forEach(function (item, i) { item.side = narrow || i % 2 ? 1 : -1; });
        [-1, 1].forEach(function (side) {
          var column = items.filter(function (item) { return item.side === side; });
          var firstY = top + 14, lastY = top + plotH - 15, spacing = 36;
          column.forEach(function (item, i) {
            item.labelY = Math.max(firstY, Math.min(lastY, item.actualY));
            if (i) item.labelY = Math.max(item.labelY, column[i - 1].labelY + spacing);
          });
          if (column.length) {
            column[column.length - 1].labelY = Math.min(lastY, column[column.length - 1].labelY);
            for (var i = column.length - 2; i >= 0; i--) column[i].labelY = Math.min(column[i].labelY, column[i + 1].labelY - spacing);
          }
          column.forEach(function (item) {
            var labelX = centerX + side * 26;
            var anchor = side > 0 ? 'start' : 'end';
            var room = side > 0 ? width - right - labelX : labelX - left - 6;
            var valueText = item.value === null ? '—' : String(format(item.value));
            var label = node('g', { class: 'ms-trend-site-label' }, singleLayer);
            node('title', {}, label).textContent = item.series.name + ' · ' + labels[0] + ' · ' + valueText;
            if (item.value !== null) {
              node('path', { d: 'M' + (centerX + side * 5) + ' ' + item.actualY + ' L' + (centerX + side * 16) + ' ' + item.labelY +
                ' H' + (labelX - side * 5), fill: 'none', stroke: item.series.color, class: 'ms-trend-site-leader' }, label);
            }
            var name = node('text', { x: labelX, y: item.labelY - 3, 'text-anchor': anchor, fill: item.series.color, class: 'ms-trend-site-name' }, label);
            name.textContent = item.series.name;
            var value = node('text', { x: labelX, y: item.labelY + 12, 'text-anchor': anchor, class: 'ms-trend-site-value' }, label);
            value.textContent = valueText;
            // Text length only constrains exceptionally long identifiers or
            // formatted values; ordinary names and numbers keep natural widths.
            var nameWidth = Array.from(item.series.name).reduce(function (n, ch) { return n + (ch.charCodeAt(0) > 255 ? 11.5 : 6.3); }, 0);
            if (nameWidth > room) { name.setAttribute('textLength', room); name.setAttribute('lengthAdjust', 'spacingAndGlyphs'); }
            if (valueText.length * 7 > room) { value.setAttribute('textLength', room); value.setAttribute('lengthAdjust', 'spacingAndGlyphs'); }
          });
        });
        var marked = [];
        items.forEach(function (item) {
          if (item.value === null || marked.indexOf(item.value) >= 0) return;
          marked.push(item.value);
          var coincident = items.filter(function (other) { return other.value === item.value; });
          // Identical values keep exactly the same x/y. Concentric colored rings
          // expose all coincident sites instead of inventing offset timestamps.
          coincident.slice().reverse().forEach(function (other, i) {
            node('circle', { cx: centerX, cy: item.actualY, r: 3.2 + (coincident.length - 1 - i) * 1.8,
              fill: '#fff', stroke: other.series.color, 'stroke-width': 1.7, class: 'ms-trend-point' }, singleLayer);
          });
        });
      }
      if (!bars && comparison && height >= 210 && width >= 390 && labels.length >= 5) {
        var firstValues = series[0].values.filter(function (v) { return v !== null; });
        var peak = firstValues.length ? Math.max.apply(Math, firstValues) : 0;
        var peakIndex = series[0].values.indexOf(peak);
        if (peakIndex >= 0 && firstValues.length >= 5 && peak > Math.min.apply(Math, firstValues)) {
          var peakX = x(peakIndex), peakY = y(peak), caption = String(format(peak));
          var half = caption.length * 3.4 + 8;
          if (half * 2 < plotW * .45 && peakY >= 20) {
            var annotation = node('g', { class: 'ms-trend-peak' }, svg);
            node('circle', { cx: peakX, cy: peakY, r: 7.5, fill: series[0].color, 'fill-opacity': '.10' }, annotation);
            node('circle', { cx: peakX, cy: peakY, r: 3.8, fill: series[0].color, stroke: '#fff', 'stroke-width': 2 }, annotation);
            var labelX = Math.max(left + half, Math.min(width - right - half, peakX));
            node('rect', { x: labelX - half, y: peakY - 25, width: half * 2, height: 17, rx: 4, fill: '#fff' }, annotation);
            node('text', { x: labelX, y: peakY - 12, 'text-anchor': 'middle', fill: series[0].color, class: 'ms-trend-peak-label' }, annotation).textContent = caption;
          }
        }
      }
      if (!nums.length) {
        var empty = node('text', { x: left + plotW / 2, y: top + plotH / 2, 'text-anchor': 'middle', class: 'ms-trend-empty' }, svg);
        empty.textContent = '暂无已发生数据';
      }
      guide = node('g', { class: 'ms-trend-guide', display: 'none' }, svg);
      node('line', { x1: 0, x2: 0, y1: top, y2: top + plotH, class: 'ms-trend-guide-line', visibility: singleBars ? 'hidden' : 'visible' }, guide);
      guidePoints = series.map(function (s) {
        var group = node('g', {}, guide);
        node('circle', { r: 6, fill: s.color, 'fill-opacity': '.12' }, group);
        node('circle', { r: 3.2, fill: '#fff', stroke: s.color, 'stroke-width': 2 }, group);
        return group;
      });
      node('rect', { x: left - 6, y: top, width: plotW + 12, height: plotH, class: 'ms-trend-hit' }, svg);
      if (activeIndex >= labels.length) activeIndex = -1;
      if (activeIndex >= 0 && wasVisible) showTip(activeIndex);
    }

    function showTip(index) {
      if (index < 0 || index >= labels.length || !layout) return;
      if (index === activeIndex && !tip.hidden && guide && guide.getAttribute('display') !== 'none') return;
      activeIndex = index;
      tip.replaceChildren();
      var detail = tips[index];
      var heading = detail ? detail.title : labels[index];
      if (heading) {
        var title = doc.createElement('div');
        title.className = 'ms-trend-tip-title';
        title.textContent = String(heading);
        tip.appendChild(title);
      }
      series.forEach(function (s, si) {
        var value = s.values[index];
        var row = doc.createElement('div');
        var swatch = doc.createElement('i');
        var name = doc.createElement('span');
        var number = doc.createElement('strong');
        row.className = 'ms-trend-tip-row';
        swatch.className = 'ms-trend-tip-swatch';
        swatch.style.borderColor = s.color;
        if (s.dashed) swatch.style.borderTopStyle = 'dashed';
        name.textContent = detail ? s.name + ' ' + detail.dates[si] : s.name;
        number.textContent = value === null ? '—' : String(format(value));
        row.appendChild(swatch);
        row.appendChild(name);
        row.appendChild(number);
        tip.appendChild(row);
        guidePoints[si].setAttribute('visibility', value === null ? 'hidden' : 'visible');
        if (value !== null) guidePoints[si].setAttribute('transform', 'translate(' + (bars ? layout.barX(index, si) - layout.x(index) : 0) + ' ' + layout.y(value) + ')');
      });
      tip.hidden = false;
      var stepX = layout.x(index);
      guide.setAttribute('display', 'inline');
      guide.setAttribute('transform', 'translate(' + stepX + ' 0)');
      var tipWidth = tip.offsetWidth;
      var tipHeight = tip.offsetHeight;
      var left = stepX + 14;
      if (left + tipWidth > layout.width - 4) left = stepX - tipWidth - 14;
      tip.style.left = Math.max(4, Math.min(layout.width - tipWidth - 4, left)) + 'px';
      var pointY = layout.top + (layout.bottom - layout.top) / 2;
      for (var si = 0; si < series.length; si++) {
        if (series[si].values[index] !== null) { pointY = layout.y(series[si].values[index]); break; }
      }
      var above = pointY - tipHeight - 10;
      var below = pointY + 10;
      var top = above >= 4 ? above : below + tipHeight <= height - 4 ? below : 4;
      tip.style.top = Math.max(4, Math.min(height - tipHeight - 4, top)) + 'px';
    }

    function onPointer(event) {
      if (!layout || !labels.length) return;
      keyboardMode = false;
      var bounds = svg.getBoundingClientRect();
      var localX = (event.clientX - bounds.left) * layout.width / (bounds.width || layout.width);
      var localY = (event.clientY - bounds.top) * height / (bounds.height || height);
      if (localX < chartLeft - 8 || localX > chartLeft + chartPlotWidth + 8 || localY < layout.top || localY > layout.bottom) { hideTip(); return; }
      var fraction = (localX - chartLeft) / chartPlotWidth;
      var index = bars ? Math.floor(fraction * labels.length) : Math.round(fraction * (labels.length - 1));
      showTip(Math.max(0, Math.min(labels.length - 1, index)));
    }
    function onDown(event) {
      onPointer(event);
    }
    function hideTip() {
      tip.hidden = true;
      if (guide) guide.setAttribute('display', 'none');
    }
    function onLeave(event) {
      if (event.pointerType === 'touch') return;
      if (!keyboardMode) hideTip();
    }
    function onFocus() {
      keyboardMode = true;
      showTip(activeIndex < 0 ? 0 : activeIndex);
    }
    function onBlur(event) {
      if (!root.contains(event.relatedTarget)) { keyboardMode = false; hideTip(); }
    }
    function onKey(event) {
      if (!labels.length) return;
      if (event.key === 'Escape') { event.preventDefault(); hideTip(); return; }
      var index = Math.max(0, activeIndex);
      var next = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? Math.min(labels.length - 1, index + 1) :
        event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? Math.max(0, index - 1) :
          event.key === 'Home' ? 0 : event.key === 'End' ? labels.length - 1 : -1;
      if (next >= 0) {
        event.preventDefault();
        keyboardMode = true;
        showTip(next);
      }
    }
    root.addEventListener('pointermove', onPointer);
    root.addEventListener('pointerdown', onDown);
    root.addEventListener('focusin', onFocus);
    root.addEventListener('pointerleave', onLeave);
    root.addEventListener('focusout', onBlur);
    root.addEventListener('keydown', onKey);
    var observer = typeof global.ResizeObserver === 'function' ? new global.ResizeObserver(render) : null;
    if (observer) observer.observe(host);
    render();
    var handle = {
      destroy: function () {
        if (destroyed) return;
        destroyed = true;
        if (observer) observer.disconnect();
        root.removeEventListener('pointermove', onPointer);
        root.removeEventListener('pointerdown', onDown);
        root.removeEventListener('focusin', onFocus);
        root.removeEventListener('pointerleave', onLeave);
        root.removeEventListener('focusout', onBlur);
        root.removeEventListener('keydown', onKey);
        if (root.parentNode === host) host.replaceChildren();
        instances.delete(host);
      }
    };
    instances.set(host, handle);
    return handle;
  }

  function destroy(host) {
    var handle = host && instances.get(host);
    if (handle) handle.destroy();
  }

  global.MultiSiteTrend = { draw: draw, destroy: destroy };
}(window));
