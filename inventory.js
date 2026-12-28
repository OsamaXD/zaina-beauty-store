import {categoryFields,placement,translateCategory,retryCategories} from './departments.js?v=4'
import {photoField} from './photo.js'
import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1/+esm';
import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY} from './supabase-config.js';
const db=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,{auth:{storage:sessionStorage,persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
const $=id=>document.getElementById(id);let products=[],authorized=false;const selected=new Set();
let chosen=null;
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Amman'}).format(new Date());
const expiryOf=p=>p.product_expiry?.expires_on||p.product_expiry?.[0]?.expires_on;
const expired=p=>!!expiryOf(p)&&expiryOf(p)<today();
const status=s=>$('status').textContent=s;
function options(el,values,title){const old=el.value;el.replaceChildren(new Option(title,''),...values.map(v=>new Option(v,v)));if(values.includes(old))el.value=old;}
function brands(){options($('brand'),[...new Set(products.filter(p=>!$('company').value||p.manufacturer===$('company').value).map(p=>p.brand).filter(Boolean))].sort(),'كل البراندات');}
// Keep the old catalog usable during a staged rollout before expiry.sql.
async function fetchProducts(fields,apply){
  const select=cols=>apply(db.from('products').select(cols));
  const result=await select(fields+',product_expiry(expires_on)');
  if(result.error?.code!=='PGRST200')return result;
  const legacy=await select(fields);
  for(const row of legacy.data||[])row.expiryUnavailable=true;
  return legacy;
}
async function load(){if(!authorized)return;const all=[];for(let offset=0;;offset+=500){const {data,error}=await fetchProducts('id,name_ar,name_en,category,subcategory,subcategory_translation,manufacturer,brand,barcode,stock,price_jod,is_active',query=>query.order('id').range(offset,offset+499));if(error){status(error.message);return;}all.push(...data);if(data.length<500)break;}if(!authorized)return;resetTools();products=all.map(p=>({...p,...placement({...p,cat:p.category,subcategory:p.subcategory||''})}));quickCategories.refresh();retryCategories(db,all).catch(()=>{});fillToolProducts();options($('company'),[...new Set(all.map(p=>p.manufacturer).filter(Boolean))].sort(),'كل الشركات');brands();render();status('تم تحميل المخزون');}
function render(){const q=$('search').value.trim().toLowerCase(),f=$('filter').value;const list=products.filter(p=>(!$('company').value||p.manufacturer===$('company').value)&&(!$('brand').value||p.brand===$('brand').value)&&(!q||[p.name_ar,p.name_en,p.barcode].some(v=>String(v||'').toLowerCase().includes(q)))&&(!f||f==='low'&&p.stock<=5||f==='zero'&&p.stock===0||f==='hidden'&&!p.is_active||f==='expired'&&expired(p)||f==='unknown'&&!expiryOf(p)));$('count').textContent=list.length+' منتج';$('rows').replaceChildren();for(const p of list.slice(0,200)){const row=document.createElement('article'),name=document.createElement('strong');name.textContent=p.name_ar;const meta=document.createElement('small');meta.textContent=[p.manufacturer,p.brand,p.barcode].filter(Boolean).join(' · ');name.append(meta);
const date=document.createElement('small');
date.textContent=p.expiryUnavailable?'اختر إدارة الصورة والعرض والصلاحية للتحقق':expiryOf(p)?(expired(p)?'منتهي الصلاحية · ':'صالح حتى ')+expiryOf(p):'الصلاحية غير مسجلة';
if(expired(p))date.className='expired';
name.append(date);
const manage=document.createElement('button');
manage.textContent='إدارة الصورة والعرض والصلاحية';
manage.onclick=()=>openTools(p);const pick=document.createElement('input');pick.type='checkbox';pick.checked=selected.has(p.id);pick.setAttribute('aria-label','اختيار المنتج');pick.onchange=()=>{if(pick.checked)selected.add(p.id);else selected.delete(p.id);};row.append(pick,name);const stock=document.createElement('input');stock.type='number';stock.min=0;stock.step=1;stock.value=p.stock;stock.setAttribute('aria-label','الكمية');const price=document.createElement('input');price.type='number';price.min=0;price.step='.01';price.value=p.price_jod;price.setAttribute('aria-label','السعر');const save=document.createElement('button');save.textContent='حفظ';save.onclick=async()=>{if(!authorized||!stock.value||!price.value||!stock.checkValidity()||!price.checkValidity())return;const patch={};if(Number(stock.value)!==p.stock)patch.stock=Number(stock.value);if(Number(price.value)!==Number(p.price_jod))patch.price_jod=Number(price.value);if(!Object.keys(patch).length)return;save.disabled=true;const {data,error}=await db.from('products').update(patch).eq('id',p.id).eq('stock',p.stock).eq('price_jod',p.price_jod).select('id');save.disabled=false;if(error||!data?.length){status(error?.message||'تغير المنتج، يرجى تحديث المخزون');return;}Object.assign(p,patch);status('تم الحفظ');render();};row.append('الكمية',stock,'السعر د.أ',price,save,manage);$('rows').append(row);}if(list.length>200){const note=document.createElement('p');note.textContent='يتم عرض أول 200 منتج؛ استخدم البحث أو الفلاتر.';$('rows').append(note);}}
async function check(){const {data,error}=await db.rpc('is_nura_admin');authorized=!error&&data===true;$('workspace').hidden=!authorized;$('login').hidden=authorized;if(authorized)await load();else{products=[];quickPhoto.reset();resetTools();fillToolProducts();selected.clear();$('rows').replaceChildren();status('يلزم تسجيل دخول المدير');}}
$('auth').onsubmit=async e=>{e.preventDefault();const form=e.currentTarget;const {error}=await db.auth.signInWithPassword({email:form.email.value,password:form.password.value});form.password.value='';if(error){status(error.message);return;}await check();};
$('logout').onclick=async()=>{await db.auth.signOut({scope:'local'});await check();};$('refresh').onclick=load;$('company').onchange=()=>{brands();render();};$('brand').onchange=render;$('filter').onchange=render;$('search').oninput=render;db.auth.onAuthStateChange((event)=>{if(event==='SIGNED_OUT'){authorized=false;products=[];quickPhoto.reset();selected.clear();resetTools();fillToolProducts();$('rows').replaceChildren();$('workspace').hidden=true;$('login').hidden=false;}});check();
const add=document.createElement('form');add.innerHTML='<h2>إدخال سريع</h2><input name="barcode" placeholder="الباركود" required><input name="name" placeholder="اسم المنتج" required><input name="manufacturer" placeholder="الشركة"><input name="brand" placeholder="البراند"><label>القسم الرئيسي<select name="category" required></select></label><label>القسم الفرعي<input id="quickSub" name="subcategory" required maxlength="80" pattern=".*\\S.*" placeholder="اكتب اسم الفئة بأي من اللغتين"></label><input name="price" type="number" min="0" step=".01" placeholder="السعر" required><input name="stock" type="number" min="0" step="1" placeholder="الكمية" required><div id="quickPhoto"></div><button type="submit">إضافة</button>';
const quickCategories=categoryFields(add.elements.category,add.elements.subcategory,()=>products)
$('workspace').prepend(add);
const quickPhoto=photoField($('quickPhoto'),db,'quickImage')
const editPhoto=photoField($('editPhoto'),db,'editImage')
$('changePhoto').onsubmit=e=>{
  e.preventDefault()
  if($('photoControls').disabled)return
  saveTool(async state=>{
    const image_url=await editPhoto.save()
    if(!authorized||state!==chosen)throw Error('تغيّر المنتج')
    return db.from('products').update({image_url}).eq('id',state.p.id).select('id').single()
  },'تم حفظ صورة المنتج')
}

add.elements.barcode.onkeydown=async e=>{if(e.key!=='Enter')return;e.preventDefault();const code=e.target.value.trim();if(!code||!authorized)return;const {data,error}=await db.from('products').select('id').eq('barcode',code).limit(1);if(error){status(error.message);return;}if(data.length){$('search').value=code;$('company').value='';brands();$('brand').value='';$('filter').value='';render();status('الباركود موجود مسبقاً');}else add.elements.name.focus();};
add.onsubmit=async e=>{e.preventDefault();if(!authorized)return;const f=add.elements,code=f.barcode.value.trim(),name=f.name.value.trim();if(!code||!name)return;const btn=add.querySelector('button[type=submit]');if(btn.disabled)return;btn.disabled=true;try{const {data,error}=await db.from('products').select('id').eq('barcode',code).limit(1);if(error)throw error;if(data.length)throw new Error('الباركود موجود مسبقاً');const fields=quickCategories.values()
const {pendingTranslation,...translation}=await translateCategory(db,fields)
const result=await db.from('products').insert({image_url:await quickPhoto.save(),barcode:code,name_ar:name,manufacturer:f.manufacturer.value.trim()||null,brand:f.brand.value.trim()||null,...fields,...translation,price_jod:Number(f.price.value),stock:Number(f.stock.value),is_active:true});if(result.error)throw result.error;quickPhoto.reset();for(const key of ['barcode','name','price','stock'])f[key].value='';await load();status(pendingTranslation?'تمت الإضافة وستتم إعادة محاولة الترجمة تلقائياً':'تمت إضافة المنتج');f.barcode.focus();}catch(err){status(err.message);}finally{btn.disabled=false;}};

const bulk=document.createElement('form');bulk.innerHTML='<h2>تعديل جماعي للمنتجات المحددة</h2><select name="action"><option value="price_jod">تعيين السعر</option><option value="stock">تعيين الكمية</option><option value="is_active">إظهار أو إخفاء (1 أو 0)</option></select><input name="amount" type="number" min="0" step=".01" required><button>تطبيق</button><button type="button" id="clearSelection">إلغاء التحديد</button>';
$('workspace').prepend(bulk);$('clearSelection').onclick=()=>{selected.clear();render();};
bulk.onsubmit=async e=>{e.preventDefault();if(!authorized)return;const key=bulk.elements.action.value,n=Number(bulk.elements.amount.value),targets=products.filter(p=>selected.has(p.id));if(!targets.length||!Number.isFinite(n)||n<0||key==='stock'&&!Number.isInteger(n)||key==='is_active'&&![0,1].includes(n))return status('تحقق من التحديد والقيمة');if(!confirm('تعديل '+targets.length+' منتج؟'))return;const btn=bulk.querySelector('button');btn.disabled=true;let done=0;try{for(const p of targets){if(!authorized)break;const {data,error}=await db.from('products').update({[key]:key==='is_active'?Boolean(n):n}).eq('id',p.id).eq('stock',p.stock).eq('price_jod',p.price_jod).eq('is_active',p.is_active).select('id');if(error||!data?.length)break;done++;selected.delete(p.id);}await load();status('تم تعديل '+done+' من '+targets.length+' منتج. '+(done<targets.length?'توقف التعديل بسبب تعارض أو خطأ؛ راجع البيانات.':''));}finally{btn.disabled=false;}};

function resetTools(){
  editPhoto.reset()
  $('photoControls').disabled=true
  chosen=null;
  $('tools').hidden=true;
  $('tools').disabled=true;
  $('offerTools').disabled=true;
  $('toolProduct').value='';
  $('expiryStatus').textContent='';
  $('chosen').textContent='لم يتم اختيار منتج';
  $('sales').replaceChildren();
  for(const id of ['dates','banner','flash'])$(id).reset();
  $('toolStatus').textContent='';
}
$('toolProduct').onchange=()=>{
  const p=products.find(item=>item.id===$('toolProduct').value);
  if(p)openTools(p,false);
  else resetTools();
};
function fillToolProducts(){
  $('toolProduct').replaceChildren(new Option('اختر المنتج بالاسم أو الباركود',''),
    ...products.map(p=>new Option([p.name_ar,p.brand,p.barcode||p.id].filter(Boolean).join(' · '),p.id)));
}
async function readExpiry(state){
  const {p}=state;
  $('saveExpiry').disabled=true;
  $('expiry').disabled=true;
  $('expiryStatus').textContent='جارٍ قراءة الصلاحية…';
  try{
    const {data,error}=await db.from('product_expiry').select('expires_on').eq('product_id',p.id).maybeSingle();
    if(!authorized||chosen!==state)return;
    if(error)throw error;
    p.product_expiry=data;
    p.expiryUnavailable=false;
    $('expiry').value=expiryOf(p)||'';
    $('expiry').disabled=false;
    $('saveExpiry').disabled=false;
    $('expiryStatus').textContent='';
    render();
  }catch{
    if(chosen===state)$('expiryStatus').textContent='تعذرت قراءة الصلاحية. اضغط تحديث ثم اختر المنتج مجددًا.';
  }
}
async function openTools(p,scroll=true){
  if(!authorized)return;
  resetTools();
  const state=chosen={p};
  db.from('products').select('image_url').eq('id',p.id).single().then(({data,error})=>{
    if(chosen!==state||!authorized)return
    if(error){$('toolStatus').textContent='تعذّر تحميل صورة المنتج';return}
    editPhoto.reset(data.image_url)
    $('photoControls').disabled=false
  })
  $('toolProduct').value=p.id;
  $('tools').hidden=false;
  $('tools').disabled=false;
  $('controls').open=true;
  $('chosen').textContent=p.name_ar+' · '+(p.barcode||'');
  if(scroll)$('controls').scrollIntoView({block:'start'});
  $('expiry').disabled=false;
  $('saveExpiry').disabled=false;
  $('expiry').value=expiryOf(p)||'';
  if(p.expiryUnavailable)readExpiry(state);
  loadOffers(state).catch(()=>{
    if(chosen===state)$('toolStatus').textContent='تعذر تحميل العروض. يمكنك متابعة تعديل الصلاحية.';
  });
}
async function loadOffers(state){
  const {p}=state;
  const [display,sales]=await Promise.all([
    db.from('store_settings').select('value').eq('key','showcase').maybeSingle(),
    db.from('promotions').select('id,title,ends_at,is_active').eq('promotion_type','product').eq('target',p.id)
  ]);
  if(!authorized||state!==chosen)return;
  $('offerTools').disabled=false;
  state.items=display.data?.value??[];
  const invalid=!!display.error||!Array.isArray(state.items);
  for(const id of ['feature','unbanner'])$(id).disabled=invalid;
  $('banner').querySelector('button').disabled=invalid;
  $('flash').querySelector('button').disabled=!!sales.error;
  if(invalid||sales.error)$('toolStatus').textContent='تعذر تحميل بعض أدوات العروض';
  if(!invalid){
    const find=kind=>state.items.find(x=>x.kind===kind&&x.id===p.id);
    $('feature').textContent=find('featured')?'إلغاء التمييز':'تمييز المنتج';
    const banner=find('banner');
    $('unbanner').disabled=!banner;
    $('headline').value=banner?.title||'';
    $('picture').value=banner?.image||'';
  }
  for(const sale of sales.data||[]){
    if(!sale.ends_at)continue;
    const btn=document.createElement('button');
    btn.type='button';
    btn.textContent=sale.title+' · '+new Date(sale.ends_at).toLocaleString('ar-JO')+(sale.is_active?' · إيقاف':' · تفعيل');
    btn.onclick=()=>{if(chosen===state)saveTool(()=>db.from('promotions').update({is_active:!sale.is_active}).eq('id',sale.id).eq('is_active',sale.is_active).select('id').single())};
    $('sales').append(btn);
  }
}
async function saveTool(write,success='تم الحفظ'){
  if(!authorized||!chosen||$('tools').disabled)return;
  const state=chosen;
  $('tools').disabled=true;
  $('toolStatus').textContent='جارٍ الحفظ…';
  status('');
  try{
    const {error}=await write(state);
    if(error)throw error;
    if(!authorized||chosen!==state)return;
    await openTools(state.p,false);
    if(authorized&&chosen?.p===state.p)$('toolStatus').textContent=success;
  }catch(e){
    if(state===chosen){$('tools').disabled=false;$('toolStatus').textContent='تعذر تأكيد الحفظ. حدّث البيانات قبل المحاولة مجددًا. '+e.message;}
  }
}
$('dates').onsubmit=e=>{
  e.preventDefault();
  if(!chosen||chosen.p.expiryUnavailable)return;
  const expires_on=$('expiry').value;
  return saveTool(async({p})=>{
    const old=expiryOf(p);
    const table=db.from('product_expiry');
    const query=old?table.update({expires_on}).eq('product_id',p.id).eq('expires_on',old):table.insert({product_id:p.id,expires_on});
    const result=await query.select('product_id,expires_on').single();
    if(result.error)return result;
    const saved=await db.from('product_expiry').select('product_id,expires_on').eq('product_id',p.id).single();
    if(saved.error)return saved;
    if(saved.data?.product_id!==p.id||saved.data?.expires_on!==expires_on){
      throw new Error('التاريخ المسترجع لا يطابق التاريخ المطلوب.');
    }
    if(authorized&&products.includes(p)){
      p.product_expiry={expires_on:saved.data.expires_on};render();
    }
    return saved;
  },'تم حفظ تاريخ الصلاحية والتحقق منه: '+expires_on);
};
function place(kind,fields){
  saveTool(({p,items})=>{
    const next=items.filter(x=>x.kind!==kind||x.id!==p.id);
    if(fields||(kind==='featured'&&next.length===items.length))next.push({kind,id:p.id,...fields});
    return db.from('store_settings').upsert({key:'showcase',value:next}).select('key').single();
  });
}
$('feature').onclick=()=>place('featured');
$('unbanner').onclick=()=>place('banner');
$('banner').onsubmit=e=>{
  e.preventDefault();
  const title=$('headline').value.trim(),image=$('picture').value.trim();
  if(title&&image.startsWith('https://'))place('banner',{title,image});
};
$('flash').onsubmit=e=>{
  e.preventDefault();
  const start=new Date($('since').value),end=new Date($('until').value);
  const title=$('saleTitle').value.trim();
  if(!title||!(end>start&&end>Date.now()))return $('toolStatus').textContent='تحقق من العنوان ووقت انتهاء العرض';
  saveTool(({p})=>db.from('promotions').insert({
    title,promotion_type:'product',target:p.id,discount_type:'percent',discount_value:Number($('percent').value),
    starts_at:start.toISOString(),ends_at:end.toISOString(),is_active:true
  }).select('id').single());
};
