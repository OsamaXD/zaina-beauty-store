export const digits=value=>String(value??'').replace(/\D/g,'').replace(/^00/,'')
const enabled=n=>/^[1-9]\d{8,14}$/.test(n)
export function contactList(settings){
 return [...new Set([settings.whatsapp,settings.whatsapp_alt].map(digits).filter(enabled))]
}
export function waLink(phone,text){
 return 'https://wa.me/'+(enabled(phone)?phone+'/':'')+'?text='+encodeURIComponent(text)
}
export function offerMessage(p,products){
 const amount=Number(p.discount_value)+(p.discount_type==='percent'?'%':' د.أ')
 const target=p.promotion_type==='coupon'?'استخدمي كود الخصم '+p.code+' عند إتمام الطلب':
  'على '+(p.promotion_type==='product'?products.find(x=>x.id===p.target)?.name_ar||'المنتج المحدد':p.target)
 const date=d=>new Date(d).toLocaleString('ar-JO',{timeZone:'Asia/Amman'})
 return ['ZAINA BEAUTY 🌸',p.title,'خصم '+amount+' '+target,
  p.starts_at?'يبدأ '+date(p.starts_at):'',p.ends_at?'ينتهي '+date(p.ends_at)+' بتوقيت عمّان':'',
  'https://zaina-beauty.vercel.app/#products'].filter(Boolean).join('\n')
}
export function setupMessaging({settings,supabase,tr,esc}){
 const contact=document.querySelector('#storeContacts'),dialog=document.querySelector('#waDialog')
 let ready=false
 function links(text){
  return contactList(settings).map(n=>'<a dir="ltr" target="_blank" rel="noopener noreferrer" href="'+esc(waLink(n,text))+'">+'+n+'</a>').join('')
 }
 function refresh(){
  const nums=contactList(settings)
  contact.hidden=!nums.length
  contact.innerHTML='<h3>'+tr('تواصلي معنا عبر واتساب','Chat on WhatsApp')+'</h3><div class="wa-links">'+links(tr('مرحباً زينة بيوتي','Hello Zaina Beauty'))+'</div>'+
  (ready?'<details><summary>'+tr('عروض واتساب','WhatsApp offers')+'</summary><p>'+tr('أرسلي رسالة الاشتراك لتلقي عروضنا التسويقية. للإلغاء أرسلي «إلغاء» في أي وقت.','Send the opt-in message to receive marketing offers. Reply STOP anytime.')+'</p><div class="wa-links">'+links(tr('اشترك بعروض زينة بيوتي','Subscribe to Zaina Beauty offers'))+'</div></details>':'')
  document.querySelector('#promoWhatsapp').disabled=!ready
  document.querySelector('#waNotice').textContent=ready?'الإرسال للمشتركين متاح للعروض المحددة فقط.':'المشاركة اليدوية متاحة. الإرسال التلقائي بانتظار ربط Meta واعتماد القالب.'
 }
 function show(title,message,actions){
  dialog.querySelector('h3').textContent=title
  dialog.querySelector('pre').textContent=message
  dialog.querySelector('.wa-links').innerHTML=actions
  dialog.querySelector('[data-copy]').textContent=tr('نسخ الرسالة','Copy message')
  if(!dialog.open)dialog.showModal()
 }
 dialog.querySelector('[data-copy]').onclick=async e=>{
  const pre=dialog.querySelector('pre')
  try{await navigator.clipboard.writeText(pre.textContent);e.target.textContent=tr('تم النسخ','Copied')}
  catch{const range=document.createRange();range.selectNodeContents(pre);getSelection().removeAllRanges();getSelection().addRange(range)}
 }
 dialog.addEventListener('close',()=>{dialog.querySelector('pre').textContent='';dialog.querySelector('.wa-links').replaceChildren()})
 dialog.addEventListener('keydown',e=>e.stopPropagation())
 supabase.rpc('zaina_wa_ready').then(({data})=>{ready=data===true;refresh()}).catch(()=>{})
 refresh()
 return {refresh,receipt:msg=>show(tr('تم تسجيل طلبك · مشاركة اختيارية مع المتجر','Order received · optionally share with the store'),msg,links(msg)),
  offer:msg=>show('مشاركة العرض',msg,'<a target="_blank" rel="noopener noreferrer" href="'+esc(waLink('',msg))+'">مشاركة على واتساب</a>')}
}
