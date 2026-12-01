// Monsters: names, descriptions, skills (battle/dat/dt30*, monsnote/monsnote.dt2) and in-battle lines of the battle scripts.
// Usage: node conv_monsters.js <out data_3rd>
const fs=require('fs'),path=require('path');const M=require('./ms_lib.js'),{conv}=require('./conv_msg.js'),{toSjis}=require('./sjis.js');
const V='vita/data/data_3rd/',PD='ru_pc_dec/ED6_DT30/',O=process.argv[2];
const isRu=b=>b.some(c=>c>=0x91&&c<=0xd4);
const uni=s=>Buffer.concat([...s].map(toSjis));
const rows=f=>fs.readFileSync(path.join(__dirname,f),'utf8').split('\n').filter(l=>l&&l[0]!=='#').map(l=>{const k=l.indexOf(' => ');return [l.slice(0,k),l.slice(k+4)]});
const norm=b=>b.toString('latin1').replace(/\x83\xbf/g,'{a}').replace(/\x83\xc0/g,'{b}').replace(/\x81[ef]/g,'"');
// junk header bytes may stick to the front of a run: "<1-2 bytes> 01 text"
const split=b=>{const k=b.indexOf(1);return k>=0&&k<=2?[b.subarray(0,k+1),b.subarray(k+1)]:[b.subarray(0,0),b]};
const pairs=fs.readFileSync(path.join(__dirname,'ms_pairs.txt'),'utf8').trim().split('\n').map(l=>l.split(' '));
const D=new Map(),MAN=new Map(rows('manual_monsters.txt').map(([a,b])=>[a.trim(),b])),per=new Map();
const S=f=>M.strings(fs.readFileSync(V+'battle/dat/'+f),false);
for(const [v,p] of pairs){if(p==='-')continue;const a=S(v),b=M.strings(fs.readFileSync(PD+p),true);if(a.length!==b.length)continue;
  per.set(v,a.map((x,i)=>{if(!isRu(b[i].t))return null;let r;try{r=conv(split(b[i].t)[1])}catch(e){return null}
    const k=norm(split(x.t)[1]);if(!D.has(k))D.set(k,new Map());const m=D.get(k),h=r.toString('latin1');m.set(h,(m.get(h)||0)+1);return r}))}
const best=k=>{const m=D.get(k);return m&&Buffer.from([...m].sort((a,b)=>b[1]-a[1])[0][0],'latin1')};
const st={files:0,strs:0,left:new Map(),lines:0,long:[]};
function tr(b,list,ss){const out=[];let p=0;ss.forEach((x,i)=>{const [pre,t]=split(x.t),k=norm(t);let r=MAN.has(k.trim())?uni(MAN.get(k.trim())):(list&&list[i])||best(k);
    if(!r){if(/[A-Za-z]{3}.*[a-z]/.test(k)&&!/^F{3}/.test(k))st.left.set(k,(st.left.get(k)||0)+1);return}
    // the bracketed numbers of the Vita version are authoritative
    const q=k.match(/\[[^\]]*\d[^\]]*\]$/),w=r.toString('latin1').match(/\[[^\]]*\d[^\]]*\]$/);
    if(q&&w&&/^\[[A-Z0-9&+\-%\/, ]+\]$/.test(q[0])&&!/[\xa0-\xdf]/.test(w[0]))r=Buffer.concat([r.subarray(0,w.index),Buffer.from(q[0])]);
    if(r.length>Math.max(t.length,30)*1.6)st.long.push(k.slice(0,30)+' '+t.length+'>'+r.length);
    out.push(b.subarray(p,x.s),pre,r);p=x.e;st.strs++});
  out.push(b.subarray(p));return Buffer.concat(out)}
const save=(f,b)=>{fs.mkdirSync(path.dirname(O+'/'+f),{recursive:true});fs.writeFileSync(O+'/'+f,b)};
for(const [v] of pairs){const f='battle/dat/'+v,b=fs.readFileSync(V+f);save(f,tr(b,per.get(v),M.strings(b,false)));st.files++}
// battle scripts: in place
const L=rows('battle_lines.txt').sort((a,b)=>b[0].length-a[0].length),ms=new Set(pairs.map(p=>p[0]));
for(const f of fs.readdirSync(V+'battle/dat')){if(ms.has(f))continue;const b=Buffer.from(fs.readFileSync(V+'battle/dat/'+f));let n=0;
  for(const [en,ru] of L){let i=0;while((i=b.indexOf(en,i,'latin1'))>=0){let e=i+en.length;while(b[e]===0x20)e++;
    if(b[e]===0){const r=uni(ru);if(r.length>e-i){console.log('LINE TOO LONG',f,en,r.length-(e-i));}else{Buffer.concat([r,Buffer.alloc(e-i-r.length,0x20)]).copy(b,i);n++}}
    i=e}}
  if(n){save('battle/dat/'+f,b);st.lines+=n}}
// monster notebook: an archive of monster files (u32 offsets?) - see conv_note.js
module.exports={tr,best,MAN};
const nb=fs.readFileSync(V+'monsnote/monsnote.dt2');
if(process.env.NOTE!=='0')require('./conv_note.js')(nb,tr,save,per);
console.log(st.files,'files',st.strs,'strings',st.lines,'battle lines, left',[...st.left].map(x=>x[0].slice(0,50)+':'+x[1]).join(' ; '));console.log('long',st.long.join(' ; '));
