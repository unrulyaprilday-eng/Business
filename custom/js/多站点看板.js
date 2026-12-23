(function () {
  'use strict';
  function init() {
    const $ = id => document.getElementById(id);
    const app=$('msApp'), D=window.MultiSiteData, clock=window.MerchantClock, chart=window.MultiSiteTrend;
    if (!app || !D || !clock || !chart || !$('grid') || !$('sheet')) return;
    const {sites,absolute,primary,rates,label,fmt,iso,dayOf}=D;
    const tabs={
      综合:['充值金额','充提差','投注额','客损','首充人数'],
      资金:['充值金额','提现金额','充提差','充值成功率','笔均充值','人均充值'],
      会员:['新增注册','活跃会员','首充人数','首充转化率','复充人数','投注会员','投注活跃率'],
      游戏:['注单数','投注额','有效投注','赢分','客损','实际RTP','人均投注'],
      投放:['访问人数','新增注册','注册转化率','首充人数','首充金额','投放成本','首充金额/投放成本']
    };
    const state={
      scope:sites, period:'today', dates:null, comparable:false, metric:primary[0],
      siteMode:'top5',
      matrixSort:{key:'充值金额',dir:-1}, tab:'综合'
    };

    const fields={
      metric:tabs.综合
    };
    const fieldBars={metric:'metric'};
    const dialog=$('sheet');
    // 按站点固定主色、透光色和切边色，切换指标或排名时沿用同一组颜色。
    const palette=[
      ['#3876ef','#9bdcff','#1551db'],['#10a899','#91f3e4','#00867d'],
      ['#8964d5','#d1c2ff','#6544c8'],['#e79439','#ffe4a3','#dd8126'],
      ['#da628a','#ffbdd1','#cc4278'],['#369bce','#a0e5ff','#1979b2'],
      ['#565dc6','#b3c2ff','#3943ae'],['#e67653','#ffceb4','#c94a2a'],
      ['#4e9a61','#b5ecc1','#28834d'],['#b361b6','#edbef9','#973b9f'],
      ['#167a94','#8bd6e7','#07617c'],['#b28a38','#f4df9d','#956911']
    ];
    const siteColors=s=>palette[s.i%palette.length];
    const siteColor=s=>siteColors(s)[0];
    const siteDot=s=>`<i class="ms-dot" style="background:${siteColor(s)}" aria-hidden="true"></i>`;
    const currentColor='#276ffa';
    const plotHeight=264, rankLimit=5;
    const trendLink={
      peers:new Set(),
      register(fn){this.peers.add(fn);return()=>this.peers.delete(fn);},
      emit(index,source){this.peers.forEach(fn=>fn(index,source));}
    };
    $('analysis').style.setProperty('--plot-height',plotHeight+'px');
    let period, available=[], rows=[], aggregate, noticeTimer, expanded=false;
    const signed=(key,v)=>Number.isFinite(v)?(v>0?'+':'')+fmt(key,v):'—';
    const delta=(r,k)=>r.a[k]-(r.b[k]??0);
    const growth=(r,k)=>r.b[k]>0 ? delta(r,k)*100/r.b[k]:NaN;
    const tone=v=>v>0?'ms-up':v<0?'ms-down':'';
    const change=(r,k)=>{
      if (!Number.isFinite(r.b[k])) return '无上期';
      if (rates.has(k)) return signed('人均充值',delta(r,k))+' 个百分点';
      if (r.b[k]<=0 || r.a[k]<0) return '差额 '+signed(k,delta(r,k));
      return signed('实际RTP',growth(r,k));
    };
    const shortDate=day=>iso(day).slice(5).replace('-','/');
    const span=(first,full=false)=>{
      const f=full?iso:shortDate;
      return f(first)+(period.hourly?'':' 至 '+f(first+period.length-1));
    };
    const asOf=()=>period.partial?' '+period.now.time.slice(0,5):'';
    const titleFor=r=>r.comparable?'':r.site.open>period.prev+period.length-1?'本期新开':'上期未满';
    const flags=r=>r.comparable?'':`<small class="ms-new" title="启用日期 ${iso(r.site.open)}">${titleFor(r)}</small>`;
    function press(id, name, value) {
      $(id).querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset[name]===value)));
    }
    function notice(text) {
      $('notice').textContent=text;
      $('notice').hidden=false;
      clearTimeout(noticeTimer);
      noticeTimer=setTimeout(()=>$('notice').hidden=true,2600);
    }


    const cardIcons=[
      'M4 7h16v12H4zM4 7V5h12v2m-1 5h5v4h-5a2 2 0 0 1 0-4z',
      'M4 8h13l-3-3m3 3-3 3M20 16H7l3 3m-3-3 3-3',
      'M4 18V5m0 13h16M7 14l3-4 3 2 5-6m-5 0h5v5',
      'M14.5 19a5.5 5.5 0 0 0-11 0M9 4a3.5 3.5 0 1 0 0 7 3.5 3.5 0 1 0 0-7m9 3v6m-3-3h6',
      'M4 6h16v13H4zM4 10h16m-12 5h3m5-2v4m-2-2h4',
      'M3 12h4l3-7 4 14 3-7h4'
    ];
    function cards() {
      $('cards').innerHTML=primary.map((k,i)=>{
        const val=aggregate.a[k];
        return `<article><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${cardIcons[i]}"/></svg>${label(k)}</span>
          <strong class="${fmt(k,val).length>13?'ms-long':''}">${fmt(k,val)}</strong>
          <small>${rows.length&&Number.isFinite(aggregate.b[k])?'较上期 ':''}<b class="${tone(delta(aggregate,k))}">${rows.length?change(aggregate,k):'—'}</b></small>
        </article>`;
      }).join('');
    }

    const intervalCount=()=>period.hourly?Math.ceil(period.minutes/60):period.length;
    const intervalText=()=>'00:00–'+period.now.time.slice(0,5);
    function drawTrend(list,host,key) {
      const summary=host.id==='summaryPlot';
      const count=intervalCount();
      const labels=Array.from({length:count},(_,i)=>period.hourly?String(i).padStart(2,'0')+':00':shortDate(period.first+i));
      if (count===1) labels[0]=intervalText();
      const provisional=period.hourly&&period.partial&&period.minutes%60!==0;
      if(provisional&&labels.length) labels[labels.length-1]+='*';
      // 汇总与分站趋势共用同一时间轴，悬停时由渲染器互相定位。
      const series=summary?[
        {name:'所选站点合计',color:currentColor,values:D.points(list,'current',key).slice(0,count)}
      ]:list.map(r=>({
        name:r.site.name,color:siteColor(r.site),values:D.points([r],'current',key).slice(0,count)
      }));
      const legend=summary?null:$('legend');
      if (legend) {
        legend.hidden=!count;
        legend.classList.toggle('ms-many',series.length>6);
        legend.innerHTML=legend.hidden?'':series.map((s,i)=>{
          const mark=`<i style="border-color:${s.color};border-top-style:${s.dashed?'dashed':'solid'}" aria-hidden="true"></i>`;
          return `<button type="button" data-series="${i}"
            aria-label="突出显示${s.name}的${key}">${mark}${s.name}</button>`;
        }).join('');
      }
      if (!labels.length) {
        chart.destroy(host);
        host.innerHTML='<div class="ms-no-share">运营地新的一天刚开始，暂无时段数据</div>';
      } else {
        chart.draw(host,{type:'line',labels,series,legend:summary?null:legend,link:trendLink,
          provisionalLast:provisional,format:v=>fmt(key,v),metric:key,percent:rates.has(key),height:plotHeight});
      }
      return {type:'line',step:1};
    }

    const canShare=k=>absolute.includes(k)&&aggregate.a[k]>0&&rows.every(r=>r.a[k]>=0);
    function viewButtons() {
      for (const [field,id] of Object.entries(fieldBars)) {
        $(id).innerHTML=fields[field].map(key=>`<button data-field="${field}" data-key="${key}">${key}</button>`).join('');
      }
    }
    const orderedBy=key=>rows.slice().sort((x,y)=>(Number.isFinite(y.a[key])?y.a[key]:-Infinity)-(Number.isFinite(x.a[key])?x.a[key]:-Infinity));
    function crystalRing(parts) {
      const {sin,cos,asin,PI}=Math, outer=126, inner=78, depth=7;
      const full=parts.length===1;
      const point=(r,a,y=0)=>`${(r*sin(a)).toFixed(4)} ${(y-r*cos(a)).toFixed(4)}`;
      // 按实际角度画弧；跨过半圈时分段，整圈也不会退化成一个点。
      function arc(r,a,b,y=0) {
        if (Math.abs(b-a)>PI) {
          const mid=(a+b)/2;
          return arc(r,a,mid,y)+arc(r,mid,b,y);
        }
        return ` A${r} ${r} 0 0 ${b>a?1:0} ${point(r,b,y)}`;
      }
      const path=(d,fill)=>`<path d="M${d} Z" fill="${fill}"/>`;
      const mix=(base,other,ratio)=>`color-mix(in srgb,${base},${other} ${(100*ratio).toFixed(2)}%)`;
      const defs=[];
      let start=0;
      const slices=parts.map((part,index)=>{
        const [base,light,deep]=part.colors;
        const a=start, b=index===parts.length-1?2*PI:a+part.share*PI/50;
        start=b;
        // 小扇区同比收窄缝隙和切面，避免内弧两端交叉；单站用闭合圆环。
        const scale=Math.min(1,(b-a)*4), gap=2.25*scale, lip=1.45*scale, bevel=3.8*scale;
        const bounds=(r,inset)=>{
          const pad=full?0:asin(inset/r);
          return [a+pad,b-pad];
        };
        const band=(ro,ri,offset,inside=offset)=>{
          const [u,v]=bounds(ro,offset), [w,z]=bounds(ri,inside);
          return point(ro,u)+arc(ro,u,v)+(full?' Z M':' L')+point(ri,z)+arc(ri,z,w);
        };
        const id='ms-crystal-'+index, clip=id+'-cut';
        defs.push(`<linearGradient id="${id}" x1="8%" y1="4%" x2="92%" y2="96%">
          <stop stop-color="${light}"/><stop offset="1" stop-color="${base}"/></linearGradient>
          <clipPath id="${clip}">${path(band(150,45,scale),'black')}</clipPath>`);

        // 只绘制可见的前外壁和后内壁，沿站点边界裁切，保留干净的分隔。
        const [u,v]=bounds(outer,gap), [w,z]=bounds(inner,gap);
        const wall=(r,from,to,color)=>from>=to?'':path(
          point(r,from,-.4)+arc(r,from,to,-.4)+' L'+point(r,to,depth)+arc(r,to,from,depth),color);
        const end=(x,y)=>path(point(outer,x)+' L'+point(inner,y)+' L'+
          point(inner,y,depth)+' L'+point(outer,x,depth),base);
        const back=mix(base,deep,.4);
        const sides=wall(outer,Math.max(u,PI/2),Math.min(v,1.5*PI),deep)+
          wall(inner,w,Math.min(z,PI/2),back)+wall(inner,Math.max(w,1.5*PI),z,back)+
          (!full&&sin(u)<0?end(u,w):'')+(!full&&sin(v)>0?end(v,z):'');

        const facet=(d,normal)=>{
          const lit=.5+.5*(.815*cos(normal)-.58*sin(normal));
          return path(d,mix(base,light,.1+.81*lit));
        };
        const edge=side=>{
          const corner=(r,d)=>point(r,bounds(r,gap+d)[side]);
          return [corner(outer-lip,lip),corner(outer-bevel,bevel),
            corner(inner+bevel,bevel),corner(inner+lip,lip)].join(' L');
        };
        const mid=(a+b)/2;
        const face=path(band(outer,inner,gap),mix(base,deep,.64))+
          path(band(outer-lip,inner+lip,gap+lip),`url(#${id})`)+
          facet(band(outer-lip,outer-bevel,gap+lip,gap+bevel),mid)+
          facet(band(inner+bevel,inner+lip,gap+bevel,gap+lip),mid+PI)+
          (full?'':facet(edge(0),a-PI/2)+facet(edge(1),b+PI/2));
        return `<g data-slice="${index}" data-part="${part.partIndex}" tabindex="0" role="button" aria-pressed="false" aria-label="${part.title}">
          <title>${part.title}</title><g clip-path="url(#${clip})">${sides}</g>${face}</g>`;
      });
      return `<defs>${defs.join('')}</defs><g transform="translate(132 123.5) scale(1 .94)">${slices.join('')}</g>`;
    }

    const sharePercent=value=>Number.isFinite(value)?fmt('实际RTP',value):'—';
    function drawPie(host,key,displayRows) {
      const total=aggregate.a[key];
      const parts=displayRows.map((r,index)=>{
        const site=r.site?.site||r.site;
        return {
          name:r.name||site?.name||'其余站点',id:site?.id,key,amount:r.a?r.a[key]:r.amount,
          colors:site?siteColors(site):['#a8bdd7','#e4eef9','#7896bb'],partIndex:index
        };
      }).map(part=>({...part,share:total>0?100*part.amount/total:0}));
      const positive=parts.filter(p=>p.amount>0);
      positive.forEach(p=>p.title=`${p.name} · ${fmt(key,p.amount)} · ${sharePercent(p.share)}`);
      const centerName='所选站点合计';
      const centerAmount=fmt(key,total);
      host.innerHTML=`<div class="ms-crystal">
        <svg viewBox="0 0 264 254" role="group" aria-label="${key}站点占比">${crystalRing(positive)}</svg>
        <div class="ms-crystal-center" aria-live="polite"><small>${centerName}</small><strong>${centerAmount}</strong></div>
      </div>`;
      const list=$('shareList');
      list.innerHTML=`<div class="ms-share-head"><span>站点</span><span></span><span>${key}</span><span>占比</span></div>`+
        parts.map((p,i)=>`<button type="button" class="ms-share-row" data-part="${i}"
          title="${p.name} · ${fmt(key,p.amount)} · ${sharePercent(p.share)}" style="--dye:${p.colors[0]}">
          <span class="ms-share-name"><i aria-hidden="true"></i>${p.name}</span>
          <span class="ms-track"><i style="width:${Math.max(0,Math.min(100,p.share))}%;background:${p.colors[0]}"></i></span>
          <span class="ms-share-value">${fmt(key,p.amount)}</span><b>${sharePercent(p.share)}</b>
        </button>`).join('');
      list.style.setProperty('--rows',String(parts.length+1));
      const slices=host.querySelectorAll('[data-slice]');
      const rowButtons=list.querySelectorAll('[data-part]');
      let pinned=-1;
      const highlight=index=>{
        const p=parts[index];
        const centerElement=host.querySelector('.ms-crystal-center');
        centerElement.querySelector('small').textContent=p?p.name:centerName;
        centerElement.querySelector('strong').textContent=fmt(key,p?p.amount:total);
        slices.forEach(el=>el.classList.toggle('ms-picked',Number(el.dataset.part)===index));
        rowButtons.forEach(el=>el.classList.toggle('ms-picked',Number(el.dataset.part)===index));
      };
      [slices,rowButtons].forEach(items=>items.forEach((el,i)=>{
        const part=Number(el.dataset.part);
        el.onpointerenter=()=>highlight(part);
        el.onpointerleave=e=>{if(!e.relatedTarget?.closest?.('[data-part],[data-slice]'))highlight(pinned);};
        el.onfocus=()=>highlight(part);
        el.onblur=e=>{if(!e.relatedTarget?.closest?.('[data-part],[data-slice]'))highlight(pinned);};
        el.onclick=()=>{pinned=pinned===part?-1:part;highlight(pinned);};
      }));
      host.querySelector('svg').onkeydown=e=>{
        if(e.key==='Escape'){pinned=-1;highlight(-1);}
      };
    }

    function trend() {
      const count=intervalCount(), partial=period.hourly&&period.partial&&period.minutes%60!==0;
      const legend=$('legend');
      $('analysis').classList.toggle('ms-one-site',rows.length===1);
      const summaryLabels=drawTrend(rows,$('summaryPlot'),state.metric);
      const ranked=rows.slice().sort((a,b)=>canShare(state.metric)?b.a[state.metric]-a.a[state.metric]:
        Math.abs(b.a[state.metric])-Math.abs(a.a[state.metric]));
      const visible=state.siteMode==='all'?rows:ranked.slice(0,rankLimit);
      const stationLabels=rows.length>1?drawTrend(visible,$('plot'),state.metric):[];
      if(rows.length===1) {
        chart.destroy($('plot'));
        $('plot').replaceChildren();
        legend.hidden=true;
        $('siteTrendScope').textContent='';
      } else {
        $('siteTrendScope').textContent=state.siteMode==='all'?'全部所选站点 · 同一时段对比':`按区间合计前 ${Math.min(rankLimit,visible.length)} 站 · 同一时段对比`;
      }
      press('metric','key',state.metric);
      $('summaryScope').textContent=`${rows.length} 站合计`;
      const range=count===1?'当前时段':period.hourly?'按小时':'按日';
      $('summaryInfo').textContent=`${span(period.first)} · ${clock.currency}`+
        (partial?` · 空心点为截至 ${period.now.time.slice(0,5)} 的未满小时`:'');
      $('chartInfo').textContent=rows.length>1?`${rows.length} 站 · ${range}`:'';
      return {summaryLabels,stationLabels};
    }

    function distributionPanel() {
      const key=state.metric;
      press('siteScopeMode','scopeMode',state.siteMode);
      const share=canShare(key);
      const full=state.siteMode==='all';
      const sorted=share?orderedBy(key):rows.slice().sort((a,b)=>Math.abs(b.a[key])-Math.abs(a.a[key]));
      const shown=full?sorted:sorted.slice(0,rankLimit);
      const omitted=share&& !full?orderedBy(key).slice(rankLimit):[];
      const total=aggregate.a[key];
      $('secondaryTitle').textContent=share?'规模占比':'站点数值对比';
      $('distributionBody').classList.toggle('ms-no-share-mode',!share);
      $('distributionScope').textContent=share?
        (full?`全部 ${rows.length} 站`:`前 ${Math.min(rankLimit,rows.length)} 站及其余站点`):
        `${full?`全部 ${rows.length} 站`:`前 ${Math.min(rankLimit,shown.length)} 站`} · 当前区间值`;
      if(share) {
        const ranked=orderedBy(key);
        const topCount=Math.min(rankLimit,rows.length);
        const sumTop=ranked.slice(0,rankLimit).reduce((n,r)=>n+r.a[key],0);
        const leader=ranked[0];
        const leaderShare=total>0?100*leader.a[key]/total:0;
        const topShare=total>0?100*sumTop/total:0;
        const parts=shown.map(r=>({site:r,a:r.a}));
        const rest=omitted.reduce((n,r)=>n+r.a[key],0);
        if(!full&&omitted.length)parts.push({name:'其余站点',amount:rest});
        $('distributionSummary').hidden=false;
        $('distributionSummary').innerHTML=`<div><small>占比最高站点</small><strong title="${leader.site.name}">${leader.site.name}</strong><b>${sharePercent(leaderShare)}</b></div>
          <div><small>前 ${topCount} 站合计占比</small><strong>${sharePercent(topShare)}</strong></div>`;
        $('secondInfo').textContent=full?'按当前区间累计值占所选站点合计':
          `前 ${Math.min(rankLimit,rows.length)} 站占总量 ${total>0?fmt('实际RTP',sumTop*100/total):'—'}`+
          (omitted.length?` · 其余 ${omitted.length} 站合计`:'');
        drawPie($('secondPlot'),key,parts);
        $('shareList').className='ms-distribution-list ms-share-list';
        return;
      }
      $('distributionSummary').hidden=true;
      $('distributionSummary').replaceChildren();
      const max=Math.max(1,...shown.map(r=>Math.abs(r.a[key])));
      const reason=rows.some(r=>r.a[key]<0)?'该指标包含负值，环图会掩盖数值方向。':'当前区间总量为零，无法计算占比。';
      $('secondPlot').innerHTML=`<div class="ms-no-share-note">${reason}下方按当前区间数值对比。</div>`;
      $('secondInfo').textContent=`${full?rows.length:shown.length} 站 · 按当前区间数值绝对值排序`;
      $('shareList').className='ms-distribution-list ms-value-list';
      $('shareList').style.setProperty('--rows',String(shown.length+1));
      $('shareList').innerHTML=`<div class="ms-value-head"><span>站点</span><span>数值方向</span><span>${key} · 当前区间</span></div>`+
        shown.map(r=>{
          const value=r.a[key], width=48*Math.abs(value)/max, left=value<0?50-width:50;
          return `<div class="ms-value-row">
            <span class="ms-share-name">${siteDot(r.site)}${r.site.name}</span>
            <span class="ms-track"><i class="${tone(value)}" style="width:${width}%;left:${left}%"></i></span>
            <b class="ms-share-value ${tone(value)}">${fmt(key,value)}</b>
          </div>`;
        }).join('');
    }


    function metricValue(row,key) {
      const value=row.a[key];
      return `<td${value<0?' class="ms-down"':''}>${fmt(key,value)}</td>`;
    }

    function stationGrid() {
      const keys=tabs[state.tab];
      if (!keys.includes(state.matrixSort.key)) state.matrixSort={key:keys[0],dir:-1};
      press('tabs','tab',state.tab);
      const {key,dir}=state.matrixSort;
      const list=rows.slice().sort((a,b)=>dir*(a.a[key]-b.a[key]));
      const headers=keys.map(k=>{
        const active=k===key;
        return `<th scope="col" aria-sort="${active?(dir===1?'ascending':'descending'):'none'}">
          <button data-sort="${k}">${k} <span aria-hidden="true">${active?(dir===1?'↑':'↓'):'↕'}</span></button></th>`;
      });
      const line=r=>{
        const site=r.site;
        const name=site?`${siteDot(site)}${site.name} <small>${site.id}</small>${flags(r)}`:'所选站点合计';
        return `<tr class="${site?'':'ms-sum'}"><th scope="row">${name}</th>`+
          keys.map(k=>metricValue(r,k)).join('')+'</tr>';
      };
      $('siteCount').textContent=`${rows.length} 站 · ${span(period.first)}${asOf()} · ${clock.currency} · 所选区间`;
      $('grid').innerHTML=`<table class="cl-table" aria-labelledby="siteDataTitle">
        <thead><tr><th scope="col">站点 / ID</th>${headers.join('')}</tr></thead>
        <tbody>${list.length>1?line(aggregate):''}${list.map(line).join('')}</tbody></table>`;
    }

    function tables() {
      stationGrid();
    }

    function render() {
      const now=clock.now();
      period=D.range(state.period,now,state.dates);
      $('start').max=$('end').max=now.date;
      available=state.scope.filter(s=>s.open===null||s.open<=period.last).map(s=>D.row(s,period));
      rows=available.filter(r=>!state.comparable||r.comparable);
      aggregate=D.total(rows);

      paintScope();
      $('comparable').checked=state.comparable;
      press('period','period',state.period);
      const excluded=state.scope.length-available.length;
      const partial=available.filter(r=>!r.comparable).length;
      $('context').textContent=span(period.first,true)+asOf()+'　对比 '+span(period.prev,true)+asOf()+
        ` · 统计 ${rows.length} 站`+(partial?` · ${state.comparable?'已排除':'含'} ${partial} 站未满两期`:'')+(excluded?` · ${excluded} 站未开通`:'');
      $('zone').textContent=`运营地 ${clock.timeZone} · ${clock.currency}`+(period.hourly?'':' · 人数按日累计，非区间去重');
      $('zone').title='运营地当前偏移 '+now.offset;
      $('clock').textContent=`${now.time} 更新 · 每 5 分钟`;
      $('empty').hidden=!!rows.length;
      $('analysis').hidden=!rows.length;
      cards();
      if (!rows.length) {
        $('emptyReason').textContent=!state.scope.length?'请在顶部勾选需要统计的站点。':available.length?'所选站点没有覆盖两个完整统计周期，可取消“仅可比站点”。':'所选日期内站点尚未开通，请更换日期或站点。';
        chart.destroy($('summaryPlot'));
        chart.destroy($('plot'));
        chart.destroy($('secondPlot'));
        $('shareList').replaceChildren();
        return;
      }
      trend();
      distributionPanel();
      tables();
    }


    function matches() {
      const q=$('siteSearch').value.trim().toLowerCase();
      return sites.filter(s=>(s.name+s.id).toLowerCase().includes(q));
    }
    function paintScope() {
      const count=state.scope.length, list=matches();
      const filtering=!!$('siteSearch').value.trim();
      const selected=new Set(state.scope.map(s=>s.id));
      $('all').checked=count===sites.length;
      $('all').indeterminate=count>0&&count<sites.length;
      $('scopeCount').textContent=`已选 ${count} / ${sites.length} 站`;
      $('clearScope').disabled=!count;
      $('pickMatches').hidden=!filtering;
      $('pickMatches').disabled=!list.length;
      const limit=2*Math.max(3,Math.floor((($('options').clientWidth||1200)+8)/88));
      const more=!filtering&&list.length>limit;
      $('toggleSites').hidden=!more;
      $('toggleSites').textContent=expanded?'收起':`展开全部（${list.length}）`;
      $('toggleSites').setAttribute('aria-expanded',String(expanded));
      const focused=document.activeElement?.dataset?.scope;
      $('options').innerHTML=(more&&!expanded?list.slice(0,limit):list).map(s=>{
        const off=s.open!==null&&(s.open>period.last||state.comparable&&s.open>period.prev);
        const reason=off?(s.open>period.last?'未开通':'未满两期'):'';
        return `<label title="${s.name} · ${s.id}${off?' · '+reason+'，不计入统计':''}" class="${off?'ms-omitted':''}">
          <input type="checkbox" data-scope="${s.id}" ${selected.has(s.id)?'checked':''}>${s.name}${off?`<small>${reason}</small>`:''}</label>`;
      }).join('')||'<small>未找到匹配站点</small>';
      if (focused) $('options').querySelector(`[data-scope="${focused}"]`)?.focus({preventScroll:true});
    }
    function scopeChange(next) {
      state.scope=next;
      render();
    }
    function customDates(open) {
      $('dates').hidden=!open;
      $('dateError').textContent='';
      $('start').value=iso(period.first);
      $('end').value=iso(period.last);
    }
    function setPeriod(value) {
      if (value==='custom') {
        const start=$('start').value, end=$('end').value;
        if (!start||!end||start>end||end>clock.now().date||dayOf(end)-dayOf(start)>=366) {
          $('dateError').textContent='请选择不晚于商户当地今天的有效日期，最长 366 天。';
          return;
        }
        state.dates={start,end};
      }
      state.period=value;
      $('dates').hidden=true;
      render();
    }

    function sheet(title,html) {
      $('sheetTitle').textContent=title;
      $('sheetBody').innerHTML=html;
      $('sheetActions').innerHTML='<button data-close>关闭</button>';
      if (!dialog.open) dialog.showModal();
      $('sheetBody').scrollTop=0;
    }
    function definitions() {
      sheet('指标口径',`<dl class="ms-def">
        <dt>时间与范围</dt><dd>按商户运营地区 ${clock.timeZone} 的自然日统计，金额币种 ${clock.currency}。今日截至当前分钟，昨日为完整日，近 7 / 30 日截至昨日。上期为紧邻本期的等长区间，含今天时对齐末日同一当地时刻。</dd>
        <dt>可比站点</dt><dd>仅保留两个周期从首日起都已运营的站点。本期新开站没有上期数据，增量按本期全额计，单站增速留空。上期未满的站点按实际经营日贡献差额，不参与单站增速比较。</dd>
        <dt>分站数据</dt><dd>下方按站点逐行汇总当前所选区间，综合指标默认展示；资金、会员、游戏和投放页签切换对应指标。折线图展示所选区间的时间变化，环图只在总量为正且各站数值非负时展示占比；有负值或总量为零时改为数值方向对比。</dd>
        <dt>人数与比率</dt><dd>人数按站内单日去重，跨站、跨日累计。整体比率按合计分子和分母重算，分母为零显示 —。变化用百分点（pp）表示。</dd>
        <dt>用户效率</dt><dd>首充转化率为同日新增注册中当日首充的占比；注册转化率为新增注册 / 访问人数；投注活跃率为投注会员 / 活跃会员。</dd>
        <dt>资金与投放</dt><dd>充提差为成功充值减成功提现；充值成功率按成功笔数 / 申请笔数计算。笔均与人均充值分别按成功笔数、充值人数计算。首充额 / 投放成本只反映金额比例，不表示利润回报。</dd>
        <dt>游戏输赢</dt><dd>客损为投注额减赢分，正数表示平台在游戏环节净赢，未扣其他成本。实际 RTP 为赢分 / 投注额。人均投注为投注额 / 投注会员。</dd>
        <dt>数据说明</dt><dd>当前页面使用演示样例，数值仅用于验证展示和交互，不代表真实经营情况，也不作为经营判断依据。</dd>
      </dl>`);
    }

    $('siteSearch').oninput=paintScope;
    $('all').onchange=e=>scopeChange(e.target.checked?sites:[]);
    $('clearScope').onclick=()=>scopeChange([]);
    $('pickMatches').onclick=()=>{
      const next=matches();
      $('siteSearch').value='';
      scopeChange(next);
    };
    $('toggleSites').onclick=()=>{expanded=!expanded;paintScope();};
    $('options').onchange=e=>{
      const id=e.target.dataset.scope;
      if (!id) return;
      scopeChange(sites.filter(s=>s.id===id?e.target.checked:state.scope.includes(s)));
    };
    window.addEventListener('resize',paintScope);
    $('resetScope').onclick=()=>{
      $('siteSearch').value='';
      state.comparable=false;
      scopeChange(sites);
    };
    $('comparable').onchange=e=>{
      state.comparable=e.target.checked;
      render();
    };
    $('query').onclick=()=>setPeriod('custom');
    $('closeDates').onclick=()=>customDates(false);
    $('refresh').onclick=()=>{render();notice('已刷新');};
    $('definition').onclick=definitions;
    viewButtons();
    $('tabs').innerHTML=Object.keys(tabs).map(name=>
      `<button type="button" data-tab="${name}" aria-controls="grid">${name}</button>`).join('');

    dialog.onclose=()=>{
      $('sheetBody').replaceChildren();
      if (clock.now().date!==period.now.date) render();
    };
    app.addEventListener('click',e=>{
      const b=e.target.closest('button');
      if (!b) return;
      const d=b.dataset;
      if (d.close!==undefined) dialog.close();
      else if (d.period==='custom') customDates(true);
      else if (d.period) setPeriod(d.period);
      else if (d.field) {
        if (!fields[d.field]?.includes(d.key)) return;
        state[d.field]=d.key;
        if (d.field==='metric') {trend();distributionPanel();}
      }
      else if (d.scopeMode) {state.siteMode=d.scopeMode;trend();distributionPanel();}
      else if (d.tab) {
        state.tab=d.tab;
        stationGrid();
        $('grid').scrollLeft=0;
      } else if (d.sort) {
        const sort=state.matrixSort;
        state.matrixSort={key:d.sort,dir:sort.key===d.sort?-sort.dir:-1};
        stationGrid();
        $('grid').querySelector(`[data-sort="${d.sort}"]`)?.focus({preventScroll:true});
      }
    });
    render();
    const autoRefresh=()=>{
      if (document.hidden||dialog.open) return;
      render();
    };
    setInterval(autoRefresh,300000);
    document.addEventListener('visibilitychange',autoRefresh);
  }
  if (document.readyState==='loading') document.addEventListener('DOMContentLoaded',init);
  else init();
}());
