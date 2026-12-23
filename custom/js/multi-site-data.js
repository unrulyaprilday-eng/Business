(function () {
  'use strict';

  // 日期仅作商户本地自然日的序号，不能用客户端日期划分交易日。
  const DAY = 86400000;
  const dayOf = date => Date.parse(date) / DAY;
  const iso = day => new Date(day * DAY).toISOString().slice(0, 10);
  const round = Math.round;
  const ratio = (x, y) => y > 0 ? 100 * x / y : NaN;
  const money = new Set('充值金额 提现金额 充提差 首充金额 笔均充值 人均充值 人均投注 会员余额 投注额 有效投注 赢分 客损 投放成本'.split(' '));
  const rates = new Set('充值成功率 投注活跃率 首充转化率 实际RTP 注册转化率 首充金额/投放成本'.split(' '));
  const absolute = ['充值金额','充提差','客损','新增注册','首充人数','活跃会员','投注额','提现金额','投注会员','首充金额','注单数','赢分','有效投注','访问人数','复充人数','投放成本'];
  const efficiency = ['充值成功率','首充转化率','投注活跃率','人均充值','人均投注','实际RTP','注册转化率','笔均充值','首充金额/投放成本'];
  const metrics = absolute.concat(efficiency);
  const primary = absolute.slice(0, 6);
  // 看板分站表和按站点打开的日报使用同一组字段及顺序。
  const groups = {
    综合:['充值金额','充提差','投注额','客损','首充人数'],
    资金:['充值金额','提现金额','充提差','充值成功率','笔均充值','人均充值'],
    会员:['新增注册','活跃会员','首充人数','首充转化率','复充人数','投注会员','投注活跃率'],
    游戏:['注单数','投注额','有效投注','赢分','客损','实际RTP','人均投注'],
    投放:['访问人数','新增注册','注册转化率','首充人数','首充金额','投放成本','首充金额/投放成本']
  };
  const label = key => key === '客损' ? '游戏输赢（客损）' : key;
  const integer = new Intl.NumberFormat('en-US');
  const decimal = new Intl.NumberFormat('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});
  function fmt(key, value) {
    if (!Number.isFinite(value)) return '—';
    if (rates.has(key)) return decimal.format(value) + '%';
    return (money.has(key) ? decimal : integer).format(value);
  }

  // 展示占位数据：独立的日波动和站点体量，不绑定故障、输赢方向或运营结论。
  const bases = [386,268,186,146,92,74,242,183,116,205,174,138];
  const today = dayOf(window.MerchantClock.now().date);
  const sites = bases.map((base,i) => ({
    id:String(10409+i), name:'站点'+String(i+1).padStart(2,'0'), i, base,
    open: i===11 ? today-4 : i===10 ? today-23 : null
  }));
  function noise(site, day, seed) {
    const x = Math.sin((site.i+1)*37 + day*11.79 + seed*23.73) * 43758.5453;
    return x - Math.floor(x);
  }
  const scale=(site,day)=>site.base*(.88+.18*noise(site,day,1)+.15*noise(site,day,2));
  const registered=(site,day)=>round(scale(site,day)*(.85+.32*noise(site,day,3)));
  function registrations(site,day) {
    if (site.open===null) return site.base*574;
    let count=0;
    for (let d=site.open;d<=day;d++) count+=registered(site,d);
    return count;
  }
  function dayRecord(site, day) {
    const random = n => noise(site,day,n);
    const n = scale(site,day);
    const reg = registered(site,day);
    const first = round(reg*(.25+.18*random(4)));
    const active = Math.min(registrations(site,day),round(n*(7+3*random(5))));
    const repeat = Math.min(active-first,round(active*(.1+.06*random(6))));
    const orders = round((repeat+first)*(1.25+.9*random(7)));
    const deposits = round(orders*(310+510*random(8)));
    const bets = round(active*(.5+.22*random(9)));
    const turnover = round(bets*(900+1050*random(10)));
    return {
      新增注册:reg, 首充人数:first, 活跃会员:active, 投注会员:bets, 复充人数:repeat,
      充值金额:deposits, 提现金额:round(n*(460+620*random(11))), 申请:round(orders/(.78+.19*random(12))), 成功:orders,
      投注额:turnover, 有效投注:round(turnover*(.94+.05*random(13))), 注单数:round(bets*(8+8*random(14))),
      客损:round(turnover*(.037+.054*(random(15)+random(16)-1))),
      访问人数:round(reg*(5+7*random(17))), 首充金额:round(first*(200+300*random(18))), 投放成本:round(n*(62+96*random(19)))
    };
  }

  function merge(records) {
    const result = {};
    for (const row of records) {
      if (!row) continue;
      for (const k of Object.keys(row)) result[k] = (result[k] || 0) + row[k];
    }
    return result;
  }
  function values(r) {
    if (!r) return {};
    return Object.assign({}, r, {
      赢分:r.投注额-r.客损, 充提差:r.充值金额-r.提现金额,
      充值成功率:ratio(r.成功,r.申请), 注册转化率:ratio(r.新增注册,r.访问人数),
      首充转化率:ratio(r.首充人数,r.新增注册), 投注活跃率:ratio(r.投注会员,r.活跃会员),
      实际RTP:ratio(r.投注额-r.客损,r.投注额), '首充金额/投放成本':ratio(r.首充金额,r.投放成本),
      笔均充值:r.成功 ? r.充值金额/r.成功 : NaN,
      人均充值:r.首充人数+r.复充人数 ? r.充值金额/(r.首充人数+r.复充人数) : NaN,
      人均投注:r.投注会员 ? r.投注额/r.投注会员 : NaN
    });
  }
  function live(site, now) {
    const day=dayOf(now.date), n=site.base, current=k=>noise(site,day,k);
    return {当前在线:round(n*(.9+current(22))),累计注册:registrations(site,day),
      会员余额:round(n*(2500+current(23)*1000)), 大额盈利:round(current(24)*2),
      刷子预警:round(current(25)*3), 提现复核:round(current(26)*n/20)};
  }
  function range(period, now, dates) {
    const day = dayOf(now.date);
    const last = period==='custom' ? dayOf(dates.end) : period==='today'?day:day-1;
    const first = period==='custom' ? dayOf(dates.start) : last-(Number(period)||1)+1;
    const length = last-first+1;
    const partial = last===day;
    const minutes = partial ? now.hour*60+now.minute : 1440;
    return {now,first,last,length,prev:first-length,partial,minutes,hourly:length===1};
  }

  // 小时按当地钟点分桶。用累计量的差分分配样例，防止逐小时四舍五入导致与合计不符。
  function slices(record, site, day, minutes, hourly) {
    if (minutes === 1440 && !hourly) return {total:record, points:[record]};
    const weights = Array.from({length:24},(_,h)=>
      (.8+.36*Math.sin((h-11)*Math.PI/12))*(.68+.6*noise(site,day,40+h)));
    const sum = weights.reduce((a,b)=>a+b);
    const points = [];
    let fraction = 0, total={};
    for (let hour=0;hour<24;hour++) {
      const duration = Math.max(0, Math.min(60, minutes-hour*60));
      if (!duration) { points.push(null); continue; }
      fraction += duration/60 * weights[hour]/sum;
      const point={};
      for (const key in record) {
        const part = key==='客损' ? fraction+.006*Math.sin(Math.PI*fraction) : fraction;
        const next = round(record[key]*part);
        point[key] = next - (total[key]||0);
        total[key] = next;
      }
      points.push(point);
    }
    if (!minutes) total = Object.fromEntries(Object.keys(record).map(k=>[k,0]));
    return {total, points:hourly?points:[total]};
  }
  function periodData(site, first, period) {
    const daily=[], series=[];
    for (let i=0;i<period.length;i++) {
      const day=first+i;
      if (site.open!==null && site.open>day) {
        series.push(...Array(period.hourly?24:1).fill(null));
        continue;
      }
      const part = slices(dayRecord(site,day),site,day,i===period.length-1?period.minutes:1440,period.hourly);
      daily.push(part.total);
      series.push(...part.points);
    }
    return {total:daily.length?merge(daily):null,series};
  }
  function row(site,period) {
    const current=periodData(site,period.first,period);
    const previous=periodData(site,period.prev,period);
    return {
      site, current, previous, a:values(current.total), b:values(previous.total),
      comparable:site.open===null || site.open<=period.prev, live:live(site,period.now)
    };
  }
  function total(rows) {
    const group=key=>{
      const items=rows.map(r=>r[key].total).filter(Boolean);
      return items.length ? values(merge(items)) : {};
    };
    return {a:group('current'),b:group('previous'),live:merge(rows.map(r=>r.live)),comparable:rows.length>0&&rows.every(r=>r.comparable)};
  }
  // 分站日报只取所选站点的当日原始合计，保留分子和分母供区间重新计算。
  function dailyRecords(date,selected,now) {
    const period=range('custom',now,{start:date,end:date});
    period.hourly=false;
    return selected.map(site=>{
      const raw=periodData(site,period.first,period).total;
      return {...values(raw),siteId:site.id,raw};
    });
  }
  function sumDaily(records) {
    const items=records.map(item=>item.raw).filter(Boolean);
    const raw=items.length?merge(items):null;
    return {...values(raw),raw};
  }
  function intervals(rows, side = 'current') {
    if (!rows.length) return [];
    return rows[0][side].series.map((_,i)=>{
      const parts=rows.map(r=>r[side].series[i]).filter(Boolean);
      if (!parts.length) return null;
      return values(merge(parts));
    });
  }
  function points(rows, side, key) {
    return intervals(rows,side).map(interval=>{
      const value=interval && interval[key];
      return Number.isFinite(value)?value:null;
    });
  }
  window.MultiSiteData = {iso,dayOf,sites,metrics,absolute,efficiency,primary,groups,rates,money,label,fmt,range,row,total,intervals,points,dailyRecords,sumDaily};
}());
