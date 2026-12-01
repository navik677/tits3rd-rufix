// Convert Vita msg/*.mbin: keep Vita structure & codes (voice, lip-sync, faces), replace English text with the
// Russian text of the PC русик, re-wrapped to the Vita window width.   Usage: node conv_msg.js <outDir>
const fs=require('fs'),path=require('path');
const {buildMbin,chunks,plain,codeLen}=require('./msg_lib.js');
const {matchAll}=require('./match_all.js');
const {map}=require('./dec.js');
const {toSjis}=require('./sjis.js');
const W=require('./wrap.js');
const C=14,DLG=[48*C,50*C,52*C],ANON=[52*C,55*C,59*C],HARD=59*C,MAXL=3; // line limits, measured from the English text (cells of 14 px)
// PC one-byte text -> Vita bytes; drops PC voice codes (#nnv), keeps the other codes
function conv(b){
  const out=[];
  for(let i=0;i<b.length;){const l=codeLen(b,i);
    if(l){const c=b.subarray(i,i+l);if(!(b[i]===0x23&&b[i+l-1]===0x76))out.push(c);i+=l;continue}
    if(b[i]===0x81||b[i]===0x84||b[i]===0x87){out.push(b.subarray(i,i+2));i+=2;continue}
    if(map[b[i]])out.push(toSjis(map[b[i]]));
    else if(b[i]<0x7f)out.push(b.subarray(i,i+1));
    else throw new Error('bad byte '+b[i].toString(16));
    i++}
  return Buffer.concat(out);
}
const NL=Buffer.from([1]),SEP=Buffer.from([2,3]);
const splitBy=(b,x,y)=>{const o=[];let s=0;for(let i=0;i+1<b.length;i++)if(b[i]===x&&b[i+1]===y){o.push(b.subarray(s,i+1));s=i+1}o.push(b.subarray(s));return o};
const stats={wrapped:0,split:0,widest:0,over:0};
function wrapPage(pg,anon){ // pg: bytes of one page without leading 03 (ends with 02)
  const para=splitBy(pg,2,1).map((p,i)=>i?p.subarray(1):p); // "02 01" = hard break after a key wait
  const total=para.reduce((s,p)=>s+W.lines(p).length,0);
  let fit;
  for(const L of anon?ANON:DLG){fit=para.map(p=>W.fit(p,L));if(fit.reduce((s,f)=>s+f.lines,0)<=Math.max(MAXL,total))break}
  if(fit.some(f=>f.changed))stats.wrapped++;
  const buf=Buffer.concat(fit.flatMap((f,i)=>i?[NL,f.buf]:[f.buf]));
  const ls=W.lines(buf);
  if(!anon&&ls.length>MAXL&&ls.length>total){ // dialog page too tall: continue on a new page
    stats.split++;const k=Math.ceil(ls.length/2);const a=W.join(ls.slice(0,k)),b=W.join(ls.slice(k));
    return Buffer.concat([a,SEP,b]);
  }
  return buf;
}
// the auto-sized dialog box hugs the longest line: give it one cell of right margin
function margin(pg){const ls=W.lines(pg),w=ls.map(W.width),m=Math.max(...w);if(!m||m>51*C)return pg;
  return W.join(ls.map((l,i)=>w[i]<m?l:l[l.length-1]===2?Buffer.concat([l.subarray(0,-1),Buffer.from([0x20,2])]):Buffer.concat([l,Buffer.from([0x20])])))}
