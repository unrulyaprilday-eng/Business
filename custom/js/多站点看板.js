(function () {
  'use strict';
  function init() {
    const $ = id => document.getElementById(id);
    const app=$('msApp'), D=window.MultiSiteData, clock=window.MerchantClock, chart=window.MultiSiteTrend;
    if (!app || !D || !clock || !chart || !$('grid') || !$('sheet')) return;
    const {sites,absolute,efficiency,primary,rates,label,fmt,iso,dayOf}=D;
    const tabs={
      资金:['充值金额','提现金额','充提差','充值成功率','笔均充值','人均充值'],
      会员:['新增注册','活跃会员','首充人数','首充转化率','复充人数','投注会员','投注活跃率'],
      游戏:['注单数','投注额','有效投注','赢分','客损','实际RTP','人均投注'],
      投放:['访问人数','新增注册','注册转化率','首充人数','首充金额','投放成本','首充金额/投放成本']
    };
    const state={
      scope:sites, period:'today', dates:null, comparable:false, metric:primary[0], trendPage:0,
      plotType:'line', secondType:'pie', secondMetric:primary[0], rankMetric:primary[0],
      lens:'distribution', rank:'change', sharePage:0, rankPage:0,
      matrixSort:{key:'充值金额',dir:-1}, tab:'资金', detailSite:null
    };

    const fields={
      metric:['充值金额','充提差','投注额','客损','首充人数'],
      secondMetric:['充值金额','投注额','新增注册','首充人数','活跃会员']
    };
    fields.rankMetric=fields.metric;
    const fieldBars={metric:'metric',secondMetric:'secondMetric',rankMetric:'distName'};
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
    const currentColor='#276ffa', pastColor='#8ba0bd';
    const plotHeight=264, pageSize=6, maxTrendSites=5;
    $('analysis').style.setProperty('--plot-height',plotHeight+'px');
    let period, available=[], rows=[], aggregate, saved, noticeTimer, expanded=false;
    const signed=(key,v)=>Number.isFinite(v)?(v>0?'+':'')+fmt(key,v):'—';
    const delta=(r,k)=>r.a[k]-(r.b[k]??0);
    const growth=(r,k)=>r.b[k]>0 ? delta(r,k)*100/r.b[k]:NaN;
    const group=(items,key)=>items.reduce((sum,r)=>sum+delta(r,key),0);
    const amountDiff=(r,key)=>r.comparable?change(r,key):absolute.includes(key)?'差额 '+signed(key,delta(r,key)):'—';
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
      'M4 6h16v13H4zM4 6l12-3v3m4 5h-6v4h6m-3-2h.1',
      'M4 8h16l-4-4M20 16H4l4 4',
      'M4 19V5m0 14h16M8 15l4-5 3 2 5-7m-5 0h5v5',
      'M15 20a6 6 0 0 0-12 0M9 4a4 4 0 1 0 0 8 4 4 0 1 0 0-8m10 3v6m-3-3h6',
      'M4 6h16v13H4zM4 10h16m-12 5h3m5-2v4m-2-2h4',
      'M3 12h4l3-8 4 16 3-8h4'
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
    function comparisonTips(labels) {
      const {first,prev,last,hourly}=period;
      const date=iso(prev).slice(0,4)===iso(last).slice(0,4)?shortDate:iso;
      return labels.map((label,i)=>({
        title:hourly?label:'',dates:[first,prev].map(day=>date(day+(hourly?0:i)))
      }));
    }
    function drawTrend(list,host,key) {
      const mini=host.id==='sitePlot';
      const count=intervalCount();
      const labels=Array.from({length:count},(_,i)=>period.hourly?String(i).padStart(2,'0')+':00':shortDate(period.first+i));
      if (count===1) labels[0]=intervalText();
      // 经营趋势只对照同一时段的各站数据。两期对照仅用于明细弹窗。
      const series=mini?[
        {name:'本期',color:currentColor,values:D.points(list,'current',key).slice(0,count)},
        {name:'上期',color:pastColor,dashed:true,values:D.points(list,'previous',key).slice(0,count)}
      ]:list.map(r=>({
        name:r.site.name,color:siteColor(r.site),values:D.points([r],'current',key).slice(0,count)
      }));
      const type=mini?'line':state.plotType;
      const step=type==='bar'?Math.max(1,Math.ceil(count/(series.length>2?16:31))):1;
      const legend=$(mini?'siteLegend':'legend');
      legend.classList.toggle('ms-columns',type==='bar');
      legend.innerHTML=series.map(s=>
        `<span><i style="border-color:${s.color};border-top-style:${s.dashed?'dashed':'solid'}"></i>${s.name}</span>`
      ).join('');
      if (!labels.length) {
        chart.destroy(host);
        host.innerHTML='<div class="ms-no-share">运营地新的一天刚开始，暂无时段数据</div>';
      } else if (type==='table') {
        chart.destroy(host);
        const headers=series.map(s=>`<th>${s.name}</th>`).join('');
        const lines=labels.map((time,i)=>{
          const cells=series.map(s=>`<td>${fmt(key,s.values[i])}</td>`).join('');
          return `<tr><th>${time}</th>${cells}</tr>`;
        }).join('');
        host.innerHTML=`<div class="ms-mini-table cl-table-wrap"><table class="cl-table"><thead><tr><th>${period.hourly?'时段':'日期'}</th>${headers}</tr></thead><tbody>${lines}</tbody></table></div>`;
      } else {
        if (step>1) {
          const buckets=Array.from({length:Math.ceil(labels.length/step)},(_,i)=>i*step);
          for (const item of series) item.values=buckets.map(i=>{
            const nums=item.values.slice(i,i+step).filter(Number.isFinite);
            return nums.length?nums.reduce((a,b)=>a+b,0):null;
          });
          const ranges=buckets.map(i=>labels[i]+'–'+labels[Math.min(i+step-1,labels.length-1)]);
          labels.splice(0,labels.length,...ranges);
        }
        const tips=mini?comparisonTips(labels):null;
        chart.draw(host,{type,labels,series,tips,format:v=>fmt(key,v),metric:key,percent:rates.has(key),height:mini?155:plotHeight});
      }
      return {type,step};
    }

    const displayTypes={
      line:['折线图','M3 3v18h18M6 15l4-5 4 3 6-8'],
      bar:['柱状图','M3 3v18h18M7 17v-6h2v6zm5 0V5h2v12zm5 0V9h2v8z'],
      pie:['环形图','M10 3a9 9 0 1 0 11 11h-5a4 4 0 1 1-6-5zM14 3v7h7a9 9 0 0 0-7-7z'],
      horizontal:['条形图','M3 3v18M7 5h13v2H7zm0 6h9v2H7zm0 6h6v2H7z'],
      table:['数据表','M3 4h18v16H3zM3 9h18M3 14h18M10 9v11']
    };
    const canShare=k=>absolute.includes(k)&&aggregate.a[k]>0&&rows.every(r=>r.a[k]>=0);
    function viewButtons() {
      for (const [id,types] of Object.entries({plotModes:['line','bar','table'],secondModes:['pie','horizontal','table']})) {
        $(id).innerHTML=types.map(type=>{
          const [title,path]=displayTypes[type];
          return `<button type="button" data-type="${type}" data-panel="${id}" aria-label="${title}" title="${title}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg></button>`;
        }).join('');
      }
      for (const [field,id] of Object.entries(fieldBars)) {
        $(id).innerHTML=fields[field].map(key=>`<button data-field="${field}" data-key="${key}">${key}</button>`).join('');
      }
    }
    const orderedBy=key=>rows.slice().sort((x,y)=>(Number.isFinite(y.a[key])?y.a[key]:-Infinity)-(Number.isFinite(x.a[key])?x.a[key]:-Infinity));
    function stationTable(key) {
      return `<div class="ms-mini-table cl-table-wrap"><table class="cl-table"><thead><tr>
        <th>站点</th><th>本期</th><th>上期</th><th>${rates.has(key)?'变化 (pp)':'增减'}</th></tr></thead>
        <tbody>${orderedBy(key).map(r=>{
          const v=absolute.includes(key)||r.comparable?delta(r,key):NaN;
          return `<tr><th><button class="ms-link" data-site="${r.site.id}" data-key="${key}">${r.site.name}</button></th>
            <td>${fmt(key,r.a[key])}</td><td>${fmt(key,r.b[key])}</td>
            <td class="${tone(v)}">${signed(rates.has(key)?'人均充值':key,v)}</td></tr>`;
        }).join('')}</tbody></table></div>`;
    }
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
        return `<g data-slice="${index}" tabindex="0" role="button" aria-pressed="false" aria-label="${part.title}">
          <title>${part.title}</title><g clip-path="url(#${clip})">${sides}</g>${face}</g>`;
      });
      return `<defs>${defs.join('')}</defs><g transform="translate(132 123.5) scale(1 .94)">${slices.join('')}</g>`;
    }

    function drawPie(host,key) {
      const list=orderedBy(key).filter(r=>r.a[key]>0);
      const total=aggregate.a[key];
      const parts=list.slice(0,list.length>6?5:6).map(r=>({
        name:r.site.name,amount:r.a[key],id:r.site.id,colors:siteColors(r.site)
      }));
      if (list.length>6) {
        const rest=list.slice(5);
        parts.push({name:'其他 '+rest.length+' 站',amount:rest.reduce((n,r)=>n+r.a[key],0),
          colors:['#b1c5df','#e7f3ff','#829fc5']});
      }
      const percent=value=>value>0&&value<.05?'＜0.1%':value.toFixed(1)+'%';
      for (const p of parts) {
        p.share=100*p.amount/total;
        p.title=`${p.name} · ${fmt(key,p.amount)} · ${fmt('实际RTP',p.share)}`;
      }
      const summary=parts.length>3?
        {name:'前 3 站占比',share:parts.slice(0,3).reduce((sum,p)=>sum+p.share,0)}:
        {name:'首位占比',share:parts[0].share};
      host.innerHTML=`<div class="ms-pie">
        <div class="ms-ring"><svg viewBox="0 0 264 254" role="group" aria-label="${key}本期站点占比">${crystalRing(parts)}</svg>
          <div aria-live="polite"><small>${summary.name}</small><strong>${percent(summary.share)}</strong></div>
        </div>
        <div class="ms-pie-list">${parts.map(p=>`<button type="button" ${p.id?`data-site="${p.id}"`:'data-stations="all"'} data-key="${key}" title="${p.title}" style="--dye:${p.colors[0]}">
          <i aria-hidden="true"></i><span>${p.name}</span><b>${percent(p.share)}</b></button>`).join('')}</div>
      </div>`;

      // 点击晶面聚焦占比，图例保留原有的站点详情入口。
      const svg=host.querySelector('svg'), slices=svg.querySelectorAll('[data-slice]');
      const legend=host.querySelectorAll('.ms-pie-list button');
      let active=-1;
      function select(event) {
        const slice=event.target.closest('[data-slice]');
        if (!slice) return;
        const index=Number(slice.dataset.slice);
        active=active===index?-1:index;
        const current=parts[active]||summary;
        host.querySelector('.ms-ring small').textContent=current.name;
        host.querySelector('.ms-ring strong').textContent=percent(current.share);
        slices.forEach((element,i)=>{
          element.setAttribute('aria-pressed',String(active===i));
          legend[i].classList.toggle('ms-picked',active===i);
        });
      }
      svg.onclick=select;
      svg.onkeydown=e=>{
        if (e.key==='Enter'||e.key===' ') {
          e.preventDefault();
          if (!e.repeat) select(e);
        }
      };
    }


    function pageRows(list,field) {
      const bySite=field==='trendPage';
      const pages=Math.max(1,Math.ceil(list.length/(bySite?maxTrendSites:pageSize)));
      const page=state[field]=Math.min(pages-1,Math.max(0,state[field]));
      // 站点对比按顶部顺序均分，避免 6 站分成 5+1。右侧排名保持每页 6 站。
      const boundary=i=>bySite?Math.ceil(list.length*i/pages):Math.min(list.length,i*pageSize);
      const start=boundary(page),end=boundary(page+1);
      $(bySite?'trendPager':'plotPager').hidden=pages===1;
      $(bySite?'prevTrend':'prevSites').disabled=page===0;
      $(bySite?'nextTrend':'nextSites').disabled=page===pages-1;
      $(bySite?'trendRange':'plotRange').textContent=`${start+1}–${end} / ${list.length}`;
      return list.slice(start,end);
    }

    function horizontalBars(key) {
      const list=orderedBy(key), total=aggregate.a[key];
      // 共用全榜最大值，翻页时同样的量对应同样的条长。
      const max=list[0].a[key];
      return `<div class="ms-bars ms-horizontal">${pageRows(list,'sharePage').map(r=>{
        const pct=100*r.a[key]/total;
        return `<button data-site="${r.site.id}" data-key="${key}" title="${r.site.name} · ${fmt(key,r.a[key])}">
          <span>${r.site.name}</span><span class="ms-track"><i style="background:${siteColor(r.site)};width:${100*r.a[key]/max}%"></i></span>
          <b>${fmt('实际RTP',pct)}</b></button>`;
      }).join('')}</div>`;
    }

    function sitePanel() {
      const contribution=state.lens==='contribution';
      press('siteViews','lens',state.lens);
      $('secondModes').hidden=$('secondMetric').hidden=contribution;
      $('rankMode').hidden=$('distName').hidden=!contribution;
      $('plotPager').hidden=true;
      $('secondAll').hidden=false;
      $('secondAll').textContent=`查看全部 ${rows.length} 站 ›`;
      const host=$('secondPlot');
      if (contribution) {
        contributions(host);
        return;
      }
      const key=state.secondMetric, mode=state.secondType;
      press('secondMetric','key',key);
      press('secondModes','type',mode);
      $('secondLegend').innerHTML=`本期合计 <b>${fmt(key,aggregate.a[key])}</b>`;
      $('secondInfo').textContent=rows.length+' 站 · '+(mode==='table'?'按本期数值排序':'本期占比');
      $('secondAll').hidden=mode==='table';
      if (mode==='table') host.innerHTML=stationTable(key);
      else if (!canShare(key)) host.innerHTML='<div class="ms-no-share">本期合计为零，暂无占比分布</div>';
      else if (mode==='pie') drawPie(host,key);
      else host.innerHTML=horizontalBars(key);
    }

    function trend() {
      const list=pageRows(rows,'trendPage'),count=intervalCount();
      const {type,step}=drawTrend(list,$('plot'),state.metric);
      press('metric','key',state.metric);
      press('plotModes','type',type);
      const unit=period.hourly?'小时':'日';
      const range=count===1&&type==='line'?'按小时 · 仅 1 个时段':count===1?intervalText():
        step>1?'每 '+step+' '+unit+'合计':'按'+unit;
      $('chartInfo').textContent=(list.length>1?list.length+' 站对比 · ':'')+range;
    }
    // 可加总的规模指标分解绝对净变动；有负值时改为带零轴的金额排名，比例指标不加总。
    function rankData() {
      const k=state.rankMetric, diff=state.rank==='change';
      const valid=rows.filter(r=>Number.isFinite(r.a[k]));
      const share=!diff && canShare(k);
      const value=r=>diff?delta(r,k):r.a[k];
      const all=valid.slice().sort((a,b)=>diff?Math.abs(value(b))-Math.abs(value(a)):value(b)-value(a));
      const max=Math.max(1,...all.map(r=>Math.abs(value(r))));
      const negative=diff||all.some(r=>value(r)<0);
      function bar(r) {
        const v=value(r);
        const width=Math.abs(v)/max*(negative?49:100);
        const title=share?fmt('实际RTP',100*v/aggregate.a[k]):'';
        const amount=diff?signed(k,v):fmt(k,v);
        const cls=diff||v<0?tone(v):'';
        return `<button class="ms-rank-row ${negative?'ms-zero':''}" data-site="${r.site.id}" data-key="${k}">
          <span>${r.site.name}${flags(r)}</span>
          <span class="ms-track"><i class="${cls}" style="${diff?'':'background:'+siteColor(r.site)+';'}width:${width}%;left:${negative?50-(v<0?width:0):0}%"></i></span>
          <span class="ms-figure ${cls}">${amount}</span>${share?`<small>${title}</small>`:''}
        </button>`;
      }
      return {share,diff,all,bar};
    }
    function contributions(host) {
      const {share,diff,all,bar}=rankData();
      const k=state.rankMetric;
      press('distName','key',k);
      press('rankMode','rank',state.rank);
      $('secondLegend').innerHTML=diff?`净变化 <b>${signed(k,group(all,k))}</b>`:`本期合计 <b>${fmt(k,aggregate.a[k])}</b>`;
      if (diff) {
        const up=all.filter(r=>delta(r,k)>0).length,down=all.filter(r=>delta(r,k)<0).length;
        const flat=all.length-up-down;
        $('secondInfo').textContent=`${up} 站增加 · ${down} 站减少`+(flat?` · ${flat} 站持平`:'');
      } else {
        $('secondInfo').textContent=share?'按本期规模排序':'含负值或合计为零，不计算占比';
      }
      host.innerHTML=`<div class="ms-bars${share?' ms-share':''}">${pageRows(all,'rankPage').map(bar).join('')}</div>`;
    }

    function metricValue(row,key) {
      const value=row.a[key], id=row.site?.id||'';
      const text=fmt(key,value), name=row.site?.name||'所选站点合计';
      return `<td${value<0?' class="ms-down"':''}>${Number.isFinite(value)?
        `<button class="ms-value" data-cell="${key}" data-row="${id}" title="查看${name} · ${key}趋势">${text}</button>`:text}</td>`;
    }

    function stationGrid() {
      const {key,dir}=state.matrixSort;
      const list=rows.slice().sort((a,b)=>dir*(a.a[key]-b.a[key]));
      const headers=fields.metric.map(k=>{
        const active=k===key;
        return `<th scope="col" aria-sort="${active?(dir===1?'ascending':'descending'):'none'}">
          <button data-sort="${k}">${k} <span aria-hidden="true">${active?(dir===1?'↑':'↓'):'↕'}</span></button></th>`;
      });
      const line=r=>{
        const site=r.site, selected=site&&state.detailSite===site.id;
        const name=site?`${siteDot(site)}<button class="ms-link ms-name" data-detail="${site.id}" aria-controls="details"
          title="查看${site.name}的${period.hourly?'分时':'每日'}明细">${site.name}</button> <small>${site.id}</small>${flags(r)}`:'所选站点合计';
        return `<tr class="${!site?'ms-sum':selected?'ms-selected':''}"><th scope="row">${name}</th>`+
          fields.metric.map(k=>metricValue(r,k)).join('')+'</tr>';
      };
      $('siteCount').textContent=`${rows.length} 站 · ${span(period.first)}${asOf()} · ${clock.currency}`;
      $('grid').innerHTML=`<table class="cl-table" aria-labelledby="comparisonTitle">
        <thead><tr><th scope="col">站点 / ID <small>点击站名查看明细</small></th>${headers.join('')}</tr></thead>
        <tbody>${list.length>1?line(aggregate):''}${list.map(line).join('')}</tbody></table>`;
    }

    function timeLabel(i) {
      if (!period.hourly) {
        const day=period.first+i;
        const cut=day===period.last&&period.partial;
        return iso(day)+(cut?` <small>截至 ${period.now.time.slice(0,5)}</small>`:'');
      }
      const hour=h=>String(h).padStart(2,'0')+':00';
      const end=(i+1)*60>period.minutes?period.now.time.slice(0,5):hour(i+1);
      return hour(i)+'–'+end;
    }

    function detailGrid() {
      const current=rows.find(r=>r.site.id===state.detailSite);
      const target=current||(rows.length===1?rows[0]:aggregate);
      const list=current?[current]:rows;
      const keys=tabs[state.tab];
      const data=D.intervals(list).slice(0,intervalCount());
      const grid=$('detailGrid');
      const range=[period.first,period.last,...list.map(r=>r.site.id)].join(':');
      if (grid.dataset.range!==range) {
        grid.scrollTop=grid.scrollLeft=0;
        grid.dataset.range=range;
      }
      $('detailTitle').textContent=period.hourly?'分时经营明细':'每日经营明细';
      $('detailScope').innerHTML=target.site?siteDot(target.site)+target.site.name:`所选 ${rows.length} 站合计`;
      $('resetDetail').hidden=!current||rows.length===1;
      $('detailPeriod').textContent=span(period.first,true)+' · '+clock.currency;
      press('tabs','tab',state.tab);
      const headers=keys.map(k=>`<th scope="col">${k==='首充金额/投放成本'?'首充额 / 投放成本':k}</th>`);
      const body=data.map((point,i)=>{
        const cells=keys.map(k=>`<td${point?.[k]<0?' class="ms-down"':''}>${fmt(k,point?.[k])}</td>`);
        return `<tr><th scope="row">${timeLabel(i)}</th>${cells.join('')}</tr>`;
      }).reverse();
      const empty=`<tr><td class="ms-none" colspan="${keys.length+1}">运营地新的一天刚开始，暂无时段数据</td></tr>`;
      const footer=data.length>1?`<tfoot><tr class="ms-sum"><th scope="row">区间汇总</th>${keys.map(k=>metricValue(target,k)).join('')}</tr></tfoot>`:'';
      grid.innerHTML=`<table class="cl-table" aria-labelledby="detailTitle detailScope">
        <thead><tr><th scope="col">${period.hourly?'时段':'日期'}（运营地）</th>${headers.join('')}</tr></thead>
        <tbody>${body.join('')||empty}</tbody>${footer}</table>`;
    }

    function tables() {
      stationGrid();
      detailGrid();
    }

    function showDetails(id) {
      state.detailSite=id;
      tables();
      $('detailTitle').focus({preventScroll:true});
      $('details').scrollIntoView({block:'nearest'});
    }

    function snapshot() {
      const keys=['当前在线','累计注册','会员余额','大额盈利','刷子预警','提现复核'];
      const line=r=>{
        const site=r.site;
        const name=site?siteDot(site)+site.name+' <small>'+site.id+'</small>':'所选站点合计';
        return `<tr class="${site?'':'ms-sum'}"><th scope="row">${name}</th>`+
          keys.map(k=>`<td>${fmt(k,r.live[k])}</td>`).join('')+'</tr>';
      };
      sheet('实时概况与待办',`<p class="ms-note">${period.now.date} ${period.now.time} · ${clock.timeZone} · ${clock.currency} · 当前快照，不随历史日期回溯</p>
        <div class="cl-table-wrap ms-snapshot"><table class="cl-table"><thead><tr>
        <th>站点 / ID</th><th>当前在线</th><th>累计注册</th><th>会员余额</th><th>大额盈利（人）</th><th>刷子预警（人）</th><th>提现复核（笔）</th>
        </tr></thead><tbody>${rows.length>1?line(aggregate):''}${rows.map(line).join('')}</tbody></table></div>`);
    }

    function render() {
      const now=clock.now();
      period=D.range(state.period,now,state.dates);
      $('start').max=$('end').max=now.date;
      available=state.scope.filter(s=>s.open===null||s.open<=period.last).map(s=>D.row(s,period));
      rows=available.filter(r=>!state.comparable||r.comparable);
      if (!rows.some(r=>r.site.id===state.detailSite)) state.detailSite=null;
      aggregate=D.total(rows);

      paintScope();
      $('back').hidden=!saved;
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
        chart.destroy($('plot'));
        chart.destroy($('secondPlot'));
        return;
      }
      trend();
      sitePanel();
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
      saved=null;
      state.detailSite=null;
      state.trendPage=state.sharePage=state.rankPage=0;
      state.scope=next;
      render();
    }
    function subset(next) {
      if (!saved) saved={...state,scroll:window.scrollY};
      state.detailSite=null;
      state.scope=next;
      state.trendPage=state.sharePage=state.rankPage=0;
      $('siteSearch').value='';
      render();
      window.scrollTo(0,0);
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
      state.sharePage=state.rankPage=0;
      state.period=value;
      $('dates').hidden=true;
      render();
    }

    function sheet(title,html,actions='',drawer=false) {
      const prev=$('sitePlot');
      if (prev) chart.destroy(prev);
      dialog.classList.toggle('ms-drawer',drawer);
      $('sheetTitle').textContent=title;
      $('sheetBody').innerHTML=html;
      $('sheetActions').innerHTML='<button data-close>'+(actions?'取消':'关闭')+'</button>'+actions;
      if (!dialog.open) dialog.showModal();
      $('sheetBody').scrollTop=0;
    }
    function definitions() {
      sheet('指标口径',`<dl class="ms-def">
        <dt>时间与范围</dt><dd>按商户运营地区 ${clock.timeZone} 的自然日统计，金额币种 ${clock.currency}。今日截至当前分钟，昨日为完整日，近 7 / 30 日截至昨日。上期为紧邻本期的等长区间，含今天时对齐末日同一当地时刻。</dd>
        <dt>可比站点</dt><dd>仅保留两个周期从首日起都已运营的站点。本期新开站没有上期数据，增量按本期全额计，单站增速留空。上期未满的站点按实际经营日贡献差额，不参与单站增速比较。</dd>
        <dt>增减与占比</dt><dd>增加和减少按所选指标的差额分别合计。蓝色表示当前选择，青色表示增加，橙色表示减少，不代表优劣。总额为零或有负值时只展示金额排名；上期为零、当期或上期为负时仅看差额。</dd>
        <dt>人数与比率</dt><dd>人数按站内单日去重，跨站、跨日累计。整体比率按合计分子和分母重算，分母为零显示 —。变化用百分点（pp）表示。</dd>
        <dt>用户效率</dt><dd>首充转化率为同日新增注册中当日首充的占比；注册转化率为新增注册 / 访问人数；投注活跃率为投注会员 / 活跃会员。</dd>
        <dt>资金与投放</dt><dd>充提差为成功充值减成功提现；充值成功率按成功笔数 / 申请笔数计算。笔均与人均充值分别按成功笔数、充值人数计算。首充额 / 投放成本只反映金额比例，不表示利润回报。</dd>
        <dt>游戏输赢</dt><dd>客损为投注额减赢分，正数表示平台在游戏环节净赢，未扣其他成本。实际 RTP 为赢分 / 投注额。人均投注为投注额 / 投注会员。</dd>
        <dt>当前快照</dt><dd>当前在线、累计注册、会员余额及待办为所选站点的当前值，不回溯历史。各站点及经营数字均为演示样例。</dd>
      </dl>`);
    }

    function siteSheet(r,key) {
      const v=r.a[key], prev=r.b[key];
      const values=efficiency.includes(key)?efficiency.slice(0,6):['充值金额','提现金额','充提差','投注额','客损','活跃会员','首充人数','新增注册'];
      const others=rows.filter(x=>x!==r);
      const rest=D.total(others);
      const stat=(name,text)=>`<div><small>${name}</small><strong>${text}</strong></div>`;
      const line=k=>`<tr><th>${k}</th><td>${fmt(k,r.a[k])}</td><td>${fmt(k,r.b[k])}</td>
        <td class="${tone(delta(r,k))}">${amountDiff(r,k)}</td></tr>`;
      const changeText=absolute.includes(key)?signed(key,delta(r,key)):r.comparable?change(r,key):'—';
      const context=others.length?(absolute.includes(key)?
        `其余 ${others.length} 站增减 <b>${signed(key,group(others,key))}</b> · 范围净变化 <b>${signed(key,group(rows,key))}</b>`:
        `其余 ${others.length} 站整体 <b>${fmt(key,rest.a[key])}</b> · 当前范围 <b>${fmt(key,aggregate.a[key])}</b>`):'';
      const actions=others.length?`<button data-exclude="${r.site.id}">暂时排除本站</button><button class="ms-primary" data-only="${r.site.id}">只看本站</button>`:'';
      sheet(r.site.name+' · '+label(key),`<div class="ms-bar"><small>ID ${r.site.id} · ${clock.currency} · ${clock.timeZone}</small>${flags(r)}</div>
        <div class="ms-stats">${stat('本期',fmt(key,v))}${stat('上期',fmt(key,prev))}${stat(absolute.includes(key)?'增减贡献':'较上期',changeText)}</div>
        <div class="ms-bar ms-legend" id="siteLegend"></div>
        <div id="sitePlot" class="ms-plot"></div>
        ${context?`<p class="ms-context">${context}</p>`:''}
        <h3>本站经营对照</h3>
        ${r.comparable?'':'<p class="ms-note">经营期未满，按实际经营日计算差额，不计算增速。</p>'}
        <div class="cl-table-wrap"><table class="cl-table"><thead><tr><th>指标</th><th>本期</th><th>上期</th><th>变化</th></tr></thead>
          <tbody>${[key,...values.filter(k=>k!==key)].map(line).join('')}</tbody></table></div>
        <h3>当前待办</h3><p>大额盈利 ${r.live.大额盈利} 人　刷子预警 ${r.live.刷子预警} 人　提现复核 ${r.live.提现复核} 笔</p>`,actions,true);
      drawTrend([r],$('sitePlot'),key);
    }
    function ranks() {
      const {all,bar,share,diff}=rankData();
      const k=state.rankMetric;
      const stat=(name,value)=>`<div><small>${name}</small><strong>${value}</strong></div>`;
      let stats='';
      if (diff) {
        const up=all.filter(r=>delta(r,k)>0), down=all.filter(r=>delta(r,k)<0);
        stats=stat(`${up.length} 站增加`,signed(k,group(up,k)))+stat(`${down.length} 站减少`,signed(k,group(down,k)))+
          stat('净变化',signed(k,group(all,k)));
      } else if (share) {
        const shareOf=n=>fmt('实际RTP',all.slice(0,n).reduce((s,r)=>s+r.a[k],0)*100/aggregate.a[k]);
        const n=Math.min(3,all.length);
        stats=stat('本期合计',fmt(k,aggregate.a[k]))+stat('首位占比',shareOf(1))+(n>1?stat(`前 ${n} 站占比`,shareOf(n)):'');
      }
      sheet(k+' · '+(diff?'增减贡献':'规模占比'),
        `<p class="ms-note">${span(period.first,true)}${asOf()} · ${diff?'按增减绝对值排序':$('secondInfo').textContent}</p>
          ${stats?`<div class="ms-stats">${stats}</div>`:''}
          <div class="ms-rank-list${share?' ms-share':''}">${all.map(bar).join('')}</div>`);
    }

    function metricSheet(key) {
      sheet(label(key)+' · 汇总趋势',`<p class="ms-note">${rows.length} 站 · ${clock.currency} · ${clock.timeZone}</p>
        <div class="ms-stats"><div><small>本期</small><strong>${fmt(key,aggregate.a[key])}</strong></div>
        <div><small>上期</small><strong>${fmt(key,aggregate.b[key])}</strong></div>
        <div><small>变化</small><strong>${change(aggregate,key)}</strong></div></div>
        <div class="ms-bar ms-legend" id="siteLegend"></div>
        <div id="sitePlot" class="ms-plot"></div>`);
      drawTrend(rows,$('sitePlot'),key);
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
    $('back').onclick=()=>{
      const {scroll,...original}=saved;
      Object.assign(state,original);
      saved=null;
      $('dates').hidden=true;
      render();
      window.scrollTo(0,scroll);
    };
    $('resetScope').onclick=()=>{
      saved=null;
      $('siteSearch').value='';
      state.comparable=false;
      scopeChange(sites);
    };
    $('comparable').onchange=e=>{
      state.comparable=e.target.checked;
      state.detailSite=null;
      state.trendPage=state.sharePage=state.rankPage=0;
      render();
    };
    $('query').onclick=()=>setPeriod('custom');
    $('closeDates').onclick=()=>customDates(false);
    $('refresh').onclick=()=>{render();notice('已刷新');};
    $('definition').onclick=definitions;
    viewButtons();
    const allStations=key=>sheet(label(key)+' · 分站数据',`<p class="ms-note">${span(period.first,true)}${asOf()} · ${rows.length} 站</p>${stationTable(key)}`);
    $('secondAll').onclick=()=>state.lens==='contribution'?ranks():allStations(state.secondMetric);
    function turnPage(step) {
      state[state.lens==='contribution'?'rankPage':'sharePage']+=step;
      sitePanel();
    }
    $('prevSites').onclick=()=>turnPage(-1);
    $('nextSites').onclick=()=>turnPage(1);
    $('prevTrend').onclick=()=>{state.trendPage--;trend();};
    $('nextTrend').onclick=()=>{state.trendPage++;trend();};
    $('risk').onclick=snapshot;
    $('resetDetail').onclick=()=>showDetails(null);
    $('tabs').innerHTML=Object.keys(tabs).map(name=>
      `<button type="button" data-tab="${name}" aria-controls="detailGrid">${name}</button>`).join('');

    dialog.onclose=()=>{
      if ($('sitePlot')) chart.destroy($('sitePlot'));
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
        if (d.field==='metric') {
          trend();
        } else {
          state[d.field==='secondMetric'?'sharePage':'rankPage']=0;
          sitePanel();
        }
      }
      else if (d.lens) {state.lens=d.lens;sitePanel();}
      else if (d.type) {
        const second=d.panel==='secondModes';
        if (second) {
          state.secondType=d.type;
          sitePanel();
        } else {
          state.plotType=d.type;
          trend();
        }
      }
      else if (d.stations) allStations(d.key);
      else if (d.rank) {state.rank=d.rank;state.rankPage=0;sitePanel();}
      else if (d.detail) showDetails(d.detail);
      else if (d.tab) {
        state.tab=d.tab;
        detailGrid();
        $('detailGrid').scrollLeft=0;
      } else if (d.sort) {
        const sort=state.matrixSort;
        state.matrixSort={key:d.sort,dir:sort.key===d.sort?-sort.dir:-1};
        stationGrid();
        $('grid').querySelector(`[data-sort="${d.sort}"]`)?.focus({preventScroll:true});
      } else if (d.site||d.row) {
        const r=rows.find(item=>item.site.id===(d.site||d.row));
        if (r) siteSheet(r,d.cell||d.key||state.metric);
      } else if (d.cell) {
        metricSheet(d.cell);
      } else if (d.only||d.exclude) {
        dialog.close();
        subset(d.only?sites.filter(s=>s.id===d.only):state.scope.filter(s=>s.id!==d.exclude));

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
