const aliases={pierot:'pierrot',beurer:'buerer'}
export function brandKey(name){
 const key=name.trim().toLowerCase()
 return Object.hasOwn(aliases,key)?aliases[key]:key
}

export function brandShelf(root,esc,tr,getLogos){
 let local={},list=[]
 const shelf=()=>root.querySelector('.brands')
 function render(){
  const el=shelf()
  if(!el)return
  const custom=getLogos()||{}
  const entries=list.map(([key,title])=>{
   const url=Object.hasOwn(custom,key)&&custom[key]
   const art=Object.hasOwn(local,key)&&local[key]
   return {title,src:url||art?.image,dark:!url&&art?.dark}
  })
  entries.sort((a,b)=>Number(!!b.src)-Number(!!a.src)||a.title.localeCompare(b.title))
  el.innerHTML=entries.map(({title,src,dark})=>'<button type="button" data-act="brand" data-key="'+esc(title)+'" class="'+(dark?'deep':'')+'">'+
    (src?'<img loading="lazy" referrerpolicy="no-referrer" alt="" src="'+esc(src)+'">':'')+'<span dir="auto">'+esc(title)+'</span></button>').join('')
  el.querySelectorAll('img').forEach(img=>img.onerror=()=>{img.parentElement.classList.remove('deep');img.remove()})
 }
 fetch('./assets/brands.json?v=1').then(r=>r.json()).then(data=>{local=data;render()}).catch(()=>{})
 return products=>{
  const names=new Map()
  for(const p of products){
   if(!p.brand.trim())continue
   const k=brandKey(p.brand)
   const title=k==='buerer'?'Beurer':k==='pierrot'?'Pierrot':p.brand.trim()
   names.set(k,title)
  }
  list=[...names];render()
 }
}

const pairs=[
 [/toothbrush|فرشاة أسنان|فرشاية/,/toothpaste|tooth paste|معجون/],
 [/floss|خيط أسنان|mouthwash|mouth wash|غسول فم/,/toothpaste|toothbrush|معجون|فرشاة/],
 [/moisturi|مرطب/,/cleanser|غسول|sunscreen|واقي شمس|spf/],
 [/shampoo|شامبو/,/conditioner|بلسم/],
 [/shaving|حلاقة/,/razor|شفرة/],
 [/diaper|حفاض/,/wipes|مناديل/]
]
export function companion(product,available,cart){
 const info=p=>[p.name_ar,p.name_en,p.subcategory].join(' ').toLowerCase()
 const source=info(product),brand=brandKey(product.brand)
 const candidates=available.filter(p=>p.id!==product.id&&(p.group||p.cat)===(product.group||product.cat))
 let best,top=0
 for(const p of candidates){
  const other=info(p)
  const match=pairs.some(([a,b])=>(a.test(source)&&b.test(other)&&!a.test(other))||(b.test(source)&&a.test(other)&&!b.test(other)))
  if(!match)continue
  const score=1+Number(!!brand&&brand===brandKey(p.brand))*3+Number(!!p.image)+Number(!cart.some(x=>x.id===p.id))*2
  if(score>top){top=score;best=p}
 }
 return best
}

