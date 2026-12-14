self.addEventListener('push',event=>{
 const msg=event.data.json()
 event.waitUntil(self.registration.showNotification('Ratio · Lunch',{body:msg.body,tag:'ratio-lunch',renotify:true,icon:'/icon.png'}))
})
self.addEventListener('notificationclick',event=>{
 event.notification.close()
 event.waitUntil((async()=>{
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true})
  if(windows.length){await windows[0].focus();windows[0].postMessage('lunch');return}
  await self.clients.openWindow('/#lunch')
 })())
})
