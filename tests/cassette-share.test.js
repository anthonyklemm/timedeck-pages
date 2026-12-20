const test=require('node:test');
const assert=require('node:assert/strict');
const {normalizeContext,shareUrl,readPreset,drawCard,mount}=require('../docs/cassette-share.js');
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
  const drawn=[];
  const gradient={addColorStop(){}};
  const ctx=new Proxy({fillText(text){drawn.push(text);},measureText(text){return{width:String(text).length*18};},createRadialGradient(){return gradient;},createLinearGradient(){return gradient;}},{get(o,k){return k in o?o[k]:()=>{};}});
  return {drawn,width:0,height:0,getContext(){return ctx;}};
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
  const ids=['cassetteSharePanel','cassetteCanvas','cassetteLabel','cassetteLink','cassetteShare','cassetteDownload','cassetteCopy','cassetteStatus'];
  for(const id of ids){
    const listeners={};
    nodes[id]={value:'',hidden:false,open:false,disabled:false,textContent:'',addEventListener(k,fn){listeners[k]=fn;},fire(k){return listeners[k]?.();},setAttribute(){},focus(){},select(){}};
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