export function stockAlerts(ctx,read,save){
 const {tr,esc,customerDb,sellable,products}=ctx
 const host=document.getElementById('stockTools')
 navigator.serviceWorker?.addEventListener("message",e=>{if(e.data==="show-restock")host.scrollIntoView({block:"center"})})
 let busy=false
 const enabled=()=>read('notify').includes(true)&&'Notification' in window&&Notification.permission==='granted'
 function toggle(id){
  const watched=read('watch')
  const added=!watched.includes(id)
  save('watch',added?[...watched,id]:watched.filter(x=>x!==id))
  save('notified',read('notified').filter(x=>x!==id))
  render()
  return read('watch').includes(id)
 }
 async function notify(back){
  if(!back.length||!enabled())return
  const previous=read('notified'),fresh=back.filter(p=>!previous.includes(p.id))
  if(!fresh.length)return
  const body=tr('رجع منتج من قائمة التنبيهات. افتح المتجر للتفاصيل.','An item on your watchlist is back. Open the store for details.')
  try{
   const options={body,tag:'zaina-restock',icon:'./assets/zaina-beige.svg'}
   if('serviceWorker' in navigator){
    await navigator.serviceWorker.register('./restock-sw.js')
    const registration=await navigator.serviceWorker.ready
    await registration.showNotification('Zaina Beauty',options)
   }else new Notification('Zaina Beauty',options)
   save('notified',[...new Set([...previous,...fresh.map(p=>p.id)])])
  }catch{save('notify',[]);render()}
 }
 function render(){
  const watched=read('watch'),live=products().filter(sellable)
  const back=live.filter(p=>watched.includes(p.id)&&p.stock>0)
  const missing=live.filter(p=>p.stock<=0)
  const open=host.querySelector('details')?.open
  host.hidden=!missing.length&&!watched.length
  const numbers=ctx.whatsapp()
  const permission='Notification' in window&&isSecureContext
  host.innerHTML=(back.length?'<div class="back-stock" role="status">'+tr('توفّر من جديد','Back in stock')+back.map(p=>'<button type="button" data-stock-open="'+p.id+'">'+esc(p.name)+'</button>').join('')+'<button type="button" data-dismiss>'+tr('إخفاء','Dismiss')+'</button></div>':'')+
   '<details '+(open?'open':'')+'><summary>'+tr('تنبيهات التوفّر','Stock alerts')+' · '+watched.length+'</summary>'+
   '<p>'+tr('اختر المنتجات لمتابعتها على هذا الجهاز. نفحص التوفّر أثناء فتح المتجر وعند الرجوع إليه.','Watch products on this device. Stock is checked while the store is open and when you return.')+'</p>'+
   (permission?'<button type="button" data-permission>'+ (enabled()?tr('إيقاف إشعارات المتصفح','Disable browser alerts'):tr('تفعيل إشعارات المتصفح','Enable browser alerts'))+'</button>':'')+
   '<div aria-live="polite" id="notifyState"></div>'+
   missing.map(p=>'<div class="stock-row"><span>'+esc(p.name)+'</span><button type="button" data-watch="'+p.id+'" aria-pressed="'+watched.includes(p.id)+'">'+(watched.includes(p.id)?tr('إلغاء التنبيه','Unwatch'):tr('نبّهني','Notify me'))+'</button>'+
   numbers.map(phone=>'<a target="_blank" rel="noopener noreferrer" href="https://wa.me/'+phone+'?text='+encodeURIComponent(tr('مرحباً، ممكن تنبيه عند توفر ','Please notify me when available: ')+p.name)+'">'+tr('طلب عبر واتساب','Ask via WhatsApp')+' <bdi>+'+phone+'</bdi></a>').join('')+'</div>').join('')+'</details>'
  void notify(back)
 }
 host.onclick=async e=>{
  const b=e.target.closest('button')
  if(!b)return
  if(b.dataset.watch){toggle(b.dataset.watch);host.querySelector('[data-watch="'+b.dataset.watch+'"]')?.focus({preventScroll:true})}
  if(b.dataset.stockOpen)ctx.open(products().find(p=>p.id===b.dataset.stockOpen))
  if(b.hasAttribute('data-dismiss')){
   const ids=read('watch').filter(id=>!products().some(p=>p.id===id&&sellable(p)&&p.stock>0))
   save('watch',ids);save('notified',read('notified').filter(id=>ids.includes(id)));render()
  }
  if(b.hasAttribute('data-permission')){
   if(enabled()){save('notify',[]);render();return}
   try{
    if(await Notification.requestPermission()==='granted'){save('notify',[true]);render();return}
   }catch{}
   document.getElementById('notifyState').textContent=tr('الإشعارات غير متاحة. التنبيه داخل المتجر مستمر.','Browser alerts unavailable. In-store alerts remain on.')
  }
 }
 async function check(){
  const ids=read('watch').filter(x=>typeof x==='string'&&/^[\da-f-]{36}$/i.test(x))
  if(busy||!ids.length||!products().length||ctx.admin())return
  busy=true
  try{
   let changed=false
   for(let i=0;i<ids.length;i+=50){
    const {data,error}=await customerDb.from('products').select('id,stock,is_active,product_expiry(expires_on)').in('id',ids.slice(i,i+50)).eq('is_active',true)
    if(error)return
    for(const row of data){
     const p=products().find(x=>x.id===row.id)
     if(!p)continue
     const date=row.product_expiry?.expires_on||row.product_expiry?.[0]?.expires_on
     if(p.stock!==Number(row.stock)||p.expiresOn!==date){
      p.stock=Number(row.stock);p.expiresOn=date;changed=true
     }
    }
   }
   if(changed)ctx.refresh()
  }catch{}finally{busy=false}
 }
 setInterval(check,120000)
 window.addEventListener('focus',check)
 window.addEventListener('storage',e=>{if(e.key==='zb_watch'||e.key==='zb_notify')render()})
 return render
}
