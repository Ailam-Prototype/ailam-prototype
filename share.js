(function shareModule(){
'use strict';
const MAX_BYTES=768*1024,MAX_TOKEN=48000,MARK='#share=';
const modes=['ministry','uo','school','kindergarten','college','student','parent'];
const statuses=['draft','review','returned','approved','development','testing','accepted'];
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const safeString=(s,max=240)=>typeof s==='string'&&s.length<=max;
function validate(input){
 if(!record(input)||input.schema!==1||!record(input.version)||!record(input.preview))throw Error('Некорректная ссылка на версию.');
 const v=input.version,p=input.preview;
 if(!safeString(v.id)||!v.id||!safeString(v.name,100)||!v.name.trim()||!record(v.items)||Object.keys(v.items).length>250||!Object.values(v.items).every(i=>record(i)&&statuses.includes(i.status)&&Number.isInteger(i.rev)&&Array.isArray(i.comments)))throw Error('Некорректный состав версии.');
 if(!modes.includes(p.mode)||!safeString(p.actor)||!safeString(p.mid)||!safeString(p.requestedRole||'')||typeof p.onlyVersion!=='boolean')throw Error('Некорректный контекст просмотра.');
 if(v.designConfig!=null&&(!record(v.designConfig)||!Array.isArray(v.designConfig.patches)||!record(v.designConfig.specs)))throw Error('Некорректные настройки интерфейса.');
 if(v.accessConfig!=null&&!record(v.accessConfig))throw Error('Некорректные права.');
 const scan=(x,depth=0)=>{if(depth>32)throw Error('Слишком сложная конфигурация.');if(x&&typeof x==='object')for(const [k,val] of Object.entries(x)){if(['__proto__','prototype','constructor'].includes(k))throw Error('Недопустимый ключ конфигурации.');scan(val,depth+1)}};
 scan(input);return input
}
function snapshot(v,preview,role='owner'){
 // Share only the selected product version, not local portal records or discussion history.
 // Requirements, criteria, workflow status and interface settings are preserved.
 const version={id:String(v.id),name:String(v.name),description:String(v.description||''),items:{},designConfig:JSON.parse(JSON.stringify(v.designConfig||{patches:[],specs:{}})),accessConfig:JSON.parse(JSON.stringify(v.accessConfig||{schema:1,sections:{},modules:{}}))};
 if([1,2].includes(v.studentAccessRevision))version.studentAccessRevision=v.studentAccessRevision;
 for(const [id,i] of Object.entries(v.items||{}))version.items[id]={status:i.status,rev:i.rev,requirements:i.requirements||'',criteria:i.criteria||'',design:'',implementation:'',assignee:'',comments:[]};
 return validate({schema:1,version,preview:{mode:preview.mode,actor:preview.actor,mid:preview.mid,requestedRole:preview.requestedRole||'',onlyVersion:!!preview.onlyVersion},role:['owner','pm','dev'].includes(role)?role:'owner'})
}
function bytesToToken(bytes){let s='';for(let i=0;i<bytes.length;i+=3){const v=(bytes[i]<<16)|((bytes[i+1]||0)<<8)|(bytes[i+2]||0);s+=alphabet[v>>18]+alphabet[v>>12&63]+(i+1<bytes.length?alphabet[v>>6&63]:'')+(i+2<bytes.length?alphabet[v&63]:'')}return s}
function tokenToBytes(s){if(!/^[A-Za-z0-9_-]+$/.test(s)||s.length%4===1)throw Error('Повреждённая ссылка.');const a=[];for(let i=0;i<s.length;i+=4){const v=(alphabet.indexOf(s[i])<<18)|(alphabet.indexOf(s[i+1])<<12)|((alphabet.indexOf(s[i+2])&63)<<6)|(alphabet.indexOf(s[i+3])&63);a.push(v>>16&255);if(i+2<s.length)a.push(v>>8&255);if(i+3<s.length)a.push(v&255)}return Uint8Array.from(a)}
// Small, bounded LZ codec. No service, API key or browser-specific compression needed.
function pack(bytes){
 const output=[],index=new Map();
 function add(i){if(i+3>bytes.length)return;const k=(bytes[i]<<16)|(bytes[i+1]<<8)|bytes[i+2];const q=index.get(k)||[];q.push(i);if(q.length>24)q.shift();index.set(k,q)}
 let i=0;
 while(i<bytes.length){const pos=output.length;output.push(0);let flags=0;for(let b=0;b<8&&i<bytes.length;b++){
 let best=0,dist=0;
 if(i+3<=bytes.length){const k=(bytes[i]<<16)|(bytes[i+1]<<8)|bytes[i+2];for(const j of index.get(k)||[]){const d=i-j;if(d>65535)continue;let n=0;while(n<255&&i+n<bytes.length&&bytes[j+n]===bytes[i+n])n++;if(n>best){best=n;dist=d}}}
 if(best>=4){flags|=1<<b;output.push(dist>>8,dist&255,best);for(let n=0;n<best;n++)add(i+n);i+=best}else{output.push(bytes[i]);add(i);i++}
 }output[pos]=flags}
 return Uint8Array.from(output)
}
function unpack(bytes){
 const out=[];let i=0;
 while(i<bytes.length){const flags=bytes[i++];for(let b=0;b<8&&i<bytes.length;b++){
 if(flags&(1<<b)){if(i+3>bytes.length)throw Error('Повреждённая ссылка.');const d=(bytes[i++]<<8)|bytes[i++],n=bytes[i++];if(!d||d>out.length||n<4)throw Error('Повреждённая ссылка.');if(out.length+n>MAX_BYTES)throw Error('Конфигурация слишком большая.');for(let j=0;j<n;j++)out.push(out[out.length-d])}
 else{if(out.length>=MAX_BYTES)throw Error('Конфигурация слишком большая.');out.push(bytes[i++])}
 }}
 return Uint8Array.from(out)
}
function utf8encode(s){return Uint8Array.from(unescape(encodeURIComponent(s)),c=>c.charCodeAt(0))}
function utf8decode(bytes){let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.slice(i,i+8192));return decodeURIComponent(escape(s))}
function encode(data){const raw=utf8encode(JSON.stringify(validate(data)));if(raw.length>MAX_BYTES)throw Error('Конфигурация слишком большая. Используйте экспорт состояния.');const token='1.'+bytesToToken(pack(raw));if(token.length>MAX_TOKEN)throw Error('Ссылка слишком длинная. Используйте экспорт состояния.');return token}
function decode(token){if(typeof token!=='string'||!token.startsWith('1.')||token.length>MAX_TOKEN)throw Error('Некорректная ссылка на версию.');return validate(JSON.parse(utf8decode(unpack(tokenToBytes(token.slice(2))))))}
function readHash(hash){return hash.startsWith(MARK)?decode(hash.slice(MARK.length)):null}
function makeUrl(data,href){return href.split('#')[0]+MARK+encode(data)}
window.AilamShare={snapshot,encode,decode,readHash,makeUrl,validate};
})();
