(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const API = new URLSearchParams(location.search).get('api') || 'https://timedeck-api.onrender.com';
  const fmt = n => n == null ? '—' : Number(n).toLocaleString('en-US');
  const percent = n => n == null ? '—' : fmt(n)+'%';
  const latency = n => n == null ? '—' : n >= 1000 ? (n/1000).toFixed(1)+' s' : fmt(n)+' ms';
  let selected = '30d', requestNumber = 0, controller;
  function node(tag,cls,text) {const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;}
  const empty = (text='No data for this period yet.') => node('p','empty-note',text);
  const titleCase = s=>s ? s[0].toUpperCase()+s.slice(1) : 'Unknown';
  const date = s=>s ? s.slice(0,10) : 'not started';
  function table(headers, rows) {
    const t=node('table','analytics-table'),head=node('thead'),hr=node('tr');
    headers.forEach(h=>{const th=node('th','',h);th.scope='col';hr.append(th);});head.append(hr);t.append(head);
    const body=node('tbody');
    rows.forEach(values=>{ const tr=node('tr');values.forEach((v,i)=>{const cell=node(i===0?'th':'td');if(i===0)cell.scope='row';if(v instanceof Node)cell.append(v);else cell.textContent=v;tr.append(cell);});body.append(tr); });
    t.append(body);return t;
  }
  function kpi(label,value,sub) {const box=node('div','kpi');box.append(node('span','',label),node('strong','',value),node('small','',sub));return box;}
  function barList(target,rows,format,denom) {
    const el=$(target);el.replaceChildren();
    if(!rows.length){el.append(empty());return;}
    const maximum=Math.max(1,denom ?? Math.max(...rows.map(r=>r.count)));
    rows.forEach(r=>{const row=node('div','bar-row'),label=node('div','bar-label'),meter=node('div','meter'),fill=node('span');
      label.append(node('span','',format(r)),node('strong','',fmt(r.count)+(denom!=null&&denom>0?' · '+Math.round(r.count/denom*100)+'%':'') ));
      fill.style.width=Math.max(0,Math.min(100,r.count/maximum*100))+'%';meter.setAttribute('aria-hidden','true');meter.append(fill);row.append(label,meter);el.append(row);
    });
  }
  function trend(d,observed) {
    const el=$('trend');el.replaceChildren();
    const rows=d.series;
    $('trend-title').textContent=(d.series_interval==='month'?'Monthly':'Daily')+' activity';
    if(!rows.length || !rows.some(r=>r.generated>0||r.visitors>0)){el.append(empty('No activity recorded for this period.'));}
    else {
      const max=Math.max(1,...rows.flatMap(r=>[r.generated,r.visitors]));
      const plot=node('div','chart-plot');plot.setAttribute('aria-hidden','true');
      rows.forEach(r=>{const group=node('div','chart-group');group.title=r.date+': '+fmt(r.generated)+' playlists, '+(observed?fmt(r.visitors):'unmeasured')+' visitors';
        for(const [value,color] of [[r.generated,'green'],[r.visitors,'cyan']]){const b=node('div','chart-bar '+color);b.style.height=(value/max*100)+'%';group.append(b);}plot.append(group);});
      const axis=node('div','chart-axis');axis.append(node('span','',rows[0].date),node('span','',rows.length>1?rows.at(-1).date:''));
      el.append(node('div','chart-scale','Peak: '+fmt(max)),plot,axis);
    }
    $('trend-table').replaceChildren(table(['Period','Playlists','Visitors','Plays / saves'],rows.map(r=>[r.date,fmt(r.generated),observed&&r.date>=date(d.client_tracking_since).slice(0,d.series_interval==='month'?7:10)?fmt(r.visitors):'—',fmt(r.music_actions)])));
  }
  function drawHeatmap(cells) {
    const el=$('heatmap');el.replaceChildren();
    if(!cells.length){el.append(empty('Not enough activity to show combined groups yet.'));return;}
    const decades=[...new Set(cells.map(c=>c.decade))].sort(),genres=[...new Set(cells.map(c=>c.genre))].sort();
    const lookup=new Map(cells.map(c=>[c.decade+'|'+c.genre,c.count])),max=Math.max(...cells.map(c=>c.count));
    const rows=decades.map(d=>[d,...genres.map(g=>{const n=lookup.get(d+'|'+g);const cell=node('span','',n==null?'—':fmt(n));if(n!=null){cell.className='heat-value';cell.dataset.intensity=String(.12+.6*n/max);}return cell;})]);
    const t=table(['Decade',...genres],rows);t.querySelectorAll('.heat-value').forEach(c=>{c.parentElement.classList.add('heat-cell');c.parentElement.style.setProperty('--intensity',c.dataset.intensity);});el.append(t);
  }
  function render(d) {
    if(d.version!==2||!d.overview||!d.services||!Array.isArray(d.series))throw Error('Unexpected analytics response');
    const o=d.overview,prev=d.previous,observed=Boolean(d.client_tracking_since && d.end>d.client_tracking_since);
    const compare=prev&&prev.generated>0?((o.generated-prev.generated)/prev.generated*100):null;
    const delta=compare===null?fmt(o.generation_requests)+' completed requests':(compare>=0?'+':'')+Math.round(compare)+'% vs prior period';
    $('overview').replaceChildren(
      kpi('Observed visitors',observed?fmt(o.visitors):'—',observed?fmt(o.sessions)+' sessions · '+percent(o.returning_rate)+' returning':'Browser tracking not yet started'),
      kpi('Playlists generated',fmt(o.generated),delta),
      kpi('YouTube playback starts',observed?fmt(o.youtube_playbacks):'—',observed?fmt(o.youtube_opens)+' external opens':'Browser tracking not yet started'),
      kpi('Apple Music saves',fmt(o.apple_exports),fmt(o.spotify_exports)+' Spotify saves'),
      kpi('Generation success',percent(o.generation_success_rate),fmt(o.generation_requests-o.generated)+' empty or failed')
    );
    $('overview').setAttribute('aria-busy','false');
    const note=$('coverage-note');note.hidden=false;note.textContent=(d.historical_included?'Historical figures include older browser-reported results; new operations are server-measured. ':'')+'Web visitor tracking began '+(d.client_tracking_since?date(d.client_tracking_since):'with the new website (no observed visits yet)')+'. A returning visitor has at least two observed sessions.';
    trend(d,observed);
    const first=d.funnel[0]?.sessions||0;
    barList('funnel',first?d.funnel.map(r=>({name:r.stage,count:r.sessions})):[],r=>r.name,first);
    const services=$('services');services.replaceChildren();
    [['YouTube',observed?fmt(o.youtube_playbacks):'—','Playback starts · '+(observed?fmt(o.youtube_opens):'—')+' opens'],['Apple Music',fmt(o.apple_exports),'Nonempty playlists saved'],['Spotify',fmt(o.spotify_exports),'Nonempty playlists saved']].forEach(([name,value,info])=>{const row=node('div','service-row-stat');row.append(node('strong','',name),node('span','service-value',value),node('small','',info));services.append(row);});
    barList('decades',d.decades,r=>r.decade);
    barList('genres',d.genres,r=>r.genre);
    barList('channels',d.channels,r=>titleCase(r.name),o.sessions);
    barList('devices',d.devices,r=>titleCase(r.name),o.sessions);
    barList('durations',d.durations,r=>r.hours==='Unknown'||r.hours==='Other'?r.hours:r.hours==='0.5'?'30 minutes':r.hours+' hour'+(r.hours==='1'?'':'s'));
    drawHeatmap(d.heatmap);
    $('health-since').textContent='Measured since '+date(d.server_tracking_since);
    const rows=[['Playlist generation',d.services.generation],['YouTube resolution',d.services.youtube],['Apple Music export',d.services.apple],['Spotify export',d.services.spotify]].map(([label,m])=>[label,fmt(m.completed),percent(m.success_rate),fmt(m.empty),fmt(m.error),latency(m.median_ms),latency(m.p95_ms),percent(m.coverage_rate)]);
    $('health').replaceChildren(table(['Operation','Requests','Success','Empty','Errors','Median','P95','Coverage'],rows));
    $('player-health').textContent=observed?fmt(d.youtube_player_errors)+' YouTube player error events reported in this period.':'YouTube player errors will appear once browser tracking starts.';
    $('detail-panels').hidden=false;
    $('status').dataset.state='ready';$('status').textContent='UPDATED · '+date(d.start)+' → '+date(d.end)+' UTC · '+new Date(d.end).toLocaleTimeString('en-US',{timeZone:'UTC',hour:'2-digit',minute:'2-digit',hour12:false})+' UTC';
  }
  async function load() {
    if(controller)controller.abort();controller=new AbortController();
    const current=++requestNumber,activeController=controller;
    $('status').dataset.state='loading';$('status').textContent='Loading '+selected+' statistics…';
    $('overview').setAttribute('aria-busy','true');
    $('detail-panels').hidden=true;$('coverage-note').hidden=true;
    $('overview').querySelectorAll('strong').forEach(e=>e.textContent='—');
    $('overview').querySelectorAll('small').forEach(e=>e.textContent='');
    const timeout=setTimeout(()=>activeController.abort(),20000);
    try {
      const r=await fetch(API.replace(/\/$/,'')+'/v2/analytics/dashboard?range='+encodeURIComponent(selected),{signal:activeController.signal,cache:'no-store'});
      if(!r.ok)throw Error('HTTP '+r.status);
      const d=await r.json();if(current!==requestNumber)return;render(d);
    } catch(e) {
      if(current!==requestNumber)return;
      $('status').dataset.state='error';$('status').textContent='Analytics unavailable. Tap Refresh to retry.';
      $('overview').setAttribute('aria-busy','false');
    } finally {clearTimeout(timeout);}
  }
  document.querySelectorAll('[data-range]').forEach(b=>b.addEventListener('click',()=>{selected=b.dataset.range;document.querySelectorAll('[data-range]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));load();}));
  $('refresh').addEventListener('click',load);
  load();
})();
