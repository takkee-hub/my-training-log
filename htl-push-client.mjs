// Integration component. Pass only today's training completion Boolean from the app.
// No existing app keys are read, written, exported or deleted.
const dbName='htl-push-credentials-v1';
const encode=a=>btoa(String.fromCharCode(...new Uint8Array(a))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const decode=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')),c=>c.charCodeAt(0));
const today=()=>new Date(Date.now()+9*3600000).toISOString().slice(0,10);
function database(){
 return new Promise((resolve,reject)=>{
  const r=indexedDB.open(dbName,1);
  r.onupgradeneeded=()=>r.result.createObjectStore('keys');
  r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(Error('通知用の端末情報を保存できません。'));
 });
}
async function tokenFor(key,create){
 const db=await database();
 try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction('keys',create?'readwrite':'readonly'),s=tx.objectStore('keys'),q=s.get(key);let value;
  q.onsuccess=()=>{value=q.result;if(!value&&create){value=encode(crypto.getRandomValues(new Uint8Array(32)));s.put(value,key)}};
  tx.oncomplete=()=>resolve(value);tx.onerror=()=>reject(Error('通知の端末登録に失敗しました。'));tx.onabort=tx.onerror;
 })}finally{db.close()}
}
export function reminderClient({apiOrigin,registration,tokenStore=tokenFor,transport=globalThis.fetch.bind(globalThis)}){
 const u=new URL(apiOrigin);if(u.origin!==apiOrigin||u.protocol!=='https:')throw Error('通知サーバー未設定');
 if(!registration||new URL(registration.scope).origin!==location.origin)throw Error('通知用Service Worker未設定');
 const key=apiOrigin+'|'+registration.scope;
 let queue=Promise.resolve();
 const serialize=fn=>{const result=queue.then(fn);queue=result.catch(()=>{});return result};
 async function call(path,data={},token){
  const r=await transport(apiOrigin+'/api/'+path,{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',
   headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(data)});
  const out=await r.json();
  if(!r.ok)throw Error(({auth:'端末の通知登録が必要です。',invite:'招待コードが無効または使用済みです。',subscription_conflict:'この購読は別の端末登録で使用されています。',wait_or_disabled:'通知を登録し、テストは1分後に再試行してください。',settings:'通知設定または日付を確認してください。'})[out.error]||'通知サーバーとの通信に失敗しました。');
  return out;
 }
 async function authorized(path,b){const t=await tokenStore(key,false);if(!t)throw Error('端末の通知登録が必要です。');return call(path,b,t)}
 // Prepare using a user gesture only for notification permission. Do not prompt automatically.
 async function enroll(invite){const t=await tokenStore(key,true);return call('enroll',{invite},t)}
 async function save(settings,preparedKey){
  if(Notification.permission!=='granted')throw Error('通知を許可してください。');
  const t=await tokenStore(key,false);if(!t)throw Error('端末の通知登録が必要です。');
  // Check ownership before subscribing.
  await call('status',{},t);
  const publicKey=preparedKey || (await call('key')).publicKey;
  let sub=await registration.pushManager.getSubscription();
  const appKey=decode(publicKey);
  if(sub&&encode(sub.options.applicationServerKey||new Uint8Array())!==publicKey)
   throw Error('別の通知サービスに登録されています。既存登録を自動解除しません。');
  if(!sub)sub=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:appKey});
  return call('save',{minute:settings.minute,days:settings.days,mode:settings.mode,suppressCompleted:settings.suppressCompleted,subscription:sub.toJSON(),...(settings.suppressCompleted?{completed:settings.completed===true,date:settings.date}:{})},t);
 }
 return {
  // Call directly inside a user click handler (no awaits before this).
  requestPermission:()=>Notification.requestPermission(),
  enroll:invite=>serialize(()=>enroll(invite)),
  save:(s,k)=>serialize(()=>save(s,k)),
  hasCredential:async()=>!!(await tokenStore(key,false)),
  publicKey:()=>call('key'),
  status:()=>serialize(()=>authorized('status',{})),
  skip:skip=>serialize(()=>authorized('skip',{skip})),
  syncCompleted:(completed,date=today())=>serialize(()=>authorized('completed',{completed:completed===true,date})),
  test:()=>serialize(()=>authorized('test',{})),
  disable:()=>serialize(async()=>{
   // Disable on server first; preserve credential to allow re-enable.
   const result=await authorized('disable',{});
   const {publicKey}=await call('key');
   const sub=await registration.pushManager.getSubscription();
   if(sub&&encode(sub.options.applicationServerKey||new Uint8Array())===publicKey)await sub.unsubscribe();
   return result;
  })
 };
}
