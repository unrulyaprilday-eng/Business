(function () {
  function init() {
    const $ = id => document.getElementById(id);
    if (!$('comparison') || !$('scope')) return;
    const tabs = {
      综合经营:'当前在线 新增注册 首充人数 充值金额 提现金额 充提差 投注额 客损 客损环比',
      会员数据:'新增注册 活跃会员 首充人数 首充转化率 复充人数 投注会员 累计注册',
      资金数据:'充值金额 提现金额 充提差 充值成功率 客单价 会员余额',
      游戏数据:'投注会员 注单数 投注额 有效投注 赢分 客损 实际RTP',
      投放数据:'访问人数 新增注册 注册转化率 首充人数 首充金额 投放成本 ROI'
    };
    const active = id => $(id).querySelector('[aria-pressed="true"]').textContent;
    function bindGroup(id,change) {
      const buttons=$(id).querySelectorAll('button');
      buttons.forEach(button=>{
        button.onclick=()=>{
          if(button.getAttribute('aria-pressed')==='true') return;
          buttons.forEach(item=>{
            item.setAttribute('aria-pressed',String(item===button));
            item.classList.toggle('on',item===button);
          });
          change();
        };
      });
    }
    const bases=[386,268,186,146,92,74,242,183,116,205,174,138];
    const sites = bases.map((base,i)=>({
      id:String(10409+i), name:'巴西'+String(i+1).padStart(2,'0'),base,i
    }));
    let scope=sites, draftScope=sites.map(s=>s.id), saved=null, selected=[], rows=[], tab='综合经营', sort='', direction=-1;
    let period=0, days=1, first, last;
    const day=86400000, iso=t=>new Date(t).toISOString().slice(0,10);
    const zone=-3;
    const now=()=>new Date(Date.now()+zone*3600000);
    const today=()=>Date.parse(iso(now()));
    const round=Math.round;
    const pctKeys='首充转化率 充值成功率 注册转化率 ROI 实际RTP 客损环比'.split(' ');
    const money='充值金额 提现金额 充提差 客单价 会员余额 投注额 有效投注 赢分 客损 首充金额 投放成本 充提比'.split(' ');
    function fmt(k,v) {
      if (!Number.isFinite(v)) return '—';
      const dec=pctKeys.includes(k)?1:money.includes(k)?2:0;
      return v.toLocaleString('en-US',{minimumFractionDigits:dec,maximumFractionDigits:dec})+(pctKeys.includes(k)?'%':'');
    }
    // 站点示例按同一周期生成，合计由原始数量和金额计算。
    function sample(site,t,factor) {
      const {base,i}=site, n=t/day;
      const reg=Math.max(1,round(base*(1+.18*Math.sin(n*1.7+i))*factor));
      const users=round(reg*(.32+i%3*.04)), active=reg*9+i*11;
      const paid=users+round(active*.12), deposit=paid*(1020+i*76);
      const bet=deposit*(5+i%3), loss=round(bet*((i===3?-.034:.043)+.012*Math.cos(n+i)));
      return {
        新增注册:reg,首充人数:users,活跃会员:active,投注会员:round(active*.64),
        复充人数:paid-users,充值金额:deposit,提现金额:round(deposit*(.62+i%5*.103)),
        投注额:bet,有效投注:round(bet*.977),客损:loss,注单数:active*7,
        成功:paid*2,申请:round(paid*2/(i===2 || i===8 ? .63 : .92-i*.005)),
        访问人数:reg*(7+i%4),首充金额:users*(532+i*42),投放成本:reg*(88+i*9)
      };
    }
    function aggregate(data) {
      const a={};
      for (const item of data) for (const k in item) a[k]=(a[k]||0)+item[k];
      const rate=(x,y)=>y?100*x/y:NaN;
      return Object.assign(a,{
        赢分:a.投注额-a.客损,充提差:a.充值金额-a.提现金额,充提比:a.充值金额/a.提现金额,
        注册转化率:rate(a.新增注册,a.访问人数),首充转化率:rate(a.首充人数,a.新增注册),
        充值成功率:rate(a.成功,a.申请),实际RTP:rate(a.投注额-a.客损,a.投注额),
        客单价:a.充值金额/a.成功,ROI:rate(a.首充金额-a.投放成本,a.投放成本),
        客损环比:rate(a.客损-a.前期客损,Math.abs(a.前期客损))
      });
    }
    function build(site) {
      const current=[], past=[], {base,i}=site;
      const fraction=last===today()?(now().getUTCHours()+1)/24:1;
      for(let j=0;j<days;j++){
        const t=first+j*day, f=j===days-1?fraction:1;
        current.push(sample(site,t,f));
        past.push(sample(site,t-days*day,f));
      }
      const a=aggregate(current);
      // 模拟周期内重复到访的会员，人数上限为该站累计注册。
      if(days>1) {
        for(const k of ['活跃会员','投注会员','复充人数','访问人数']) {
          a[k]=round(current[0][k]+(a[k]-current[0][k])*.45);
        }
        a.活跃会员=Math.min(base*574,a.活跃会员);
        a.投注会员=Math.min(a.活跃会员,a.投注会员);
      }
      Object.assign(a,{当前在线:round(base*1.2),累计注册:base*574,会员余额:base*3550,
        大额盈利:i%2,刷子预警:i%3,提现复核:i===4?32:i+1,会员投诉:i%4,前期客损:aggregate(past).客损});
      a.待处理风险=a.大额盈利+a.刷子预警+a.提现复核+a.会员投诉;
      return {site,current,past,a:aggregate([a])};
    }
    function cards(a) {
      document.querySelectorAll('.ms .domain-card').forEach((el,i)=>{
        const k=['投注额','活跃会员','充提差','待处理风险'][i];
        el.querySelector('.domain-primary-label').textContent=k;
        const headline=el.querySelector('strong');
        headline.textContent=fmt(k,a[k])+(i===3?' 项':'');
        headline.classList.toggle('bad',a[k]<0);
        el.querySelectorAll('dt').forEach(dt=>{
          const name=dt.textContent;
          dt.nextElementSibling.classList.toggle('bad',a[name]<0);
          dt.nextElementSibling.textContent=fmt(name,a[name])+(i===3?[' 人',' 人',' 笔',' 件'][['大额盈利','刷子预警','提现复核','会员投诉'].indexOf(name)]:'');
        });
      });
    }
    const table=(heads,body)=>'<table class="cl-table"><thead><tr><th>'+heads.join('</th><th>')+
      '</th></tr></thead><tbody>'+(body||'<tr><td colspan="'+heads.length+'">暂无符合条件的数据</td></tr>')+'</tbody></table>';
    const line=(cells,cls='')=>'<tr class="'+cls+'"><td>'+cells.join('</td><td>')+'</td></tr>';
    const link=s=>'<button class="link" data-site="'+s.id+'">'+s.name+'</button>';
    function grid() {
      const q=$('search').value.trim(), keys=tabs[tab].split(' ');
      const list=rows.filter(r=>(r.site.name+r.site.id).includes(q));
      if(sort) list.sort((x,y)=>direction*(x.a[sort]-y.a[sort]));
      const heads=['站点 / ID',...keys.map(k=>'<button data-sort="'+k+'">'+k+'<span class="'+(sort===k?'sorted':'')+'">'+(sort===k?(direction===1?' ↑':' ↓'):' ↕')+'</span></button>')];
      const cells=a=>keys.map(k=>{
        const val=a[k];
        const type=pctKeys.includes(k)?'metric-rate':money.includes(k)?'metric-money':'metric-count';
        const sign=Number.isFinite(val)&&val<0?' is-negative':'';
        const change=k==='客损环比'&&val>0?'+':'';
        return '<span class="'+type+sign+'">'+change+fmt(k,val)+'</span>';
      });
      const sum=rows.length>1?line(['所选站点合计（'+rows.length+'站）',...cells(aggregate(rows.map(r=>r.a)))],'sum'):'';
      $('grid').innerHTML=table(heads,sum+list.map(({site:s,a})=>line([
        (scope.length===1?s.name:link(s))+' <small>'+s.id+'</small>',
        ...cells(a)
      ])).join(''));
      $('siteCount').textContent='当前展示 '+list.length+' 个站点';
      $('hint').textContent='点击站点名称查看单站明细；顶部站点范围决定本页汇总和表格数据';
      $('clear').hidden=!selected.length;
      $('trendCount').textContent=selected.length+' / 5';
      const visible=rows.filter(r=>(r.site.name+r.site.id).includes(q));
      $('trendSites').innerHTML=rows.map(({site:s})=>'<label class="trend-site '+(selected.includes(s.id)?'is-selected':'')+'"><input type="checkbox" aria-label="将'+s.name+'加入趋势对比" value="'+s.id+'" '+(selected.includes(s.id)?'checked':'')+'><span>'+s.name+'</span><small>'+s.id+'</small></label>').join('');
      $('tabs').querySelectorAll('button').forEach(b=>b.classList.toggle('is-active',b.textContent===tab));
    }

    function chart() {
      const key=active('metric');
      const chosen=rows.filter(r=>selected.includes(r.site.id));
      const split=chosen.length>1;
      const trendMode=active('trendPeriod');
      const hourly=trendMode!=='近7日';
      const count=trendMode==='近7日'?7:24;
      const trendDate=trendMode==='昨日'?today()-day:today();
      const trendFirst=trendMode==='近7日'?today()-6*day:trendDate;
      const currentHour=now().getUTCHours();
      const elapsedHours=currentHour+1;
      const labels=Array.from({length:count},(_,i)=>hourly?String(i).padStart(2,'0')+':00':iso(trendFirst+i*day).slice(5));
      const trendRows=split?chosen:rows;
      $('trendScope').textContent=split?'站点对比 · '+chosen.length+' 个已选站点':'汇总 · '+scope.length+' 个站点';
      const series=(list,name)=>{
        const points=labels.map((_,i)=>{
          const values=list.map(r=>{
          const date=trendMode==='近7日'?trendFirst+i*day:trendDate;
          const isToday=trendMode==='今日'||trendMode==='近7日'&&date===today();
          const fraction=isToday?elapsedHours/24:1;
          const item=sample(r.site,date,fraction);
          if(!hourly) return item;
          if(trendMode==='今日'&&i>=elapsedHours) return null;
          const phase=r.site.i+(trendMode==='昨日'?2:0);
          const weight=h=>1+.45*Math.sin(h+phase);
          const lossWeight=h=>weight(h)*(1+.25*Math.sin(h*2+phase));
          const hourLimit=isToday?elapsedHours:24;
          const share=fn=>fn(i)/Array.from({length:hourLimit},(_,h)=>fn(h)).reduce((sum,v)=>sum+v,0);
          const v={};
          for(const k in item) v[k]=item[k]*share(weight);
          v.客损=item.客损*share(lossWeight);
          return v;
          });
          const observed=values.filter(Boolean);
          return observed.length?aggregate(observed)[key]:null;
        });
        return {name,points};
      };
      const lines=split?trendRows.map(r=>series([r],r.site.name)):
        [series(rows,'全部所选站点')];
      const colors=['#2674e5','#e29321','#0aa18a','#9062d7','#e05b7b'];
      const timeLabel=trendMode==='近7日'?iso(trendFirst)+' 至 '+iso(today())+' · 按日':
        iso(trendDate)+' · 按小时';
      $('legend').innerHTML=lines.map((l,i)=>'<span><i style="background:'+colors[i]+'"></i>'+l.name+'</span>').join('')+
        '<small class="push">'+key+' · '+timeLabel+' · UTC'+zone+'</small>';
      const nums=lines.flatMap(l=>l.points).filter(Number.isFinite);
      const low=Math.min(...nums), high=Math.max(...nums);
      const margin=(high-low)*.12||Math.abs(high)*.1||1;
      const x=i=>count===1?610:94+i*1040/(count-1), y=v=>210-(v-low+margin)*190/(high-low+2*margin);
      let svg='<svg viewBox="0 0 1170 248" role="img" aria-label="'+key+'趋势">';
      for(let i=0;i<=4;i++){
        const v=low-margin+(high-low+2*margin)*i/4;
        svg+='<path stroke="#e6edf6" d="M94 '+y(v)+'h1040"/><text x="84" y="'+(y(v)+4)+'" text-anchor="end">'+v.toLocaleString('en-US',{maximumFractionDigits:1})+(key==='实际RTP'?'%':'')+'</text>';
      }
      lines.forEach(({points},j)=>{
        let segment=[];
        const flush=()=>{
          if(!segment.length) return;
          const coords=segment.map(({v,i})=>x(i)+','+y(v)).join(' ');
          if(!split&&!j&&segment.length>1) {
            if(!svg.includes('id="msFill"')) svg+='<defs><linearGradient id="msFill" x2="0" y2="1"><stop stop-color="#2674e5" stop-opacity=".13"/><stop offset="1" stop-color="#2674e5" stop-opacity="0"/></linearGradient></defs>';
            svg+='<polygon fill="url(#msFill)" points="'+x(segment[0].i)+',210 '+coords+' '+x(segment[segment.length-1].i)+',210"/>';
          }
          svg+='<polyline fill="none" stroke-linejoin="round" stroke="'+colors[j]+'" stroke-width="2.5" '+(!split&&j?'stroke-dasharray="6 4"':'')+' points="'+coords+'"/>';
          segment=[];
        };
        points.forEach((v,i)=>{
          if(!Number.isFinite(v)) { flush(); return; }
          segment.push({v,i});
          if(count<=24||i===count-1) svg+='<circle cx="'+x(i)+'" cy="'+y(v)+'" r="3" fill="white" stroke-width="2" stroke="'+colors[j]+'"/>';
        });
        flush();
      });
      const w=Math.min(85,1040/count);
      labels.forEach((label,i)=>{
        if(i===count-1||i%Math.ceil(count/12)===0&&count-i>Math.ceil(count/18))
          svg+='<text x="'+x(i)+'" y="235" text-anchor="middle">'+label+'</text>';
        const values=lines.map(l=>l.name+'　'+(Number.isFinite(l.points[i])?fmt(key,l.points[i]):'尚未产生')).join('\n');
        svg+='<rect x="'+(x(i)-w/2)+'" width="'+w+'" height="220" fill="transparent"><title>'+label+'\n'+values+'</title></rect>';
      });
      $('plot').innerHTML=svg+'</svg>';
    }
    function rank() {
      const bySite=scope.length>1;
      const labels=bySite?['投注额','客损','新增注册']:['会员投注','游戏投注','渠道注册'];
      let label=active('rank');
      if(!labels.includes(label)) label=labels[0];
      const buttons=$('rank').querySelectorAll('button');
      buttons.forEach((button,i)=>{
        button.textContent=labels[i];
        button.setAttribute('aria-pressed',String(labels[i]===label));
        button.classList.toggle('on',labels[i]===label);
      });
      $('rankTitle').textContent=bySite?'经营排行 · 按站点':'经营排行 · 站点内部';
      const mode=labels.indexOf(label);
      let key,items=[];
      if(bySite) {
        key=['投注额','客损','新增注册'][mode];
        items=rows.map(({site,a})=>({name:site.name,value:a[key],site:site.id}));
      } else {
        const categories=[
          {
            key:'投注额',
            names:['会员 1021','会员 2056','会员 1832','会员 1048','会员 3175','会员 2260','会员 1984','会员 3106','会员 2751','会员 1438'],
            shares:[.023,.017,.011,.009,.008,.007,.006,.005,.004,.003]
          },
          {
            key:'投注额',
            names:['水果派对','幸运转盘','经典纸牌','捕鱼大作战','街机竞技','宝石消除','红黑大战','极速赛车','欢乐麻将','森林舞会'],
            shares:[.21,.16,.12,.10,.09,.08,.07,.06,.05,.04]
          },
          {
            key:'新增注册',
            names:['自然流量','渠道 A','渠道 B','渠道 C','代理渠道','社群推广','搜索投放','联盟渠道','活动落地页','其他来源'],
            shares:[.47,.28,.25,.19,.16,.13,.11,.09,.07,.05]
          }
        ];
        const group=categories[mode];
        key=group.key;
        const a=rows[0].a;
        items=group.names.map((name,i)=>({name,value:round(a[key]*group.shares[i]),site:scope[0].name}));
      }
      items.sort((a,b)=>b.value-a.value);
      const max=Math.max(1,...items.map(item=>item.value));
      $('ranking').innerHTML=table(['排名',bySite?'站点':'排行对象',bySite?'站点编号':'所属站点',key],items.slice(0,10).map((v,i)=>line([
        '<span class="place">'+(i+1)+'</span>',v.name,v.site,
        '<span class="rank-value" style="--share:'+100*v.value/max+'%">'+fmt(key,v.value)+'</span>'
      ])).join(''));
    }
    function render() {
      const single=scope.length===1;
      rows=scope.map(build);
      const a=aggregate(rows.map(r=>r.a));
      $('caption').textContent=single?scope[0].name:scope.length===sites.length?'全部站点（'+scope.length+'）':'已选 '+scope.length+' 站';
      $('context').textContent=iso(first)+(days>1?' 至 '+iso(last):'')+'　·　UTC'+zone+'　·　'+(scope.length===sites.length?'全部 '+scope.length+' 个站点':scope.map(s=>s.name).join('、'))+'　｜　在线、余额与风险待办为当前值';
      $('clock').textContent='每 5 分钟刷新 · '+now().toISOString().slice(11,19);
      $('comparison').hidden=false;
      $('back').hidden=!saved;
      $('trendPick').hidden=single;
      $('siteCount').textContent='当前展示 '+rows.length+' 个站点';
      cards(a);
      grid();
      chart();
      rank();
    }
    function refresh() {
      const date=today();
      $('start').max=$('end').max=iso(date);
      if(period<4) {
        days=[1,1,7,30][period];
        last=date-(period===1?day:0);
        first=last-(days-1)*day;
      }
      [...$('period').children].forEach((el,i)=>el.classList.toggle('on',i===period));
      $('dates').hidden=period!==4;
      render();
    }
    function changeScope(list) {
      scope=list;
      selected=[];
      $('scope').open=false;
      refresh();
    }
    function enter(site) {
      saved={scope,selected};
      changeScope([site]);
      window.scrollTo(0,0);
    }
    $('back').onclick=()=>{
      scope=saved?saved.scope:sites;
      selected=saved?saved.selected:[];
      saved=null;
      refresh();
    };
    $('scope').ontoggle=()=>{
      if(!$('scope').open) return;
      draftScope=scope.map(s=>s.id);
      $('siteSearch').value='';
      paintPicker();
    };
    const visiblePickerSites=()=>sites.filter(s=>(s.name+s.id).toLowerCase().includes($('siteSearch').value.trim().toLowerCase()));
    function paintPicker(){
      const visible=visiblePickerSites(), visibleIds=visible.map(s=>s.id);
      $('options').innerHTML=visible.map(s=>'<label><input type="checkbox" value="'+s.id+'" '+(draftScope.includes(s.id)?'checked':'')+'> <span>'+s.name+'</span><small>'+s.id+'</small></label>').join('');
      const chosen=visible.filter(s=>draftScope.includes(s.id)).length;
      $('all').checked=visible.length>0&&chosen===visible.length;
      $('all').indeterminate=chosen>0&&chosen<visible.length;
      $('all').disabled=!visible.length;
      $('apply').disabled=!draftScope.length;
    }
    $('siteSearch').oninput=paintPicker;
    $('all').onchange=()=>{
      const visibleIds=visiblePickerSites().map(s=>s.id);
      const next=new Set(draftScope);
      visibleIds.forEach(id=>$('all').checked?next.add(id):next.delete(id));
      draftScope=[...next];
      paintPicker();
    };
    $('options').onchange=()=>{
      const visibleIds=visiblePickerSites().map(s=>s.id);
      const chosen=[...$('options').querySelectorAll(':checked')].map(el=>el.value);
      draftScope=[...draftScope.filter(id=>!visibleIds.includes(id)),...chosen];
      paintPicker();
    };
    $('cancel').onclick=()=>$('scope').open=false;
    $('apply').onclick=()=>{
      const list=sites.filter(s=>draftScope.includes(s.id));
      if(!list.length) return;
      if(list.length===1&&scope.length>1) return enter(list[0]);
      if(list.length!==1) saved=null;
      changeScope(list);
    };
    document.addEventListener('click',e=>{
      if(!$('scope').contains(e.target)) $('scope').open=false;
      const b=e.target.closest('[data-site]');
      if(b) enter(sites.find(s=>s.id===b.dataset.site));
    });
    $('period').onclick=e=>{
      if(e.target.tagName!=='BUTTON') return;
      const index=[...$('period').children].indexOf(e.target);
      if(index===4) {
        $('dates').hidden=false;
        $('start').value=iso(first);
        $('end').value=iso(last);
        return;
      }
      period=index;
      refresh();
    };
    $('query').onclick=()=>{
      const from=$('start').valueAsNumber,to=$('end').valueAsNumber;
      if(!(from<=to&&to<=today()&&to-from<366*day)) return alert('请选择不超过 366 天的有效日期范围，结束日期不能晚于今天。');
      first=from; last=to; days=1+(last-first)/day; period=4;
      refresh();
    };

    $('tabs').innerHTML=Object.keys(tabs).map(k=>'<button class="cl-tab">'+k+'</button>').join('');
    $('tabs').onclick=e=>{
      if(e.target.tagName!=='BUTTON') return;
      tab=e.target.textContent;
      sort='';
      grid();
    };
    $('grid').onclick=e=>{
      const k=e.target.dataset.sort;
      if(!k) return;
      direction=sort===k?-direction:-1;
      sort=k;
      grid();
    };
    $('trendSites').onchange=e=>{
      const el=e.target;
      if(el.checked&&selected.length>=5) {
        el.checked=false;
        return alert('最多同时对比 5 个站点。');
      }
      selected=el.checked?selected.concat(el.value):selected.filter(id=>id!==el.value);
      grid();
      chart();
    };
    $('clear').onclick=()=>{selected=[];grid();chart();};
    $('search').oninput=grid;
    bindGroup('metric',chart);
    bindGroup('rank',rank);
    bindGroup('trendPeriod',chart);
    $('refresh').onclick=refresh;
    refresh();
    setInterval(refresh,300000);
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init);
  else init();
})();
