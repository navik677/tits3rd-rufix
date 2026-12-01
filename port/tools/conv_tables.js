// Convert Vita data_3rd/text/t_*._dt using the PC русик tables.  Usage: node conv_tables.js <outDir>
const fs=require('fs'),path=require('path');
const T=require('./table_lib.js'),W=require('./wrap.js'),{conv}=require('./conv_msg.js'),{toSjis}=require('./sjis.js'),{chunks}=require('./msg_lib.js');
const MAN=require('./manual_tables.js');
const VD='vita/data/data_3rd/text/',PD='ru_pc_dec/ED6_DT22/',O=process.argv[2];
const pcd=fs.readdirSync(PD),pcFile=n=>{const f=pcd.find(x=>x.replace(/ /g,'').toLowerCase()===n);return f&&fs.readFileSync(PD+f)};
const uni=s=>Buffer.concat([...s].map(c=>c==='\n'?Buffer.from([1]):c>='\ue000'&&c<='\ue0ff'?Buffer.from([c.charCodeAt(0)-0xe000]):toSjis(c)));
const isRu=b=>b.some(c=>c>=0x91&&c<=0xd4); // PC bytes containing Cyrillic letters
const NL1=Buffer.from([1]),NL2=Buffer.from('\\n');
function splitNL(b){const o=[];let s=0;for(let i=0;i<b.length;i++){const l=b[i]===1?1:b[i]===0x5c&&b[i+1]===0x6e?2:0;if(l){o.push(b.subarray(s,i));s=i+l;i+=l-1}}o.push(b.subarray(s));return o}
const join=(ls,nl)=>Buffer.concat(ls.flatMap((l,i)=>i?[nl,l]:[l]));
// wrap a (possibly multi-line) string to `limit` px
function wrap(b,limit,nl,maxLines,reflow){
  const ls=splitNL(b);if(ls.every(l=>W.width(l)<=limit))return b;
  let best;
  for(const L of [limit,limit*1.06,limit*1.12]){
    best=reflow?W.wrapPara(join(ls,NL1),L):ls.flatMap(l=>{const r=W.wrapPara(l,L);return r.length?r:[l]});
    if(best.length<=maxLines)break}
  return join(best,nl);
}
const stats={};
function genericTable(name,fn){
  const v=T.parseTable(fs.readFileSync(VD+name)),pb=pcFile(name);const p=pb?T.parseTable(pb):{recs:[]};
  const pid=new Map();p.recs.forEach(r=>{if(r.rec&&!pid.has(r.rec.id))pid.set(r.rec.id,r.rec)});
  const st=stats[name]={total:0,ru:0,left:[]};
  const out=T.buildTable(v,(i,rec)=>{const q=pid.get(rec.id);
    return rec.strs.map((s,j)=>{const t=s.toString('latin1').trim();const letters=/[A-Za-z]{2}/.test(t);if(letters)st.total++;
      const r=fn(rec,q,s,j);if(r&&!r.equals(s)){if(letters)st.ru++;return r}if(letters)st.left.push(rec.id+'.'+j+' '+t.slice(0,60));return s})});
  fs.writeFileSync(path.join(O,name),out);
}
const base=(rec,q,j)=>{if(!q||q.n!==rec.n||!isRu(q.strs[j]))return null;try{return conv(q.strs[j])}catch(e){return null}}; // Japanese leftovers -> keep Vita text
// [stats] prefix: the Vita values are authoritative (rebalanced), PC supplies only the words
const STAT=/^\[[A-Z0-9+\-\/% .]*\]/;
function withStats(v,r){const vs=v.toString('latin1').match(STAT),rs=r.toString('latin1').match(STAT);
  return vs&&rs?Buffer.concat([Buffer.from(vs[0]),r.subarray(rs[0].length)]):r}