function wrapText(t,anon){
  const pages=splitBy(t,2,3);
  const one=p=>anon?wrapPage(p,true):Buffer.concat(splitBy(wrapPage(p,false),2,3).map((q,i)=>i?Buffer.concat([q.subarray(0,1),margin(q.subarray(1))]):margin(q)));
  const r=Buffer.concat(pages.map((p,i)=>i?Buffer.concat([p.subarray(0,1),one(p.subarray(1))]):one(p)));
  for(const pg of splitBy(r,2,3))for(const l of W.lines(pg)){const w=W.width(l);if(w>HARD){stats.over++;stats.ex=(stats.ex||[]);stats.ex.push(w)}if(w>stats.widest)stats.widest=w}
  return r;
}
function convEntry(e,kind,pc){
  const vs=chunks(e.text,true),ps=chunks(pc.c,false);
  const text=Buffer.concat(ps.map((p,i)=>{const v=vs[i];
    const pre=v?v.pre:Buffer.from((p.pre.toString('latin1').match(/#\d+F/g)||[]).slice(-1).join(''),'latin1');
    return Buffer.concat([p.lead,pre,conv(p.body)])}));
  const parts=[e.head];
  if(kind===2)parts.push(pc.name&&pc.name.length?conv(pc.name):e.name,Buffer.from([0]));
  parts.push(wrapText(text,e.chr===0xff),e.tail);
  return Buffer.concat(parts);
}
function convChunks(e,kind,list){ // one or more PC chunk bodies per Vita chunk
  const vs=chunks(e.text,true);
  let first=true,carry=Buffer.alloc(0);const out=[];
  vs.forEach((v,k)=>{const l=list[k];if(!l){if(first)carry=v.pre;return} // nothing matched: drop the chunk
    const bodies=l.map(conv);
    out.push(first?carry:v.lead,v.pre,Buffer.concat(bodies.flatMap((b,q)=>q<bodies.length-1?[b.subarray(0,b.length-1),Buffer.from(' ')]:[b])));first=false});
  const text=Buffer.concat(out);
  return Buffer.concat([e.head,wrapText(text,true),e.tail]);
}
const MANNAME={'Osbourne':'Осборн','Masked Man':'Человек в маске','Ries':'Риз','Kevin':'Кевин','Mary':'Мэри','Man':'Мужчина','Polly':'Полли','Tio':'Тио','Jill':'Джилл','Tita':'Тита'};
const keyOf=e=>plain(e.text).toString('latin1').replace(/\s+/g,' ').trim();
if(require.main===module){
  const O=process.argv[2];fs.mkdirSync(O,{recursive:true});
  const M=matchAll();const TM=new Map(),NAMES=new Map();
  for(const o of M.values())o.E.forEach((e,i)=>{const p=o.pc[i];if(!p)return;const k=keyOf(e);if(k&&!TM.has(k))TM.set(k,p);
    if(e.name&&p.name){const n=e.name.toString('latin1');if(!NAMES.has(n))NAMES.set(n,p.name)}});
  const man=new Map();
  for(const l of fs.readFileSync(path.join(__dirname,'manual_ru.txt'),'utf8').split('\n')){if(!l||l[0]==='#')continue;const k=l.indexOf(' => ');
    for(const id of l.slice(0,k).split(',')){const [f,i]=id.trim().split(':');man.set(f+'.mbin:'+i,l.slice(k+4).split('||').map(x=>x.trim()))}}
  const manBody=(t,body)=>{ // Unicode text with {n} placeholders -> bytes
    const runs=[];for(let p=0;p<body.length;){let q=p;while(q<body.length&&codeLen(body,q)&&body[q]!==1&&body[q]!==2)q+=codeLen(body,q);if(q>p){runs.push(body.subarray(p,q));p=q}else p+=body[p]>=0x81&&body[p]<=0x9f?2:1}
    return Buffer.concat([...t.split(/(\{\d\}|\/)/).map(x=>x==='/'?NL:/^\{\d\}$/.test(x)?(runs[+x[1]-1]||Buffer.alloc(0)):toSjis(x)),Buffer.from([2])])};
  const left=[],bad=[];let ok=0,tm=0,mn=0,tot=0;
  for(const [f,o] of M){
    const ne=o.E.map((e,i)=>{tot++;const orig=o.mbin.ents[i],kind=o.mbin.kinds[i];let pc=o.pc[i],src='pc';
      const mk=man.get(f+':'+i);
      if(mk&&!pc&&!(o.pcChunks&&o.pcChunks[i])){const vs=chunks(e.text,true);if(vs.length!==mk.length)bad.push(f+':'+i+' manual chunk count '+mk.length+' != '+vs.length);
        const txt=Buffer.concat(vs.map((v,k)=>Buffer.concat([v.lead,v.pre,manBody(mk[k]||'',v.body)])));const nm=e.name&&(NAMES.get(e.name.toString('latin1'))||MANNAME[e.name.toString('latin1')]);
        mn++;return Buffer.concat([e.head,...(kind===2?[Buffer.isBuffer(nm)?conv(nm):nm?toSjis(nm):e.name,Buffer.from([0])]:[]),wrapText(txt,e.chr===0xff),e.tail])}
      if(o.pcChunks&&o.pcChunks[i]&&kind===3){ok++;return convChunks(e,kind,o.pcChunks[i])}
      if(!pc){pc=TM.get(keyOf(e));src='tm';if(pc&&kind===2)pc={...pc,name:NAMES.get(e.name.toString('latin1'))}}
      if(!pc){const k=keyOf(e);if(k&&!/TODO/.test(k)&&(k.match(/[\x80-\xff]/g)||[]).length<5)left.push([f,i,k]);return orig}
      try{const r=convEntry(e,kind,pc);src==='pc'?ok++:tm++;return r}catch(err){bad.push(f+':'+i+' '+err.message);return orig}});
    fs.writeFileSync(path.join(O,f),buildMbin(o.mbin.kinds,ne));
  }
  console.log({tot,matched:ok,tm,manual:mn,left:left.length,bad:bad.length,...stats});
  console.log(bad.filter(b=>!b.startsWith('a0020')).join('\n'));
  if(process.env.LEFT)fs.writeFileSync(process.env.LEFT,JSON.stringify(left,null,0));
}
module.exports={conv,convEntry};
