import {reminderClient} from './htl-push-client.mjs';
const root=window;
const origin=root.HTLPushConfig?.apiOrigin;
const scope=new URL('./',import.meta.url).href;
const registeredKey='htl_push_production_registered_v1_personal';
let active=false;
function publish(status){
 active=!!(configured&&status?.registered&&status?.recurring&&root.Notification?.permission==='granted');
 if(status&&typeof status.registered==='boolean'){try{if(status.registered)localStorage.setItem(registeredKey,'yes');else localStorage.removeItem(registeredKey)}catch{}}
 root.dispatchEvent(new CustomEvent('htl-push-active',{detail:active}));
 return status;
}
async function refresh(){
 if(!configured||!supported())return publish(null);
 try{
  if(localStorage.getItem(registeredKey)!=='yes'||root.Notification.permission!=='granted')return publish(null);
  // Never install a service worker or request notification permissions during passive refresh.
  const existing=await navigator.serviceWorker.getRegistration(scope);
  if(!existing?.active||existing.scope!==scope||existing.active.scriptURL!==new URL('htl-push-sw.js',scope).href)return publish(null);
  const c=await prepare();
  if(!await c.hasCredential())return publish(null);
  return publish(await c.status());
 }catch{return publish(null)}
}
const consentKey='htl_push_production_consent_v1_personal';
const today=()=>new Date(Date.now()+9*3600000).toISOString().slice(0,10);
let client=null, key=null, preparing=null, syncQueue=Promise.resolve(), lastSynced='';
const consent=()=>{try{return localStorage.getItem(consentKey)==='yes'}catch{return false}};
const setConsent=v=>{if(v)localStorage.setItem(consentKey,'yes');else localStorage.removeItem(consentKey);lastSynced=''};
const configured=(()=>{try{const u=new URL(origin);return u.origin===origin&&u.protocol==='https:'&&location.href.startsWith(scope)}catch{return false}})();
const supported=()=>!!(root.isSecureContext&&navigator.serviceWorker&&root.PushManager&&root.Notification&&root.indexedDB);
async function prepare(){
 if(!configured||!supported())throw Error('通知サーバー未接続、または端末が非対応です。');
 if(client)return client;
 if(preparing)return preparing;
 preparing=(async()=>{
  const existing=await navigator.serviceWorker.getRegistration(scope);
  if(existing&&(existing.scope!==scope||[existing.active,existing.waiting,existing.installing].filter(Boolean).some(w=>w.scriptURL!==new URL('htl-push-sw.js',scope).href)))throw Error('既存のService Workerを保護するため停止しました。');
  const reg=existing||await navigator.serviceWorker.register(new URL('htl-push-sw.js',scope),{scope});
  if(!reg.active){
   const w=reg.installing||reg.waiting;if(!w)throw Error('通知の準備ができません。再度お試しください。');
   await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('通知準備が完了しません。再度お試しください。')),10000);
    const check=()=>{if(reg.active){clearTimeout(t);w.removeEventListener('statechange',check);resolve()}else if(w.state==='redundant'){clearTimeout(t);reject(Error('通知準備に失敗しました。'))}};w.addEventListener('statechange',check);check()});
  }
  client=reminderClient({apiOrigin:origin,registration:reg}); return client;
 })();
 try{return await preparing}finally{preparing=null}
}
async function connect(invite){
 const c=await prepare();
 if(invite)await c.enroll(invite.trim());
 const status=await c.status();key=(await c.publicKey()).publicKey;return publish(status);
}
function enable(settings,completed){
 // Starts permission request synchronously within the save button's click.
 if(!client||!key)return Promise.reject(Error('先に接続準備をしてください。'));
 const date=today();
 if(!settings.suppressCompleted)setConsent(false);
 const permission=client.requestPermission();
 return permission.then(async p=>{
  if(p!=='granted')throw Error('通知が許可されていません。');
  const state=await client.save({...settings,completed:completed===true,date},key);
  setConsent(settings.suppressCompleted===true);
  if(settings.suppressCompleted)lastSynced=date+':'+(completed===true);
  return publish(state);
 });
}
async function disable(){setConsent(false);return publish(await (await prepare()).disable())}
async function sync(completed,date=today()){
 if(!configured||!consent()||date!==today())return false;
 const op=async()=>{
  if(!consent()||date!==today())return false;
  if(lastSynced===date+':'+completed)return true;
  const c=await prepare(); if(!await c.hasCredential())return false;
  const status=await c.status();if(!status.registered||!status.suppressCompleted||!consent()||date!==today())return false;
  if(status.completed!==completed)await c.syncCompleted(completed,date);
  lastSynced=date+':'+completed;return true;
 };
 const result=syncQueue.then(op);syncQueue=result.catch(()=>{});return result;
}
root.HTLPushBridge=Object.freeze({configured,supported,connect,enable,disable,sync,consent,today,skip:async v=>(await prepare()).skip(v),test:async()=>(await prepare()).test(),status:async()=>publish(await (await prepare()).status()),active:()=>active,refresh});
root.dispatchEvent(new Event('htl-push-ready'));
