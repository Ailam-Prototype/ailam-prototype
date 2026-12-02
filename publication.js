(function publicationModule(){
'use strict';
const API='https://api.github.com/repos/Ailam-Prototype/ailam-prototype/contents/published-version.json',BRANCH='main',MAX=750000;
const SHARE=window.AilamShare;
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const copy=x=>JSON.parse(JSON.stringify(x));
function bytes(s){return Uint8Array.from(unescape(encodeURIComponent(s)),c=>c.charCodeAt(0))}
function encode(s){const a=bytes(s);let result='';for(let i=0;i<a.length;i+=3){const v=(a[i]<<16)|((a[i+1]||0)<<8)|(a[i+2]||0);result+=alphabet[v>>18]+alphabet[v>>12&63]+(i+1<a.length?alphabet[v>>6&63]:'=')+(i+2<a.length?alphabet[v&63]:'=')}return result}
function decode(s){s=String(s).replace(/\s/g,'');if(s.length>Math.ceil(MAX*4/3)+8||!/^([A-Za-z0-9+/]{4})*([A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(s))throw Error('Файл публикации повреждён или слишком велик.');let out='';for(let i=0;i<s.length;i+=4){const v=(alphabet.indexOf(s[i])<<18)|(alphabet.indexOf(s[i+1])<<12)|((alphabet.indexOf(s[i+2])&63)<<6)|(alphabet.indexOf(s[i+3])&63);out+=String.fromCharCode(v>>16&255);if(s[i+2]!=='=')out+=String.fromCharCode(v>>8&255);if(s[i+3]!=='=')out+=String.fromCharCode(v&255)}return decodeURIComponent(escape(out))}
function validate(x){
 if(!record(x)||x.schema!==1||typeof x.published!=='boolean')throw Error('Неверный формат общей версии.');
 if(!x.published)return {schema:1,published:false};
 if(typeof x.updatedAt!=='string'||!Number.isFinite(Date.parse(x.updatedAt)))throw Error('Не указана дата публикации.');
 SHARE.validate(x.snapshot);
 if(bytes(JSON.stringify(x)).length>MAX)throw Error('Версия слишком большая для публикации.');
 return x
}
function snapshot(v,p){
 const result=SHARE.snapshot(v,p,'owner');
 if(!Object.keys(result.version.items).length)throw Error('Нельзя опубликовать пустую версию.');
 return result
}
function documentFor(s,now=new Date().toISOString()){return validate({schema:1,published:true,updatedAt:now,snapshot:copy(s)})}
function signature(s){return JSON.stringify(s?.version||null)}
function url(href,editing=false){const u=new URL(href);u.search='';u.hash='';u.searchParams.set(editing?'edit':'published','1');return u.href}
function isPublished(href){return new URL(href).searchParams.get('published')==='1'}
async function request(method,token='',payload=null){
 const headers={Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'};
 if(token)headers.Authorization='Bearer '+token;
 if(payload)headers['Content-Type']='application/json';
 const endpoint=API+(method==='GET'?'?ref='+BRANCH+'&_='+Date.now():'');
 let resp;
 const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),18000);
 try{resp=await fetch(endpoint,{method,headers,cache:'no-store',credentials:'omit',redirect:'error',signal:abort.signal,...(payload?{body:JSON.stringify(payload)}:{})})}
 catch(e){throw Error(e?.name==='AbortError'?'GitHub не ответил. Повторите попытку.':'Не удалось соединиться с GitHub. Проверьте подключение.')}
 finally{clearTimeout(timer)}
 if(!resp.ok){
 const code=resp.status;let body={};try{body=await resp.json()}catch{}
 const clean=s=>String(s||'').replace(/github_pat_[A-Za-z0-9_]+|gh[pousr]_[A-Za-z0-9_]+/g,'[скрыто]').split(token||'\0').join('[скрыто]').replace(/[\r\n]+/g,' ').slice(0,400);
 const msg=clean(body?.message),detail=Array.isArray(body?.errors)?body.errors.map(x=>typeof x==='string'?x:x?.message||x?.code||'').filter(Boolean).map(clean).join('; ').slice(0,400):'';
 const header=name=>resp.headers?.get?.(name)||'';
 const phase=method==='GET'?'Чтение файла':'Запись файла';
 let hint;
 if(code===401)hint='Ключ не принят, истёк или отозван. Создайте новый ключ.';
 else if(code===429||code===403&&(header('x-ratelimit-remaining')==='0'||/rate limit|abuse detection/i.test(msg)))hint='Превышен лимит запросов GitHub. Повторите позже.';
 else if(code===403&&(/saml|sso/i.test(msg)||header('x-github-sso')))hint='Организация требует авторизацию через SSO.';
 else if(code===403&&/protected branch|repository rule|ruleset/i.test(msg+' '+detail))hint='Запись блокируют правила ветки main. Проверьте правила репозитория.';
 else if(code===403)hint=token?'Проверьте Resource owner: Ailam-Prototype, выбранный репозиторий ailam-prototype, Contents: Read and write и статус одобрения ключа в организации.':'GitHub ограничил чтение общей версии.';
 else if(code===404)hint='Проверьте доступ к Ailam-Prototype/ailam-prototype и выбор репозитория при создании ключа.';
 else if(code===409)hint='Файл изменился после чтения. Откройте публикацию заново; чужие изменения не перезаписаны.';
 else if(code===422)hint='GitHub отклонил изменение. Проверьте правила ветки main и описание ошибки.';
 else hint='Повторите попытку.';
 const required=clean(header('x-accepted-github-permissions'));
 const e=Error(phase+' — HTTP '+code+'. '+(msg?msg+'. ':'')+(detail?detail+'. ':'')+hint+(required?' Требуемые разрешения: '+required+'.':''));
 e.status=code;throw e
 }
 return resp.json()
}
async function read(token=''){
 const f=await request('GET',token);
 if(f.type!=='file'||typeof f.sha!=='string'||f.encoding!=='base64'||typeof f.content!=='string')throw Error('Не удалось прочитать файл общей версии.');
 return {sha:f.sha,document:validate(JSON.parse(decode(f.content)))}
}
async function write(s,token,sha){
 if(!token||!sha)throw Error('Подключите право записи в GitHub.');
 const doc=documentFor(s),content=encode(JSON.stringify(doc,null,2)+'\n');
 const r=await request('PUT',token,{message:'Publish '+s.version.name,content,sha,branch:BRANCH});
 if(!r.content?.sha)throw Error('GitHub не подтвердил запись.');
 return {sha:r.content.sha,document:doc}
}
function download(doc){
 const a=document.createElement('a'),u=URL.createObjectURL(new Blob([JSON.stringify(doc,null,2)+'\n'],{type:'application/json'}));a.href=u;a.download='published-version.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)
}
// Credentials live in this closure for the current page only. Writes are serialized with a checked file SHA.
function publisher({onStatus=()=>{}}={}){
 let token='',sha='',releaseId='',last='',pending=null,running=false,auto=false,timer=null,ready=false;
 const status=(kind,message)=>onStatus({kind,message,auto:ready&&auto,releaseId});
 async function drain(){
 if(running||!ready||!pending)return;
 running=true;
 try{
 while(pending&&ready){
 const s=pending;pending=null;
 if(signature(s)===last)continue;
 status('working','Публикация…');
 const r=await write(s,token,sha);sha=r.sha;last=signature(s);status('saved','Опубликовано · '+new Date(r.document.updatedAt).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'}))
 }
 }catch(e){ready=false;auto=false;pending=null;token='';status('error',e.message+' Изменения остались в локальной версии.')}
 finally{running=false}
 }
 return {
 isConnected:()=>ready,
 isBusy:()=>running,
 async connectAndPublish(s,key,automatic,confirmReplace=()=>true){
 if(running)throw Error('Дождитесь завершения текущей публикации.');
 key=String(key||'').trim();if(!key)throw Error('Введите ключ GitHub.');
 running=true;clearTimeout(timer);pending=null;ready=false;auto=false;token='';status('working','Проверка доступа…');
 try{
 const current=await read(key);
 if(current.document.published&&!confirmReplace(current.document))throw Error('Публикация отменена.');
 const result=await write(s,key,current.sha);
 token=key;sha=result.sha;last=signature(s);releaseId=s.version.id;ready=true;auto=!!automatic;
 status('saved','Опубликовано · '+new Date(result.document.updatedAt).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'}));
 return result
 }catch(e){token='';ready=false;auto=false;status('error',e.message);throw e}
 finally{running=false}
 },
 queue(s){if(!ready||!auto||s.version.id!==releaseId||(!running&&signature(s)===last))return;pending=copy(s);status('pending','Есть изменения для публикации');clearTimeout(timer);timer=setTimeout(()=>{timer=null;drain()},900)},
 disconnect(){if(running)throw Error('Дождитесь завершения публикации.');clearTimeout(timer);token='';pending=null;ready=false;auto=false;status('local','Автопубликация отключена. Изменения сохраняются локально.')}
 }
}
window.AilamPublication={validate,snapshot,documentFor,signature,url,isPublished,read,write,download,publisher,encode,decode};
})();