const TERMS=require('./terms.js');
const loadMan=f=>{const m=new Map();for(const l of fs.readFileSync(path.join(__dirname,f),'utf8').split('\n')){if(!l||l[0]==='#')continue;const [id,n,...t]=l.split('|');const o=m.get(+id)||{};m.set(+id,{name:n||o.name,text:t.join('|')||o.text||''})}return m};
const ITEMS=loadMan('manual_items.txt'),MAGIC=loadMan('manual_magic.txt');
const uniNL=s=>Buffer.concat(s.split('\\n').flatMap((x,i)=>i?[NL2,uni(x)]:[uni(x)]));
const inv=new Map([...require('./sjis.js').single].map(([a,b])=>[b,a])),u8=b=>{let o='';for(let i=0;i<b.length;i++){if(b[i]>=0x81&&b[i]<=0x9f&&i+1<b.length){o+=String.fromCharCode(0xe000+b[i],0xe000+b[i+1]);i++}else o+=inv.get(b[i])||String.fromCharCode(b[i])}return o};
// [stats] header + flavour text in at most 2 lines; returns bytes ("\n" separated)
function fit2(head,text,limit,tag){
  const L=limit/14,len=x=>x.replace(/#\d+I/g,'ii').length;const w=(s,l)=>{const o=[];let c='';for(const t of s.split(/\s+/)){if(c&&len(c)+1+len(t)>l){o.push(c);c=t}else c=c?c+' '+t:t}o.push(c);return o};
  let cand=text;
  for(;;){if(head&&len(head)<=L&&len(cand)<=L)return uniNL(head+(cand?'\\n'+cand:''));
    if(!head&&cand.includes('\\n'))return uniNL(cand);
    const r=w((head?head+' ':'')+cand,L);if(r.length<=2)return uniNL(r.join('\\n'));
    const k=cand.replace(/[.!]\s*$/,'').lastIndexOf('. ');if(k<0){stats.tall=(stats.tall||[]);stats.tall.push(tag+' '+r.length+' '+head+' '+cand);return uniNL(r.join('\\n'))}
    cand=cand.slice(0,k+1)}} // drop the last sentence
function desc(limit,maxLines){return (rec,q,s,j)=>{
  const en=s.toString('latin1'),m=ITEMS.get(rec.id);
  if(m){if(j===0)return uni(m.name);if(!m.text)return null;if(m.text[0]==='=')return uniNL(m.text.slice(1));if(!m.text)return null;
    const h=TERMS.header(en);if(!h)console.log('HEADER?',rec.id,en);return fit2(h||'',m.text,limit,rec.id)}
  let r=base(rec,q,j);if(!r)return null;
  if(j===0)return r;
  const h=/^\[/.test(en)&&TERMS.header(en);
  if(h&&r[0]===0x5b){const t=u8(r).replace(/^\[[^\]]*\]/,'').replace(/\\n/g,' ').trim();return fit2(h,t,limit,rec.id)}
  r=withStats(s,r);return wrap(r,limit,NL2,maxLines,false)}}
function magic(limit){return (rec,q,s,j)=>{const en=s.toString('latin1'),m=MAGIC.get(rec.id);
  if(!/[A-Za-z]{2}/.test(en))return null;
  let r=base(rec,q,j);if(j===0)return m&&m.name?uni(m.name):r;
  const ls=en.split('\\n');if(ls.length<2)return r;
  let cat=TERMS.category(ls[0]);let body=ls.slice(1).join(' '),eff=null;const e=body.match(/\[([^\]]*)\]\s*$/);if(e)eff=TERMS.effects(e[1]);
  let fl=m&&m.text;if(!fl&&r){const t=u8(r);const k=t.indexOf('\\n');fl=(k<0?t:t.slice(k+2)).replace(/\\n/g,' ').replace(/\s*\[[^\]]*\]/g,'').trim()}
  if(!cat||!fl||(e&&!eff)){if(/Attack|Support|Recov|Debil/.test(en))(stats.magic=stats.magic||[]).push(rec.id+' '+en+(cat?'':' CAT')+(fl?'':' FL')+(e&&!eff?' EFF':''));return r}
  const L=limit/14;
  if(eff&&(fl+' '+eff).length>L){if((cat+' '+eff).length<=L)return uniNL(cat+' '+eff+'\\n'+fl.slice(0,200));
    const c2=cat.replace('Средняя область','Ср. область').replace('Большая область','Бол. область').replace('Одиночная цель','Цель');if((c2+' '+eff).length<=L)return uniNL(c2+' '+eff+'\\n'+fl);
    (stats.tall=stats.tall||[]).push('M'+rec.id+' '+(fl+' '+eff).length+' '+fl+' '+eff)}
  else if(fl.length>L)(stats.tall=stats.tall||[]).push('M'+rec.id+' '+fl.length+' '+fl);
  return uniNL(cat+'\\n'+fl+(eff?' '+eff:''))}}
