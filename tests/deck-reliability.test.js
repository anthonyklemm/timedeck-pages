const {test}=require('node:test');
const assert=require('node:assert/strict');
const R=require('../docs/deck-reliability.js');
const catalog={min_date:'1958-08-04',max_date:'2026-12-21',genres:[
 {genre:'Hot-100',chart:'Billboard Hot 100',start:'1958-08-04',gaps:[]},
 {genre:'Alternative',chart:'Alternative Airplay',start:'1988-09-10',gaps:[]},
 {genre:'R&B/Hip-Hop',chart:'Hot R&B/Hip-Hop Songs',start:'1958-10-20',gaps:[{start:'1963-11-30',end:'1965-01-23'}]},
]};
test('catalog and date validation',()=>{
 assert.equal(R.catalogValid(catalog,['Hot-100','Alternative','R&B/Hip-Hop']),true);
 assert.equal(R.catalogValid({...catalog,max_date:'invalid'},['Hot-100','Alternative','R&B/Hip-Hop']),false);
 assert.match(R.dateReason(catalog,'2026-12-22'),/earlier/);
 assert.match(R.dateReason(catalog,'1957-01-01'),/1958/);
 assert.match(R.dateReason(catalog,'2002-02-29'),/valid date/);
 assert.equal(R.dateReason(catalog,'2000-02-29'),'');
});
test('chart debut and historical gap',()=>{
 assert.match(R.genreReason(catalog,'1967-07-01','Alternative'),/1988/);
 assert.equal(R.optionSuffix(catalog,'1967-07-01','Alternative'),' (from 1988)');
 assert.equal(R.genreReason(catalog,'1988-09-10','Alternative'),'');
 assert.match(R.genreReason(catalog,'1963-11-24','R&B/Hip-Hop'),/not published/);
 assert.match(R.genreReason(catalog,'1964-03-01','R&B/Hip-Hop'),/not published/);
 assert.equal(R.genreReason(catalog,'1965-01-30','R&B/Hip-Hop'),'');
});
test('queue order, duplicate spins, invalid IDs and indexes',()=>{
 const queue=R.buildQueue({ids:['AAAAAAAAAAA'],matches:[
  {index:2,id:'AAAAAAAAAAA',alternates:['BBBBBBBBBBB','bad']},
  {index:0,id:'AAAAAAAAAAA',alternates:['BBBBBBBBBBB','BBBBBBBBBBB']},
  {index:0,id:'CCCCCCCCCCC'},{index:1,id:'invalid'},{index:100,id:'CCCCCCCCCCC'}
 ]},[{}, {}, {}]);
 assert.deepEqual(queue,[{index:0,id:'AAAAAAAAAAA',alternates:['BBBBBBBBBBB']},{index:2,id:'AAAAAAAAAAA',alternates:['BBBBBBBBBBB']}]);
});
test('legacy response remains usable',()=>{
 assert.deepEqual(R.buildQueue({ids:['AAAAAAAAAAA','invalid']},[{}]),[{index:null,id:'AAAAAAAAAAA',alternates:[]}]);
});
test('recover replaces every bad video occurrence and preserves play position',()=>{
 const q=[{index:0,id:'CCCCCCCCCCC',alternates:[]},{index:1,id:'AAAAAAAAAAA',alternates:['BBBBBBBBBBB']},{index:2,id:'AAAAAAAAAAA',alternates:['BBBBBBBBBBB']}];
 const a=R.recoverQueue(q,1,new Set());
 assert.equal(a.index,1);assert.equal(a.replaced,true);assert.deepEqual(a.queue.map(i=>i.id),['CCCCCCCCCCC','BBBBBBBBBBB','BBBBBBBBBBB']);
 const b=R.recoverQueue(a.queue,1,a.blocked);
 assert.deepEqual(b.queue.map(i=>i.id),['CCCCCCCCCCC']);assert.equal(b.index,0);
 const c=R.recoverQueue(b.queue,0,b.blocked);assert.equal(c.queue.length,0);
});
test('missing alternate advances to next track',()=>{
 const a=R.recoverQueue([{index:0,id:'AAAAAAAAAAA',alternates:[]},{index:1,id:'BBBBBBBBBBB',alternates:[]}],0,new Set());
 assert.equal(a.index,0);assert.equal(a.queue[0].index,1);
});
