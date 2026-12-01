// Match every Vita msg entry with a PC русик entry. Result: Map file -> {mbin, E:[parsed], pc:[entry|null], score:[]}
const fs=require('fs');const {parseMbin,parseEntry,plain,chunks}=require('./msg_lib.js');
const pcDialogs=require('./pc_dialogs.js');const {feat,align}=require('./align.js');
const V='vita/data/data_3rd/msg/',P='ru_pc_dec/ED6_DT21/',OP={1:0x5b,2:0x5c,3:0x54};
// Vita files that correspond to several PC scripts (big scripts are split differently)
const GROUPS=[['E1000'],['M7408'],['T4206'],['U7000'],['U7002'],['U7003']];
const stem=n=>n.replace(/_\d+$/,'');
function matchAll(){
  const pcFiles=new Map();for(const f of fs.readdirSync(P))pcFiles.set(f.replace(/ /g,'').split('.')[0].toUpperCase(),P+f);
  const vFiles=fs.readdirSync(V).filter(f=>f.endsWith('.mbin')).sort();
  const groups=new Map();
  for(const f of vFiles){const n=f.slice(0,-5).toUpperCase(),k=GROUPS.some(g=>g[0]===stem(n))?stem(n):n;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(f)}
  const out=new Map();
  for(const [k,fs_] of groups){
    const multi=GROUPS.some(g=>g[0]===k);
    const pn=[...pcFiles.keys()].filter(x=>multi?stem(x)===k:x===k).sort();
    const pc=pn.flatMap(x=>pcDialogs(fs.readFileSync(pcFiles.get(x))).map(d=>({...d,file:x})));
    const items=[];
    for(const f of fs_){const m=parseMbin(fs.readFileSync(V+f));const E=m.ents.map((e,i)=>parseEntry(e,m.kinds[i]));
      out.set(f,{mbin:m,E,pc:new Array(m.n).fill(null),score:new Array(m.n).fill(0)});E.forEach((e,i)=>items.push({f,i,e,op:m.kinds[i]===3&&e.chr!==0xff?0x5b:OP[m.kinds[i]]}))}
    const vf=items.map(x=>feat(x.e.text,x.e.chr,x.op,true)),pf=pc.map(x=>feat(x.c,x.chr,x.op,false));
    let vi=items.map((_,i)=>i),pi=pc.map((_,i)=>i);
    for(let pass=0;pass<4&&vi.length&&pi.length;pass++){ // later passes: leftovers (blocks stored in a different order)
      const {res,sc}=align(vi.map(i=>vf[i]),pi.map(j=>pf[j]));
      const MIN=pass?1.5:-1;const uv=new Set(),up=new Set();
      res.forEach((j,a)=>{if(j<0||sc[a]<MIN)return;const it=items[vi[a]],o=out.get(it.f);o.pc[it.i]=pc[pi[j]];o.score[it.i]=sc[a];uv.add(vi[a]);up.add(pi[j])});
      if(!uv.size)break;vi=vi.filter(i=>!uv.has(i));pi=pi.filter(j=>!up.has(j));
    }
  }
  chunkAlign(out.get('e1000.mbin'),148,['E1000','E1000_1'],pcFiles);
  return out;
}
// Long narrated documents are paged differently on Vita: align them chunk by chunk (one chunk = one voiced sentence)
function chunkAlign(o,from,pcNames,pcFiles){
  const {map}=require('./dec.js');const V=[],Q=[];
  o.E.forEach((e,i)=>{if(i<from||e.chr!==0xff)return;chunks(e.text,true).forEach((c,k)=>V.push({i,k,len:plain(c.body).length,d:(plain(c.body).toString('latin1').match(/\d+/g)||[]).join()}))});
  for(const n of pcNames)for(const d of pcDialogs(fs.readFileSync(pcFiles.get(n))))if(d.op===0x54)for(const c of chunks(d.c))Q.push({body:c.body,len:plain(c.body).length,d:(plain(c.body).toString('latin1').match(/\d+/g)||[]).join(),t:[...c.body].map(x=>map[x]||'').join('')});
  const st=Q.findIndex(q=>q.t.startsWith('Закрытый'));Q.splice(0,st);
  const n=V.length,m=Q.length,W=m+1,D=new Float64Array((n+1)*W),T=new Uint8Array((n+1)*W),G=.6;
  for(let i=1;i<=n;i++){D[i*W]=-G*i;T[i*W]=1}for(let j=1;j<=m;j++){D[j]=-G*j;T[j]=2}
  for(let i=1;i<=n;i++)for(let j=1;j<=m;j++){const a=V[i-1],b=Q[j-1];const s=1-2.5*Math.abs(Math.log((a.len+8)/(b.len+8)))+(a.d||b.d?(a.d===b.d?2:-.5):0);
    let x=D[(i-1)*W+j-1]+s,t=0;if(D[(i-1)*W+j]-G>x){x=D[(i-1)*W+j]-G;t=1}if(D[i*W+j-1]-G>x){x=D[i*W+j-1]-G;t=2}D[i*W+j]=x;T[i*W+j]=t}
  const mt=new Array(n).fill(null);let i=n,j=m;const extra=[];
  while(i>0||j>0){const t=T[i*W+j];if(t===0){mt[i-1]=[j-1];i--;j--}else if(t===1)i--;else{extra.push(j-1);j--}}
  for(const j of extra.reverse()){let k=-1;for(let q=0;q<n;q++)if(mt[q]&&mt[q][0]<j)k=q;if(k>=0)mt[k].push(j)}
  o.pcChunks=[];
  V.forEach((v,q)=>{(o.pcChunks[v.i]=o.pcChunks[v.i]||[])[v.k]=mt[q]?mt[q].map(x=>Q[x].body):null});
  o.pcChunks.forEach((c,i)=>{if(!c.some(x=>x))o.pcChunks[i]=undefined});
}
module.exports={matchAll};