function quest(rec,q,s,j){let r=base(rec,q,j);if(!r)return null;
  const m=s.toString('latin1').match(/^(\[[A-Z][^\]]+\])\x01/);
  if(rec.id>=40&&j>=1){ // notebook: page 1 has real lines, entries use a hanging indent
    r=wrap(r,39*14,NL1,14,true)}
  else if(j>=2)r=wrap(r,40*14,NL1,9,false);
  if(m&&MAN.labels[m[1]])r=Buffer.concat([uni(MAN.labels[m[1]]),NL1,r]);
  return r}
const QUIZ=new Map(fs.readFileSync(path.join(__dirname,'manual_quiz.txt'),'utf8').split('\n').filter(l=>l&&l[0]!=='#').map(l=>{const f=l.split('|');return [f[0],f.slice(1)]}));
const VOICE=JSON.parse(fs.readFileSync(path.join(__dirname,'manual_voice.json'),'utf8'));
const quiz=n=>(rec,q,s,j)=>{const m=QUIZ.get(n+':'+rec.id);
  if(rec.voice){const t=s.toString('latin1'),c=t.match(/^(?:#\d+[A-Z])*/)[0],k=t.slice(c.length).replace(/[\x01\x02]+$/,'').replace(/\x01/g,' '),e=t.match(/[\x01\x02]*$/)[0];if(!VOICE[k]){console.log('VOICE?',k);return null}return Buffer.concat([Buffer.from(c),uni(VOICE[k].replace(/\//g,'\n')),Buffer.from(e)])}
  if(m){const t=uni(m[j].replace(/\//g,'\n'));if(j<5)return t;const c=s.toString('latin1').match(/^(?:#\d+[A-Z])*/)[0];return Buffer.concat([Buffer.from(c,'latin1'),t,Buffer.from([2])])}
  return quiz0(rec,q,s,j)};
const COOK={8:['Загадочное рагу','[Горячая/??? всем] Рагу,\\nв котором... что-то есть.\\nЛучше не знать, что именно.'],20:['Королевское печенье']};
function quiz0(rec,q,s,j){
  if(!q||q.n!==rec.n||!isRu(q.strs[j])||rec.hdr.readUInt16LE(2)!==q.hdr.readUInt16LE(2))return null;
  const vs=chunks(s,true),ps=chunks(q.strs[j],false);
  const r=Buffer.concat(ps.map((p,i)=>Buffer.concat([p.lead,vs[i]?vs[i].pre:Buffer.alloc(0),conv(p.body)])));
  const pages=[];let st=0;for(let i=0;i+1<r.length;i++)if(r[i]===2&&r[i+1]===3){pages.push(r.subarray(st,i+1));st=i+1}pages.push(r.subarray(st));
  return Buffer.concat(pages.map(pg=>wrap(pg,44*14,NL1,3,true)))}
function main(){
  fs.mkdirSync(O,{recursive:true});
  genericTable('t_name._dt',(rec,q,s,j)=>base(rec,q,j));
  genericTable('t_ittxt._dt',desc(64*14,2));
  genericTable('t_ittxt2._dt',desc(64*14,2));
  genericTable('t_magic._dt',magic(62*14));
  genericTable('t_cook2._dt',(rec,q,s,j)=>{const c=COOK[rec.id];if(c&&c[j]){const k=s[1]<0x20?2:0;return Buffer.concat([s.subarray(0,k),uniNL(c[j])])}
    let r=base(rec,q,j);if(!r||!j)return r;
    const h=TERMS.food(s.toString('latin1'));if(h){const L=27,t=u8(r).replace(/^\[[^\]]*\]/,'').replace(/- ?\\n| - ?(?=[а-я])/g,'').replace(/\\n/g,' ').replace(/([а-я])- ([а-я])/g,'$1$2').trim();const wr=x=>{const o=[];let l='';for(const w of x.replace(/\//g,'/\u0001').split(/[ ]/)){const parts=w.split('\u0001');parts.forEach((p,k)=>{const g=k?'':' ';if(l&&(l+g+p).length>L){o.push(l);l=p}else l=l?l+g+p:p})}o.push(l);return o};
      let y=t;for(;;){const o=wr(h+' '+y);if(o.length<=4)return uniNL(o.join('\\n'));const k=y.replace(/[.!]$/,'').lastIndexOf(/\. /.test(y)?'. ':', ');if(k<0){(stats.tall=stats.tall||[]).push('COOK '+rec.id+' '+o.join('|'));return uniNL(o.slice(0,4).join('\\n'))}y=y.slice(0,k)+'.'}}
    return wrap(r,27*14,NL2,4,true)});
  genericTable('t_memo._dt',(rec,q,s,j)=>MAN.t_memo[rec.id]?uni(MAN.t_memo[rec.id]):null);
  genericTable('t_quest._dt',quest);
  for(const i of [1,2,3,4])genericTable(`t_quiz0${i}._dt`,quiz(i));
  // t_title: 4 groups of plain strings
  {const v=T.parseTable(fs.readFileSync(VD+'t_title._dt')),p=T.parseTable(pcFile('t_title._dt'));const st=stats['t_title._dt']={total:0,ru:0,left:[]};
    fs.writeFileSync(path.join(O,'t_title._dt'),T.buildTable(v,(i,rec)=>rec.strs.map((s,j)=>{const q=p.recs[i].rec.strs[j];if(!/[A-Za-z]{2}/.test(s.toString('latin1')))return s;st.total++;if(q&&isRu(q)){st.ru++;return conv(q)}st.left.push(i+'.'+j+' '+s);return s})));}
  // t_town: pointer table -> string NUL extra-bytes
  {const b=fs.readFileSync(VD+'t_town._dt'),pb=pcFile('t_town._dt');const N=b.readUInt16LE(0)>>1;const rd=(x,i)=>{const o=x.readUInt16LE(2+2*i);return o&&o<x.length?x.subarray(o,x.indexOf(0,o)):Buffer.alloc(0)};
    const n=(b.readUInt16LE(2)>>1)-1; // entries after the first word (count)
    const st=stats['t_town._dt']={total:0,ru:0,left:[]};
    const cnt=b.readUInt16LE(0),first=b.readUInt16LE(2);const ptrs=(first-2)>>1;const starts=[];for(let i=0;i<ptrs;i++)starts.push(b.readUInt16LE(2+2*i));
    const uniq=[...new Set(starts)].sort((x,y)=>x-y);const out=[];let off=first;const mp=new Map();
    uniq.forEach((s,k)=>{const e=k+1<uniq.length?uniq[k+1]:b.length;const z=b.indexOf(0,s);let str=b.subarray(s,z);const i=starts.indexOf(s);const q=rd(pb,i);
      mp.set(s,off);if(/[A-Za-z]{2}/.test(str.toString('latin1'))){st.total++;if(isRu(q)){str=conv(q);st.ru++}else st.left.push(i+' '+str)}
      const raw=Buffer.concat([str,b.subarray(z,e)]);out.push(raw);off+=raw.length});
    const h=Buffer.alloc(first);h.writeUInt16LE(cnt,0);starts.forEach((s,i)=>h.writeUInt16LE(mp.get(s),2+2*i));
    fs.writeFileSync(path.join(O,'t_town._dt'),Buffer.concat([h,...out]));}
  if(stats.tall)console.log('TALL',stats.tall.join('\n'));if(stats.magic)console.log('MAGIC?',stats.magic.join('\n'));delete stats.tall;delete stats.magic;
  for(const [k,s] of Object.entries(stats)){console.log(k,s.ru+'/'+s.total);if(process.env.V)console.log('   ',s.left.slice(0,+process.env.V).join(' ; '))}
}
if(require.main===module)main();
