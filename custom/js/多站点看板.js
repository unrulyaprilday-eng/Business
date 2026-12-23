(function () {
  'use strict';
  function init() {
    const $ = id => document.getElementById(id);
    const app=$('msApp'), D=window.MultiSiteData, clock=window.MerchantClock, chart=window.MultiSiteTrend;
    if (!app || !D || !clock || !chart || !$('grid') || !$('sheet')) return;
    const {sites,groups:tabs,primary,money,rates,label,fmt,iso,dayOf}=D;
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

    const clockLabel=minutes=>String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
    function trendAxis() {
      if (period.hourly&&period.partial) {
        // 今日从当地零点起累计，末点只取实际已过去的分钟，不补未来时段。
        const minutes=period.minutes;
        const marks=Array.from({length:minutes?Math.ceil(minutes/60)+1:0},(_,i)=>Math.min(i*60,minutes));
        return {labels:marks.map(clockLabel),minuteMarks:marks};
      }
      return {labels:Array.from({length:period.hourly?24:period.length},(_,i)=>
        period.hourly?clockLabel(i*60):shortDate(period.first+i))};
    }
    function drawTrend(list,host,key,axis) {
      const summary=host.id==='summaryPlot';
      const count=axis.labels.length;
      const points=group=>{
        const values=D.points(group,'current',key);
        if(!axis.minuteMarks) return values;
        const cumulative=[0];
        for(let i=1;i<count;i++) {
          const value=values[i-1], last=cumulative[i-1];
          cumulative.push(Number.isFinite(value)&&Number.isFinite(last)?last+value:null);
        }
        return cumulative;
      };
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
      if (!count) {
        chart.destroy(host);
        host.innerHTML='<div class="ms-no-share">运营地新的一天刚开始，暂无时段数据</div>';
      } else {
        chart.draw(host,{type:'line',...axis,series,legend,link:trendLink,
          tips:axis.minuteMarks?axis.labels.map((time,i)=>({title:i===0?'当地零点':i===count-1?'累计至 '+time:'截至 '+time})):undefined,
          format:v=>fmt(key,v),metric:key,percent:rates.has(key),height:plotHeight});
      }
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
      const signedRank=rows.some(r=>r.a[key]<0);
      const axis=trendAxis(), metric=axis.minuteMarks?'今日累计'+key:key;
      $('analysis').classList.toggle('ms-one-site',single);
      syncControls('trend');
      $('summaryScope').textContent=metric+' · '+(single?rows[0].site.name:rows.length+' 站合计');
      $('summaryAmount').textContent=fmt(key,aggregate.a[key]);
      $('summaryUnit').textContent=unit(key);
      drawTrend(rows,$('summaryPlot'),key,axis);
      if(single) {
        chart.destroy($('plot'));
        $('plot').replaceChildren();
        $('legend').replaceChildren();
      } else {
        const ranked=rows.slice().sort((a,b)=>Math.abs(b.a[key])-Math.abs(a.a[key]));
        const range=limit?(signedRank?'按绝对值':'')+'前 '+rankLimit+' 站':'全部 '+rows.length+' 站';
        $('siteTrendScope').textContent=`${metric} · ${range} · ${unit(key)}`;
        drawTrend(limit?ranked.slice(0,rankLimit):ranked,$('plot'),key,axis);
      }
      $('summaryInfo').textContent=axis.minuteMarks
        ? `${span(period.first)} · 运营地时间 00:00 至 ${clockLabel(period.minutes)}`
        : span(period.first)+(period.hourly?' · 按小时':' · 按日')+(period.partial?` · 截至 ${period.now.time.slice(0,5)}`:'');
    }

    function distributionPanel() {
      if(rows.length<2)return;
      const {key,all}=state.share;
      syncControls('share');
      const total=aggregate.a[key], summary=$('distributionSummary');
      const empty=!(total>0)||rows.some(r=>!Number.isFinite(r.a[key])||r.a[key]<0);
      $('distributionBody').classList.toggle('ms-no-share-mode',empty);
      if(empty) {
        $('shareRange').hidden=true;
        $('secondPlot').textContent=`所选区间暂无可计算占比的${key}数据`;
        summary.replaceChildren();
        $('shareList').replaceChildren();
        return;
      }
      const ranked=rows.slice().sort((a,b)=>b.a[key]-a.a[key]);
      const top=ranked.slice(0,rankLimit);
      const leader=top[0], percent=amount=>100*amount/total;
      const topSum=top.reduce((n,r)=>n+r.a[key],0);
      summary.innerHTML=`<span>占比最高 <b>${leader.site.name}　${sharePercent(percent(leader.a[key]))}</b></span>`+
        (rows.length>rankLimit?`<span>前 ${rankLimit} 站合计 <b>${sharePercent(percent(topSum))}</b></span>`:'');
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
          <button data-sort="${k}">${k} <span aria-hidden="true">${active?(dir===1?'↑':'↓'):'↕'}</span></button></th>`;
      });
      const line=r=>{
        const site=r.site;
        const name=site?`${siteDot(site)}${site.name} <small>${site.id}</small>`:'所选站点合计';
        let action='';
        if(site) {
          const params=new URLSearchParams({siteId:site.id,start:iso(period.first),end:iso(period.last),tab:state.tab});
          action=`<a class="ms-report-link" href="综合数据报表优化版.html?${params}" aria-label="查看详细：${site.name}的分站数据">查看详细<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m6 4 4 4-4 4"/></svg></a>`;
        }
        return `<tr class="${site?'':'ms-sum'}"><th scope="row">${name}</th>`+
          keys.map(k=>metricValue(r,k)).join('')+`<td class="ms-action">${action}</td></tr>`;
      };
      $('siteCount').textContent=`${rows.length} 站 · ${span(period.first)}${asOf()} · ${clock.currency}`;
      $('grid').innerHTML=`<table class="cl-table" aria-labelledby="siteDataTitle">
        <thead><tr><th scope="col">站点 / ID</th>${headers.join('')}<th class="ms-action" scope="col">操作</th></tr></thead>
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
      const excluded=state.scope.length-rows.length;
      $('context').textContent=span(period.first,true)+asOf()+'　对比 '+span(period.prev,true)+asOf()+
        ` · 统计 ${rows.length} 站`+(excluded?` · ${excluded} 站未开通`:'');
      $('zone').textContent=`运营地 ${clock.timeZone} · ${clock.currency}`+(period.hourly?'':' · 人数按日累计，非区间去重');
      $('zone').title='运营地当前偏移 '+now.offset;
      $('clock').textContent=`${now.time} 更新 · 每 5 分钟`;
      $('empty').hidden=!!rows.length;
      $('analysis').hidden=!rows.length;
      cards();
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
        const off=s.open!==null&&s.open>period.last;
        const reason=off?'未开通':'';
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
        <dt>站点范围</dt><dd>按顶部勾选的站点和所选统计区间汇总。站点在区间内没有完整上期数据时，仍保留在当前区间统计；无法计算变化率时显示 —。</dd>
        <dt>经营趋势与规模占比</dt><dd>两组图表分别选择指标和展示站点数。前 5 站按各自指标的区间合计排名；含负值的趋势按绝对值排名。汇总趋势和占比分母始终包含全部纳入统计的站点。</dd>
        <dt>趋势时间</dt><dd>今日从运营地零点累计到更新时间，整点和最新时刻分别显示累计值。其他单日按小时展示各时段数据，跨日按天展示。</dd>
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
