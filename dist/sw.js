self.addEventListener('push',event=>{
 const msg=event.data.json()
 event.waitUntil(self.registration.showNotification('Ratio',{body:msg.body,data:msg.kind??1,tag:'ratio-'+msg.kind,renotify:true,icon:'/icon.png'}))
})
self.addEventListener('notificationclick',event=>{
 const route=['breakfast','lunch','dinner','snacks','diary','franchise'][event.notification.data??1]
 event.notification.close()
 event.waitUntil((async()=>{
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true})
  if(windows.length){await windows[0].focus();windows[0].postMessage(route);return}
  await self.clients.openWindow('/#'+route)
 })())
})
