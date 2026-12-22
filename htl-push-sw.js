// Use only after reviewing the current app Service Worker.
// If one exists, merge the logic with existing push/click handlers; do not blindly install another.
const htlTags=new Set(['htl-reminder','htl-push-test']);
self.addEventListener('push',event=>{
 let data;try{data=event.data?.json()}catch{return}
 if(!htlTags.has(data?.tag)||typeof data.body!=='string')return;
 event.waitUntil(self.registration.showNotification('Health & Training Log',{
  body:data.body.slice(0,200),tag:data.tag,icon:new URL('icon.png',self.registration.scope).href,data:{htl:true}
 }));
});
self.addEventListener('notificationclick',event=>{
 if(!event.notification.data?.htl||!htlTags.has(event.notification.tag))return;
 event.notification.close();
 // Fixed own-origin scope, never a URL from push payload.
 const target=new URL("index.html",self.registration.scope).href;
 event.waitUntil((async()=>{
  const all=await clients.matchAll({type:'window',includeUncontrolled:true});
  const existing=all.find(c=>{const u=new URL(c.url);return u.origin===self.location.origin&&(u.pathname===new URL(target).pathname||u.pathname===new URL(self.registration.scope).pathname)});
  if(existing)return existing.focus();
  return clients.openWindow(target);
 })());
});
