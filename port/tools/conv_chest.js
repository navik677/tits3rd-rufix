// Treasure-chest messages: inline texts (opcode FE, "07 05 ..." ) inside Vita scenario/2/*.bin.  The PC русик has the same
// chests in the same order (opcode 54); pair them, re-wrap, write in place.  Longer texts are moved to the end of the file:
//   FE <text> 02 00 <next>   ->   03 <u16 blob>            blob: FE <ru> 02 00 03 <u16 next>
// Shorter ones skip the rest with the same goto (03 <u16>).
const {conv}=require('./conv_msg.js'),{map}=require('./dec.js'),{toSjis}=require('./sjis.js'),W=require('./wrap.js');
const C=14,LIMIT=[58*C,60*C,62*C],MAXL=4;
// texts whose PC counterpart is missing or is not a chest phrase (keyed by the start of the English text)
const MAN=[['We need to talk','Нам надо поговорить.'],["I'm gonna have to start charging",'Так я скоро начну брать плату за вход!'],['My favorite character is Chester','Мой любимый персонаж - Честер из "Ys: The Oath in Felghana".'],
  ['This chest is empty, but it smells pleasantly','Сундук пуст, но из него приятно пахнет мятой.'],['The cute chest is empty','Милый сундук пуст... но всё равно милый.'],['Monsters appeared!','На вас напали монстры!']];
const uni=s=>Buffer.concat([...s].map(c=>c==='/'?Buffer.from([1]):toSjis(c)));
function scan(b,i,sj){const s=i;while(i<b.length){const c=b[i];if(c===0)return i>s&&b[i-1]===2?i:-1;if(c===7){i+=2;continue}if(c===0x1f){i+=3;continue}
  if(sj&&((c>=0x81&&c<=0x9f)||c>=0xe0)){i+=2;continue}if(c<0x20&&c!==1&&c!==2&&c!==3)return -1;i++}return -1}
