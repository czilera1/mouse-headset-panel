'use strict';
/* Klawisze przeglądarki na kody HID */
const KEYS={Enter:40,Escape:41,Backspace:42,Tab:43,Space:44,Minus:45,Equal:46,BracketLeft:47,BracketRight:48,Backslash:49,Semicolon:51,Quote:52,Backquote:53,Comma:54,Period:55,Slash:56,CapsLock:57,PrintScreen:70,ScrollLock:71,Pause:72,Insert:73,Home:74,PageUp:75,Delete:76,End:77,PageDown:78,ArrowRight:79,ArrowLeft:80,ArrowDown:81,ArrowUp:82,NumLock:83,NumpadDivide:84,NumpadMultiply:85,NumpadSubtract:86,NumpadAdd:87,NumpadEnter:88,Numpad0:98,NumpadDecimal:99,IntlBackslash:100};
for(let i=0;i<26;i++)KEYS['Key'+String.fromCharCode(65+i)]=4+i;for(let i=1;i<10;i++){KEYS['Digit'+i]=29+i;KEYS['Numpad'+i]=88+i}KEYS.Digit0=39;for(let i=1;i<13;i++)KEYS['F'+i]=57+i;for(let i=13;i<25;i++)KEYS['F'+i]=91+i;
const KEYNAME=Object.fromEntries(Object.entries(KEYS).map(([k,v])=>[v,k.replace(/^(Key|Digit)/,'').replace('Numpad','Num ')]));
function keyLabel(h){const m=parseInt(h.slice(4,6),16),k=parseInt(h.slice(6),16);return[m&0x11&&'Ctrl',m&0x22&&'Shift',m&0x44&&'Alt',m&0x88&&'Meta',KEYNAME[k]||(k?'kod '+k:'')].filter(Boolean).join(' + ')}
