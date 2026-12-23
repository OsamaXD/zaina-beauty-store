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
const cacheId='zaina-offline-1'
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheId).then(c=>c.addAll(['/offline.html','/accounts.css']))))
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()))
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url)
 if(url.origin!==self.location.origin||request.method!=='GET')return
 if(request.mode==='navigate')event.respondWith(fetch(request).catch(()=>caches.match('/offline.html')))
 else if(url.pathname==='/accounts.css')event.respondWith(fetch(request).catch(()=>caches.match('/accounts.css')))
})
