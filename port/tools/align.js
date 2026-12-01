// Monotonic alignment (Needleman-Wunsch) of Vita mbin entries with PC script entries
const {chunks,plain,codeLen}=require('./msg_lib.js');
function feat(text,chr,op,sjis){
  const cs=chunks(text,sjis),faces=[],items=[],icons=[];
  for(const m of text.toString('latin1').matchAll(/#(\d+)F/g))if(faces[faces.length-1]!==+m[1])faces.push(+m[1]);
  for(let i=0;i<text.length;){const l=codeLen(text,i);if(text[i]===0x1f)items.push(text.readUInt16LE(i+1));i+=l||1}
  const p=plain(text).toString('latin1').replace(/\s+/g,' ').trim();
  return {op,chr,faces,items:items.join(),n:cs.length,pages:text.filter(c=>c===3).length,len:p.length,
    nums:(p.match(/\d+/g)||[]).join(),q:(p.match(/\?/g)||[]).length,ex:(p.match(/!/g)||[]).length,end:/[.!?"')]/.test(p.slice(-1))?p.slice(-1):''};
}
// cmap: learned Vita chr -> PC chr map (NPC ids are sometimes numbered differently)
function score(v,p,cmap){
  let s=0;
  if(v.op!==p.op)s-=v.op===0x5c||p.op===0x5c?4:2.5;
  if(v.op!==0x54&&p.op!==0x54)s+=(cmap&&cmap.has(v.chr)?cmap.get(v.chr)===p.chr:v.chr===p.chr)?2:(cmap&&!cmap.has(v.chr)||v.chr<0x100&&!cmap)?-1:-4;
  if(v.items||p.items)s+=v.items===p.items?4:-6;
  if(v.faces.length||p.faces.length){const a=new Set(v.faces),b=new Set(p.faces);let c=0;for(const x of a)if(b.has(x))c++;const r=c/Math.max(a.size,b.size);s+=r*4-1.5}
  s+=v.n===p.n?1:-Math.min(3,Math.abs(v.n-p.n));
  s+=v.pages===p.pages?.5:-.5;
  const lr=Math.abs(Math.log((p.len+6)/(v.len+6)));s+=.8-lr*3;
  if(v.nums||p.nums)s+=v.nums===p.nums?1:-.7;
  s-=Math.min(1,Math.abs(v.q-p.q)*.4)+Math.min(1,Math.abs(v.ex-p.ex)*.2);
  if(v.q&&v.q===p.q)s+=.5;
  return s;
}
function align(V,P,GAP=.4){
  const first=nw(V,P,GAP,null);const cnt=new Map();
  first.res.forEach((j,i)=>{if(j<0||first.sc[i]<1||V[i].op===0x54)return;const c=V[i].chr;if(!cnt.has(c))cnt.set(c,new Map());const m=cnt.get(c);m.set(P[j].chr,(m.get(P[j].chr)||0)+1)});
  const cmap=new Map();for(const[c,m]of cnt)cmap.set(c,[...m].sort((a,b)=>b[1]-a[1])[0][0]);
  return nw(V,P,GAP,cmap);
}
function nw(V,P,GAP,cmap){
  const n=V.length,m=P.length,W=m+1,D=new Float64Array((n+1)*W),T=new Uint8Array((n+1)*W);
  for(let i=1;i<=n;i++){D[i*W]=-GAP*i;T[i*W]=1}for(let j=1;j<=m;j++){D[j]=-GAP*j;T[j]=2}
  for(let i=1;i<=n;i++)for(let j=1;j<=m;j++){
    const a=D[(i-1)*W+j-1]+score(V[i-1],P[j-1],cmap),b=D[(i-1)*W+j]-GAP,c=D[i*W+j-1]-GAP;
    let t=0,x=a;if(b>x){x=b;t=1}if(c>x){x=c;t=2}D[i*W+j]=x;T[i*W+j]=t}
  const res=new Array(n).fill(-1),sc=new Array(n).fill(0);let i=n,j=m;
  while(i>0||j>0){const t=T[i*W+j];if(t===0){res[i-1]=j-1;sc[i-1]=score(V[i-1],P[j-1],cmap);i--;j--}else if(t===1)i--;else j--}
  return {res,sc};
}
module.exports={feat,score,align};