const read=(b,op,sj)=>{const r=[];for(let i=0xa0;i<b.length;i++)if(b[i]===op&&((b[i+1]===7&&b[i+2]===5)||(op===0xfe&&b.toString('latin1',i+1,i+7)==='Found '))){const e=scan(b,i+1,sj);if(e>0){r.push({at:i,e,t:b.subarray(i+1,e)});i=e}}return r};
const uniPC=t=>{let o='';for(let i=0;i<t.length;i++){const c=t[i];if(c===7)i++;else if(c===0x1f)i+=2;else if(c===1)o+='/';else if(map[c])o+=map[c];else if(c>=0x20&&c<0x7f)o+=String.fromCharCode(c)}return o};
const item=t=>{const k=t.indexOf(0x1f);return k<0?-1:t.readUInt16LE(k+1)};
const num=t=>(t.match(/[\[(]\d+\/\d+/)||[''])[0].replace('(','[');
function align(A,B){
  const score=(a,b)=>{if(a.F!==b.F)return -9;if(a.F)return a.id===b.id?4:1.2;const x=num(a.s),y=num(b.s);if(x||y)return x===y?6:-4;
    if(/^(The )?chest is empty/i.test(a.s)!==/^Сундук пуст/.test(b.s))return -3;
    return 2-Math.abs(Math.log(a.s.length/b.s.length))*1.6+(/\?/.test(a.s)===/\?/.test(b.s)?.3:-.3)+(/!/.test(a.s)===/!/.test(b.s)?.3:-.3)};
  const n=A.length,m=B.length,T=[...Array(n+1)].map(()=>new Float64Array(m+1)),K=[...Array(n+1)].map(()=>new Uint8Array(m+1));
  for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){if(!i&&!j)continue;let v=-1e9,k=0;
    if(i&&j){const z=T[i-1][j-1]+score(A[i-1],B[j-1]);if(z>v){v=z;k=1}}
    if(i&&T[i-1][j]-1>v){v=T[i-1][j]-1;k=2}if(j&&T[i][j-1]-.4>v){v=T[i][j-1]-.4;k=3}T[i][j]=v;K[i][j]=k}
  const R=new Map();for(let i=n,j=m;i||j;){const k=K[i][j];if(k===1){i--;j--;R.set(A[i],B[j])}else if(k===2)i--;else j--}
  return R}
const stat={found:0,full:0,msg:0,moved:0,left:[],tall:[],wide:0,uni:0};
const END=Buffer.from([0x81,0x42,2]);                        // every text ends with 。+ key wait
const col=x=>Buffer.concat([Buffer.from([7,5]),x]);
function wrap(body,tag){ // body: converted bytes, 01 = line break (soft: re-flow when too wide)
  let ls=W.lines(body);
  if(ls.some(l=>W.width(l)>LIMIT[0])||ls.length>MAXL){const j=Buffer.concat(ls.flatMap((l,i)=>i?[Buffer.from(' '),l]:[l]));
    for(const L of LIMIT){ls=W.wrapPara(j,L);if(ls.length<=MAXL)break}}
  if(ls.length>MAXL)stat.tall.push(tag+' '+ls.length);
  return Buffer.concat(ls.flatMap((l,i)=>i?[Buffer.from([1]),l]:[l]))}
function patch(b,f,pcb){ // -> new file bytes
  const V=read(b,0xfe,true).filter(x=>/[A-Za-z]{3}/.test(x.t.toString('latin1')));if(!V.length)return b;
  const en=x=>x.t.toString('latin1').replace(/\x07./gs,'').replace(/\x1f../gs,'').replace(/\x81B|\x02/g,'').replace(/\s+/g,' ').trim();
  const A=V.map(x=>({x,F:/Found /.test(en(x))?(/chest/.test(en(x))?2:1):0,id:item(x.t),s:en(x)}));
  const B=(pcb?read(pcb,0x54,false):[]).map(x=>{const s=uniPC(x.t).trim();return {x,F:/^Найден/.test(s)?(/вместимости|нет мест|, но/.test(s)?2:1):0,id:item(x.t),s}}).filter(o=>!/^Дверь/.test(o.s));
  const R=align(A,B);const out=[Buffer.from(b)];let end=b.length;const D=out[0];
  for(const a of A){let t;const it=a.id>=0?Buffer.from([0x1f,a.id&255,a.id>>8]):null;
    if(a.F===1){t=col(Buffer.concat([uni('Найдено: '),it,Buffer.from([7,5]),uni('.')]));stat.found++}
    else if(a.F===2){t=col(Buffer.concat([uni('Найдено: '),it,Buffer.from([7,5]),uni('.'),Buffer.from([1,7,5]),uni('Но в сумке нет места, пришлось оставить.')]));stat.full++}
    else{const m=MAN.find(([k])=>a.s.startsWith(k)),q=R.get(a);
      if(m)t=uni(m[1]);else if(/^The chest is empty\.$/.test(a.s))t=uni('Сундук пуст.');
      else if(q){let y=q.x.t;y=y.subarray(0,y.length-1);const z=[];for(let i=0;i<y.length;i++){if(y[i]===7){i++;continue}if(y[i]===0x1f){i+=2;continue}z.push(y[i])}
        t=conv(Buffer.from(z.filter((c,i)=>true)))}
      else{stat.left.push(f+' '+a.s);continue}
      t=Buffer.concat([col(wrap(t,f+' '+a.s.slice(0,40))),Buffer.from([7,0])]);stat.msg++}
    t=Buffer.concat([t,END]);const at=a.x.at,e=a.x.e,next=e+1,room=e-(at+1); // text bytes available before the closing 00
    if(next+0x10>0xffff)throw new Error('offset');
    if(t.length===room)t.copy(D,at+1);
    else if(t.length+3<=room){t.copy(D,at+1);D[at+1+t.length]=0;D[at+2+t.length]=3;D.writeUInt16LE(next,at+3+t.length)}
    else if(t.length<room){Buffer.concat([t.subarray(0,-3),Buffer.alloc(room-t.length,0x20),END]).copy(D,at+1)}
    else{if(end+t.length+5>0xffff){stat.left.push('NO SPACE '+f+' '+a.s);continue}
      D[at]=3;D.writeUInt16LE(end,at+1);const blob=Buffer.concat([Buffer.from([0xfe]),t,Buffer.from([0,3,next&255,next>>8])]);out.push(blob);end+=blob.length;stat.moved++}}
  return Buffer.concat(out)}
module.exports={patch,stat,read,scan};
