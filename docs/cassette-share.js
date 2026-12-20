/* Original TapeDeck cassette artwork, share links and browser-only PNG export. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TapeDeckCassette = api;
})(typeof window !== 'undefined' ? window : this, function () {
  'use strict';
  const WIDTH = 1080, HEIGHT = 1350;
  const SMART_ORIGIN = 'https://timedeck-api.onrender.com';
  const GENRES = ['Alternative','Hot-100','Pop','Rock','Country','R&B/Hip-Hop','Dance/Electronic'];
  const HOURS = [0.5,1,2,3];
  const COLORS = {
    'Alternative': {ink:'#b8572b',accent:'#e99552',stripe:'#f0c079',paper:'#eee5cb'},
    'Hot-100': {ink:'#a63b39',accent:'#e36a65',stripe:'#f0b3a0',paper:'#f0e4cf'},
    'Pop': {ink:'#a34977',accent:'#e68bb3',stripe:'#edc5d8',paper:'#f2e5d9'},
    'Rock': {ink:'#a54432',accent:'#dc7550',stripe:'#e3b082',paper:'#eae2cf'},
    'Country': {ink:'#7a592a',accent:'#c9a25d',stripe:'#e6cf90',paper:'#f1e4c5'},
    'R&B/Hip-Hop': {ink:'#68518f',accent:'#a08bc8',stripe:'#c0b4e5',paper:'#ebe6df'},
    'Dance/Electronic': {ink:'#237d7f',accent:'#5fb9b2',stripe:'#b1dcd1',paper:'#e2e9dd'}
  };
  const MONO = 'monospace', SANS = 'Arial, sans-serif';

  function validDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number(value.slice(0,4)) < 1900) return false;
    const d = new Date(value + 'T00:00:00Z');
    return Number.isFinite(d.valueOf()) && d.toISOString().slice(0,10) === value;
  }
  function normalizeContext(input) {
    if (!input || !validDate(input.date) || !GENRES.includes(input.genre)) return null;
    const hours = Number(input.hours);
    const gapInput = input.repeat_gap_min;
    if (gapInput == null || String(gapInput).trim() === '') return null;
    const repeat_gap_min = Number(gapInput);
    const seed = String(input.seed == null || String(input.seed).trim()==='' ? '97' : input.seed).trim();
    if (!HOURS.includes(hours) || !Number.isSafeInteger(repeat_gap_min) || repeat_gap_min < 0 ||
        seed.length > 128 || !/^[+-]?\d(?:_?\d)*$/.test(seed)) return null;
    return {date:input.date,genre:input.genre,hours,repeat_gap_min,seed};
  }
  function shareUrl(input) {
    const c = normalizeContext(input);
    if (!c) return null;
    // The fragment avoids putting the chosen date and seed in HTTP request URLs.
    // Only these five explicit settings are shared: never tokens, IDs, API overrides or test flags.
    const url = new URL('https://tapedecktimemachine.com/app.html');
    url.search = new URLSearchParams({utm_source:'tapedeck_share',utm_medium:'referral',utm_campaign:'cassette'}).toString();
    url.hash = new URLSearchParams({cassette:'1',date:c.date,genre:c.genre,hours:String(c.hours),gap:String(c.repeat_gap_min),seed:c.seed}).toString();
    return url.href;
  }
  function readPreset(hash) {
    const p = new URLSearchParams(String(hash || '').replace(/^#/, ''));
    if (p.get('cassette') !== '1') return null;
    if (['date','genre','hours','gap','seed'].some(k => p.getAll(k).length !== 1)) return null;
    return normalizeContext({date:p.get('date'),genre:p.get('genre'),hours:p.get('hours'),repeat_gap_min:p.get('gap'),seed:p.get('seed')});
  }
  function prettyDate(date) {
    return new Intl.DateTimeFormat('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(date+'T00:00:00Z'));
  }
  function defaultTitle(date) {
    return new Intl.DateTimeFormat('en-US',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(date+'T00:00:00Z'));
  }
  function cleanLabel(label, fallback) {
    return Array.from(String(label || '').replace(/[\r\n\t]/g,' ').replace(/\s+/g,' ').trim()).slice(0,48).join('') || fallback;
  }
  function smartPayload(context,tracks,label) {
    const c=normalizeContext(context);
    if(!c || !Array.isArray(tracks) || !tracks.length) return null;
    const count=Math.min(500,tracks.length);
    const field=(value,fallback)=>Array.from(String(value || '').replace(/\s+/g,' ').trim()).slice(0,80).join('') || fallback;
    return {...c,label:cleanLabel(label,defaultTitle(c.date)),count,
      tracks:tracks.slice(0,3).map(t=>({artist:field(t?.artist,'Unknown artist'),title:field(t?.title,'Untitled track')}))};
  }
  function validSmartResult(result) {
    if(!result || typeof result.url!=='string' || !/^https:\/\/timedeck-api\.onrender\.com\/s\/[0-9a-f]{24}$/.test(result.url))return null;
    if(result.qr_url!==result.url+'/qr.png' || result.preview_url!==result.url+'/preview.png')return null;
    return {url:result.url,qr_url:result.qr_url,preview_url:result.preview_url};
  }
  function socialCaption(context,label,url) {
    const c=normalizeContext(context);
    if(!c || typeof url!=='string')return '';
    return '📼 '+cleanLabel(label,defaultTitle(c.date))+' — '+prettyDate(c.date)+' · '+c.genre+' · '+(c.hours*60)+' min.\nRewind the radio with me or create your own cassette: '+url+'\n#TapeDeckTimeMachine #MusicNostalgia';
  }
  function rect(ctx,x,y,w,h,r,fill,stroke,sw=1) {
    ctx.beginPath();
    ctx.moveTo(x+r,y); ctx.lineTo(x+w-r,y); ctx.quadraticCurveTo(x+w,y,x+w,y+r);
    ctx.lineTo(x+w,y+h-r); ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
    ctx.lineTo(x+r,y+h); ctx.quadraticCurveTo(x,y+h,x,y+h-r);
    ctx.lineTo(x,y+r); ctx.quadraticCurveTo(x,y,x+r,y); ctx.closePath();
    if (fill) {ctx.fillStyle=fill;ctx.fill();}
    if (stroke) {ctx.strokeStyle=stroke;ctx.lineWidth=sw;ctx.stroke();}
  }
  function circle(ctx,x,y,r,fill,stroke,sw=1) {
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);
    if(fill){ctx.fillStyle=fill;ctx.fill();}
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=sw;ctx.stroke();}
  }
  function line(ctx,x1,y1,x2,y2,color,width=1) {
    ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
  }
  function fitText(ctx,text,x,y,maxWidth,size,color,{family=SANS,weight='normal',align='left',min=18}={}) {
    let value=String(text ?? '').replace(/[\r\n\t]/g,' ');
    ctx.textAlign=align;ctx.textBaseline='alphabetic';ctx.fillStyle=color;
    function font(n){ctx.font=weight+' '+n+'px '+family;}
    font(size);
    while(size>min && ctx.measureText(value).width>maxWidth){size-=1;font(size);}
    if(ctx.measureText(value).width>maxWidth) {
      const chars=Array.from(value);
      while(chars.length && ctx.measureText(chars.join('')+'…').width>maxWidth)chars.pop();
      value=chars.join('')+'…';
    }
    ctx.fillText(value,x,y);
  }
  function screw(ctx,x,y) {
    circle(ctx,x,y,12,'#9a9584','#332f29',2);
    circle(ctx,x,y,8,'#c2bdac','#514c40',1);
    line(ctx,x-5,y+4,x+5,y-4,'#4b4538',3);
  }
  function reel(ctx,x,y,r) {
    circle(ctx,x,y,r+8,'#262925','#0c0f0e',5);
    circle(ctx,x,y,r,'#393b35','#686553',2);
    for(let j=0;j<14;j++) circle(ctx,x,y,r-4-j*2,null,j%3===0?'#6c6554':'#4b473d',1);
    circle(ctx,x,y,r*0.63,'#e1daca','#252620',4);
    circle(ctx,x,y,r*0.48,'#393b34','#686758',3);
    for(let i=0;i<6;i++) {
      const a=i*Math.PI/3;
      circle(ctx,x+Math.cos(a)*r*.39,y+Math.sin(a)*r*.39,r*.095,'#e6ddc9','#bbb29a',1.5);
    }
    circle(ctx,x,y,r*.18,'#121614','#988d75',2);
  }
  function drawCard(canvas,input,tracks,label,qrImage=null) {
    const c=normalizeContext(input);
    if(!c || !Array.isArray(tracks) || tracks.length===0) throw new Error('Generate a playlist before making a cassette.');
    const palette=COLORS[c.genre], title=cleanLabel(label,defaultTitle(c.date));
    canvas.width=WIDTH;canvas.height=HEIGHT;
    const ctx=canvas.getContext('2d');
    if(!ctx) throw new Error('Cassette image rendering is not supported.');
    ctx.fillStyle='#10171a';ctx.fillRect(0,0,WIDTH,HEIGHT);
    const bg=ctx.createRadialGradient(590,390,100,540,520,840);
    bg.addColorStop(0,'#303632');bg.addColorStop(1,'#0d1417');
    ctx.fillStyle=bg;ctx.fillRect(0,0,WIDTH,HEIGHT);
    // Subtle screen-print texture, deterministic and free of external assets.
    ctx.fillStyle='rgba(255,255,255,.025)';
    for(let y=3;y<HEIGHT;y+=6)ctx.fillRect(0,y,WIDTH,1);
    rect(ctx,30,30,1020,1290,30,null,'#44504c',2);

    // Masthead and personalized label.
    rect(ctx,68,66,62,62,9,'#101b17','#80bd89',2);
    fitText(ctx,'TD',99,107,48,29,'#98efa6',{family:MONO,weight:'bold',align:'center'});
    fitText(ctx,'TAPEDECK TIME MACHINE',149,93,775,30,'#f3e9d1',{family:MONO,weight:'bold'});
    fitText(ctx,'HISTORICAL RADIO ROTATIONS',149,121,775,18,'#aebcb2',{family:MONO});
    line(ctx,68,149,1012,149,'#49534c',2);
    fitText(ctx,title,68,231,944,70,'#f6ede0',{weight:'bold',min:34});
    fitText(ctx,prettyDate(c.date).toUpperCase()+'  /  '+c.genre.toUpperCase(),70,279,940,27,palette.stripe,{family:MONO,weight:'bold',min:20});

    // Original late-analog-inspired cassette shell.
    ctx.save();ctx.shadowColor='rgba(0,0,0,.65)';ctx.shadowBlur=35;ctx.shadowOffsetY=18;
    rect(ctx,68,323,944,516,39,'#c0b8a5','#827d70',3);ctx.restore();
    const shell=ctx.createLinearGradient(0,330,0,840);
    shell.addColorStop(0,'#e7e0d0');shell.addColorStop(.15,'#cbc4b3');shell.addColorStop(.75,'#a9a28e');shell.addColorStop(1,'#706e60');
    rect(ctx,77,332,926,497,32,shell,'#ded8c6',2);
    rect(ctx,99,355,882,393,23,'#6d6b5e','#817e6c',3);
    rect(ctx,110,366,860,371,17,palette.paper,'#aaa18a',2);
    rect(ctx,110,366,860,64,15,palette.ink);
    ctx.fillStyle=palette.ink;ctx.fillRect(110,395,860,35);
    fitText(ctx,'SIDE A',136,408,230,28,'#fff5dc',{family:MONO,weight:'bold'});
    fitText(ctx,c.genre.toUpperCase(),540,408,480,26,'#fff5dc',{family:MONO,weight:'bold',align:'center'});
    fitText(ctx,String(c.hours*60)+' MIN',942,408,200,28,'#fff5dc',{family:MONO,weight:'bold',align:'right'});
    ctx.fillStyle=palette.accent;ctx.fillRect(110,430,860,13);
    ctx.fillStyle=palette.stripe;ctx.fillRect(110,443,860,9);
    fitText(ctx,title,540,496,775,37,'#302e25',{family:MONO,weight:'bold',align:'center',min:20});
    line(ctx,145,512,935,512,'#a69b82',2);
    rect(ctx,157,527,766,162,66,'#242a26','#55534a',4);
    rect(ctx,355,544,370,128,22,'#17211e','#625c4c',3);
    rect(ctx,421,564,238,88,11,'#403c30','#9b8c6f',2);
    ctx.fillStyle='#766041';ctx.fillRect(433,603,214,13);
    for(let x=447;x<=634;x+=13)line(ctx,x,581,x,590,'#b5a38b',2);
    reel(ctx,293,608,65);reel(ctx,787,608,65);
    fitText(ctx,'CHART-DRIVEN RADIO',149,722,450,20,'#534c3f',{family:MONO,weight:'bold'});
    fitText(ctx,tracks.length+' TRACK'+(tracks.length===1?'':'S'),932,722,260,22,'#534c3f',{family:MONO,weight:'bold',align:'right'});
    ctx.beginPath();ctx.moveTo(275,828);ctx.lineTo(308,758);ctx.lineTo(772,758);ctx.lineTo(805,828);ctx.closePath();ctx.fillStyle='#918a77';ctx.fill();ctx.lineWidth=2;ctx.strokeStyle='#676052';ctx.stroke();
    rect(ctx,390,795,300,23,8,'#272824','#b8ae97',2);
    [332,748].forEach(x=>circle(ctx,x,802,15,'#302f26','#c5bcab',3));
    [92,988].forEach(x=>{screw(ctx,x,347);screw(ctx,x,812);});
    screw(ctx,540,769);

    // Track highlights are the completed playlist, never an unsaved form edit.
    fitText(ctx,'ON THE TAPE',69,920,800,28,palette.stripe,{family:MONO,weight:'bold'});
    fitText(ctx,'FIRST '+Math.min(3,tracks.length)+' TRACK'+(tracks.length===1?'':'S'),1011,920,290,19,'#aab5ac',{family:MONO,align:'right'});
    line(ctx,68,939,1012,939,'#5a6258',2);
    tracks.slice(0,3).forEach((track,i)=>{
      const y=986+i*82;
      fitText(ctx,String(i+1).padStart(2,'0'),70,y,60,25,palette.accent,{family:MONO,weight:'bold'});
      fitText(ctx,track?.title || 'Untitled track',133,y,qrImage?655:868,30,'#f4eee0',{weight:'bold',min:22});
      fitText(ctx,track?.artist || 'Unknown artist',134,y+29,qrImage?655:868,21,'#aebbb2',{min:16});
      line(ctx,70,y+46,1010,y+46,'#38443e',1);
    });
    line(ctx,68,1230,1012,1230,'#67746a',2);
    fitText(ctx,'Rewind the radio you grew up with.',68,1272,qrImage?720:944,27,'#e7e0d1',{weight:'bold'});
    fitText(ctx,'tapedecktimemachine.com',68,1303,qrImage?720:944,25,'#9decab',{family:MONO,weight:'bold'});
    if(qrImage){
      ctx.save();
      // QR is an existing square PNG; preserve hard, high-contrast module edges.
      ctx.imageSmoothingEnabled=false;
      ctx.drawImage(qrImage,807,1096,205,205);
      ctx.restore();
      fitText(ctx,'SCAN TO PLAY',909,1317,205,15,'#c4d6c5',{family:MONO,align:'center',weight:'bold',min:13});
    }
    return {title,context:c,filename:'tapedeck-'+c.date+'-'+c.genre.toLowerCase().replace(/[^a-z0-9]+/g,'-')+'.png'};
  }

  function mount(doc) {
    const panel=doc.querySelector('#cassetteSharePanel');
    if(!panel) return {clear(){},update(){}};
    const $=id=>doc.getElementById(id);
    const canvas=$('cassetteCanvas'), label=$('cassetteLabel'), link=$('cassetteLink');
    const share=$('cassetteShare'), download=$('cassetteDownload'), copy=$('cassetteCopy'), status=$('cassetteStatus');
    const smartButton=$('cassetteSmart'), smartShare=$('cassetteSmartShare'), smartStatus=$('cassetteSmartStatus');
    const caption=$('cassetteCaption'), qr=$('cassetteQR'), qrControl=$('cassetteQrControl');
    let c=null, tracks=[], image=null, data=null, revision=0, shareOperation=0, sharing=false;
    let smart=null, smartRevision=0, smartPending=false, smartAbort=null, qrImage=null, qrRevision=0, qrTimer=null, qrLoading=false;
    function smartMessage(s){smartStatus.textContent=s;}
    function resetSmart(){
      smartRevision++;qrRevision++;clearTimeout(qrTimer);qrLoading=false;
      if(smartAbort)smartAbort.abort();
      smartAbort=null;smart=null;smartPending=false;qrImage=null;qr.checked=false;
      link.value=c?shareUrl(c):'';
      const field=$('cassetteCaptionText');field.hidden=true;field.value='';
      smartMessage('');
    }
    function message(s) {status.textContent=s;}
    function availability(){
      download.disabled=!image || qrLoading;
      share.disabled=sharing || !image || qrLoading || typeof navigator.share!=='function';
      share.hidden=typeof navigator.share!=='function';
      copy.disabled=!link.value;
      caption.disabled=!link.value;
      smartButton.disabled=smartPending || !c || !tracks.length || !!smart;
      smartButton.textContent=smart?'Smart link ready':smartPending?'Creating smart link…':'Create smart link';
      smartShare.hidden=!smart || typeof navigator.share!=='function';
      smartShare.disabled=sharing || !smart;
      qrControl.hidden=!smart;
      qr.disabled=!smart;

    }
    function clear(){
      revision++;shareOperation++;c=null;tracks=[];image=null;data=null;sharing=false;panel.hidden=true;panel.open=false;
      resetSmart();link.value='';label.value='';message('');availability();
    }
    function redraw(){
      if(!c || !tracks.length) return;
      const id=++revision;image=null;availability();message('Preparing image…');
      try {
        data=drawCard(canvas,c,tracks,label.value,qrImage);
        canvas.setAttribute('aria-label',data.title+' cassette, '+prettyDate(c.date)+', '+c.genre+', '+tracks.length+' tracks');
        canvas.toBlob(blob=>{
          if(id!==revision) return;
          image=blob;availability();
          message(blob?'':'Could not prepare the image. You can still copy the playlist link.');
        },'image/png');
      } catch(e){
        if(id===revision){message('Could not prepare the image. You can still copy the playlist link.');availability();}
      }
    }
    function update(context,rows){
      clear();c=normalizeContext(context);
      if(!c || !Array.isArray(rows) || !rows.length) return;
      tracks=rows.slice(0,500).map(t=>({artist:t?.artist,title:t?.title}));
      label.value=defaultTitle(c.date);
      link.value=shareUrl(c);panel.hidden=false;availability();
      // The original playlist remains the source of truth. Moving form controls cannot alter this image.
      if(panel.open) redraw();
      else message('');
    }
    panel.addEventListener('toggle',()=>{if(panel.open && c && !image && !qrLoading)redraw();});
    label.addEventListener('input',()=>{
      resetSmart();availability();redraw();
    });
    smartButton.addEventListener('click',async()=>{
      if(!c || !tracks.length || smartPending || smart)return;
      const payload=smartPayload(c,tracks,label.value);
      if(!payload)return;
      const id=++smartRevision, controller=new AbortController();
      smartAbort=controller;smartPending=true;availability();smartMessage('Creating your public cassette link…');
      const timeout=setTimeout(()=>controller.abort(),20000);
      try {
        const response=await fetch(SMART_ORIGIN+'/v1/cassette/share',{method:'POST',
          headers:{'Content-Type':'application/json'},credentials:'omit',cache:'no-store',
          body:JSON.stringify(payload),signal:controller.signal});
        if(!response.ok)throw Error('Smart link unavailable');
        const result=validSmartResult(await response.json());
        if(!result)throw Error('Invalid smart link');
        if(id!==smartRevision)return;
        smart=result;link.value=result.url;
        const manualCaption=$('cassetteCaptionText');manualCaption.hidden=true;manualCaption.value='';
        smartMessage('Smart link ready. Copy it, share it, or copy the social caption.');
      }catch(e){
        if(id===smartRevision)smartMessage('Could not create a smart link. Your regular link, caption and PNG still work. Try again.');
      }finally{
        clearTimeout(timeout);
        if(id===smartRevision){smartPending=false;smartAbort=null;availability();}
      }
    });
    qr.addEventListener('change',()=>{
      const id=++qrRevision;clearTimeout(qrTimer);qrImage=null;qrLoading=false;
      if(!qr.checked || !smart){redraw();return;}
      // The server supplies a QR image only after explicit public-link creation.
      const img=new Image();img.crossOrigin='anonymous';
      image=null;qrLoading=true;availability();smartMessage('Preparing the QR code…');
      img.onload=()=>{
        if(id!==qrRevision || !qr.checked)return;
        clearTimeout(qrTimer);qrLoading=false;qrImage=img;redraw();smartMessage('QR code added to your cassette.');
      };
      img.onerror=()=>{
        if(id!==qrRevision)return;
        clearTimeout(qrTimer);qrLoading=false;qrRevision++;qr.checked=false;redraw();smartMessage('QR code unavailable. You can still share the smart link.');
      };
      qrTimer=setTimeout(()=>img.onerror(),15000);
      img.src=smart.qr_url;
    });
    caption.addEventListener('click',async()=>{
      if(!c || !link.value)return;
      const text=socialCaption(c,label.value,link.value);
      try{if(!navigator.clipboard?.writeText)throw Error('Clipboard unavailable');await navigator.clipboard.writeText(text);message('Social caption copied. Paste it into your post.');}
      catch{
        // Selectable text rather than silently losing the ready-made caption.
        const field=$('cassetteCaptionText');field.hidden=false;field.value=text;field.focus();field.select();
        message('Select and copy your social caption manually.');
      }
    });
    smartShare.addEventListener('click',async()=>{
      if(!smart || sharing || typeof navigator.share!=='function')return;
      const op=++shareOperation, id=smartRevision;sharing=true;availability();
      try {
        await navigator.share({title:cleanLabel(label.value,defaultTitle(c.date))+' — TapeDeck Time Machine',
          text:'📼 '+prettyDate(c.date)+' · '+c.genre+' · Recreate my cassette!',url:smart.url});
        if(id===smartRevision)smartMessage('Smart link handed to your device.');
      }catch(e){if(id===smartRevision && e?.name!=='AbortError')smartMessage('Native sharing unavailable. Copy the smart link or caption instead.');}
      finally{if(op===shareOperation){sharing=false;availability();}}
    });
    link.addEventListener('focus',()=>link.select());
    download.addEventListener('click',()=>{
      if(!image || !data || qrLoading) return;
      try {
        const url=URL.createObjectURL(image), a=doc.createElement('a');
        a.href=url;a.download=data.filename;doc.body.appendChild(a);a.click();a.remove();
        setTimeout(()=>URL.revokeObjectURL(url),30000);
        message('PNG prepared for download. Copy the link too if you plan to post it.');
      }catch{message('Download unavailable. Try sharing the image or copying the link.');}
    });
    copy.addEventListener('click',async()=>{
      const url=link.value;if(!url)return;
      try {if(!navigator.clipboard?.writeText)throw Error('Clipboard unavailable');await navigator.clipboard.writeText(url);message('Cassette link copied.');}
      catch{link.focus();link.select();message('Select and copy this link manually.');}
    });
    share.addEventListener('click',async()=>{
      if(!image || !data || qrLoading || sharing || typeof navigator.share!=='function') return;
      const id=revision, op=++shareOperation;sharing=true;availability();
      try {
        const text='Listen to my TapeDeck Time Machine rotation: '+prettyDate(c.date)+' · '+c.genre+'.';
        const basic={title:'TapeDeck Time Machine',text,url:link.value};
        const file=typeof File==='function'?new File([image],data.filename,{type:'image/png'}):null;
        let shareData=basic;
        if(file && typeof navigator.canShare==='function' && navigator.canShare({files:[file]})){
          const together={...basic,files:[file]};
          // Some targets accept an image but no separate URL; leave a download + copy alternative.
          if(navigator.canShare(together))shareData=together;
          else if(navigator.canShare({files:[file],text:text+' '+link.value}))shareData={files:[file],text:text+' '+link.value};
        }
        await navigator.share(shareData);
        if(id===revision)message(shareData.files?'Cassette share handed to your device.':'Playlist link shared. Use Download PNG to share the artwork too.');
      } catch(e) {
        if(id===revision && e?.name!=='AbortError')message('Native sharing unavailable. Download the PNG and copy your link instead.');
      } finally {if(op===shareOperation){sharing=false;availability();}}
    });
    clear();
    return {clear,update};
  }
  return {WIDTH,HEIGHT,normalizeContext,shareUrl,readPreset,prettyDate,defaultTitle,smartPayload,validSmartResult,socialCaption,drawCard,mount};
});

