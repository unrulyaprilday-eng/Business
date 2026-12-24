(function (global) {
  'use strict';

  var instances = new WeakMap();
  var nextId = 0;
  var palette = ['#3979c8', '#c27c42', '#34877e', '#806caf', '#bd6176', '#658c42', '#a16b91', '#4b98ad', '#ae8b37', '#6878aa', '#b56850', '#588e69'];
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

  function textWidth(value) {
    return Array.from(String(value)).reduce(function (sum, ch) { return sum + (ch.charCodeAt(0) > 255 ? 11.5 : 6.4); }, 0);
  }

  function fitText(value, room) {
    var chars = Array.from(String(value));
    if (textWidth(value) <= room) return String(value);
    while (chars.length && textWidth(chars.join('') + '…') > room) chars.pop();
    return chars.length ? chars.join('') + '…' : '…';
  }

  // 今日最后一段可能只有几分钟，绘图和命中检测都按真实横向距离计算切线。
  function tangent(points, i, x, y) {
    function slope(j) {
      var a = points[j], b = points[j + 1];
      return (y(b) - y(a)) / (x(b) - x(a));
    }
    if (points.length < 2) return 0;
    if (!i) return slope(0);
    if (i === points.length - 1) return slope(i - 1);
    var before = slope(i - 1), after = slope(i);
    return before * after > 0 ? 2 * before * after / (before + after) : 0;
  }

  function curve(points, x, y) {
    var slopes = points.map(function (_, i) {
      return tangent(points, i, function (point) { return x(point.i); }, function (point) { return y(point.v); });
    });
    return points.map(function (p, i) {
      if (!i) return 'M' + x(p.i) + ' ' + y(p.v);
      var previous = points[i - 1], span = (x(p.i) - x(previous.i)) / 3;
      return ' C' + (x(previous.i) + span) + ' ' + (y(previous.v) + slopes[i - 1] * span) +
        ' ' + (x(p.i) - span) + ' ' + (y(p.v) - slopes[i] * span) + ' ' + x(p.i) + ' ' + y(p.v);
    }).join('');
  }

  function draw(host, options) {
    if (!host || !host.ownerDocument) throw new TypeError('MultiSiteTrend.draw requires a host element');
    var old = instances.get(host);
    if (old) old.destroy();
    options = options || {};
    var labels = Array.isArray(options.labels) ? options.labels.slice(0, 366) : [];
    var tips = Array.isArray(options.tips) ? options.tips : [];
    var link = options.link && typeof options.link.register === 'function' && typeof options.link.emit === 'function' ? options.link : null;
    var pointMinutes = options.pointMinutes;
    var plotMinutes = options.plotMinutes;
    var clockAxis = Array.isArray(pointMinutes) && pointMinutes.length === labels.length &&
      Array.isArray(options.ticks) && typeof plotMinutes === 'number' && plotMinutes > 0;
    var ticks = clockAxis ? options.ticks : [];
    var partialIndex = options.partialIndex;
    var last = labels.length - 1;
    var today = clockAxis && !!options.today;
    var series = (Array.isArray(options.series) ? options.series : []).map(function (item, index) {
      return {
        name: String(item && item.name != null ? item.name : ''),
        color: /^#[0-9a-f]{6}$/i.test(item && item.color || '') ? item.color : palette[index % palette.length],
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
    var singleSites = !bars && labels.length === 1 && !comparison && !clockAxis;
    var dense = series.length > 5;
    var legend = options.legend && typeof options.legend.querySelectorAll === 'function' ? options.legend : null;
    var requestedHeight = height;
    var idPrefix = 'ms-trend-' + (++nextId);
    var doc = host.ownerDocument;
    var activeIndex = -1;
    var linkedIndex = -1;
    var linkToken = {};
    var unlink = null;
    var destroyed = false;
    var chartLeft = 54;
    var chartPlotWidth = 0;
    var layout = null;
    var guide = null;
    var guidePoints = [];
    var keyboardMode = false;
    var renderedWidth = -1;
    var seriesGroups = [];
    var lineSegments = [];
    var labelAreas = [];
    var pointerSeries = -1;
    var legendSeries = -1;
    var focusedSeries = -1;
    var highlighted = -1;
    var shownSeries = -2;
    var root = doc.createElement('div');
    root.className = 'ms-trend' + (singleSites ? ' ms-trend-single-sites' : '') + (dense ? ' ms-trend-dense' : '');
    root.setAttribute('role', 'group');
    root.setAttribute('aria-label', (clockAxis ? '每小时' : '') + metric + (bars ? '站点柱状图' : '趋势图'));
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
      if (singleSites && !dense) {
        height = Math.max(requestedHeight, (width < 420 ? series.length : Math.ceil(series.length / 2)) * 36 + 62);
        root.style.height = height + 'px';
      }
      var wasVisible = !tip.hidden;
      seriesGroups = series.map(function () { return []; });
      lineSegments = series.map(function () { return []; });
      labelAreas = [];
      var left = clockAxis && width < 420 ? 48 : 62;
      var right = 12;
      var endLabels = today && labels.length > 0 && legend && width >= (dense ? 720 : 480);
      if (endLabels) {
        var endNameWidth = Math.max.apply(null, series.map(function (s) { return textWidth(s.name); }));
        var valueWidth = Math.max.apply(null, series.map(function (s) { return textWidth(format(s.values[last])); }));
        right = Math.ceil(endNameWidth + valueWidth + 55);
      }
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
      if (options.integer) step = Math.ceil(step);
      var axisMin = Math.floor(min / step) * step;
      var axisMax = Math.ceil(max / step) * step;
      if (axisMin === axisMax) axisMax = axisMin + step;
      function x(i) {
        if (clockAxis) return left + pointMinutes[i] / plotMinutes * plotW;
        if (bars) return left + (i + .5) * plotW / labels.length;
        return labels.length <= 1 ? left + plotW * (singleSites && width < 420 && !link ? dense ? .12 : .18 : .5) : left + i * plotW / (labels.length - 1);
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
      chartLeft = left;
      chartPlotWidth = plotW;
      layout = { width: width, x: x, barX: barX, y: y, top: top, bottom: top + plotH };
      svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
      svg.setAttribute('height', String(height));
      svg.replaceChildren();
      var defs = node('defs', {}, svg);
      series.forEach(function (s, i) {
        var fill = node('linearGradient', { id: idPrefix + '-fill-' + i, x1: 0, x2: 0, y1: 0, y2: 1 }, defs);
        node('stop', { offset: 0, 'stop-color': s.color, 'stop-opacity': bars ? '.98' : clockAxis ? '.13' : '.19' }, fill);
        node('stop', { offset: 1, 'stop-color': s.color, 'stop-opacity': bars ? '.34' : '.008' }, fill);
      });
      if (today && options.nowMinute < plotMinutes) {
        node('rect', { x: left + options.nowMinute / plotMinutes * plotW, y: top,
          width: Math.max(0, plotW * (plotMinutes - options.nowMinute) / plotMinutes),
          height: plotH, class: 'ms-trend-future' }, svg);
      }
      var grid = node('g', { class: 'ms-trend-grid' }, svg);
      for (var val = axisMin, guard = 0; nums.length && val <= axisMax + step * 0.001 && guard < 12; val += step, guard++) {
        var yy = y(val);
        node('line', { x1: left, y1: yy, x2: width - right, y2: yy, class: Math.abs(val) < step * 1e-8 ? 'ms-trend-zero' : '' }, grid);
        var text = node('text', { x: left - 8, y: yy + 4, 'text-anchor': 'end', class: 'ms-trend-ylabel' }, grid);
        text.textContent = tickText(val);
        if (textWidth(text.textContent) > left - 14) {
          text.setAttribute('textLength', left - 14);
          text.setAttribute('lengthAdjust', 'spacingAndGlyphs');
        }
      }
      var labelGroup = node('g', { class: 'ms-trend-labels' }, svg);
      if (clockAxis) {
        var targetGap = dense ? 68 : 56;
        var strideMinutes = [60,120,180,240,360,480,720,1440].find(function (m) {
          return m * plotW / plotMinutes >= targetGap;
        }) || plotMinutes;
        var axisEntries = ticks.filter(function (item) {
          return item.minute === 0 || item.minute === plotMinutes ||
            (item.minute % strideMinutes === 0 && (plotMinutes - item.minute) / plotMinutes * plotW >= 52);
        });
        if (today && axisEntries.every(function (item) {
          return Math.abs(item.minute - options.nowMinute) * plotW / plotMinutes >= 52;
        })) {
          axisEntries.push({ minute: options.nowMinute, label: options.nowLabel });
          axisEntries.sort(function (a, b) { return a.minute - b.minute; });
        }
        axisEntries.forEach(function (item) {
          var tx = left + item.minute / plotMinutes * plotW;
          var anchor = item.minute === 0 ? 'start' : item.minute === plotMinutes ? 'end' : 'middle';
          var text = node('text', { x: tx, y: height - 7, 'text-anchor': anchor,
            class: 'ms-trend-xlabel' + (today && item.minute === options.nowMinute ? ' ms-trend-now' : '') }, labelGroup);
          text.textContent = item.label;
        });
      } else if (labels.length && !singleBars) {
        var longest = Math.max.apply(Math, labels.map(function (label) { return String(label).length; }));
        var labelWidth = Math.max(60, Math.min(145, longest * 6.2 + 12));
        var slots = Math.min(labels.length, Math.max(2, Math.floor(plotW / labelWidth) + 1));
        var indices = labels.length === 1 ? [0] : Array.from({ length: slots }, function (_, slot) { return Math.round(slot * (labels.length - 1) / Math.max(1, slots - 1)); });
        indices.forEach(function (i) {
          var anchor = bars || labels.length === 1 ? 'middle' : i === 0 ? 'start' : i === labels.length - 1 ? 'end' : 'middle';
          var tx = bars ? Math.min(width - labelWidth / 2, Math.max(left + labelWidth / 2, x(i))) : x(i);
          if (dense && bars && labels.length > 1) {
            anchor = i === 0 ? 'start' : i === labels.length - 1 ? 'end' : 'middle';
            tx = i === 0 ? left : i === labels.length - 1 ? width - right : x(i);
          }
          var text = node('text', { x: tx, y: height - 7, 'text-anchor': anchor, class: 'ms-trend-xlabel' }, labelGroup);
          var room = labels.length === 1 ? plotW : plotW / Math.max(1, indices.length - 1) * (indices.length === 2 ? .46 : .62);
          var caption = dense ? fitText(labels[i], room) : String(labels[i]);
          text.textContent = caption;
          if (caption !== String(labels[i])) node('title', {}, text).textContent = String(labels[i]);
        });
      }
      if (today && typeof options.nowMinute === 'number') {
        node('line', { x1: left + options.nowMinute / plotMinutes * plotW, x2: left + options.nowMinute / plotMinutes * plotW,
          y1: top, y2: top + plotH, class: 'ms-trend-now-guide' }, svg);
      }
      var lines = node('g', { class: 'ms-trend-lines' }, svg);
      series.forEach(function (s, si) {
        if (singleSites) return;
        var seriesLayer = node('g', { class: 'ms-trend-series', 'data-series': si }, lines);
        seriesGroups[si].push(seriesLayer);
        if (bars) {
          var groupWidth = Math.min(62, plotW / labels.length * .76);
          var column = singleBars ? Math.min(62, plotW / Math.max(1, series.length) * .38) : groupWidth / Math.max(1, series.length);
          s.values.forEach(function (v, i) {
            var center = barX(i, si);
            if (singleBars && (!dense || plotW / series.length >= 34)) {
              var slot = plotW / Math.max(1, series.length);
              var chars = Math.max(2, Math.floor((slot - 9) / 11));
              var caption = s.name.length > chars ? s.name.slice(0, chars - 1) + '…' : s.name;
              var name = node('text', { x: center, y: height - 8, 'text-anchor': 'middle', class: 'ms-trend-xlabel ms-trend-bar-name' }, labelGroup);
              name.textContent = caption;
              seriesGroups[si].push(name);
              if (caption !== s.name) node('title', {}, name).textContent = s.name;
              var printed = v === null ? '—' : String(format(v));
              var direct = printed.length * 6.6 < slot - 8;
              if (direct) {
                var number = node('text', { x: center, y: v !== null && v < 0 ? y(v) + 17 : y(v === null ? 0 : v) - 10,
                'text-anchor': 'middle', fill: s.color, class: 'ms-trend-bar-value' }, seriesLayer);
                number.textContent = printed;
              }
            }
            if (v === null) return;
            if (v === 0) {
              node('line', { x1: center - column * (dense ? .4 : .5), x2: center + column * (dense ? .4 : .5), y1: y(0), y2: y(0), stroke: s.color, 'stroke-width': 2, 'stroke-linecap': dense ? 'butt' : 'round' }, seriesLayer);
              return;
            }
            var rect = node('rect', {
              x: center - column / 2, y: Math.min(y(0), y(v)),
              width: Math.max(.001, column - (singleBars ? 0 : Math.min(1.5, column * .15))), height: Math.abs(y(0) - y(v)),
              rx: Math.min(singleBars ? 4 : 2, column / 4, Math.abs(y(0) - y(v)) / 2), fill: 'url(#' + idPrefix + '-fill-' + si + ')'
            }, seriesLayer);
            var periodLabel = tips[i] ? ((tips[i].dates || [])[si] || '') + (tips[i].title ? ' ' + tips[i].title : '') : labels[i];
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
          var hasPartial = today && partialIndex === points[points.length - 1].i;
          var finished = hasPartial ? points.slice(0, -1) : points;
          // 命中检测使用与实线、虚线完全相同的分段，避免末点改变前一段的切线。
          if (finished.length) lineSegments[si].push(finished);
          if (hasPartial) lineSegments[si].push(points.slice(-2));
          var path = finished.length > 1 ? curve(finished, x, y) : '';
          if (path && !si && (series.length === 1 || series[1].dashed)) {
            var zeroY = axisMin <= 0 && axisMax >= 0 ? y(0) : top + plotH;
            node('path', { d: path + ' L' + x(finished[finished.length - 1].i) + ' ' + zeroY + ' L' + x(finished[0].i) + ' ' + zeroY + ' Z', fill: 'url(#' + idPrefix + '-fill-' + si + ')', class: 'ms-trend-area' }, seriesLayer);
          }
          if (path) node('path', { d: path, fill: 'none', stroke: s.color, 'stroke-width': s.dashed ? '1.8' : (comparison && !si || clockAxis && !legend) ? '2.7' : '2.2', 'stroke-dasharray': s.dashed ? '5 5' : '', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', class: 'ms-trend-line' }, seriesLayer);
          if (hasPartial && points.length > 1) {
            node('path', { d: curve(points.slice(-2), x, y), fill: 'none', stroke: s.color,
              'stroke-width': 2, 'stroke-dasharray': '5 4', 'stroke-linecap': 'round',
              'stroke-linejoin': 'round', class: 'ms-trend-line ms-trend-partial' }, seriesLayer);
          }
          if (comparison && !si && height >= 180 && finished.length > 1 && path) {
            node('path', { d: path, fill: 'none', stroke: '#b5e3ff', 'stroke-width': '.8', 'stroke-opacity': '.76',
              transform: 'translate(0 .8)', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', class: 'ms-trend-polish' }, seriesLayer);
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
                  class: 'ms-trend-single-label' }, seriesLayer).textContent = caption;
              }
            }
            if (today && p.i === last) {
              if (!legend) node('circle', { cx: x(last), cy: y(p.v), r: 8, fill: s.color, 'fill-opacity': '.12' }, seriesLayer);
              node('circle', { cx: x(last), cy: y(p.v), r: legend ? 3.6 : 4.8, fill: s.color, stroke: '#fff',
                'stroke-width': '1.6', class: 'ms-trend-point ms-trend-latest' }, seriesLayer);
            } else if (today ? !legend && labels.length <= 7 && p.i < last && x(last) - x(p.i) > 12 : !clockAxis && (points.length === 1 || labels.length <= 4)) {
              node('circle', { cx: x(p.i), cy: y(p.v), r: points.length === 1 ? 3.6 : 2.4,
                fill: '#fff', stroke: s.color, 'stroke-width': '1.7', class: 'ms-trend-point' }, seriesLayer);
            }
          });
        });
      });
      if (endLabels) {
        // 仅错开标签，数值接近或相同的站点仍保留真实的折线位置。
        var ends = series.map(function (s, i) {
          return { s: s, index: i, value: s.values[last] };
        }).filter(function (p) { return p.value !== null; })
          .sort(function (a, b) { return b.value - a.value; });
        var gap = Math.min(dense ? 18 : 24, (plotH - 12) / Math.max(1, ends.length - 1));
        var minY = top + 6, maxY = top + plotH - 6;
        ends.forEach(function (p, i) {
          p.actual = y(p.value);
          p.label = Math.max(minY, p.actual, i ? ends[i - 1].label + gap : minY);
        });
        for (var ei = ends.length - 1; ei >= 0; ei--) {
          ends[ei].label = Math.min(ends[ei].label, maxY);
          maxY = ends[ei].label - gap;
        }
        var edge = x(last), valueX = edge + right - 3;
        ends.forEach(function (p) {
          var group = node('g', { class: 'ms-trend-end-label', 'data-series': p.index }, svg);
          seriesGroups[p.index].push(group);
          labelAreas.push({ index: p.index, x1: edge + 26, x2: valueX + 3, y: p.label });
          node('path', { d: 'M' + (edge + 4) + ' ' + p.actual + ' L' + (edge + 19) + ' ' + p.label + ' h6',
            fill: 'none', stroke: p.s.color, class: 'ms-trend-site-leader' }, group);
          node('text', { x: edge + 30, y: p.label + 4, fill: p.s.color, class: 'ms-trend-site-name' }, group).textContent = p.s.name;
          node('text', { x: valueX, y: p.label + 4, 'text-anchor': 'end', fill: p.s.color, class: 'ms-trend-site-value' }, group).textContent = format(p.value);
        });
      }
      if (singleBars && dense && plotW / series.length < 34) {
        var singleCaption = node('text', { x: left + plotW / 2, y: height - 8, 'text-anchor': 'middle', class: 'ms-trend-xlabel' }, labelGroup);
        singleCaption.textContent = fitText(labels[0], plotW);
        node('title', {}, singleCaption).textContent = String(labels[0]);
      }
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
          var inline = dense && narrow;
          var firstY = top + 14, lastY = top + plotH - (inline ? 4 : 15);
          var spacing = dense ? Math.min(inline ? 18 : 32, (lastY - firstY) / Math.max(1, column.length - 1)) : 36;
          column.forEach(function (item, i) {
            item.labelY = Math.max(firstY, Math.min(lastY, item.actualY));
            if (i) item.labelY = Math.max(item.labelY, column[i - 1].labelY + spacing);
          });
          if (column.length) {
            column[column.length - 1].labelY = Math.min(lastY, column[column.length - 1].labelY);
            for (var i = column.length - 2; i >= 0; i--) column[i].labelY = Math.min(column[i].labelY, column[i + 1].labelY - spacing);
          }
          column.forEach(function (item) {
            var labelX = centerX + side * (inline ? 18 : 26);
            var anchor = side > 0 ? 'start' : 'end';
            var room = side > 0 ? width - right - labelX : labelX - left - 6;
            var valueText = item.value === null ? '—' : String(format(item.value));
            var label = node('g', { class: 'ms-trend-site-label', 'data-series': item.index }, singleLayer);
            seriesGroups[item.index].push(label);
            labelAreas.push({ index: item.index, x1: side > 0 ? labelX - 6 : labelX - room, x2: side > 0 ? width - right : labelX + 6, y: item.labelY });
            node('title', {}, label).textContent = item.series.name + ' · ' + labels[0] + ' · ' + valueText;
            if (item.value !== null) {
              node('path', { d: 'M' + (centerX + side * 5) + ' ' + item.actualY + ' L' + (centerX + side * 16) + ' ' + item.labelY +
                ' H' + (labelX - side * 5), fill: 'none', stroke: item.series.color, class: 'ms-trend-site-leader' }, label);
            }
            var valueRoom = inline ? Math.min(room * .57, textWidth(valueText)) : room;
            var name = node('text', { x: labelX, y: item.labelY - (inline ? 0 : 3), 'text-anchor': anchor, fill: item.series.color, class: 'ms-trend-site-name' }, label);
            name.textContent = inline ? fitText(item.series.name, Math.max(12, room - valueRoom - 10)) : item.series.name;
            var value = node('text', { x: inline ? width - right : labelX, y: item.labelY + (inline ? 0 : 12), 'text-anchor': inline ? 'end' : anchor, class: 'ms-trend-site-value' }, label);
            value.textContent = valueText;
            if (inline && textWidth(valueText) > valueRoom) {
              value.setAttribute('textLength', Math.max(12, valueRoom));
              value.setAttribute('lengthAdjust', 'spacingAndGlyphs');
            }
            // Text length only constrains exceptionally long identifiers or
            // formatted values; ordinary names and numbers keep natural widths.
            var nameWidth = textWidth(item.series.name);
            if (!inline && nameWidth > room) { name.setAttribute('textLength', room); name.setAttribute('lengthAdjust', 'spacingAndGlyphs'); }
            if (!inline && valueText.length * 7 > room) { value.setAttribute('textLength', room); value.setAttribute('lengthAdjust', 'spacingAndGlyphs'); }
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
            var point = node('circle', { cx: centerX, cy: item.actualY, r: 3.2 + (coincident.length - 1 - i) * (dense ? .65 : 1.8),
              fill: '#fff', stroke: other.series.color, 'stroke-width': 1.7,
              class: 'ms-trend-point' }, singleLayer);
            seriesGroups[other.index].push(point);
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
        empty.textContent = today ? '今日暂无分时数据' : '暂无趋势数据';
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
      applyHighlight();
      if (linkedIndex >= 0) showTip(linkedIndex, true, true);
      else if (activeIndex >= 0 && wasVisible) showTip(activeIndex, true);
    }

    function showGuide(index) {
      if (index < 0 || index >= labels.length || !layout) return;
      activeIndex = index;
      series.forEach(function (s, si) {
        var value = s.values[index];
        guidePoints[si].setAttribute('visibility', value === null ? 'hidden' : 'visible');
        if (value !== null) guidePoints[si].setAttribute('transform',
          'translate(' + (bars ? layout.barX(index, si) - layout.x(index) : 0) + ' ' + layout.y(value) + ')');
      });
      guide.setAttribute('display', 'inline');
      guide.setAttribute('transform', 'translate(' + layout.x(index) + ' 0)');
    }
    function receiveLinked(index) {
      if (!Number.isInteger(index) || index < 0 || index >= labels.length) {
        linkedIndex = -1;
        pointerSeries = legendSeries = focusedSeries = -1;
        highlighted = -1;
        applyHighlight();
        hideTip();
        return;
      }
      linkedIndex = index;
      pointerSeries = legendSeries = focusedSeries = -1;
      highlighted = -1;
      applyHighlight();
      showTip(index, true, true);
    }

    function showTip(index, force, linked) {
      if (index < 0 || index >= labels.length || !layout) return;
      if (!force && index === activeIndex && shownSeries === highlighted && !!linked === (linkedIndex >= 0) && !tip.hidden && guide && guide.getAttribute('display') !== 'none') return;
      activeIndex = index;
      shownSeries = highlighted;
      linkedIndex = linked ? index : -1;
      showGuide(index);
      tip.replaceChildren();
      var detail = tips[index];
      var heading = detail && detail.title ? detail.title : labels[index];
      if (today && index === partialIndex && !(detail && detail.title)) heading += ' · 进行中';
      if (heading) {
        var title = doc.createElement('div');
        title.className = 'ms-trend-tip-title';
        title.textContent = String(heading);
        tip.appendChild(title);
      }
      var compact = dense && legend && !linked;
      var tipSeries = compact ? highlighted >= 0 ? highlighted : 0 : -1;
      tip.classList.toggle('ms-trend-tip-compact', !!compact);
      tip.classList.toggle('ms-trend-tip-linked', !!linked);
      tip.classList.toggle('ms-trend-tip-columns', !!linked && dense && layout.width >= 420);
      tip.style.maxHeight = Math.max(100, height - 8) + 'px';
      var rows = doc.createElement('div');
      rows.className = 'ms-trend-tip-rows';
      tip.appendChild(rows);
      series.forEach(function (s, si) {
        var value = s.values[index];
        guidePoints[si].setAttribute('visibility', value === null || compact && si !== tipSeries ? 'hidden' : 'visible');
        if (compact && si !== tipSeries) return;
        var row = doc.createElement('div');
        var swatch = doc.createElement('i');
        var name = doc.createElement('span');
        var number = doc.createElement('strong');
        row.className = 'ms-trend-tip-row';
        swatch.className = 'ms-trend-tip-swatch';
        swatch.style.borderColor = s.color;
        if (s.dashed) swatch.style.borderTopStyle = 'dashed';
        name.textContent = detail && detail.dates && detail.dates[si] ? s.name + ' ' + detail.dates[si] : s.name;
        number.textContent = value === null ? '—' : String(format(value));
        name.title = name.textContent;
        number.title = number.textContent;
        row.appendChild(swatch);
        row.appendChild(name);
        row.appendChild(number);
        rows.appendChild(row);
      });
      tip.hidden = false;
      var stepX = layout.x(index);
      var tipWidth = tip.offsetWidth;
      var tipHeight = tip.offsetHeight;
      var left = stepX + 14;
      if (left + tipWidth > layout.width - 4) left = stepX - tipWidth - 14;
      tip.style.left = Math.max(4, Math.min(layout.width - tipWidth - 4, left)) + 'px';
      var pointY = layout.top + (layout.bottom - layout.top) / 2;
      for (var si = tipSeries >= 0 ? tipSeries : 0; si < (tipSeries >= 0 ? tipSeries + 1 : series.length); si++) {
        if (series[si].values[index] !== null) { pointY = layout.y(series[si].values[index]); break; }
      }
      var above = pointY - tipHeight - 10;
      var below = pointY + 10;
      var top = above >= 4 ? above : below + tipHeight <= height - 4 ? below : 4;
      tip.style.top = Math.max(4, Math.min(height - tipHeight - 4, top)) + 'px';
    }

    function applyHighlight() {
      root.classList.toggle('ms-trend-highlighting', highlighted >= 0);
      seriesGroups.forEach(function (groups, si) {
        groups.forEach(function (group) {
          group.classList.toggle('ms-trend-series-active', highlighted === si);
          group.classList.toggle('ms-trend-series-muted', highlighted >= 0 && highlighted !== si);
        });
      });
      guidePoints.forEach(function (group, si) {
        group.classList.toggle('ms-trend-series-muted', highlighted >= 0 && highlighted !== si);
      });
      if (legend) Array.prototype.forEach.call(legend.querySelectorAll('button[data-series]'), function (button) {
        var index = Number(button.getAttribute('data-series'));
        button.classList.toggle('ms-highlight', highlighted === index);
        button.classList.toggle('ms-muted', highlighted >= 0 && highlighted !== index);
      });
    }

    function updateHighlight() {
      var next = legend ? focusedSeries >= 0 ? focusedSeries : legendSeries >= 0 ? legendSeries : pointerSeries : -1;
      if (next === highlighted) return;
      highlighted = next;
      applyHighlight();
      if (!tip.hidden && activeIndex >= 0) showTip(activeIndex, true, linkedIndex >= 0);
    }

    function labelSeries(localX, localY) {
      var nearest = -1, distance = Infinity;
      labelAreas.forEach(function (area) {
        if (localX >= area.x1 && localX <= area.x2 && Math.abs(localY - area.y) <= 9) {
          var d = Math.abs(localY - area.y);
          if (d < distance) { nearest = area.index; distance = d; }
        }
      });
      return nearest;
    }

    function nearestSeries(localX, localY, index) {
      var nearest = -1, distance = Infinity;
      series.forEach(function (s, si) {
        var score = Infinity;
        if (bars) {
          var value = s.values[index];
          if (value === null) return;
          var px = layout.barX(index, si), a = layout.y(0), b = layout.y(value);
          var dy = localY < Math.min(a, b) ? Math.min(a, b) - localY : localY > Math.max(a, b) ? localY - Math.max(a, b) : 0;
          score = Math.sqrt(Math.pow(localX - px, 2) + dy * dy);
        } else if (singleSites) {
          if (s.values[0] !== null) score = Math.sqrt(Math.pow(localX - layout.x(0), 2) + Math.pow(localY - layout.y(s.values[0]), 2));
        } else {
          lineSegments[si].forEach(function (points) {
            if (points.length === 1) {
              var dx = localX - layout.x(points[0].i);
              if (Math.abs(dx) <= 10) score = Math.min(score, Math.sqrt(dx * dx + Math.pow(localY - layout.y(points[0].v), 2)));
              return;
            }
            if (localX < layout.x(points[0].i) || localX > layout.x(points[points.length - 1].i)) return;
            for (var i = 1; i < points.length; i++) {
              if (localX > layout.x(points[i].i)) continue;
              var previous = points[i - 1], current = points[i];
              var t = (localX - layout.x(previous.i)) / (layout.x(current.i) - layout.x(previous.i));
              var xValue = function (point) { return layout.x(point.i); };
              var yValue = function (point) { return layout.y(point.v); };
              var segment = (xValue(current) - xValue(previous)) / 3;
              var y0 = layout.y(previous.v), y1 = layout.y(current.v), u = 1 - t;
              var py = u * u * u * y0 + 3 * u * u * t * (y0 + tangent(points, i - 1, xValue, yValue) * segment) +
                3 * u * t * t * (y1 - tangent(points, i, xValue, yValue) * segment) + t * t * t * y1;
              score = Math.min(score, Math.abs(localY - py));
              break;
            }
          });
        }
        if (score < distance) { nearest = si; distance = score; }
      });
      return nearest;
    }

    function legendIndex(target) {
      var button = target && typeof target.closest === 'function' ? target.closest('button[data-series]') : null;
      if (!button || !legend.contains(button)) return -1;
      var index = Number(button.getAttribute('data-series'));
      return Number.isInteger(index) && index >= 0 && index < series.length ? index : -1;
    }
    function onLegendOver(event) {
      keyboardMode = false;
      focusedSeries = -1;
      pointerSeries = -1;
      legendSeries = legendIndex(event.target);
      updateHighlight();
      if (legendSeries >= 0) {
        showTip(activeIndex < 0 ? 0 : activeIndex, true);
        if (link) link.emit(activeIndex, linkToken);
      }
    }
    function onLegendOut(event) {
      legendSeries = legendIndex(event.relatedTarget);
      if (legendSeries < 0) { clearInteraction(true); return; }
      updateHighlight();
    }
    function onLegendFocus(event) {
      keyboardMode = true;
      pointerSeries = legendSeries = -1;
      focusedSeries = legendIndex(event.target);
      updateHighlight();
      if (focusedSeries >= 0) {
        showTip(activeIndex < 0 ? 0 : activeIndex, true);
        if (link) link.emit(activeIndex, linkToken);
      }
    }
    function onLegendBlur(event) {
      focusedSeries = legendIndex(event.relatedTarget);
      if (focusedSeries < 0) { clearInteraction(true); return; }
      updateHighlight();
    }

    function onPointer(event) {
      if (!layout || !labels.length) return;
      keyboardMode = false;
      focusedSeries = -1;
      legendSeries = -1;
      var bounds = svg.getBoundingClientRect();
      var localX = (event.clientX - bounds.left) * layout.width / (bounds.width || layout.width);
      var localY = (event.clientY - bounds.top) * height / (bounds.height || height);
      var labelIndex = labelSeries(localX, localY);
      var limit = today ? chartLeft + options.nowMinute / plotMinutes * chartPlotWidth : chartLeft + chartPlotWidth + 8;
      if (labelIndex < 0 && (localX < chartLeft - 8 || localX > limit || localY < layout.top || localY > layout.bottom)) {
        clearInteraction(true);
        return;
      }
      var fraction = (localX - chartLeft) / chartPlotWidth;
      var index;
      if (labelIndex >= 0) index = last;
      // 按指针所在的整点区间取值，避免当前小时刚开始时提前切换提示。
      else if (clockAxis) index = Math.floor(fraction * plotMinutes / 60 + 1e-9);
      else index = bars ? Math.floor(fraction * labels.length) : Math.round(fraction * (labels.length - 1));
      index = Math.max(0, Math.min(labels.length - 1, index));
      pointerSeries = labelIndex >= 0 ? labelIndex : legend ? nearestSeries(localX, localY, index) : -1;
      updateHighlight();
      showTip(index);
      if (link) link.emit(index, linkToken);
    }
    function onDown(event) {
      onPointer(event);
    }
    function hideTip() {
      tip.hidden = true;
      if (guide) guide.setAttribute('display', 'none');
    }
    function clearInteraction(publish) {
      keyboardMode = false;
      pointerSeries = legendSeries = focusedSeries = highlighted = -1;
      linkedIndex = -1;
      applyHighlight();
      hideTip();
      if (publish && link) link.emit(-1, linkToken);
    }
    function onLeave(event) {
      if (event.pointerType === 'touch' && event.type !== 'pointercancel') return;
      clearInteraction(true);
    }
    function onFocus() {
      keyboardMode = true;
      showTip(activeIndex < 0 ? 0 : activeIndex);
      if (link) link.emit(activeIndex, linkToken);
    }
    function onBlur(event) {
      if (!root.contains(event.relatedTarget)) clearInteraction(true);
    }
    function onKey(event) {
      if (!labels.length) return;
      if (event.key === 'Escape') { onEscape(event); return; }
      var index = Math.max(0, activeIndex);
      var next = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? Math.min(labels.length - 1, index + 1) :
        event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? Math.max(0, index - 1) :
          event.key === 'Home' ? 0 : event.key === 'End' ? labels.length - 1 : -1;
      if (next >= 0) {
        event.preventDefault();
        keyboardMode = true;
        showTip(next);
        if (link) link.emit(next, linkToken);
      }
    }
    function onEscape(event) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      clearInteraction(true);
    }
    root.addEventListener('pointermove', onPointer);
    root.addEventListener('pointerdown', onDown);
    root.addEventListener('focusin', onFocus);
    root.addEventListener('pointerleave', onLeave);
    root.addEventListener('pointercancel', onLeave);
    root.addEventListener('focusout', onBlur);
    root.addEventListener('keydown', onKey);
    if (legend) {
      legend.addEventListener('pointerover', onLegendOver);
      legend.addEventListener('pointerout', onLegendOut);
      legend.addEventListener('focusin', onLegendFocus);
      legend.addEventListener('focusout', onLegendBlur);
      legend.addEventListener('keydown', onKey);
    }
    if (link) unlink = link.register(function (index, source) {
      if (source !== linkToken) receiveLinked(index);
    });
    var observer = typeof global.ResizeObserver === 'function' ? new global.ResizeObserver(render) : null;
    if (observer) observer.observe(host);
    render();
    var handle = {
      destroy: function () {
        if (destroyed) return;
        clearInteraction(true);
        destroyed = true;
        if (observer) observer.disconnect();
        root.removeEventListener('pointermove', onPointer);
        root.removeEventListener('pointerdown', onDown);
        root.removeEventListener('focusin', onFocus);
        root.removeEventListener('pointerleave', onLeave);
        root.removeEventListener('pointercancel', onLeave);
        root.removeEventListener('focusout', onBlur);
        root.removeEventListener('keydown', onKey);
        if (legend) {
          legend.removeEventListener('pointerover', onLegendOver);
          legend.removeEventListener('pointerout', onLegendOut);
          legend.removeEventListener('focusin', onLegendFocus);
          legend.removeEventListener('focusout', onLegendBlur);
          legend.removeEventListener('keydown', onKey);
          highlighted = -1;
          applyHighlight();
        }
        if (unlink) unlink();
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
