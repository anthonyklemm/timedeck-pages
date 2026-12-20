const test=require('node:test');
const assert=require('node:assert/strict');
const {normalizeContext,shareUrl,readPreset,smartPayload,validSmartResult,socialCaption,drawCard,mount}=require('../docs/cassette-share.js');
const base={date:'2002-07-01',genre:'Alternative',hours:1,repeat_gap_min:90,seed:'97'};
const tracks=[{title:'Drift & Die',artist:'Puddle of Mudd'},{title:'Get Free',artist:'The Vines'},{title:'Sweetness',artist:'Jimmy Eat World'}];

test('shared preset round-trips all supported genres and durations',()=>{
  for(const genre of ['Alternative','Hot-100','Pop','Rock','Country','R&B/Hip-Hop','Dance/Electronic']){
    for(const hours of [0.5,1,2,3]){
      const c={...base,genre,hours,repeat_gap_min:0,seed:'-12_345'};
      const url=new URL(shareUrl(c));
      assert.equal(url.origin,'https://tapedecktimemachine.com');
      assert.equal(url.pathname,'/app.html');
      assert.deepEqual(readPreset(url.hash),c);
    }
  }
});
test('default seed matches the current simulator default',()=>{
  for(const seed of [undefined,null,'','   '])assert.equal(normalizeContext({...base,seed}).seed,'97');
});
test('canonical URL includes campaign fields, never private state or title',()=>{
  const url=new URL(shareUrl({...base,api:'SECRET',access_token:'SECRET',test:true,customLabel:'SECRET',analytics:{id:'SECRET'}}));
  assert.equal(url.searchParams.get('utm_campaign'),'cassette');
  assert.equal(url.searchParams.get('utm_source'),'tapedeck_share');
  assert.equal(url.searchParams.get('utm_medium'),'referral');
  assert.equal(url.searchParams.size,3);
  assert.deepEqual(readPreset(url.hash),base);
  assert.ok(!url.href.includes('SECRET'));
  assert.ok(!url.search.includes(base.date));
});
test('dates, numeric bounds and genres are validated',()=>{
  for(const patch of [
    {date:'2001-02-29'},{date:'2002-13-01'},{date:'2002-06-31'},{date:'not-date'},
    {date:'0000-01-01'},{genre:'Unknown'},{hours:4},{hours:NaN},
    {repeat_gap_min:-1},{repeat_gap_min:0.5},{repeat_gap_min:''},{repeat_gap_min:null},
    {repeat_gap_min:Infinity},{seed:'not-a-seed'},{seed:'1.5'},{seed:'123__4'},{seed:'1'.repeat(129)}
  ]) assert.equal(shareUrl({...base,...patch}),null,JSON.stringify(patch));
  assert.ok(normalizeContext({...base,date:'2000-02-29'}));
});
test('rejects incomplete and ambiguous shared presets; ignores unsolicited fields',()=>{
  const hash=new URL(shareUrl(base)).hash;
  assert.equal(readPreset(hash+'&date=2010-01-01'),null);
  assert.equal(readPreset(hash.replace('&gap=90','')),null);
  assert.equal(readPreset('#access_token=secret'),null);
  assert.equal(readPreset(hash.replace('seed=97','seed=not-a-seed')),null);
  assert.deepEqual(readPreset(hash+'&api=example&label=other'),base);
});
function fakeCanvas(){
  const drawn=[],images=[];
  const gradient={addColorStop(){}};
  const ctx=new Proxy({drawImage(...args){images.push(args);},fillText(text){drawn.push(text);},measureText(text){return{width:String(text).length*18};},createRadialGradient(){return gradient;},createLinearGradient(){return gradient;}},{get(o,k){return k in o?o[k]:()=>{};}});
  return {drawn,images,width:0,height:0,getContext(){return ctx;}};
}
test('image uses actual playlist date, title and first tracks',()=>{
  const canvas=fakeCanvas();
  const result=drawCard(canvas,base,tracks,'My summer mixtape');
  assert.equal(canvas.width,1080);
  assert.equal(canvas.height,1350);
  assert.equal(result.title,'My summer mixtape');
  assert.equal(result.filename,'tapedeck-2002-07-01-alternative.png');
  for(const value of ['My summer mixtape','JULY 1, 2002  /  ALTERNATIVE','3 TRACKS','Drift & Die','Puddle of Mudd','Get Free','The Vines','Sweetness','Jimmy Eat World'])assert.ok(canvas.drawn.includes(value),value);
  assert.equal(drawCard(canvas,base,tracks,'   ').title,'July 2002');
  assert.equal(drawCard(canvas,base,tracks,'a'.repeat(100)).title.length,48);
  assert.throws(()=>drawCard(canvas,base,[],'Empty'));
});
function uiFixture(){
  const nodes={};
  const ids=['cassetteSharePanel','cassetteCanvas','cassetteLabel','cassetteLink','cassetteShare','cassetteDownload','cassetteCopy','cassetteStatus','cassetteSmart','cassetteSmartShare','cassetteSmartStatus','cassetteCaption','cassetteCaptionText','cassetteQR','cassetteQrControl'];
  for(const id of ids){
    const listeners={};
    nodes[id]={value:'',checked:false,hidden:false,open:false,disabled:false,textContent:'',addEventListener(k,fn){listeners[k]=fn;},fire(k){return listeners[k]?.();},setAttribute(){},focus(){},select(){}};
  }
  const pending=[];
  Object.assign(nodes.cassetteCanvas,fakeCanvas(),{toBlob(cb){pending.push(cb);}});
  const doc={querySelector(s){return nodes[s.slice(1)];},getElementById(id){return nodes[id];}};
  return {nodes,doc,pending};
}
test('share panel is hidden until generation; snapshots settings and ignores stale renders',()=>{
  const {doc,nodes,pending}=uiFixture();
  const ui=mount(doc);
  assert.equal(nodes.cassetteSharePanel.hidden,true);
  const context={...base};
  ui.update(context,tracks);
  assert.equal(nodes.cassetteSharePanel.hidden,false);
  assert.equal(nodes.cassetteLabel.value,'July 2002');
  assert.equal(nodes.cassetteDownload.disabled,true);
  context.date='2020-01-01';
  nodes.cassetteSharePanel.open=true;
  nodes.cassetteSharePanel.fire('toggle');
  assert.equal(pending.length,1);
  assert.equal(readPreset(new URL(nodes.cassetteLink.value).hash).date,base.date);
  nodes.cassetteLabel.value='My mixtape';
  nodes.cassetteLabel.fire('input');
  assert.equal(pending.length,2);
  pending[0](new Blob(['old'],{type:'image/png'}));
  assert.equal(nodes.cassetteDownload.disabled,true);
  pending[1](new Blob(['new'],{type:'image/png'}));
  assert.equal(nodes.cassetteDownload.disabled,false);
  ui.clear();
  assert.equal(nodes.cassetteSharePanel.hidden,true);
  assert.equal(nodes.cassetteDownload.disabled,true);
  assert.equal(nodes.cassetteLink.value,'');
  ui.update(base,[]);
  assert.equal(nodes.cassetteSharePanel.hidden,true);
});
test('image failure retains copyable preset',()=>{
  const {doc,nodes,pending}=uiFixture();
  const ui=mount(doc);
  ui.update(base,tracks);
  nodes.cassetteSharePanel.open=true;
  nodes.cassetteSharePanel.fire('toggle');
  pending[0](null);
  assert.equal(nodes.cassetteDownload.disabled,true);
  assert.equal(nodes.cassetteCopy.disabled,false);
  assert.match(nodes.cassetteStatus.textContent,/copy the playlist link/);
});
test('native sharing sends PNG and preset; clipboard fallback is available',async()=>{
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'navigator');
  const sent=[],copied=[];
  try {
    Object.defineProperty(globalThis,'navigator',{configurable:true,value:{
      share:async(data)=>{sent.push(data);},
      canShare:()=>true,clipboard:{writeText:async(url)=>{copied.push(url);}}
    }});
    const {doc,nodes,pending}=uiFixture();
    const ui=mount(doc);ui.update(base,tracks);
    nodes.cassetteSharePanel.open=true;
    nodes.cassetteSharePanel.fire('toggle');
    pending[0](new Blob(['PNG'],{type:'image/png'}));
    assert.equal(nodes.cassetteShare.hidden,false);
    assert.equal(nodes.cassetteShare.disabled,false);
    await nodes.cassetteShare.fire('click');
    assert.equal(sent.length,1);
    assert.equal(sent[0].files[0].type,'image/png');
    assert.equal(sent[0].url,shareUrl(base));
    await nodes.cassetteCopy.fire('click');
    assert.deepEqual(copied,[shareUrl(base)]);
    navigator.canShare=()=>false;
    await nodes.cassetteShare.fire('click');
    assert.equal(sent[1].url,shareUrl(base));
    assert.equal(sent[1].files,undefined);
    assert.match(nodes.cassetteStatus.textContent,/Download PNG/);
  } finally {
    if(descriptor)Object.defineProperty(globalThis,'navigator',descriptor);
    else delete globalThis.navigator;
  }
});

