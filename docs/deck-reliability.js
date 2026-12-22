/* Historical controls and YouTube queue helpers. No external dependencies. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object' && module.exports)module.exports=api;
  else root.TapeDeckReliability=api;
})(typeof window!=='undefined'?window:this,function(){
  'use strict';
  const ID=/^[A-Za-z0-9_-]{11}$/;
  function validDate(s){
    if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
    const d=new Date(s+'T00:00:00Z');
    return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,10)===s;
  }
  function formatDate(s){
    return new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(s+'T00:00:00Z'));
  }
  function catalogValid(c,genres){
    return !!c&&validDate(c.min_date)&&validDate(c.max_date)&&c.min_date<=c.max_date&&Array.isArray(c.genres)&&
      c.genres.length===genres.length&&new Set(c.genres.map(g=>g.genre)).size===genres.length&&genres.every(name=>c.genres.some(g=>
        g.genre===name&&typeof g.chart==='string'&&validDate(g.start)&&g.start>=c.min_date&&g.start<=c.max_date&&
        Array.isArray(g.gaps)&&g.gaps.every(r=>validDate(r.start)&&validDate(r.end)&&r.start<=r.end)));
  }
  function nextSaturday(s){
    const d=new Date(s+'T00:00:00Z');
    d.setUTCDate(d.getUTCDate()+(6-d.getUTCDay())%7);
    return d.toISOString().slice(0,10);
  }
  function dateReason(c,date,today=new Date().toISOString().slice(0,10)){
    if(!validDate(date))return 'Choose a valid date.';
    if(date>(c?.max_date||today))return 'Choose today or an earlier date.';
    if(c&&date<c.min_date)return 'Available charts begin '+formatDate(c.min_date)+'.';
    return '';
  }
  function genreReason(c,date,name){
    if(!c||!validDate(date))return '';
    const g=c.genres.find(x=>x.genre===name);
    if(!g)return 'Choose a supported genre.';
    if(date<g.start)return g.chart+' begins '+formatDate(g.start)+'.';
    const issue=nextSaturday(date);
    if(g.gaps.some(r=>(date>=r.start&&date<=r.end)||(issue>=r.start&&issue<=r.end)))return g.chart+' was not published that week.';
    return '';
  }
  function optionSuffix(c,date,name){
    if(!c||!validDate(date))return '';
    const g=c.genres.find(x=>x.genre===name);
    if(!g)return ' (unavailable)';
    if(date<g.start)return ' (from '+g.start.slice(0,4)+')';
    if(genreReason(c,date,name))return ' (no chart that week)';
    return '';
  }
  function buildQueue(result,tracks){
    if(!result||!Array.isArray(tracks))return [];
    if(Array.isArray(result.matches)){
      const seen=new Set();
      return result.matches.filter(m=>m&&Number.isInteger(m.index)&&m.index>=0&&m.index<Math.min(tracks.length,50)&&typeof m.id==='string'&&ID.test(m.id))
        .sort((a,b)=>a.index-b.index).filter(m=>!seen.has(m.index)&&seen.add(m.index)).map(m=>({
          index:m.index,id:m.id,alternates:[...new Set(Array.isArray(m.alternates)?m.alternates.filter(v=>typeof v==='string'&&ID.test(v)&&v!==m.id):[])].slice(0,2)
        }));
    }
    // Backward-compatible with the original backend shape during rollout.
    return (Array.isArray(result.ids)?result.ids:[]).filter(v=>typeof v==='string'&&ID.test(v)).slice(0,50).map(id=>({index:null,id,alternates:[]}));
  }
  function recoverQueue(queue,current,blocked){
    if(!queue.length||!Number.isInteger(current)||current<0||current>=queue.length)return null;
    const failed=queue[current].id;
    if(blocked.has(failed))return null;
    const avoid=new Set([...blocked,failed]);
    const next=[];
    let resume=-1,replaced=false;
    for(let i=0;i<queue.length;i++){
      const item=queue[i];let chosen=item.id,alternates=item.alternates.filter(v=>!avoid.has(v));
      if(avoid.has(chosen)){
        chosen=alternates.shift();
        if(!chosen)continue;
        if(i===current)replaced=true;
      }
      if(i>=current&&resume===-1)resume=next.length;
      next.push({...item,id:chosen,alternates});
    }
    return {queue:next,index:resume<0?0:resume,blocked:avoid,replaced,failed};
  }
  return {validDate,catalogValid,formatDate,dateReason,genreReason,optionSuffix,buildQueue,recoverQueue};
});
