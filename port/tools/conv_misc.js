// t_fish (fishing duel lines) and t_shop (monument names).   Usage: node conv_misc.js <out text dir>
const fs=require('fs');const {toSjis}=require('./sjis.js');const V='vita/data/data_3rd/text/',O=process.argv[2];fs.mkdirSync(O,{recursive:true});
const uni=s=>Buffer.concat([...s].map(c=>c==='/'?Buffer.from([1]):toSjis(c)));
const FISH=`Итак, какую удочку мне взять?
А что насчёт наживки?
Вот так!
Поехали!
Забрасываю!
Неплохо!
Проще простого!
Ого! Вот это рыбина!
Ч-что-о-о?!
У-упс... Наверное, нервы шалят.
Блин... Почти получилось!
Интересно, как там дела у соперника?
Хм... Интересно, как там дела/у соперника?
Рано радуетесь! Я только начала!
Отлично! Нужно не упустить/этот шанс!
Хмпф... Неплохо. Но я могу лучше!
Надо действовать медленно и верно.
Хмпф!
Хах!
Ха!
Хороший улов!
Довольно неплохо!
Видали? Я выложился на полную/и получил всё!
Н-не может быть...
Этого не может быть...
...Что?
О, впечатляет. С вами нельзя/терять бдительность.
Хи-хи. Тише едешь - дальше будешь.
Забрасываю!
Иди ко мне!
Вперёд!
Хи-хи. Поймать такую рыбу - пустяк!
О-хо-хо-хо! Взгляните хорошенько!
О-хо-хо-хо! Теперь вы видите,/на что я способна?
Э-этого не может быть!
Только не это!
Н-невозможно...
Хм... Вижу, соперник весьма умел.
Ха-ха-ха! Вот мой шанс!
Хах!
Хмпф!
Ха-а-ах!
Ха-ха-ха! Не могу сдержать смех!
Иного я от себя и не ждал!
Иди ко мне, мой рыбий друг!
К-какой невыносимый стыд...
Э-это унизительно...
Какое постыдное зрелище...`.split('\n');
{const b=fs.readFileSync(V+'t_fish._dt');const A=0x1e28,S=b.readUInt16LE(A);const ps=[];for(let i=A;i<S&&b.readUInt16LE(i)>=S;i+=2)ps.push(b.readUInt16LE(i));
  const uq=[...new Set(ps)].sort((x,y)=>x-y),map=new Map(),out=[];let off=S,k=0;
  uq.forEach((p,i)=>{const e=i+1<uq.length?uq[i+1]:b.length;let raw=b.subarray(p,e);const t=raw.toString('latin1');
    if(/[A-Za-z]{2}/.test(t.replace(/#\d+[A-Z]/g,''))){const c=t.match(/^(?:#\d+[A-Z])*/)[0];const z=t.indexOf('\x02');raw=Buffer.concat([Buffer.from(c),uni(FISH[k++]),raw.subarray(z)])}
    map.set(p,off);out.push(raw);off+=raw.length});
  if(k!==FISH.length)throw new Error('fish '+k+' != '+FISH.length);
  const h=Buffer.from(b.subarray(0,S));ps.forEach((p,i)=>h.writeUInt16LE(map.get(p),A+2*i));fs.writeFileSync(O+'/t_fish._dt',Buffer.concat([h,...out]));console.log('t_fish',k,ps.length)}
{const b=Buffer.from(fs.readFileSync(V+'t_shop._dt'));let n=0;const R=[['Base - Monument','Главн. монумент'],['Shadow Monument','Тёмный монумент'],['Base - Tree','База: древо'],['Monument','Монумент']];
  for(const [a,r] of R){let i=0;while((i=b.indexOf(a+'\0',i,'latin1'))>=0){const q=uni(r);if(q.length!==a.length)throw new Error(r);q.copy(b,i);n++;i+=a.length}}
  fs.writeFileSync(O+'/t_shop._dt',b);console.log('t_shop',n)}
