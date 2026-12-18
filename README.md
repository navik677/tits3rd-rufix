# tits3rd-rufix

Порт російського перекладу **ZoG** (PC) гри *The Legend of Heroes: Trails in the Sky the 3rd* на **PS Vita**
(*Eiyuu Densetsu: Sora no Kiseki the 3rd Evolution*, англійська фан-версія v1.0, **PCSG00490**).
Переклад ставиться поверх гри плагіном [rePatch](https://github.com/dots-tb/rePatch-reDux0).

> **English:** tooling that ports the ZoG Russian fan translation of Trails in the Sky the 3rd (PC) to the PS Vita
> English fan-patched release (PCSG00490) as a rePatch overlay. Game data is not included; you build the patch from
> your own copies of the game and of the ZoG translation.

✅ **Стан: перевірено на реальній PS Vita** — гру пройдено з перекладом до 7 глави, усе працює.
Відомий баг: іноді текст стає прозорим (див. нижче).

## Що перекладено
- діалоги, імена, міста, квести, меню сценаріїв, титри глав;
- скрині, предмети, кварц, магія й навички, страви, вікторина, рибалка, монументи;
- монстри: імена, описи, навички, репліки в бою, справочник;
- книги й газети (переверстано під формат Vita);
- текстури: довідка, місця, портрети, міні-ігри, постери, «Загрузка...», субтитри прологу;
- рядки інтерфейсу в `eboot.bin` (~900), шрифт із кирилицею, системні діалоги збереження.

## Відомі проблеми й що ще не зроблено
- іноді текст відображається прозорим (причину ще не знайдено);
- субтитри у відео (опенінг тощо) лишаються англійськими — вони вшиті в кадр;
- лого гри, вивіска казино, написи S-BREAK / DELAY / COUNTER, кнопки рулетки;
- деякі рядки-формати `printf` в eboot можуть показуватися неправильно;
- на кількох постерах і портретах видно сліди затертого англійського напису.

Повний список і технічні подробиці — у [`port/HANDOFF.md`](port/HANDOFF.md).

## Що потрібно
- PS Vita з HENkaku/Ensō і плагіном rePatch (або емулятор Vita3K);
- дамп гри PCSG00490 з англійським фан-патчем (його `repatch/PCSG00490/` — `eboot.bin`, `gamedata/data.psarc`, `gamedata/data0.psarc`);
- для збирання: Linux, `node`, `python3` + Pillow, `clang` (ціль ARM), шрифт Noto Sans Condensed.

Ігрових даних і файлів перекладу в репозиторії немає, крім розпакованих ресурсів ZoG у `port/ru_pc_dec/`
(з них береться текст). Розпакована Vita-гра має лежати в `port/vita/` (build.sh розпакує її сам).

## Збирання
```sh
cd port
./build.sh "/шлях/до/repatch/PCSG00490/gamedata"
```
Результат — `port/out/rePatch/PCSG00490/` (`eboot.bin`, `gamedata/data.psarc`, `gamedata/data0.psarc`).

## Встановлення
Скопіюйте вміст `out/rePatch/` у `ux0:rePatch/` на Vita, щоб вийшло `ux0:rePatch/PCSG00490/...`,
і перезапустіть гру. Якщо у вас уже є `ux0:rePatch/PCSG00490` від англійського патча, замініть його цими файлами
(наш пакет уже містить англійський патч як основу).

## Структура
| Шлях | Що там |
|---|---|
| `port/build.sh` | повне збирання пакета |
| `port/tools/` | скрипти (Node.js і Python): PSARC, шрифт, діалоги, таблиці, сценарії, текстури, eboot |
| `port/tools/vita3k_test/` | автоматичний запуск у Vita3K без екрана (gamescope headless + віртуальний пад) |
| `port/ru_pc_dec/` | розпаковані ресурси ZoG (ED6_DT21/22/30/3A) |
| `port/README.md` | кодування, стиснення, перелік скриптів |
| `port/HANDOFF.md` | поточний стан, відомі проблеми, формати файлів, план |

## Подяки
- **ZoG** — російський переклад PC-версії;
- автори англійського фан-патча для Vita;
- Falcom — гра.

Це неофіційний фанатський проєкт, не пов'язаний із Falcom чи XSEED.
