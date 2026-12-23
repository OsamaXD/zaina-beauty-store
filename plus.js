export function storePlus(ctx){
 const {customerDb,supabase,esc,tr,money,shownPrice,sellable,products,cart,orders,statusMap}=ctx
 const $=s=>document.querySelector(s),root=$('#discover'),extra=$('#extras'),panel=$('#reports')
 const read=k=>{try{const a=JSON.parse(localStorage.getItem('zb_'+k));return Array.isArray(a)?a:[]}catch{return []}}
 const save=(k,x)=>{try{localStorage.setItem('zb_'+k,JSON.stringify(x))}catch{}}
 const lookup=id=>products().find(p=>p.id===id)
 const available=p=>p&&sellable(p)&&p.stock>0
 const rpc=async(op,arg={},db=customerDb)=>{
   const r=await db.rpc('zaina_store',{op,arg})
   if(r.error)throw Error(r.error.message)
   return r.data
 }
 let home={},tab='new',current='',tracked=[],session=false

 const stock=()=>products().filter(available)
 const btn=(action,text,value='')=>'<button type="button" data-act="'+action+'" data-key="'+esc(value)+'">'+text+'</button>'
 const name=p=>esc(p.name||p.name_ar)
 const items=a=>'<div class="rail">'+a.map(p=>'<button type="button" data-act="open" data-key="'+p.id+'">'+(p.image?'<img loading="lazy" alt="" src="'+esc(p.image)+'">':'')+'<span>'+name(p)+'</span><b dir="ltr">'+money(shownPrice(p))+'</b></button>').join('')+'</div>'
 const pack=(a,price)=>items(a)+btn('pack',tr('إضافة المجموعة للسلة','Add set to bag')+' · '+money(price??a.reduce((n,p)=>n+shownPrice(p),0)),a.map(p=>p.id).join(','))
 const history=()=>read('recent').map(lookup).filter(available)
 function collections(){
   const best=(home.best||[]).map(lookup).filter(available),recent=history()
   const sets={new:[tr('وصل حديثاً','New arrivals'),stock().slice(0,6)],best:[tr('الأكثر مبيعاً','Best sellers'),best],recent:[tr('شاهدتِ مؤخراً','Recently viewed'),recent]}
   if(!sets[tab][1].length)tab='new'
   return '<div class="tabs">'+Object.entries(sets).filter(([,v])=>v[1].length).map(([k,v])=>btn('tab',v[0],k).replace('<button','<button aria-pressed="'+(k===tab)+'"')).join('')+'</div>'+items(sets[tab][1])
 }
 const states=['new','preparing','ready','out_for_delivery','delivered','cancelled']
 const status=s=>tr(statusMap[s],['Received','Preparing','Ready','On the way','Delivered','Cancelled'][states.indexOf(s)])||'—'
 function tracking(){
   const list=[...(home.orders||[]),...tracked.filter(x=>!(home.orders||[]).some(o=>o.number===x.number))]
   return list.length?'<details><summary>'+tr('تتبّع الطلبات','Track orders')+'</summary>'+list.map(o=>'<p>#'+esc(o.number)+' · '+esc(status(o.status))+'</p>').join('')+btn('sync',tr('تحديث','Refresh'))+'</details>':''
 }
 async function sync(){
   try{
    home=await rpc('home')||{}
    tracked=(await Promise.all(read('receipts').slice(0,6).map(async x=>({...x,status:await rpc('track',x)})))).filter(x=>x.status)
    ctx.refresh()
   }catch{ /* The standard storefront stays available during service interruptions. */ }
 }
 customerDb.auth.onAuthStateChange((event,s)=>{session=!!s;if(event!=='TOKEN_REFRESHED')setTimeout(sync,0)})
 function receipt(o){
   save('receipts',[{number:o.order_number,id:o.order_id},...read('receipts')].slice(0,6))
   clearTimeout(timer);setTimeout(sync,0)
   return tr('رقم الطلب ','Order #')+o.order_number+' · '+tr('التوصيل ','Delivery ')+money(o.delivery_fee_jod)+' · '+tr('الإجمالي ','Total ')+money(o.total_jod)
 }
 function shipping(total){
   const el=$('#shipping'),n=Math.round(total*100)
   el.hidden=!n||[...(home.orders||[]),...tracked].some(o=>o.status!=='cancelled')
   el.innerHTML='<small>'+tr('لأول طلب فقط · توصيل مجاني فوق 40 د.أ بعد الخصم','First order only · free delivery over 40 JOD after discounts')+'</small><progress max="4001" value="'+Math.min(n,4001)+'"></progress><small>'+(n>4000?tr('تُراجع الأهلية عند التأكيد','Eligibility checked at checkout'):tr('باقي ','Remaining ')+money((4001-n)/100))+'</small>'
 }
 function discover(show){
   root.hidden=!show
   if(!show)return
   const brands=new Map()
   for(const p of stock())if(p.brand.trim())brands.set(p.brand.trim().toLowerCase(),p.brand.trim())
   const watched=read('watch'),back=watched.map(lookup).filter(available)
   const missing=products().filter(p=>sellable(p)&&p.stock<=0)
   const r=home.rules||{},bundle=(r.bundle||[]).map(lookup)
   root.innerHTML='<div class="spot"><div><small>ZAINA BEAUTY</small><h2>'+tr('اكتشفي روتينك','Discover your routine')+'</h2></div>'+btn('quiz',tr('اختاري احتياجات بشرتك','Choose your skin needs'))+'</div><div id="routine"></div>'+
    '<h3>'+tr('تسوّقي حسب الماركة','Shop by brand')+'</h3><div class="brands">'+Array.from(brands.values()).sort((a,b)=>a.localeCompare(b)).map(b=>btn('brand',home.logos?.[b.toLowerCase()]?'<img referrerpolicy="no-referrer" loading="lazy" src="'+esc(home.logos[b.toLowerCase()])+'" alt="'+esc(b)+'">':esc(b),b)).join('')+'</div>'+
    '<div id="collections">'+collections()+'</div>'+
    (bundle.length>1&&bundle.every(available)&&+r.bundle_pct?'<h3>'+tr('باقة بخصم ','Set discount ')+Number(r.bundle_pct)+'%</h3>'+pack(bundle,Math.min(bundle.reduce((n,p)=>n+shownPrice(p),0),bundle.reduce((n,p)=>n+p.price,0)*(1-r.bundle_pct/100))):'')+
    (r.earn&&r.redeem?'<p>'+tr('رصيد النقاط','Points')+' · '+Number(home.points||0)+' · '+r.earn+tr(' لكل دينار عند التسليم. استخدمي POINTS عند الدفع، كل ',' per JOD on delivery. Use POINTS at checkout, ')+r.redeem+tr(' نقطة بدينار',' points per JOD')+'</p>':'')+
    (Number(r.first_pct)?'<p>'+tr('خصم أول طلب ','First order discount ')+Number(r.first_pct)+'%</p>':'')+
    tracking()+(back.length?'<h3>'+tr('توفّر من جديد','Back in stock')+'</h3>'+items(back)+btn('clear',tr('إخفاء التنبيه','Dismiss')):'')+
    (missing.length?'<details><summary>'+tr('نبّهيني عند التوفّر داخل المتجر','In-store restock alerts')+'</summary><p>'+tr('يظهر التنبيه هنا عند زيارتك التالية من هذا الجهاز.','Alerts appear here on your next visit on this device.')+'</p>'+missing.map(p=>btn('watch',(watched.includes(p.id)?'✓ ':'')+name(p),p.id)).join('')+'</details>':'')
 }
 function quiz(){
   $('#routine').innerHTML='<form><label>'+tr('كيف تشعر بشرتك بعد الغسل؟','How does your skin feel after washing?')+'<select name="skin">'+[tr('مشدودة أو جافة','Tight or dry'),tr('دهنية أو لامعة','Oily'),tr('مناطق جافة وأخرى دهنية','Combination'),tr('متوازنة','Balanced')].map((x,i)=>'<option value="'+i+'">'+x+'</option>').join('')+'</select></label><label>'+tr('هل تتحسّس بسهولة؟','Sensitive skin?')+'<select name="sensitive"><option value="">'+tr('لا','No')+'</option><option value="yes">'+tr('نعم','Yes')+'</option></select></label><button>'+tr('اعرضي روتيني','Show my routine')+'</button></form><div id="matches"></div>'
   $('#routine form').onsubmit=e=>{
    e.preventDefault()
    const f=new FormData(e.target),skin=[/جاف|dry/i,/دهني|oily/i,/مختلط|combination/i,/عادي|normal/i][+f.get('skin')]
    const suitable=stock().filter(p=>{
     const type=p.skin_type_ar+' '+p.skin_type_en
     return p.cat==='skincare'&&(skin.test(type)||/جميع|كل أنواع|all skin/i.test(type))&&(!f.get('sensitive')||/حساس|sensitive/i.test(type))
    })
    const steps=[/غسول|cleanser/i,/مرطب|moisturi/i,/واقي شمس|sunscreen|spf/i]
    const a=[...new Set(steps.map(re=>suitable.find(p=>re.test([p.name_ar,p.name_en,p.subcategory].join(' ')))).filter(Boolean))]
    $('#matches').innerHTML='<p>'+tr('اقتراحات حسب وصف المنتجات المتاحة، وليست تشخيصاً طبياً.','Based on available product labels. Not medical advice.')+'</p>'+(a.length?pack(a):tr('ما في منتجات مطابقة حالياً.','No matching products yet.'))
   }
 }
 function actions(e){
   const b=e.target.closest('[data-act]');if(!b)return
   const k=b.dataset.key
   switch(b.dataset.act){
    case 'brand':ctx.selectBrand(k);break
    case 'quiz':quiz();break
    case 'tab':tab=k;$('#collections').innerHTML=collections();break
    case 'open':ctx.open(lookup(k));break
    case 'sync':sync().then(()=>{const el=root.querySelector('details');if(el)el.open=true});break
    case 'watch':{const a=read('watch');save('watch',a.includes(k)?a.filter(x=>x!==k):[...a,k]);b.textContent=(a.includes(k)?'':'✓ ')+lookup(k).name;break}
    case 'clear':save('watch',read('watch').filter(id=>!available(lookup(id))));ctx.refresh();break
    case 'pack':{
     const a=k.split(',').map(lookup)
     if(a.some(p=>!available(p)||(cart().find(x=>x.id===p.id)?.qty||0)>=Math.min(50,p.stock))||new Set([...cart().map(x=>x.id),...k.split(',')]).size>40)return alert(tr('راجعي الكميات في السلة','Check quantities in your bag'))
     a.forEach(p=>ctx.addProductToCart(p));b.textContent=tr('تمت الإضافة ✓','Added ✓');break
    }
   }
 }
 root.onclick=extra.onclick=actions
 let timer
 function bag(){
  clearTimeout(timer)
  if(session)timer=setTimeout(()=>rpc('bag',{items:cart().map(x=>({id:x.id,qty:x.qty}))}).catch(()=>{}),500)
 }
 function details(p){
  current=p.id
  save('recent',[p.id,...read('recent').filter(id=>id!==p.id)].slice(0,8))
  if($('#collections'))$('#collections').innerHTML=collections()
  const other=stock().find(x=>x.id!==p.id&&x.cat===p.cat&&x.subcategory&&x.subcategory!==p.subcategory&&x.brand===p.brand)||stock().find(x=>x.id!==p.id&&x.cat===p.cat&&x.subcategory&&x.subcategory!==p.subcategory)
  extra.innerHTML=(other?'<h3>'+tr('اشتري معاً','Shop together')+'</h3>'+pack([p,other]):'')+
   '<h3>'+tr('تقييمات المشترين','Buyer reviews')+'</h3><div id="ratings"></div>'+
   (session?'<details><summary>'+tr('قيّمي المنتج بعد استلامه','Review a delivered purchase')+'</summary><form><select aria-label="Stars" name="stars">'+[5,4,3,2,1].map(n=>'<option value="'+n+'">'+'★'.repeat(n)+'</option>').join('')+'</select><textarea required maxlength="500" name="body" placeholder="'+tr('تجربتك مع المنتج','Your experience')+'"></textarea><label>'+tr('صورة عامة اختيارية بدون معلومات شخصية','Optional public photo without personal information')+' (JPEG ≤ 90 KB)<input type="file" accept="image/jpeg" name="photo"></label><button>'+tr('إرسال للمراجعة','Submit for moderation')+'</button></form></details>':'<a href="customer.html">'+tr('سجلي الدخول للتقييم بعد الاستلام','Sign in to review delivered purchases')+'</a>')
  rpc('view',{pid:p.id}).then(a=>{
   if(current===p.id)$('#ratings').innerHTML=a?.length?a.map(review).join(''):tr('كوني أول من يقيّم المنتج','Be the first to review')
  }).catch(()=>{})
  const form=extra.querySelector('form')
  if(form)form.onsubmit=async e=>{
   e.preventDefault()
   const d=new FormData(form),file=d.get('photo')
   if(file.size>90000||file.size&&file.type!=='image/jpeg')return alert('JPEG ≤ 90 KB')
   try{
    const photo=file.size?await new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(file)}):null
    await rpc('review',{pid:p.id,stars:+d.get('stars'),body:d.get('body'),photo})
    form.textContent=tr('شكراً، تقييمك قيد المراجعة','Thank you. Your review is pending moderation.')
   }catch(err){alert(err.message)}
  }
 }
 function review(x){
  return '<article><strong>'+'★'.repeat(x.stars)+'</strong><p>'+esc(x.body)+'</p>'+(x.photo?'<img width="120" alt="" src="'+esc(x.photo)+'">':'')+'</article>'
 }
 $('#adminOrders').addEventListener('click',e=>{
  const b=e.target.closest('[data-invoice]');if(!b||!ctx.admin())return
  const o=orders().find(x=>x.id===b.dataset.invoice);if(!o)return
  const div=document.createElement('section');div.id='invoice'
  div.innerHTML='<img width="90" src="assets/zaina-beige.svg" alt="Zaina Beauty"><h1>فاتورة #'+esc(o.order_number)+'</h1><p>'+esc(o.customer_name)+' · '+esc(o.created_at.slice(0,10))+'</p><table><tr><th>الصنف</th><th>العدد</th><th>بعد الخصم</th></tr>'+o.items.map(i=>'<tr><td>'+esc(i.product_name)+'</td><td>'+i.quantity+'</td><td>'+money(i.line_total_jod)+'</td></tr>').join('')+'</table><p>قبل الخصم '+money(o.subtotal_jod)+' · الخصم '+money(o.discount_jod)+' · التوصيل '+money(o.delivery_fee_jod)+'</p><h2>الإجمالي '+money(o.total_jod)+'</h2>'
  document.body.append(div);window.print();div.remove()
 })
 let generation=0
 async function reports(){
  const version=++generation,admin=ctx.admin()
  if(!admin)return
  const run=(op,arg)=>rpc(op,arg,supabase)
  try{
   const [r,h]=await Promise.all([run('report'),run('home')])
   if(version!==generation||ctx.admin()!==admin)return
   const rules=h.rules,ps=products(),sold=orders().filter(o=>o.order_status==='delivered'&&o.payment_status!=='refunded')
   const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Amman'})
   const summary=(title,len)=>{
    const rows=sold.filter(o=>date.format(new Date(o.created_at)).slice(0,len)===ctx.day().slice(0,len))
    const sum=rows.reduce((a,o)=>a+Number(o.subtotal_jod)-Number(o.discount_jod),0)
    const profit=rows.every(o=>r.sales?.[o.id]!=null)?money(sum-rows.reduce((n,o)=>n+Number(r.sales[o.id]),0)):'بيانات التكلفة ناقصة'
    return '<p>'+title+' · '+rows.length+' طلب · مبيعات '+money(sum)+' · ربح إجمالي '+profit+'</p>'
   }
   const qty=new Map()
   sold.forEach(o=>o.items.forEach(i=>qty.set(i.product_id,(qty.get(i.product_id)||0)+i.quantity)))
   const list=(title,a,fn)=>'<details><summary>'+title+'</summary>'+a.map(p=>'<p>'+name(p)+' · '+esc(fn(p))+'</p>').join('')+'</details>'
   const rank=(title,fn,dir)=>list(title,[...ps].filter(p=>p.active).sort((a,b)=>dir*(fn(a)-fn(b))).slice(0,10),fn)
   const brandKeys=[...new Set(ps.map(p=>p.brand.trim().toLowerCase()).filter(Boolean))].sort()
   const options=ps.map(p=>'<option value="'+p.id+'">'+name(p)+'</option>').join('')
   const field=(k,label,value,max,step=1)=>'<label>'+label+'<input required name="'+k+'" type="number" min="0" max="'+max+'" step="'+step+'" value="'+Number(value)+'"></label>'
   const pending=r.reviews||[],bags=r.bags||[]
   panel.innerHTML='<details><summary>المبيعات والمخزون</summary><small>الطلبات المسلّمة حسب تاريخ الطلب بتوقيت عمّان، دون التوصيل. تُحفظ التكلفة وقت الشراء.</small>'+
    summary('اليوم',10)+summary('الشهر',7)+rank('الأكثر مشاهدة',p=>r.views?.[p.id]||0,-1)+rank('الأقل مبيعاً',p=>qty.get(p.id)||0,1)+
    list('المخزون المتبقي 5 أو أقل',ps.filter(p=>p.active&&p.stock<=5),p=>p.stock)+list('منتهي أو ينتهي خلال 30 يوماً',ps.filter(p=>p.expiresOn&&Date.parse(p.expiresOn)-Date.parse(ctx.day())<=2592000000),p=>p.expiresOn)+
    '<h4>تكلفة الوحدة للطلبات القادمة</h4><form data-op="cost"><select name="pid">'+options+'</select>'+field('cost','التكلفة بالدينار',0,999999,.01)+'<button>حفظ التكلفة</button></form></details>'+
    '<details><summary>سلات الحسابات غير المكتملة منذ يوم إلى 30 يوماً ('+bags.length+')</summary>'+bags.map(b=>'<p>'+esc(b.updated.slice(0,10))+' · '+b.items.map(i=>name(lookup(i?.id)||{})+' × '+esc(i?.qty)).join('، ')+'</p>').join('')+'</details>'+
    '<details><summary>تقييمات للمراجعة ('+pending.length+')</summary>'+pending.map((x,i)=>name(lookup(x.pid)||{})+review(x)+btn('approve','نشر',i)+btn('reject','رفض',i)).join('')+'</details>'+
    '<details><summary>شعارات الماركات</summary><form data-op="logo"><select name="brand">'+brandKeys.map(k=>'<option>'+esc(k)+'</option>').join('')+'</select><label>رابط صورة HTTPS، اتركيه فارغاً لإظهار الاسم<input type="url" name="url" maxlength="1500"></label><button>حفظ الشعار</button></form></details>'+
    '<details><summary>النقاط والباقات وبطاقات الهدايا</summary><p>الصفر يعطّل العرض. يطبّق أفضل خصم واحد. الباقة تخص نسخة واحدة من كل منتج محدد.</p><form data-op="rules">'+field('first','خصم أول طلب %',rules.first_pct,100,.01)+field('earn','نقاط لكل دينار',rules.earn,100)+field('redeem','النقاط اللازمة لاستبدال دينار',rules.redeem,10000)+field('pct','خصم الباقة %',rules.bundle_pct,100,.01)+'<label>منتجات الباقة<select multiple name="bundle">'+options+'</select></label><button>حفظ العروض</button></form>'+
    '<form data-op="gift">'+field('amount','قيمة بطاقة مدفوعة مسبقاً بالدينار',0,10000,.01)+'<button>إصدار بطاقة</button><output></output></form></details>'
   const logo=panel.querySelector('[data-op=logo]')
   logo.elements.brand.onchange=()=>logo.elements.url.value=h.logos?.[logo.elements.brand.value]||''
   logo.elements.brand.onchange()
   const cost=panel.querySelector('[data-op=cost]'),bundle=panel.querySelector('[name=bundle]')
   for(const o of bundle.options)o.selected=rules.bundle.includes(o.value)
   cost.elements.pid.onchange=()=>cost.elements.cost.value=r.costs?.[cost.elements.pid.value]??''
   cost.elements.pid.onchange()
   panel.onclick=async e=>{
    const b=e.target.closest('[data-act]');if(!b)return
    const {uid,pid}=pending[b.dataset.key]
    try{await run(b.dataset.act,{uid,pid});reports()}catch(err){alert(err.message)}
   }
   panel.onsubmit=async e=>{
    e.preventDefault()
    const f=e.target,d=new FormData(f),op=f.dataset.op
    if(op==='gift'&&!confirm('تأكيد إصدار بطاقة بقيمة '+d.get('amount')+' د.أ؟'))return
    if(op==='rules'&&!!Number(d.get('earn'))!==!!Number(d.get('redeem')))return alert('حددي قيمتي النقاط معاً')
    const b=f.querySelector('button');b.disabled=true
    try{
     const result=await run(op,{...Object.fromEntries(d),bundle:d.getAll('bundle')})
     if(op==='gift'){f.querySelector('output').textContent='انسخ الرمز الآن واحفظه بأمان: '+result;f.reset()}
     else{alert('تم الحفظ');reports();sync()}
    }catch(err){alert(err.message)}finally{b.disabled=false}
   }
  }catch{if(ctx.admin()===admin)panel.textContent='تعذّر تحميل التقارير الإضافية'}
 }
 return {reports,details,discover,receipt,bag,shipping}
}
