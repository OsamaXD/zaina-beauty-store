self.addEventListener('notificationclick',event=>{
 event.notification.close()
 event.waitUntil((async()=>{
  const url=new URL('./index.html#stockTools',self.location.href)
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true})
  const home=windows.find(w=>['/','/index.html'].includes(new URL(w.url).pathname))
  if(!home)return self.clients.openWindow(url.href)
  await home.focus()
  home.postMessage('show-restock')
 })())
})