const smartUrl='https://timedeck-api.onrender.com/s/123456789012abcdefabcdef';
const smartResponse={url:smartUrl,preview_url:smartUrl+'/preview.png',qr_url:smartUrl+'/qr.png'};
test('only bounded share fields enter public payload and caption',()=>{
  const p=smartPayload({...base,api:'SECRET',analytics:{id:'SECRET'}},[...tracks,{title:'Hidden fourth',artist:'SECRET'}],'Summer of 2002');
  assert.deepEqual(Object.keys(p).sort(),['date','genre','hours','repeat_gap_min','seed','label','count','tracks'].sort());
  assert.equal(p.count,4);assert.equal(p.tracks.length,3);
  assert.ok(!JSON.stringify(p).includes('SECRET'));
  assert.match(socialCaption(base,'Summer of 2002',smartUrl),/Summer of 2002/);
  assert.match(socialCaption(base,'Summer of 2002',smartUrl),/July 1, 2002/);
  assert.ok(socialCaption(base,'Summer of 2002',smartUrl).includes(smartUrl));
  assert.equal(smartPayload(base,[],'nothing'),null);
});
test('only trusted immutable link URLs are accepted',()=>{
  assert.deepEqual(validSmartResult(smartResponse),smartResponse);
  assert.equal(validSmartResult({...smartResponse,url:'https://malicious.example/s/abc'}),null);
  assert.equal(validSmartResult({...smartResponse,url:smartUrl+'?foo=bar'}),null);
  assert.equal(validSmartResult({...smartResponse,qr_url:'https://malicious.example/qr.png'}),null);
  assert.equal(validSmartResult({...smartResponse,preview_url:'javascript:alert(1)'}),null);
});
test('smart creation is explicit; link/QR/caption update and label edit resets them',async()=>{
  const originalFetch=globalThis.fetch;
  const originalImage=globalThis.Image;
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'navigator');
  const calls=[],copied=[],shared=[];
  let lastImage;
  try{
    globalThis.fetch=async(url,opts)=>{calls.push({url,opts});return {ok:true,json:async()=>smartResponse}};
    globalThis.Image=class {constructor(){lastImage=this;}};
    Object.defineProperty(globalThis,'navigator',{configurable:true,value:{
      clipboard:{writeText:async(t)=>copied.push(t)},share:async(d)=>shared.push(d),canShare:()=>true
    }});
    const {doc,nodes,pending}=uiFixture();const ui=mount(doc);ui.update(base,tracks);
    nodes.cassetteSharePanel.open=true;nodes.cassetteSharePanel.fire('toggle');
    pending[0](new Blob(['normal'],{type:'image/png'}));
    assert.equal(calls.length,0);
    assert.equal(nodes.cassetteQR.disabled,true);
    nodes.cassetteLabel.value='Summer of 2002';nodes.cassetteLabel.fire('input');
    pending[1](new Blob(['normal'],{type:'image/png'}));
    assert.equal(calls.length,0);
    await nodes.cassetteSmart.fire('click');
    assert.equal(calls.length,1);
    assert.equal(calls[0].url,'https://timedeck-api.onrender.com/v1/cassette/share');
    assert.equal(calls[0].opts.credentials,'omit');
    assert.equal(JSON.parse(calls[0].opts.body).label,'Summer of 2002');
    assert.equal(nodes.cassetteLink.value,smartUrl);
    assert.equal(nodes.cassetteQR.disabled,false);
    assert.equal(nodes.cassetteSmartShare.hidden,false);
    await nodes.cassetteSmartShare.fire('click');assert.equal(shared[0].url,smartUrl);assert.equal(shared[0].files,undefined);
    await nodes.cassetteCaption.fire('click');assert.ok(copied[0].includes(smartUrl));
    nodes.cassetteQR.checked=true;nodes.cassetteQR.fire('change');
    assert.equal(lastImage.src,smartResponse.qr_url);assert.equal(lastImage.crossOrigin,'anonymous');
    lastImage.onload();
    assert.equal(nodes.cassetteCanvas.images[0][0],lastImage);
    pending[2](new Blob(['QR'],{type:'image/png'}));
    assert.equal(nodes.cassetteDownload.disabled,false);
    nodes.cassetteLabel.value='New private label';nodes.cassetteLabel.fire('input');
    assert.equal(nodes.cassetteLink.value,shareUrl(base));
    assert.equal(nodes.cassetteQR.checked,false);
    assert.equal(nodes.cassetteQR.disabled,true);
    assert.equal(nodes.cassetteSmartShare.hidden,true);
    assert.equal(calls.length,1);
  }finally{
    globalThis.fetch=originalFetch;globalThis.Image=originalImage;
    if(descriptor)Object.defineProperty(globalThis,'navigator',descriptor);else delete globalThis.navigator;
  }
});
test('smart failure keeps existing link and download, old responses cannot replace new label',async()=>{
  const originalFetch=globalThis.fetch;
  try{
    const {doc,nodes,pending}=uiFixture();const ui=mount(doc);ui.update(base,tracks);
    nodes.cassetteSharePanel.open=true;nodes.cassetteSharePanel.fire('toggle');pending[0](new Blob(['normal']));
    globalThis.fetch=async()=>({ok:false});
    await nodes.cassetteSmart.fire('click');
    assert.equal(nodes.cassetteLink.value,shareUrl(base));
    assert.equal(nodes.cassetteCopy.disabled,false);
    assert.equal(nodes.cassetteDownload.disabled,false);
    assert.match(nodes.cassetteSmartStatus.textContent,/Could not create/);
    let resolve;globalThis.fetch=()=>new Promise(r=>{resolve=r});
    const request=nodes.cassetteSmart.fire('click');
    nodes.cassetteLabel.value='Changed';nodes.cassetteLabel.fire('input');
    resolve({ok:true,json:async()=>smartResponse});await request;
    assert.equal(nodes.cassetteLink.value,shareUrl(base));
    assert.equal(nodes.cassetteSmart.disabled,false);
  }finally{globalThis.fetch=originalFetch;}
});
