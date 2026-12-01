// Patch Vita scenario/2/*.bin: NPC/place names (list at the end of the file, free size) and choice menus
// (inside the code, so the replacement must not be longer than the original; padded with spaces).
// Usage: node conv_scen.js <outDir>
const fs=require('fs'),path=require('path');
const {conv}=require('./conv_msg.js'),{toSjis}=require('./sjis.js'),{matchAll}=require('./match_all.js');
const CH=require('./conv_chest.js');
const VD='vita/data/data_3rd/scenario/2/',PD='ru_pc_dec/ED6_DT21/',O=process.argv[2];
const TAG=Buffer.from('@FileName\0');
const {map}=require('./dec.js');
// speaker titles that must fit into the original length
const TITLES={'Cross':'Кросс','Ein Selnate':'Айн Селнат','Elder Girl':'Старшая','Jack':'Джек','Boy':'Он','Halle':'Халле','Synthesized Voice':'Синтезир. голос','Girl':'Дева','Hushed Voice':'Тихий голос','Owner':'Босс','Younger Girl':'Младшая',
'Female Voice':'Жен. голос','Man\'s Voice':'Муж. голос','Julia':'Джули','Sixth Anguis':'6-й Ангуис','Fourth Anguis':'4-й Ангуис','First Anguis':'1-й Ангуис','Everyone':'Все','Etta':'Этта','Adje':'Аджи','Quatre':'Катр','Customer':'Клиент','Black-Haired Boy':'Черноволосый','Familiar Woman':'Знакомая дама',
'Rufina\'s Voice':'Голос Руфины','Zin':'Зин','Silver-Haired Youth':'Седовласый юноша','Baby':'Дитя','Familiar Man':'Знакомый','Unkempt Man':'Неопрятный','Unkept Man':'Неопрятный','Crew Members':'Экипаж','Female Ghost':'Призрак','Priest':'Пастор','Masked Person':'Некто в маске','Loud Voice':'Крик','Unpleasant Voice':'Неприятный голос','Girl\'s Voice':'Голос девы',
'Masked Gentleman':'Человек в маске','Lord of Phantasma':'Лорд Фантазма','Young Boy':'Мальчик','Mysterious Boy':'Странный юнец','Freckled Girl':'Веснушчатая','Queen Alicia':'Алисия','Younger Girl\'s Voice':'Голос младшей','Elder Girl\'s Voice':'Голос старшей','Strange Monster':'Странный монстр','Blue-Haired Jaeger':'Синевласый егерь','Mysterious Voice':'Странный голос','Husky Voice':'Хрип','Host':'Хост',
'Former Sky Bandits':'Экс-бандиты','Boy\'s Voice':'Голос','Man':'Муж','Cheery Voice':'Голос','Eloquent Young Man':'Краснобай','Children':'Дети','Young Girl':'Девочка','First Years':'Новички','Engineer':'Техник','Researcher':'Учёный','Woman':'Дама','Woman in White':'Дама в белом','Lt. Col. Cid':'Сид','Soldiers':'Солдаты','Strange Man':'Чужак','Princess Klaudia':'Клаудия','Male Voice':'Муж. голос'};
const PLACES={'Krone Trail - Checkpoint':'Перевал Кроне - Застава','West Bose Highway':'Западный Бозский тракт','Mercia Orphanage':'Приют Мерсия','Ruan - Mayor\'s Residence':'Руан - Особняк мэра','Tratt Plains Road':'Дорога равнины Тратт','Ritter Roadway':'Тракт Риттер','Zeiss Landing Port':'Зейсс - Аэропорт','Zeiss - City Block':'Зейсс - Жилой квартал',
'Osbourne':'Осборн','Strange Monster':'Странный монстр','Ancient Dragon':'Древний дракон','Elise':'Элиза','Vince':'Винс','Ren':'Рен','Alan':'Алан','Luke':'Люк','Pat':'Пат','Claire':'Клэр','Elger':'Элгер','Father Divine':'Отец Дивайн','Ridge':'Ридж','Bloom':'Блум','Yuni':'Юни','Melders':'Мелдерс','Freddy':'Фредди','Paddington':'Паддингтон','Densel':'Денсел','Tabitha':'Табита','Mine Chief Gaton':'Гатон','Ida':'Ида','Aryll':'Арилл','Maggy':'Мэгги','Verne':'Верн','Radford':'Рэдфорд','Chere':'Шер','Will':'Уилл','Warner':'Уорнер','Zosimov':'Зосимов','Middle Aged Man':'Мужчина','Middle Aged Woman':'Женщина','Young Noblewoman':'Юная аристократка','Noble Girl':'Аристократка','Sender':'Сендер','Butler Dario':'Дворецкий Дарио','Steward Gilbert':'Управляющий Гилберт','Knowles':'Ноулз','Cosimo':'Козимо','Bruno':'Бруно','Priam':'Приам','Irene':'Ирен','Rehmann':'Реманн','Fate':'Фейт'};
const MENU=`
Yes|No => Да|Нет
Yes |No => Да|Нет
Restore HP/EP|Shop|Synthesize Quartz|End => Лечение HP/EP|Магазин|Синтез кварца|Уйти
Explore the Third Plane|Restore HP/EP|Shop|Synthesize Quartz|End => Исследовать 3-й план|Лечение HP/EP|Магазин|Синтез кварца|Уйти
Unleash Sealing Stone|Restore HP/EP|Shop|Synthesize Quartz|End => Снять печать камня|Лечение HP/EP|Магазин|Синтез кварца|Уйти
Start|Rules|Quit => Начать|Суть|Уйти
Return to Original Position|Cancel => Вернуть в исходное место|Отмена
Rest|Leave => Отдых|Уйти
Rest|Cancel => Отдых|Нет
Rest|Don't Rest => Отдохнуть|Уйти
Rest|Share Food|Cancel => Отдых|Поесть|Отмена
Touch the Monument|Step Away => Коснуться монумента|Уйти
Touch the monument|Step away => Коснуться монумента|Уйти
Push to the Right|Push to the Left|Cancel => Толкнуть вправо|Толкнуть влево|Отмена
[Guild Lodge]|[Balstar Channel] => [Дом гильдии]|[Канал Балстар]
[Guild Lodge]|[Balstar Channel]|[Saint-Croix Forest] => [Дом гильдии]|[Канал Балстар]|[Лес Сен-Круа]
[Guild Lodge]|[Balstar Channel]|[Saint-Croix Forest]|[Grimsel Fortress] => [Дом гильдии]|[Канал Балстар]|[Лес Сен-Круа]|[Форт Гримзель]
Guild Lodge|Balstar Channel => Дом гильдии|Канал Балстар
Guild Lodge|Balstar Channel|Saint-Croix Forest => Дом гильдии|Канал Балстар|Лес Сен-Круа
Guild Lodge|Balstar Channel|Saint-Croix Forest|Grimsel Fortress => Дом гильдии|Канал Балстар|Лес Сен-Круа|Форт Гримзель
Climb Up|Don't Climb => Подняться|Уйти
Try Again|Leave Door => Ещё раз|Покинуть
Continue|Leave Door => Дальше|Покинуть
Lower Lever|Cancel => Опустить|Отмена
Operate Lever|Do Nothing => Нажать рычаг|Не трогать
Use Red Cardkey|Do Nothing => Красная карта|Ничего
Use Red Cardkey|Use Green Cardkey|Do Nothing => Красная карта|Зелёная карта|Ничего
Use Red Cardkey|Use Green Cardkey|Use Blue Cardkey|Do Nothing => Красная карта|Зелёная карта|Синяя карта|Ничего
Drink|Refrain => Пить|Не пить
Use C-02 Key|Cancel => Ключ C-02|Отмена
Use B-01 Key|Cancel => Ключ B-01|Отмена
Use C-01 Key|Cancel => Ключ C-01|Отмена
Use C-03 Key|Cancel => Ключ C-03|Отмена
Use Key|Don't => Ключ|Уйти
Use Security Card|Do nothing => Карта доступа|Не трогать
Save|Proceed => Сохр.|Дальше
Buy Ingredients|End => Купить продукты|Нет
Play|Quit => Игра|Нет
Join|Quit => Войти|Нет
Start From the Beginning|Start From Jack's Appearance => Начать с начала|Начать с появления Джека
Lower Difficulty and Try Again|Try Again Without Lowering Difficulty|Leave => Снизить сложность и повторить|Повторить с той же сложностью|Уйти
Lower Difficulty and Try Again |Try Again Without Lowering Difficulty|Leave => Снизить сложность и повторить|Повторить с той же сложностью|Уйти
Open Door|Don't Open => Открыть|Не открыв.
Open the Door|Step Away => Открыть дверь|Уйти
Open|Don't Open => Открыть|Уйти
View Part 1|View Part 2|Quit => Часть 1|Часть 2|Уйти
View Part 1|Quit => Часть 1|Уйти
Start Exploring|Prepare First => Начать поиски|Готовиться
Golden Road (Kevin)|Silver Road (Ries) => Золотой путь: Кевин|Серебряный: Риз
Fight|Don't => Бой|Отказ
Fight|Don't Fight => Бой|Не драться
Change Equipment|Reorganize Party|Proceed => Сменить снаряжение|Сменить отряд|Дальше
Modify Equipment|Proceed => Снаряжение|Дальше
Bridge|Conference Room|Medical Room|Do Nothing => Мостик|Зал совещаний|Медпункт|Остаться
Start from beginning|Skip introduction => Начать с начала|Пропустить пролог
Visit Elissa First|Visit Tio First|Check for New Sneakers => Сначала к Элиссе|Сначала к Тио|Посмотреть кроссовки
Go and See Elissa First|Hurry to Tio's House => Сначала зайти к Элиссе|Поспешить к Тио
Call Out|Do Nothing => Позвать|Молчать
Stay Here|Go Back => Остаться|Уйти
[ B1 ]|[Cancel] => [ B1 ]|[Отмена]
[ 1F ]|[ B1 ]|[Cancel] => [ 1F ]|[ B1 ]|[Отмена]
[ 2F ]|[ 1F ]|[ B1 ]|[Cancel] => [ 2F ]|[ 1F ]|[ B1 ]|[Отмена]
[ 3F ]|[ 2F ]|[ 1F ]|[ B1 ]|[Cancel] => [ 3F ]|[ 2F ]|[ 1F ]|[ B1 ]|[Отмена]
[ 4F ]|[ 3F ]|[ 2F ]|[ 1F ]|[ B1 ]|[Cancel] => [ 4F ]|[ 3F ]|[ 2F ]|[ 1F ]|[ B1 ]|[Отмена]
[ 5F ]|[ 4F ]|[ 3F ]|[ 2F ]|[ 1F ]|[ B1 ]|[Cancel] => [ 5F ]|[ 4F ]|[ 3F ]|[ 2F ]|[ 1F ]|[ B1 ]|[Отмена]
[ RF ]|[ 5F ]|[ 4F ]|[ 3F ]|[ 2F ]|[ 1F ]|[ B1 ]|[Cancel] => [ RF ]|[ 5F ]|[ 4F ]|[ 3F ]|[ 2F ]|[ 1F ]|[ B1 ]|[Отмена]
[Central Factory] => [Гл. фабрика]
[Establishment]|[Universal Tech]|[Related Topics] => [Основание]|[Технологии]|[Прочие темы]
[Orbments]|[Crystal Circuits]|[Septium]|[Airships]|[Orbal Weaponry]|[Tactical Orbments]|[Bracer Guild Sign] => [Орбменты]|[Кристаллы]|[Септий]|[Корабли]|[Оружие]|[Боевые орбменты]|[Знак гильдии]
[Orbments]|[Crystal Circuits]|[Septium]|[Airships]|[Orbal Weaponry]|[Tactical Orbments] => [Орбменты]|[Кристаллы]|[Септий]|[Корабли]|[Оружие]|[Боевые орбменты]
[Combustion Engine]|[Gasoline]|[Haulage Vehicle] => [Двигатель]|[Бензин]|[Грузовик]
Talk|Take Off on the Arseille|Leave => Беседа|Взлёт на "Арсейле"|Уйти
Talk|Forge a Weapon Using Zemurian Ore|Leave => Беседа|Создать оружие из земурита|Уйти
Talk|Take Off on the Arseille|Forge a Weapon Using Zemurian Ore|Leave => Беседа|Взлёт на "Арсейле"|Создать оружие из земурита|Уйти
Read|Back Away Slowly => Читать|Тихо уйти
[Chapters 1-6]|[Chapters 7-Finale] => [Главы 1-6]|[Главы 7-Финал]
Read Ch1 - Ch11|Read Ch12 - Finale => Главы 1-11|Главы 12-Финал
Early 1202 - Mid 1202|Late 1202 - Early 1203 => Начало-сер. 1202|Конец 1202-1203
Late 1202 - Early 1203 => Конец 1202-1203
Early 1202 - Mid 1202 => Начало-сер. 1202
Normal Arena|Hard Arena => Обычная|Сложная
Orbal Gun - Exia Ray|One-Handed Sword - Lucius' Sword|Two-Handed Sword - Testarossa|Orbal Cannon - Meltdown Buster|Gauntlets - Tetra Monster|Katana - Shunpuu|Orbal Gun - Masquerader|One-Handed Sword - Divine Nova|Two-Handed Sword - Dino Fossil|Katana - Houkiboshi|Scythe - Nemesis Ripper|Cancel => @@
Plan Overview => Обзор плана
Effective Radius => Радиус действия
Autonomous Combat Ability => Автономный бой
Dimensions => Габариты
Height/Weight => Рост/Вес
Armaments => Оружие
Armor Material => Броня
Current Progress => Ход работ
New Engines => Двигатели
Actuators => Приводы
Main Armaments => Вооружение
Control System => Управление
Experiment Results => Итоги опытов
Test Results => Итоги теста
Future Development => Развитие
`.trim().split('\n').map(l=>l.split(' => '));
// word-level fallback for the remaining (reading) menus: applied per item, must not grow
const WORDS=[[/^(\[?)Read Chapter Finale/,'$1Финал'],[/^(\[?)Read Finale/,'$1Финал'],[/^(\[?)Read Chapter /,'$1Глава '],[/^Read Special/,'Спецвыпуск'],[/^Read Issue /,'Выпуск '],[/^\[Cancel\]/,'[Отмена]'],[/^Cancel$/,'Отмена'],[/^Leave$/,'Уйти'],
  [/^Read 'Kitty-Talk for Dummies'/,'"Кошачий для чайников"'],[/^Read 'The Erbe Woodpecker'/,'"Дятел перевала Эрбе"'],[/^Read 'Hertz's Adventure (I+)'/,'"Приключения Герца $1"'],[/^Read '31 Cypress Trees'/,'"31 кипарис"'],[/^Read 'From Fat to Fit'/,'"Худеем легко"'],
  [/^Read 'Hundred Days War'/,'"Стодневная война"'],[/^Read 'Ruan Economics (I+)'/,'"Экономика Руана $1"'],[/^Read 'Septium Optic Annals'/,'"Оптика септия"'],
  [/One-Handed Sword - /,'Меч - '],[/Two-Handed Sword - /,'Двуручный меч - '],[/Orbal Gun - /,'Орб. пушка - '],[/Orbal Cannon - /,'Пушка - '],[/Gauntlets - /,'Перчатки - '],[/Scythe - /,'Коса - '],[/Katana - /,'Катана - ']];
const menuMap=new Map(MENU.filter(m=>m[1]!=='@@'));
const enc=s=>Buffer.concat([...s].map(toSjis));
function main(){
  fs.mkdirSync(O,{recursive:true});
  const pc=new Map();for(const f of fs.readdirSync(PD))pc.set(f.replace(/ /g,'').split('.')[0].toUpperCase(),PD+f);
  const names=b=>{const p=b.readUInt16LE(0x5a);const i=b.compare(TAG,0,10,p,p+10)===0?p:-1;if(i<0)return null;const o=[];let s=i+10;for(;;){const z=b.indexOf(0,s);if(z<0)break;o.push(b.subarray(s,z));s=z+1}return {at:i+10,list:o,tail:b.subarray(s)}};
  const D=new Map(),vote=(a,r)=>{const k=a.toString('latin1').trim();if(!D.has(k))D.set(k,new Map());const m=D.get(k),h=r.toString('latin1');m.set(h,(m.get(h)||0)+1)};
  const isRu=b=>b.some(c=>c>=0x91&&c<=0xd4);
  const per=new Map();
  for(const f of fs.readdirSync(VD)){const b=fs.readFileSync(VD+f),n=names(b);const p=pc.get(f.slice(0,-4).toUpperCase());if(!n||!p)continue;const m=names(fs.readFileSync(p));
    if(m&&m.list.length===n.list.length){per.set(f,m.list);n.list.forEach((a,i)=>isRu(m.list[i])&&vote(a,m.list[i]))}}
  for(const o of matchAll().values())o.E.forEach((e,i)=>{const p=o.pc[i];if(e.name&&p&&p.name&&isRu(p.name))vote(e.name,p.name)});
  const best=k=>{const m=D.get(k);return m&&Buffer.from([...m].sort((a,b)=>b[1]-a[1])[0][0],'latin1')};
  const missing=new Map();const missT=new Map();let titles=0;let ok=0,tot=0,menus=0,missM=new Set();
  for(const f of fs.readdirSync(VD)){
    let b=Buffer.from(fs.readFileSync(VD+f));const n=names(b);if(!n)continue;
    const end=n.at-10;
    // menus
    if(!f.startsWith('a00'))for(let i=0xa0;i<end;i++){
      if(b[i]<0x20||b[i]>0x7e||(b[i-1]>=0x20&&b[i-1]<0x7f))continue;
      let j=i;while(j<end&&((b[j]>=0x20&&b[j]<0x7f)||b[j]===1))j++;
      if(b[j]!==0||b[j-1]!==1)continue;
      for(let s=i;s<j-3&&s<i+3;s++){ // the first byte(s) may belong to the opcode
        const t=b.toString('latin1',s,j-1);const items=t.split('\x01');const key=items.join('|');let ru=menuMap.get(key);
        if(ru===undefined&&items.length>1){const w=items.map(x=>WORDS.reduce((y,[r,v])=>r.test(y)?y.replace(r,v):y,x));if(w.some((x,k)=>x!==items[k]))ru=w.join('|')}
        if(ru===undefined)continue;
        const r=Buffer.concat(ru.split('|').flatMap((x,k)=>k?[Buffer.from([1]),enc(x)]:[enc(x)]));
        if(r.length>j-1-s){missM.add('TOO LONG '+key+' -> '+ru+' +'+(r.length-(j-1-s)));break}
        Buffer.concat([r,Buffer.alloc(j-1-s-r.length,0x20)]).copy(b,s);menus++;break}
      i=j}
    // 0x60 <name> 00: speaker title of the following anonymous talk (in-place, padded with spaces)
    if(!f.startsWith('a00'))for(let i=0xa0;i<end;i++){
      if(b[i]!==0x60||b[i+1]<0x41||b[i+1]>0x5a)continue;
      let j=i+1;while(j<end&&j-i<32&&b[j]>=0x20&&b[j]<0x7f)j++;
      if(b[j]!==0||j-i<4)continue;const t=b.toString('latin1',i+1,j);if(!/^[A-Z][A-Za-z' .,&-]+$/.test(t)||!/[a-z]{2}/.test(t))continue;
      let r=TITLES[t.trim()];r=r?enc(r):best(t.trim())&&conv(best(t.trim()));
      while(r&&r.length&&r[r.length-1]===0x20)r=r.subarray(0,-1);
      if(!r||r.length>j-i-1){const k=t+(r?' ~ '+[...D.get(t.trim())?best(t.trim()):[]].map(c=>map[c]||String.fromCharCode(c)).join(''):'');missT.set(k,(missT.get(k)||0)+1);continue}
      Buffer.concat([r,Buffer.alloc(j-i-1-r.length,0x20)]).copy(b,i+1);titles++;i=j}
    const pl=per.get(f);
    const list=n.list.map((a,i)=>{const t=a.toString('latin1');if(!/[A-Za-z]{2}/.test(t))return a;tot++;
      if(PLACES[t.trim()]&&!(pl&&isRu(pl[i])))return ok++,enc(PLACES[t.trim()]);
      let r=pl&&isRu(pl[i])?pl[i]:best(t.trim());if(!r){missing.set(t,(missing.get(t)||0)+1);return a}
      ok++;try{return conv(r)}catch(e){return a}});
    let nb=Buffer.concat([b.subarray(0,n.at),...list.flatMap(x=>[x,Buffer.from([0])]),n.tail]);
    if(!f.startsWith('a00')&&f.endsWith('.bin')){const p=pc.get(f.slice(0,-4).toUpperCase());nb=CH.patch(nb,f,p&&fs.readFileSync(p))}
    fs.writeFileSync(path.join(O,f),nb);
  }
  console.log({names:tot,ok,menus,titles});console.log('chests',JSON.stringify({...CH.stat,left:CH.stat.left.length,tall:CH.stat.tall}),CH.stat.left.join('\n'));console.log('TITLES left:',[...missT].sort((a,b)=>b[1]-a[1]).map(x=>x.join(':')).join(' ; '));console.log([...missM].join('\n'));
  console.log([...missing].sort((a,b)=>b[1]-a[1]).filter(x=>!/Dummy|Camera|^CH|\d{4}/.test(x[0])).map(x=>x.join(':')).join(' ; '),missing.size);
}
main();
