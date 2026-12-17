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
    const sites = [386,268,186,146,92,74,242,183,116].map((base,i)=>({
      id:String(10409+i), name:'巴西'+String(i+1).padStart(2,'0'),base,i
    }));
    let scope=sites, saved=null, selected=[], rows=[], tab='综合经营', sort='', direction=-1;
    let period=0, days=1, first, last, comparing=false;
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
      const warnings=[];
      if(a.充值成功率<80) warnings.push(['充值成功率偏低',fmt('充值成功率',a.充值成功率),'低于 80%']);
      if(a.客损<0) warnings.push(['客损为负',fmt('客损',a.客损),'实际 RTP '+fmt('实际RTP',a.实际RTP)]);
      if(a.提现复核>20) warnings.push(['提现复核积压',a.提现复核+' 笔','当前超过 20 笔']);
      return {site,current,past,a:aggregate([a]),warnings};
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
      const list=rows.filter(r=>(r.site.name+r.site.id).includes(q)&&(!$('only').checked||r.warnings.length));
      if(sort) list.sort((x,y)=>direction*(x.a[sort]-y.a[sort]));
      const heads=['勾选','站点 / ID',...keys.map(k=>'<button data-sort="'+k+'">'+k+'<span class="'+(sort===k?'sorted':'')+'">'+(sort===k?(direction===1?' ↑':' ↓'):' ↕')+'</span></button>'),'操作'];
      const cells=a=>keys.map(k=>{
        const val=a[k], change=k==='客损环比';
        return '<span class="'+(val<0?'bad':change&&val>0?'good':'')+'">'+(change&&val>0?'+':'')+fmt(k,val)+'</span>';
      });
      const sum=list.length?line(['','合计（'+list.length+'）',...cells(aggregate(list.map(r=>r.a))),''],'sum'):'';
      $('grid').innerHTML=table(heads,sum+list.map(({site:s,a,warnings})=>line([
        '<input type="checkbox" aria-label="对比'+s.name+'" value="'+s.id+'" '+(selected.includes(s.id)?'checked':'')+'>',
        link(s)+' <small>'+s.id+'</small>'+(warnings.length?' <span class="flag" title="'+warnings[0][0]+'">异常</span>':''),
        ...cells(a),'<button class="link" data-site="'+s.id+'">查看</button>'
      ],selected.includes(s.id)?'picked':'')).join(''));
      $('hint').textContent='已勾选 '+selected.length+'/5 站'+(selected.length?' · '+rows.filter(r=>selected.includes(r.site.id)).map(r=>r.site.name).join('、'):'')+'　合计按表内站点统计，客损环比对比上一等长周期';
      $('clear').hidden=!selected.length;
      $('tabs').querySelectorAll('button').forEach(b=>b.classList.toggle('is-active',b.textContent===tab));
    }

    function chart() {
      const key=active('metric');
      const chosen=rows.filter(r=>selected.includes(r.site.id));
      const split=comparing&&chosen.length>1;
      $('totalMode').classList.toggle('on',!split);
      $('siteMode').classList.toggle('on',split);
      $('siteMode').hidden=rows.length===1;
      const count=days===1?(last===today()?now().getUTCHours()+1:24):days;
      const labels=Array.from({length:count},(_,i)=>days===1?String(i).padStart(2,'0')+':00':iso(first+i*day).slice(5));
      const series=(list,field,name)=>{
        const points=labels.map((_,i)=>aggregate(list.map(r=>{
          const item=r[field][days===1?0:i];
          if(days!==1) return item;
          const phase=r.site.i+(field==='past'?2:0);
          const weight=h=>1+.45*Math.sin(h+phase);
          const lossWeight=h=>weight(h)*(1+.25*Math.sin(h*2+phase));
          const share=fn=>fn(i)/labels.reduce((sum,_,h)=>sum+fn(h),0);
          const volume=share(weight);
          const v={};
          for(const k in item) v[k]=item[k]*volume;
          v.客损=item.客损*share(lossWeight);
          return v;
        }))[key]);
        return {name,points};
      };
      const lines=split?chosen.map(r=>series([r],'current',r.site.name)):
        [series(rows,'current',iso(first)+(days>1?' 起':'')),series(rows,'past',iso(first-days*day)+(days>1?' 起':'')+' · 上期同期')];
      const colors=['#2674e5','#e29321','#0aa18a','#9062d7','#e05b7b'];
      $('legend').innerHTML=lines.map((l,i)=>'<span><i style="background:'+colors[i]+'"></i>'+l.name+'</span>').join('')+
        '<small class="push">'+key+' · '+(days===1?'按小时':'按日')+'</small>';
      const nums=lines.flatMap(l=>l.points), low=Math.min(...nums), high=Math.max(...nums);
      const margin=(high-low)*.12||Math.abs(high)*.1||1;
      const x=i=>count===1?610:94+i*1040/(count-1), y=v=>210-(v-low+margin)*190/(high-low+2*margin);
      let svg='<svg viewBox="0 0 1170 248" role="img" aria-label="'+key+'趋势">';
      for(let i=0;i<=4;i++){
        const v=low-margin+(high-low+2*margin)*i/4;
        svg+='<path stroke="#e6edf6" d="M94 '+y(v)+'h1040"/><text x="84" y="'+(y(v)+4)+'" text-anchor="end">'+v.toLocaleString('en-US',{maximumFractionDigits:1})+(key==='实际RTP'?'%':'')+'</text>';
      }
      lines.forEach(({points},j)=>{
        const coords=points.map((v,i)=>x(i)+','+y(v)).join(' ');
        if(!split&&!j) svg+='<defs><linearGradient id="msFill" x2="0" y2="1"><stop stop-color="#2674e5" stop-opacity=".13"/><stop offset="1" stop-color="#2674e5" stop-opacity="0"/></linearGradient></defs><polygon fill="url(#msFill)" points="'+x(0)+',210 '+coords+' '+x(count-1)+',210"/>';
        svg+='<polyline fill="none" stroke-linejoin="round" stroke="'+colors[j]+'" stroke-width="2.5" '+(!split&&j?'stroke-dasharray="6 4"':'')+' points="'+coords+'"/>';
        points.forEach((v,i)=>{
          if(count<=24||i===count-1) svg+='<circle cx="'+x(i)+'" cy="'+y(v)+'" r="3" fill="white" stroke-width="2" stroke="'+colors[j]+'"/>';
        });
      });
      const w=Math.min(85,1040/count);
      labels.forEach((label,i)=>{
        if(i===count-1||i%Math.ceil(count/12)===0&&count-i>Math.ceil(count/18))
          svg+='<text x="'+x(i)+'" y="235" text-anchor="middle">'+label+'</text>';
        svg+='<rect x="'+(x(i)-w/2)+'" width="'+w+'" height="220" fill="transparent"><title>'+label+'\n'+lines.map(l=>l.name+'　'+fmt(key,l.points[i])).join('\n')+'</title></rect>';
      });
      $('plot').innerHTML=svg+'</svg>';
    }
    function rank() {
      const label=active('rank'), mode=['会员投注','游戏投注','渠道注册'].indexOf(label), key=mode===2?'新增注册':'投注额';
      const items=[];
      rows.forEach(({site,a})=>{
        const names=[['会员 '+site.id+'21','会员 '+site.id+'56','会员 '+site.id+'32'],['水果派对','幸运转盘','经典纸牌'],['自然流量','渠道 A','渠道 B']][mode];
        names.forEach((name,i)=>{
          const value=round(a[key]*[[.023,.017,.011],[.39,.32,.16],[.47,.28,.25]][mode][i]);
          if(mode===1&&items[i]) items[i].value+=value;
          else items.push({name,value,site:mode===1&&rows.length>1?'所选站点':site.name});
        });
      });
      items.sort((a,b)=>b.value-a.value);
      $('ranking').innerHTML=table(['排名',label.slice(0,2),'站点',key],items.slice(0,10).map((v,i)=>line([
        '<span class="place">'+(i+1)+'</span>',v.name,v.site,
        '<span class="rank-value" style="--share:'+100*v.value/items[0].value+'%">'+fmt(key,v.value)+'</span>'
      ])).join(''));
    }
    function render() {
      const single=scope.length===1;
      rows=scope.map(build);
      const a=aggregate(rows.map(r=>r.a));
      $('caption').textContent=single?scope[0].name:scope.length===sites.length?'全部站点（'+scope.length+'）':'已选 '+scope.length+' 站';
      $('context').textContent=iso(first)+(days>1?' 至 '+iso(last):'')+'　·　UTC'+zone+'　·　'+(scope.length===sites.length?'全部 '+scope.length+' 个站点':scope.map(s=>s.name).join('、'))+'　｜　在线、余额与风险待办为当前值';
      $('clock').textContent='每 5 分钟刷新 · '+now().toISOString().slice(11,19);
      $('comparison').hidden=single;
      $('detail').hidden=!single;
      $('back').hidden=!single;
      cards(a);
      if(single) {
        $('siteTitle').textContent=scope[0].name+' · '+scope[0].id+'　经营明细';
        $('facts').innerHTML=(tabs.投放数据+' 复充人数 会员余额 有效投注 实际RTP').split(' ').map(k=>'<div><small>'+k+'</small><b>'+fmt(k,a[k])+'</b></div>').join('');
      } else grid();
      chart();
      const alerts=rows.flatMap(r=>r.warnings.map(w=>line([single?r.site.name:link(r.site),...w])));
      $('alertCount').textContent=alerts.length+' 项';
      $('alertCount').hidden=!alerts.length;
      $('alerts').innerHTML=table(['站点','异常内容','当前值','参考'],alerts.join(''));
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
      comparing=false;
      $('scope').open=false;
      refresh();
    }
    function enter(site) {
      saved={scope,selected,comparing};
      changeScope([site]);
      window.scrollTo(0,0);
    }
    $('back').onclick=()=>{
      scope=saved?saved.scope:sites;
      selected=saved?saved.selected:[];
      comparing=saved?saved.comparing:false;
      saved=null;
      refresh();
    };
    $('scope').ontoggle=()=>{
      if(!$('scope').open) return;
      $('options').innerHTML=sites.map(s=>'<label><input type="checkbox" value="'+s.id+'" '+(scope.includes(s)?'checked':'')+'> '+s.name+'　<small>'+s.id+'</small></label>').join('');
      updatePicker();
    };
    const picks=()=>[...$('options').querySelectorAll(':checked')].map(el=>el.value);
    function updatePicker(){
      const n=picks().length;
      $('all').checked=n===sites.length;
      $('all').indeterminate=n>0&&!$('all').checked;
      $('apply').disabled=!n;
    }
    $('all').onchange=()=>{
      $('options').querySelectorAll('input').forEach(el=>el.checked=$('all').checked);
      updatePicker();
    };
    $('options').onchange=updatePicker;
    $('cancel').onclick=()=>$('scope').open=false;
    $('apply').onclick=()=>{
      const list=sites.filter(s=>picks().includes(s.id));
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
    $('grid').onchange=e=>{
      const el=e.target;
      if(el.checked&&selected.length>=5) {
        el.checked=false;
        return alert('最多同时对比 5 个站点。');
      }
      selected=el.checked?selected.concat(el.value):selected.filter(id=>id!==el.value);
      comparing=selected.length>=2;
      grid();
      chart();
    };
    $('clear').onclick=()=>{selected=[];comparing=false;grid();chart();};
    $('search').oninput=grid;
    $('only').onchange=grid;
    bindGroup('metric',chart);
    bindGroup('rank',rank);
    $('totalMode').onclick=()=>{comparing=false;chart();};
    $('siteMode').onclick=()=>{
      if(selected.length<2) {
        $('comparison').scrollIntoView();
        $('hint').textContent='请先在表格中勾选 2 至 5 个站点。';
        $('grid').querySelector('input')?.focus();
        return;
      }
      comparing=true;
      chart();
    };
    $('compare').onclick=()=>{
      $('siteMode').click();
      if(comparing) $('trend').scrollIntoView({block:'center'});
    };
    $('refresh').onclick=refresh;
    refresh();
    setInterval(refresh,300000);
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init);
  else init();
})();
