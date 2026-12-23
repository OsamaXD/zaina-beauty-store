import {searchScore} from './search.js'
import {contactList,waLink} from './whatsapp.js?v=1'
export function enhance(ctx){
 const {tr,esc,money,customerDb,supabase,products,cart,sellable,shownPrice,addProductToCart}=ctx
 const $=s=>document.querySelector(s),available=p=>p&&sellable(p)&&p.stock>0
 let config={},account=false,selection=[],install,profile={},userVersion=0
 const rpc=async(op,arg={},db=customerDb)=>{
  const {data,error}=await db.rpc('zaina_tools',{op,arg})
  if(error)throw Error(error.message)
  return data||{}
 }
 const text=(p,k)=>esc(p[k+'_'+document.documentElement.lang]||p[k+'_ar']||p[k+'_en']||'—')
 const button=(action,title,id='')=>'<button type="button" data-fn="'+action+'" data-id="'+esc(id)+'">'+title+'</button>'
 const dialog=$('#sheet'),panel=$('#sheetBody')
 function show(title,html){
  $('#sheetTitle').textContent=title
  panel.innerHTML=html
  if(!dialog.open)dialog.showModal()
 }
 dialog.addEventListener('keydown',e=>e.stopPropagation())
 dialog.addEventListener('close',()=>panel.replaceChildren())
 function suggest(event){
  const field=event.target,box=$('#suggestions')
  const q=field.value.trim()
  if(!q){box.hidden=true;return}
  const a=products().filter(available).map(p=>[p,searchScore(p,q)]).filter(x=>x[1]).sort((x,y)=>y[1]-x[1]).slice(0,5)
  box.hidden=!a.length
  box.innerHTML=a.map(([p])=>button('product','<span>'+esc(p.name)+'</span> <b dir="ltr">'+money(shownPrice(p))+'</b>',p.id)).join('')
 }
 $('#headerSearch').addEventListener('input',suggest)
 $('#headerSearchForm').addEventListener('submit',()=>$('#suggestions').hidden=true)
 document.addEventListener('click',e=>{if(!e.target.closest('#headerSearchForm'))$('#suggestions').hidden=true})
 document.addEventListener('keydown',e=>{if(e.key==='Escape')$('#suggestions').hidden=true})
 $('#headerSearchForm').addEventListener('focusout',e=>{if(!e.currentTarget.contains(e.relatedTarget))$('#suggestions').hidden=true})
 const mobile=$('#quickTools')
 function renderTools(){
  mobile.innerHTML=button('compare',tr('المقارنة','Compare')+' ('+selection.length+'/3)')+
   button('repeat',tr('اشتري مرة ثانية','Buy again'))+
   button('theme',document.documentElement.dataset.mode==='night'?tr('الوضع النهاري','Light mode'):tr('الوضع الليلي','Dark mode'))+
   (matchMedia('(display-mode: standalone)').matches?'':button('install',tr('تثبيت المتجر','Install app')))
  document.querySelectorAll('[data-compare]').forEach(b=>{
   const on=selection.includes(b.dataset.compare)
   b.setAttribute('aria-pressed',String(on))
   b.textContent=on?tr('✓ للمقارنة','✓ Selected'):tr('قارني','Compare')
  })
 }
 function toggle(id){
  if(selection.includes(id))selection=selection.filter(x=>x!==id)
  else if(selection.length<3)selection.push(id)
  else {comparison();return}
  renderTools()
 }
 function comparison(){
  const a=selection.map(id=>products().find(p=>p.id===id)).filter(Boolean)
  const fields=[[tr('السعر','Price'),p=>money(shownPrice(p))],[tr('الحجم','Size'),p=>esc(p.size_label||'—')],[tr('المكوّنات الفعالة','Ingredients'),p=>text(p,'active_ingredients')],[tr('الفوائد','Benefits'),p=>text(p,'benefits')],[tr('الملاءمة','Suitability'),p=>text(p,'skin_type')]]
  show(tr('مقارنة المنتجات','Compare products'),a.length?'<div class="scrollTable"><table><thead><tr><th></th>'+a.map(p=>'<th>'+esc(p.name)+button('drop',tr('إزالة','Remove'),p.id)+'</th>').join('')+'</tr></thead><tbody>'+fields.map(([field,fn])=>'<tr><th>'+field+'</th>'+a.map(p=>'<td>'+fn(p)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>':tr('اختاري «قارني» على بطاقات المنتجات، حتى ثلاثة منتجات.','Choose Compare on up to three products.'))
 }
 function history(){
  let prior=[]
  try{prior=JSON.parse(localStorage.getItem('zb_repeats')||'[]')}catch{}
  const rows=Array.isArray(prior)?prior:[]
  return [...(profile.history||[]),...rows.filter(o=>o&&Array.isArray(o.items)&&!(profile.history||[]).some(h=>h.num===o.num))].slice(0,10)
 }
 function record(order){
  const entry={num:order.order_number,items:cart().map(p=>({id:p.id,qty:p.qty}))}
  try{localStorage.setItem('zb_repeats',JSON.stringify([entry,...history().filter(x=>x.num!==entry.num&&!profile.history?.some(h=>h.num===x.num))].slice(0,6)))}catch{}
  if(account)load()
 }
 function repeat(){
  const a=history()
  show(tr('اشتري مرة ثانية','Buy again'),a.length?'<p>'+tr('تُضاف الأصناف المتاحة فقط بالسعر الحالي. راجعي السلة قبل إرسال طلب جديد.','Only available items are added at current prices. Review your bag before submitting.')+'</p>'+a.map((o,i)=>'<article><b>#'+esc(o.num)+'</b><p>'+(o.items||[]).map(x=>esc(products().find(p=>p.id===x.id)?.name||'—')+' × '+Number(x.qty)).join('، ')+'</p>'+button('again',tr('إضافة للسلة','Add to bag'),i)+'</article>').join(''):tr('ما في طلبات سابقة محفوظة على هذا الجهاز أو الحساب.','No earlier orders on this device or account.'))
 }
 function again(index){
  const o=history()[index]
  let count=0
  for(const x of o?.items||[]){
   const p=products().find(p=>p.id===x.id)
   if(!available(p))continue
   const row=cart().find(i=>i.id===x.id)
   if(!row&&cart().length>=40)continue
   const q=Math.min(+x.qty,Math.min(p.stock,50)-(row?.qty||0))
   if(q>0&&addProductToCart(p,null,q))count+=q
  }
  if(!count)return alert(tr('لا توجد كميات متاحة للإضافة','No items available to add'))
  dialog.close();$('#cartBtn').click()
 }
 function accountView(){
  const r=profile.count?Number(profile.rating).toFixed(1)+' ★ ('+Number(profile.count)+')':tr('لا تقييمات بعد','No ratings yet')
  $('#memberArea').innerHTML='<strong>'+tr('تقييم المتجر','Store rating')+' · '+r+'</strong>'+button('rate',tr('قيّمي تجربتك','Rate your experience'))+
   (config.birthday||config.reward?button('rewards',tr('الميلاد والإحالة','Birthday & referral')):'')+
   button('returns',tr('الاستبدال والاسترجاع','Returns'))+'<a href="/privacy.html">'+tr('الخصوصية','Privacy')+'</a>'
 }
 async function load(){
  const version=++userVersion
  try{
   const data=await rpc('public')
   if(version!==userVersion)return
   profile=data;config=profile.shop||{}
   const online=$('#buyerPayment option[value=online]')
   online.hidden=online.disabled=!config.cliq
   if(!config.cliq)$('#buyerPayment').value='cod'
   accountView();renderTools()
   if(config.trio?.length)ctx.refresh()
  }catch{accountView()}
 }
 customerDb.auth.onAuthStateChange((event,s)=>{
  if(event==='TOKEN_REFRESHED')return
  account=!!s;profile={};userVersion++;setTimeout(load,0)
 })
 const reminders=$('#bagReminder')
 const reminder=async mode=>(await customerDb.rpc('zaina_bag_alert',{mode})).data
 async function reminderView(){
  reminders.hidden=true
  if(!account||!cart().length||!contactList(ctx.settings).length)return
  const state=await reminder('status')
  if(!state)return
  reminders.hidden=false
  const waiting=state==='waiting'
  reminders.innerHTML=button(waiting?'cancelReminder':'remind',waiting?tr('إلغاء التذكير','Cancel reminder'):tr('ذكّريني مرة واحدة عبر واتساب بعد يوم','One WhatsApp reminder after a day'))
 }
 $('#cartBtn').addEventListener('click',reminderView)
 $('#mobileCartBtn').addEventListener('click',reminderView)
 $('#detailCartBtn').addEventListener('click',reminderView)
 function pay(){
  $('#cliqInfo').textContent=$('#buyerPayment').value==='online'&&config.cliq?tr('اسم CliQ التجاري ','CliQ alias ')+config.cliq+tr(' · تأكدي من المبلغ واسم المستفيد قبل التحويل. الدفع يخضع للتأكيد اليدوي.',' · Verify the amount and payee. Payment is confirmed manually.'):''
 }
 $('#buyerPayment').onchange=pay
 $('#checkoutBtn').addEventListener('click',pay)
 $('#giftWrap').onchange=()=>{$('#giftMessage').hidden=!$('#giftWrap').checked}
 function gift(){
  return $('#giftWrap').checked?'طلب تغليف هدية · '+$('#giftMessage').value.trim():null
 }
 function card(p){
  const promo=ctx.promos(p).filter(x=>x.ends_at).sort((a,b)=>Date.parse(a.ends_at)-Date.parse(b.ends_at))[0]
  return '<div class="cardTools"><button type="button" data-compare="'+p.id+'">'+tr('قارني','Compare')+'</button>'+
   (p.stock<=3?'<small>'+tr('باقي '+p.stock+' فقط','Only '+p.stock+' left')+'</small>':'')+'</div>'+
   (config.trio?.includes(p.id)?'<small>'+tr('كل ثالث قطعة من هذا الصنف مجاناً عند تطبيق أفضل عرض','Every third one free when this is the best deal')+'</small>':'')+
   (promo?'<small class="deal-time" data-until="'+esc(promo.ends_at)+'"></small>':'')
 }
 function member(kind){
  if(!account)return show(tr('حسابي','My account'),'<a href="customer.html">'+tr('سجلي الدخول بحساب الزبونة','Sign in to your customer account')+'</a>')
  if(kind==='rate')return show(tr('تقييم المتجر','Store rating'),'<form data-action="rating"><label>'+tr('متاح بعد استلام طلب مسجّل بالحساب','Available after delivery of an account order')+'<select name="rating">'+[5,4,3,2,1].map(n=>'<option value="'+n+'">'+'★'.repeat(n)+'</option>').join('')+'</select></label><button>'+tr('حفظ','Save')+'</button></form>')
  show(tr('المكافآت','Rewards'),(config.reward?'<p>'+tr('شاركي رمزك لكسب نقاط بعد تسليم أول طلب لصديقتك المسجّلة.','Share your code to earn points after your friend’s first account order is delivered.')+' '+config.reward+'</p>'+(profile.ref?'<code>REF-'+esc(profile.ref)+'</code>':''):'')+
   '<form data-action="member">'+(Number(config.birthday)>0?(profile.birthday?'<p>BIRTHDAY · '+config.birthday+'% · '+esc(profile.birthday)+'</p>':'<label>'+tr('تاريخ الميلاد بالشهر واليوم فقط. يُحفظ مرة واحدة.','Birthday month and day only. Saved once.')+'<input name="birthday" placeholder="MM-DD" pattern="[0-9]{2}-[0-9]{2}" dir="ltr"></label>'):'')+'<button>'+tr('تفعيل','Activate')+'</button></form>')
 }
 panel.onsubmit=async e=>{
  e.preventDefault();const op=e.target.dataset.action
  try{await rpc(op,Object.fromEntries(new FormData(e.target)));await load();if(op==='member')member('rewards');else dialog.close()}
  catch(err){alert(err.message)}
 }
 document.addEventListener('click',async e=>{
  const compare=e.target.closest('[data-compare]')
  if(compare){e.stopPropagation();toggle(compare.dataset.compare);return}
  const b=e.target.closest('[data-fn]');if(!b)return
  const {fn,id}=b.dataset
  if(fn==='remind'){
   const tag=await reminder('request')
   if(!tag)return alert(tr('أعيدي فتح السلة بعد لحظة','Reopen your bag in a moment'))
   const url=waLink(contactList(ctx.settings)[0],'ذكرني بسلتي '+tag)
   reminders.innerHTML='<a target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+tr('أرسلي الرسالة خلال 30 دقيقة لتأكيد التذكير مرة واحدة. للإلغاء أرسلي إلغاء.','Send the message within 30 minutes to opt in once. Reply STOP to cancel.')+'</a>'
  }
  if(fn==='cancelReminder'){await reminder('stop');await reminderView()}
  if(fn==='product'){$('#suggestions').hidden=true;ctx.open(products().find(p=>p.id===id))}
  if(fn==='compare')comparison()
  if(fn==='drop'){toggle(id);comparison()}
  if(fn==='repeat')repeat()
  if(fn==='again')again(+id)
  if(fn==='theme'){
   const mode=document.documentElement.dataset.mode==='night'?'light':'night'
   document.documentElement.dataset.mode=mode
   try{localStorage.setItem('zb_mode',mode)}catch{}
   renderTools()
  }
  if(fn==='install'){
   if(install){await install.prompt();install=null}
   else show(tr('تثبيت المتجر','Install app'),tr('من قائمة المتصفح اختاري «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية». على آيفون افتحي المتجر في Safari واضغطي «مشاركة» ثم «إضافة إلى الشاشة الرئيسية».','Choose Install app or Add to Home Screen from the browser menu. On iPhone use Safari → Share → Add to Home Screen.'))
  }
  if(fn==='rate'||fn==='rewards')member(fn)
  if(fn==='returns')show(tr('الاستبدال والاسترجاع','Returns'),'<p>'+esc(config.returns||tr('للاستبدال أو الإرجاع، تواصلي معنا برقم الطلب واسم المنتج لتأكيد الإجراءات قبل إرساله. تبقى حقوقك القانونية محفوظة.','Contact us with your order number and item before returning it. Your statutory rights remain unaffected.'))+'</p>'+contactList(ctx.settings).map(n=>'<a dir="ltr" href="'+esc(waLink(n,tr('استفسار عن استرجاع الطلب رقم ','Return request for order ')))+'">+'+n+'</a> ').join(''))
 },true)
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();install=e})
 if('serviceWorker' in navigator)navigator.serviceWorker.register('/restock-sw.js').catch(()=>{})
 try{if(localStorage.getItem('zb_mode')==='night')document.documentElement.dataset.mode='night'}catch{}
 const title=document.title,description=$('meta[name=description]').content
 function meta(p){
  $('#productInfoSchema')?.remove()
  const url=new URL(location.href)
  url.searchParams.delete('product')
  if(!p){
   document.title=title;$('meta[name=description]').content=description
   historyReplace(url);return
  }
  url.searchParams.set('product',p.id)
  if(url.hash!=='#admin')url.hash=''
  historyReplace(url)
  document.title=p.name+' | Zaina Beauty'
  const details=(p.description_ar||p.benefits_ar||p.name).slice(0,180)
  $('meta[name=description]').content=details
  const data=document.createElement('script');data.id='productInfoSchema';data.type='application/ld+json'
  data.textContent=JSON.stringify({'@context':'https://schema.org','@type':'Product',name:p.name,description:details,
    ...(p.image?{image:[p.image]}:{}),...(p.brand?{brand:{'@type':'Brand',name:p.brand}}:{}),
    offers:{'@type':'Offer',priceCurrency:'JOD',price:shownPrice(p).toFixed(2),availability:'https://schema.org/InStock',url:url.href}})
  document.head.append(data)
 }
 function historyReplace(url){window.history.replaceState(window.history.state,'',url)}
 let deep=false
 function render(){
  renderTools();accountView()
  const id=new URL(location.href).searchParams.get('product')
  if(!deep&&id&&products().length){
   deep=true;const p=products().find(x=>x.id===id)
   if(available(p))setTimeout(()=>ctx.open(p),0)
  }
 }
 return {load,meta,render,card,record,gift,cliq:()=>config.cliq,adminTools:()=>import('./operations.js').then(m=>m.operations(ctx,rpc,load))}
}
