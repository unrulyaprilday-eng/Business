(function () {
  'use strict';
  function init() {
    const $ = id => document.getElementById(id);
    const app=$('msApp'), D=window.MultiSiteData, clock=window.MerchantClock, chart=window.MultiSiteTrend;
    if (!app || !D || !clock || !chart || !$('grid') || !$('sheet')) return;
    const {sites,groups:tabs,primary,money,rates,fmt,iso,dayOf}=D;
    const state={
      scope:sites, period:'today', dates:null,
      trend:{key:'充值金额',all:false},
      share:{key:'活跃会员',all:false},
      matrixSort:{key:'充值金额',dir:-1}, tab:'综合'
    };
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
    let period, rows=[], aggregate, noticeTimer, expanded=false;
    const unit=key=>money.has(key)?clock.currency:period.hourly?'人':'人次';
    const people=new Set(['新增注册','活跃会员','首充人数','访问人数','复充人数','投注会员']);
    function metricLabel(key) {
      if (period.hourly||!people.has(key)) return key;
      return key.endsWith('人数')?key.slice(0,-2)+'人次':key+'（人次）';
    }
    const signed=(key,v)=>Number.isFinite(v)?(v>0?'+':'')+fmt(key,v):'—';
    const delta=(r,k)=>r.a[k]-r.b[k];
    const growth=(r,k)=>r.b[k]>0 ? delta(r,k)*100/r.b[k]:NaN;
    const tone=v=>v>0?'ms-up':v<0?'ms-down':'';
    const change=(r,k)=>{
      if (!Number.isFinite(r.b[k])) return '—';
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
    function periodName() {
      if (!period.hourly) return '区间';
      if (period.partial) return '今日';
      return period.first===dayOf(period.now.date)-1?'昨日':'当日';
    }
    function press(id, name, value) {
      $(id).querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset[name]===value)));
    }
    function notice(text) {
      $('notice').textContent=text;
      $('notice').hidden=false;
      clearTimeout(noticeTimer);
      noticeTimer=setTimeout(()=>$('notice').hidden=true,2600);
    }


    // 图标沿用占比环的透光方向和同色切边，分别描述主面、高光和深色细节。
    const cardIcons={
      充值金额:{
        colors:palette[0],
        face:'M3.5 9Q3.5 6.8 6 6.3L18 3.5Q20 3 20 5.5V8H22Q24.5 8 24.5 10.5V20Q24.5 22.5 22 22.5H6Q3.5 22.5 3.5 20Z',
        light:'M5 8.8H21.5M24 13H18.5a2.5 2.5 0 0 0 0 5H24', ink:'M19 15.5h.3'
      },
      充提差:{
        colors:palette[2],
        face:'M4 6.5H16V3L24 9L16 14.5V11.5H4ZM24 16.5H12V13.5L4 19L12 24.5V21.5H24Z',
        light:'M5.5 7.6H16.8M12 17.6H22.5'
      },
      客损:{
        colors:palette[3],
        face:'M4 16h4.5v6.5H4ZM11.75 12h4.5v10.5h-4.5ZM19.5 8H24v14.5h-4.5Z',
        light:'M5 17h2.5M12.75 13h2.5M20.5 9H23', ink:'M4 11l6-5 4 1.5L20 3'
      },
      新增注册:{
        colors:palette[5],
        face:'M15.5 8a4.75 4.75 0 1 1-9.5 0 4.75 4.75 0 1 1 9.5 0ZM2.5 21.5a8.3 7 0 0 1 16.5 0q0 1-1 1H3.5q-1 0-1-1Z',
        light:'M7.8 7a3 3 0 0 1 3-2.2M5 19.5Q7 16 11 16', ink:'M22 9.5v7m-3.5-3.5h7'
      },
      首充人数:{
        colors:palette[4],
        face:'M6 5H22Q24.5 5 24.5 7.5V13H19Q15 13 15 17V21H6Q3.5 21 3.5 18.5V7.5Q3.5 5 6 5Z',
        light:'M4.5 10H23.5M7 16.5h4', ink:'M21 15.5v8m-4-4h8'
      },
      活跃会员:{
        colors:palette[1],
        face:'M24.5 13.5a10.5 10.5 0 1 1-21 0 10.5 10.5 0 1 1 21 0Z',
        light:'M5.5 14h4l2.7-6 3.5 11 2.5-5h4.3'
      }
    };
    function cardIcon(key,index) {
      const {face,light,ink}=cardIcons[key], id='ms-card-'+index;
      return `<svg viewBox="0 0 28 28" aria-hidden="true">
        <defs>
          <linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="4" y1="3" x2="23" y2="23">
            <stop stop-color="var(--card-light)"/><stop offset="1" stop-color="var(--card-base)"/>
          </linearGradient>
          <path id="${id}-face" d="${face}"/>
        </defs>
        <use href="#${id}-face" y="1" fill="currentColor"/>
        <use href="#${id}-face" fill="url(#${id})" stroke="currentColor" stroke-width=".85"/>
        <path d="${light}" fill="none" stroke="white" stroke-opacity=".86" stroke-width="1.5"/>
        ${ink?`<path d="${ink}" fill="none" stroke="currentColor" stroke-width="2"/>`:''}
      </svg>`;
    }
    function cards() {
      const previous=$('cards').querySelectorAll('strong');
      const name=periodName();
      const comparison=name==='今日'?'较昨日同期':name==='昨日'?'较前日':'较上期';
      const dates=span(period.first,true)+asOf()+' 对比 '+span(period.prev,true)+asOf();
      $('cards').innerHTML=primary.map((k,i)=>{
        const [base,light,edge]=cardIcons[k].colors;
        const amount=fmt(k,aggregate.a[k]), before=previous[i]?.textContent;
        const changed=before && before!=='—' && amount!=='—' && before!==amount;
        return `<article style="--card-base:${base};--card-light:${light};--card-edge:${edge}"${changed?' class="ms-value-changed"':''}>
          <span>${cardIcon(k,i)}${metricLabel(k)}</span>
          <strong class="${amount.length>13?'ms-long':''}">${amount}</strong>
          <small title="${dates}">${comparison} <b class="${tone(delta(aggregate,k))}">${change(aggregate,k)}</b></small>
        </article>`;
      }).join('');
    }

    const clockLabel=minutes=>String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
    function trendAxis() {
      if (!period.hourly) return {labels:Array.from({length:period.length},(_,i)=>shortDate(period.first+i))};
      const {partial:today,minutes}=period;
      const slots=Math.ceil(minutes/60), partialIndex=minutes%60?slots-1:-1;
      // 完整小时标在区间中点，进行中的小时只画到更新时间。六小时下限只扩展坐标轴。
      const pointMinutes=Array.from({length:slots},(_,i)=>i===partialIndex?minutes:i*60+30);
      const labels=pointMinutes.map((_,i)=>clockLabel(i*60)+'–'+clockLabel(Math.min((i+1)*60,minutes)));
      const plotMinutes=Math.max(360,slots*60);
      const ticks=Array.from({length:plotMinutes/60+1},(_,i)=>({minute:i*60,label:clockLabel(i*60)}));
      return {labels,pointMinutes,plotMinutes,ticks,today,partialIndex,
        nowMinute:today?minutes:undefined,nowLabel:today?clockLabel(minutes):undefined};
    }
    function drawTrend(list,host,key,axis) {
      const summary=host.id==='summaryPlot';
      const count=axis.labels.length;
      const points=group=>D.points(group,'current',key).slice(0,count);
      // 汇总与分站趋势共用同一时间轴，悬停时由渲染器互相定位。
      const series=summary?[
        {name:'所选站点合计',color:currentColor,values:points(list)}
      ]:list.map(r=>({
        name:r.site.name,color:siteColor(r.site),values:points([r])
      }));
      const legend=summary?null:$('legend');
      if (legend) {
        legend.hidden=!count;
        legend.classList.toggle('ms-many',series.length>6);
        legend.innerHTML=legend.hidden?'':series.map((s,i)=>{
          const mark=`<i style="--series-color:${s.color};border-color:${s.color};border-top-style:${s.dashed?'dashed':'solid'}" aria-hidden="true"></i>`;
          return `<button type="button" data-series="${i}"
            aria-label="突出显示${s.name}的${key}">${mark}${s.name}</button>`;
        }).join('');
      }
      chart.draw(host,{type:'line',...axis,series,legend,link:trendLink,
        format:v=>fmt(key,v),metric:key,percent:rates.has(key),integer:key==='首充人数',height:plotHeight});
    }

    function chartControls(name,keys,content,rangeTarget,update) {
      const metric=$(name+'Metric'), range=$(name+'Range'), selection=state[name];
      metric.innerHTML=keys.map(key=>`<button type="button" data-key="${key}" aria-controls="${content}">${key}</button>`).join('');
      range.innerHTML=`<button type="button" data-mode="top" aria-controls="${rangeTarget}">前 ${rankLimit} 站</button>
        <button type="button" data-mode="all" aria-controls="${rangeTarget}">全部站点</button>`;
      metric.onclick=e=>{
        const key=e.target.closest('button')?.dataset.key;
        if (!keys.includes(key)||key===selection.key) return;
        selection.key=key;
        update();
      };
      range.onclick=e=>{
        const mode=e.target.closest('button')?.dataset.mode;
        if (!mode||selection.all===(mode==='all')) return;
        selection.all=mode==='all';
        update();
      };
    }
    function syncControls(name) {
      const {key,all}=state[name];
      press(name+'Metric','key',key);
      press(name+'Range','mode',all?'all':'top');
      $(name+'Range').hidden=rows.length<=rankLimit;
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
        return `<g data-slice="${index}" data-part="${part.partIndex}" tabindex="0" role="button" aria-pressed="false" aria-label="${part.title}">
          <title>${part.title}</title><g clip-path="url(#${clip})">${sides}</g>${face}</g>`;
      });
      return `<defs>${defs.join('')}</defs><g transform="translate(132 123.5) scale(1 .94)">${slices.join('')}</g>`;
    }

    const sharePercent=value=>Number.isFinite(value)?fmt('实际RTP',value):'—';
    function drawPie(key,parts,total) {
      const host=$('secondPlot'), list=$('shareList');
      const slices=parts.filter(p=>p.amount>0);
      const title=p=>`${p.name} · ${fmt(key,p.amount)} ${unit(key)} · ${sharePercent(p.share)}`;
      slices.forEach(p=>p.title=title(p));
      host.innerHTML=`<div class="ms-crystal">
        <svg viewBox="0 0 264 254" role="group" aria-label="${key}站点占比">${crystalRing(slices)}</svg>
        <div class="ms-crystal-center"><small></small><strong></strong><small class="ms-crystal-note"></small></div>
      </div>`;
      list.innerHTML=`<div class="ms-share-head"><span>站点</span><span></span><span>${key} (${unit(key)})</span><span>占比</span></div>`+
        parts.map(p=>`<button type="button" class="ms-share-row" data-part="${p.partIndex}" title="${title(p)}" style="--dye:${p.colors[0]}">
          <span class="ms-share-name"><i aria-hidden="true"></i>${p.name}</span>
          <span class="ms-track"><i style="width:${p.share}%"></i></span>
          <span class="ms-share-value">${fmt(key,p.amount)}</span><b>${sharePercent(p.share)}</b>
        </button>`).join('');
      const center=host.querySelector('.ms-crystal-center');
      const items=$('distributionBody').querySelectorAll('[data-part]');
      let pinned=-1;
      function highlight(index) {
        const part=parts[index];
        const amount=fmt(key,part?part.amount:total);
        center.querySelector('small').textContent=part?part.name:key+'合计';
        const value=center.querySelector('strong');
        value.textContent=amount;
        value.style.fontSize=Math.min(8,93/amount.length)+'cqw';
        center.querySelector('.ms-crystal-note').textContent=part?'占比 '+sharePercent(part.share):unit(key);
        items.forEach(el=>{
          const i=Number(el.dataset.part);
          el.classList.toggle('ms-picked',i===index);
          el.setAttribute('aria-pressed',String(i===pinned));
        });
      }
      items.forEach(el=>{
        const part=Number(el.dataset.part);
        el.onpointerenter=el.onfocus=()=>highlight(part);
        el.onpointerleave=el.onblur=e=>{if(!e.relatedTarget?.closest?.('[data-part]'))highlight(pinned);};
        el.onclick=()=>{pinned=pinned===part?-1:part;highlight(pinned);};
        el.onkeydown=e=>{
          if(e.key==='Escape'){pinned=-1;highlight(-1);}
          if(el.dataset.slice!==undefined&&(e.key==='Enter'||e.key===' ')){e.preventDefault();el.onclick();}
        };
      });
      highlight(-1);
    }

    function trend() {
      const {key,all}=state.trend;
      const single=rows.length===1, limit=!all&&rows.length>rankLimit;
      const axis=trendAxis();
      $('analysis').classList.toggle('ms-one-site',single);
      syncControls('trend');
      $('plotTitle').textContent=single?rows[0].site.name+'趋势':'汇总趋势';
      $('partialHour').hidden=!(axis.partialIndex>0);
      $('summaryScope').textContent=periodName()+'合计';
      $('summaryAmount').textContent=fmt(key,aggregate.a[key]);
      $('summaryUnit').textContent=unit(key);
      $('siteTrendScope').hidden=!(limit&&rows.some(r=>r.a[key]<0));
      drawTrend(rows,$('summaryPlot'),key,axis);
      if(single) {
        chart.destroy($('plot'));
        $('plot').replaceChildren();
        $('legend').replaceChildren();
      } else {
        const ranked=rows.slice().sort((a,b)=>Math.abs(b.a[key])-Math.abs(a.a[key]));
        drawTrend(limit?ranked.slice(0,rankLimit):ranked,$('plot'),key,axis);
      }
    }

    function distributionPanel() {
      if(rows.length<2)return;
      const {key,all}=state.share;
      syncControls('share');
      const total=aggregate.a[key], summary=$('distributionSummary');
      const empty=!(total>0)||rows.some(r=>!Number.isFinite(r.a[key])||r.a[key]<0);
      $('distributionBody').classList.toggle('ms-no-share-mode',empty);
      summary.hidden=empty||rows.length<=rankLimit;
      if(empty) {
        $('shareRange').hidden=true;
        $('secondPlot').textContent=`所选区间暂无可计算占比的${key}数据`;
        summary.replaceChildren();
        $('shareList').replaceChildren();
        return;
      }
      const ranked=rows.slice().sort((a,b)=>b.a[key]-a.a[key]);
      const top=ranked.slice(0,rankLimit);
      const percent=amount=>100*amount/total;
      const topSum=top.reduce((n,r)=>n+r.a[key],0);
      summary.innerHTML=summary.hidden?'':`<span>前 ${rankLimit} 站占比 <b>${sharePercent(percent(topSum))}</b></span>`;
      const parts=(all?ranked:top).map(r=>({name:r.site.name,amount:r.a[key],colors:siteColors(r.site)}));
      if(!all&&rows.length>rankLimit) {
        parts.push({name:`其余 ${rows.length-rankLimit} 站`,amount:total-topSum,colors:['#a8bdd7','#e4eef9','#7896bb']});
      }
      drawPie(key,parts.map((p,partIndex)=>({...p,partIndex,share:percent(p.amount)})),total);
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
      const list=rows.slice().sort((a,b)=>{
        const x=a.a[key],y=b.a[key];
        return Number.isFinite(x)&&Number.isFinite(y)?dir*(x-y):Number(Number.isFinite(y))-Number(Number.isFinite(x));
      });
      const headers=keys.map(k=>{
        const active=k===key;
        return `<th scope="col" aria-sort="${active?(dir===1?'ascending':'descending'):'none'}">
          <button data-sort="${k}">${metricLabel(k)} <span aria-hidden="true">${active?(dir===1?'↑':'↓'):'↕'}</span></button></th>`;
      });
      const line=r=>{
        const site=r.site;
        const name=site?`${siteDot(site)}${site.name} <small>${site.id}</small>`:'合计';
        let action='';
        if(site) {
          const params=new URLSearchParams({siteId:site.id,start:iso(period.first),end:iso(period.last),tab:state.tab});
          action=`<a class="ms-report-link" href="综合数据报表优化版.html?${params}" aria-label="查看详细：${site.name}的分站数据">查看详细<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m6 4 4 4-4 4"/></svg></a>`;
        }
        return `<tr class="${site?'':'ms-sum'}"><th scope="row">${name}</th>`+
          keys.map(k=>metricValue(r,k)).join('')+`<td class="ms-action">${action}</td></tr>`;
      };
      $('siteCount').textContent=`${span(period.first)} · ${clock.currency}`;
      $('grid').innerHTML=`<table class="cl-table" aria-labelledby="siteDataTitle">
        <thead><tr><th scope="col">站点</th>${headers.join('')}<th class="ms-action" scope="col">操作</th></tr></thead>
        <tbody>${list.length>1?line(aggregate):''}${list.map(line).join('')}</tbody></table>`;
    }

    function render() {
      const now=clock.now();
      period=D.range(state.period,now,state.dates);
      $('start').max=$('end').max=now.date;
      rows=state.scope.filter(s=>s.open===null||s.open<=period.last).map(s=>D.row(s,period));
      aggregate=D.total(rows);

      paintScope();
      press('period','period',state.period);
      $('appliedDates').textContent=state.period==='custom'?span(period.first,true):'';
      $('appliedDates').hidden=state.period!=='custom'||!$('dates').hidden;
      $('clock').textContent=`${clock.currency} · 运营地 ${now.time.slice(0,5)} 更新`;
      $('clock').title=`${clock.timeZone} · ${now.date} ${now.time} · 每 5 分钟自动刷新`;
      $('empty').hidden=!!rows.length;
      $('cards').hidden=$('analysis').hidden=!rows.length;
      if (!rows.length) {
        $('emptyReason').textContent=!state.scope.length?'请在顶部勾选需要统计的站点。':'所选日期内站点尚未开通，请更换日期或站点。';
        chart.destroy($('summaryPlot'));
        chart.destroy($('plot'));
        $('secondPlot').replaceChildren();
        $('distributionSummary').replaceChildren();
        $('shareList').replaceChildren();
        $('grid').replaceChildren();
        return;
      }
      cards();
      trend();
      distributionPanel();
      stationGrid();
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
      const excluded=count!==rows.length;
      $('scopeCount').hidden=!excluded&&count===sites.length;
      $('scopeCount').textContent=excluded?`已选 ${count} 站 · 实际统计 ${rows.length} 站`:`已选 ${count} / ${sites.length} 站`;
      $('resetSites').disabled=count===sites.length&&!$('siteSearch').value;
      $('pickMatches').hidden=!filtering;
      $('pickMatches').disabled=!list.length;
      const limit=2*Math.max(3,Math.floor((($('options').clientWidth||1200)+8)/88));
      const more=!filtering&&list.length>limit;
      $('toggleSites').hidden=!more;
      $('toggleSites').textContent=expanded?'收起':`展开全部（${list.length}）`;
      $('toggleSites').setAttribute('aria-expanded',String(expanded));
      const focused=document.activeElement?.dataset?.scope;
      $('options').innerHTML=(more&&!expanded?list.slice(0,limit):list).map(s=>{
        const off=s.open!==null&&s.open>period.last;
        const reason=off?'未开通':'';
        const [,light,deep]=siteColors(s);
        return `<label title="${s.name} · ${s.id}${off?' · '+reason+'，不计入统计':''}" class="${off?'ms-omitted':''}" style="--check-light:${light};--check-deep:${deep}">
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
      $('appliedDates').hidden=open||state.period!=='custom';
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
        <dt>站点范围</dt><dd>按顶部勾选的站点和所选统计区间汇总。站点在区间内没有完整上期数据时，仍保留在当前区间统计；无法计算变化率时显示 —。</dd>
        <dt>经营趋势与规模占比</dt><dd>两组图表分别选择指标和展示站点数。前 5 站按各自指标的区间合计排名；含负值的趋势按绝对值排名。汇总趋势和占比分母始终包含全部纳入统计的站点。</dd>
        <dt>趋势时间</dt><dd>汇总数字为所选时段的合计。单日曲线按运营地时间展示每个小时内的数据，当前小时只统计到更新时间，用虚线连接。跨日曲线按天展示。</dd>
        <dt>分站数据</dt><dd>按站点汇总所选区间。点击「查看详细」可按日查看该站点、本次查询区间和当前分类的数据。</dd>
        <dt>人数与比率</dt><dd>人数按站内单日去重，跨站、跨日累计。整体比率按合计分子和分母重算，分母为零显示 —。变化用百分点（pp）表示。</dd>
        <dt>用户效率</dt><dd>首充转化率为同日新增注册中当日首充的占比；注册转化率为新增注册 / 访问人数；投注活跃率为投注会员 / 活跃会员。</dd>
        <dt>资金与投放</dt><dd>充提差为成功充值减成功提现；充值成功率按成功笔数 / 申请笔数计算。笔均与人均充值分别按成功笔数、充值人数计算。首充额 / 投放成本只反映金额比例，不表示利润回报。</dd>
        <dt>游戏输赢</dt><dd>客损为投注额减赢分，正数表示平台在游戏环节净赢，未扣其他成本。实际 RTP 为赢分 / 投注额。人均投注为投注额 / 投注会员。</dd>
        <dt>数据说明</dt><dd>当前页面使用演示样例，数值仅用于验证展示和交互，不代表真实经营情况，也不作为经营判断依据。</dd>
      </dl>`);
    }

    $('siteSearch').oninput=paintScope;
    $('all').onchange=e=>scopeChange(e.target.checked?sites:[]);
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
    $('resetSites').onclick=$('resetScope').onclick=()=>{
      $('siteSearch').value='';
      scopeChange(sites);
    };
    $('query').onclick=()=>setPeriod('custom');
    $('closeDates').onclick=()=>customDates(false);
    $('refresh').onclick=()=>{render();notice('已刷新');};
    $('definition').onclick=definitions;
    chartControls('trend',tabs.综合,'trendPair','siteTrend',trend);
    chartControls('share',['充值金额','投注额','新增注册','首充人数','活跃会员'],'distributionBody','distributionBody',distributionPanel);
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
