const keys={barcode:['barcode','باركود','الباركود'],price:['price','price_jod','السعر'],stock:['stock','الكمية','المخزون'],name:['name','name_ar','الاسم','اسم المنتج'],category:['category','القسم'],brand:['brand','الماركة']}
export function mapping(rows,products,cats){
 const [head,...data]=rows
 if(!head||data.length>500)throw Error('المطلوب صف عناوين ثم 1–500 منتج')
 const columns=Object.fromEntries(Object.entries(keys).map(([k,a])=>[k,head.findIndex(x=>a.includes(String(x).trim().toLowerCase()))]))
 if(columns.barcode<0||columns.price<0)throw Error('عمودا الباركود والسعر مطلوبان')
 const seen=new Set()
 return data.map((row,i)=>{
  const get=k=>String(row[columns[k]]??'').trim()
  const barcode=get('barcode'),price=Number(get('price')),stock=get('stock')===''?null:Number(get('stock'))
  const found=products.filter(p=>p.barcode===barcode)
  if(!/^[a-z0-9_-]{3,48}$/i.test(barcode)||seen.has(barcode)||found.length>1||!/^\d+(\.\d{1,2})?$/.test(get('price'))||price>999999||(stock!==null&&(!Number.isInteger(stock)||stock<0||stock>1000000)))throw Error('تحقّق من الباركود والسعر والكمية في الصف '+(i+2))
  seen.add(barcode)
  const p=found[0]
  if(!p&&(!get('name')||!Object.hasOwn(cats,get('category'))||stock===null))throw Error('المنتج الجديد يحتاج الاسم ورمز القسم والكمية في الصف '+(i+2))
  return {id:p?.id,previous:p?.price,before:p?.stock,barcode,price,stock,name:p?.name_ar||get('name'),brand:get('brand'),category:get('category')}
 })
}
let serial=0
export async function operations(ctx,rpc,load){
 const session=ctx.admin(),version=++serial
 if(!session)return
 const run=(op,arg)=>rpc(op,arg,ctx.supabase)
 const [data,view]=await Promise.all([run('admin'),run('public')])
 if(ctx.admin()!==session||version!==serial)return
 const root=document.querySelector('#operations'),{esc,money}=ctx,ps=ctx.products(),settings=view.shop||{}
 const tab=(name,body)=>'<details><summary>'+name+'</summary>'+body+'</details>'
 const field=(label,k,v='',attr='')=>'<label>'+label+'<input name="'+k+'" value="'+esc(v)+'" '+attr+'></label>'
 const form=(op,body,submit='حفظ')=>'<form data-op="'+op+'">'+body+'<button>'+submit+'</button></form>'
 const choices=a=>a.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name_ar||p.name)+'</option>').join('')
 const list=a=>'<div class="scrollTable">'+a.map(x=>'<p>'+esc(x)+'</p>').join('')+'</div>'
 const suppliers=data.suppliers||[],days=data.days||[]
 root.innerHTML=tab('أداء المتجر','<select id="range" aria-label="الفترة"><option value="7">آخر 7 أيام</option><option value="30">آخر 30 يوماً</option><option value="12">آخر 12 شهراً</option></select><div id="plot"></div>')+
 tab('استيراد الأسعار والمنتجات من Excel','<p>ملف xlsx حتى 500 صف. عناوين الأعمدة بالترتيب المقترح</p><code dir="ltr">barcode, price, stock, name, category, brand</code><p>نسّق الباركود كنص للحفاظ على الأصفار. للمنتج الحالي يُعدّل السعر والكمية فقط، وتبقى الكمية كما هي عند تركها فارغة. تُحفظ المنتجات الجديدة غير منشورة.</p><p>'+esc(Object.keys(ctx.cats).join(' · '))+'</p><input type="file" id="excel" accept=".xlsx"><div id="previewImport"></div>')+
 tab('طباعة ملصقات الباركود والسعر',form('label','<select multiple required size="7" name="product">'+choices(ps.filter(p=>p.barcode))+'</select>'+field('عدد الملصقات لكل صنف','count',1,'type="number" min="1" max="50" required'),'معاينة الطباعة'))+
 tab('المورّدون وفواتير الشراء',form('supplier',field('اسم المورّد','name','','required maxlength="120"')+field('وسيلة التواصل','contact','','maxlength="160"'),'إضافة مورّد')+
 list(suppliers.map(s=>s.name+' · '+(s.contact||'')))+
 (suppliers.length?form('purchase','<label>المورّد<select name="supplier">'+choices(suppliers)+'</select></label>'+field('رقم الفاتورة','invoice','','required maxlength="80"')+field('القيمة بالدينار','amount','','type="number" min="0.01" step="0.01" required')+field('تاريخ الشراء','purchased',ctx.day(),'type="date" required'),'تسجيل فاتورة دون تغيير المخزون'):'')+
 list((data.purchases||[]).map(x=>x.purchased+' · '+suppliers.find(s=>s.id===x.supplier)?.name+' · '+x.invoice+' · '+money(x.amount))))+
 tab('المكافآت والدفع والاسترجاع',form('options',field('خصم يوم الميلاد % للحساب مرة في السنة','birthday',settings.birthday||0,'required type="number" min="0" max="100" step=".01"')+field('نقاط الإحالة بعد تسليم أول طلب للمستخدم المُحال','reward',settings.reward||0,'required type="number" min="0" max="10000"')+
 '<label>كل ثالث قطعة مجانية من نفس الصنف ضمن أفضل عرض<select multiple size="7" name="trio">'+choices(ps)+'</select></label>'+
 field('اسم CliQ التجاري العلني للتحويل اليدوي. اتركيه فارغاً للتعطيل','cliq',settings.cliq,'maxlength="50"')+'<label>سياسة الاستبدال والاسترجاع المنشورة<textarea name="returns" maxlength="1800">'+esc(settings.returns)+'</textarea></label>'))+
 tab('آخر 100 تعديل للموظفين',list((data.audit||[]).map(x=>new Date(x.at).toLocaleString('ar-JO')+' · '+x.entity+' '+x.action+' · '+(x.object_id||'')+' · '+(x.fields||[]).join(', ')+' · '+x.actor)))+
 tab('نسخ البيانات اليومية','<p>آخر 14 يوماً داخل قاعدة المتجر. تشمل الكتالوج والعمليات والمبالغ دون بيانات اتصال المشترين. احفظ النسخة المنزّلة بمكان آمن.</p>'+form('backup','<select name="day" required>'+days.map(d=>'<option>'+esc(d)+'</option>').join('')+'</select>','تنزيل نسخة JSON'))
 const $=s=>root.querySelector(s)
 for(const o of $('[name=trio]').options)o.selected=settings.trio?.includes(o.value)||false
 const plot=()=>{
  const n=Number($('#range').value),months=n===12,bins={}
  const d=new Date(ctx.day()+'T12:00:00Z')
  if(months)d.setUTCDate(1)
  for(let i=0;i<n;i++){
   bins[d.toISOString().slice(0,months?7:10)]={amount:0,n:0}
   if(months)d.setUTCMonth(d.getUTCMonth()-1);else d.setUTCDate(d.getUTCDate()-1)
  }
  const fmt=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Amman'})
  for(const o of ctx.orders()){
   const row=bins[fmt.format(new Date(o.created_at)).slice(0,months?7:10)]
   if(row&&o.order_status==='delivered'&&o.payment_status!=='refunded'){row.amount+=+o.subtotal_jod-Number(o.discount_jod||0);row.n++}
  }
  const a=Object.entries(bins).reverse(),max=Math.max(1,...a.map(([,x])=>x.amount))
  const label=([date,x])=>date+' · '+x.n+' طلب · '+money(x.amount)
  $('#plot').innerHTML='<p>المبيعات المسلّمة بعد الخصم دون التوصيل · '+money(a.reduce((t,[,x])=>t+x.amount,0))+'</p><svg viewBox="0 0 600 180" dir="ltr">'+a.map((x,i)=>{
   const h=Math.max(3,x[1].amount/max*140),w=600/n
   return '<rect class="bar" tabindex="0" aria-label="'+label(x)+'" data-bar="'+i+'" x="'+(i*w+2)+'" y="'+(150-h)+'" width="'+(w-4)+'" height="'+h+'" rx="3"><title>'+label(x)+'</title></rect>'
  }).join('')+'</svg><output>'+label(a.at(-1))+'</output>'
  for(const b of root.querySelectorAll('[data-bar]'))b.onclick=b.onfocus=b.onmouseenter=()=>$('#plot output').textContent=label(a[b.dataset.bar])
 }
 $('#range').onchange=plot;plot()
 let rows=[],counter=0
 $('#excel').onchange=async e=>{
  const f=e.target.files[0],id=++counter,out=$('#previewImport')
  out.replaceChildren();rows=[]
  if(!f)return
  try{
   if(f.size>2000000||!f.name.toLowerCase().endsWith('.xlsx'))throw Error('اختر ملف xlsx حتى 2 ميجابايت')
   const {readSheet}=await import('./vendor/import.js')
   const sheet=await readSheet(f)
   if(counter!==id)return
   rows=mapping(sheet,ps,ctx.cats)
   if(!rows.length)throw Error('الملف فارغ')
   out.innerHTML=list(rows.map(r=>[r.barcode,r.name,r.id?'تعديل':'جديد',money(r.price),'الكمية '+(r.stock??'دون تغيير')].join(' · ')))+form('import','','اعتماد '+rows.length+' منتج')
  }catch(err){out.textContent=err.message}
 }
 root.onsubmit=async e=>{
  e.preventDefault()
  const f=e.target,op=f.dataset.op,fd=new FormData(f),arg=Object.fromEntries(fd),b=f.querySelector('button')
  b.disabled=true
  try{
   if(op==='backup'){
    const payload=await run('backup',arg)
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(payload)],{type:'application/json'}));a.download='zaina-'+arg.day+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);return
   }
   if(op==='label'){
    const selected=ps.filter(p=>fd.getAll('product').includes(p.id))
    if(selected.length*Number(arg.count)>200)throw Error('الحد 200 ملصق')
    const {barcode}=await import('./vendor/import.js')
    const div=document.createElement('div');div.id='labels'
    for(const p of selected)for(let i=0;i<+arg.count;i++){
     const card=document.createElement('article')
     card.innerHTML=esc(p.name_ar)+'<svg></svg><b>'+money(ctx.shownPrice(p))+'</b>'
     barcode(card.querySelector('svg'),p.barcode,{format:'CODE128',height:48,margin:6,fontSize:16})
     div.append(card)
    }
    document.body.append(div);try{window.print()}finally{div.remove()}return
   }
   if(op==='options')arg.trio=fd.getAll('trio')
   if(op==='import'){if(!rows.length||!confirm('اعتماد التغييرات الظاهرة في المعاينة؟'))return;arg.rows=rows}
   await run(op,arg);alert('تم الحفظ')
   if(op==='options')await load()
   await ctx.reload()
  }catch(err){alert(err.message||'تعذّر الحفظ أو الطباعة')}finally{b.disabled=false}
 }
}
