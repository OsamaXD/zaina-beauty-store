import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './supabase-config.js';

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
let products = [], cart = JSON.parse(localStorage.getItem('nura_cart') || '[]'), orders = [], settings = { whatsapp: '', deliveryFee: null }, filter = 'all', lang = 'ar', adminSession = null;
const cats = { skincare:['العناية بالبشرة','Skincare'], haircare:['العناية بالشعر','Hair care'], supplements:['الفيتامينات والمكملات','Vitamins & supplements'], baby:['الأم والطفل','Mother & baby'], medical:['المستلزمات الطبية','Medical essentials'], personal:['النظافة الشخصية','Personal hygiene'], bodycare:['العناية بالجسم','Body care'], makeup:['المكياج والجمال','Makeup & beauty'], wellness:['الصحة والعافية','Wellness'] };
const catLabel = key => (cats[key]||['',''])[lang==='en'?1:0];
const statusMap = { new:'جديد', preparing:'قيد التجهيز', ready:'جاهز للتوصيل', out_for_delivery:'خرج للتوصيل', delivered:'تم التسليم', cancelled:'ملغي' };
const reverseStatus = Object.fromEntries(Object.entries(statusMap).map(([k,v]) => [v,k]));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = n => `${Number(n || 0).toFixed(2)} JOD`;
function saveCart(){ localStorage.setItem('nura_cart', JSON.stringify(cart)); }
function productFromDb(p){ return { id:p.id, name:lang==='en'?(p.name_en||p.name_ar):p.name_ar, name_ar:p.name_ar, name_en:p.name_en, cat:p.category, subcategory:p.subcategory||'', price:Number(p.price_jod), image:p.image_url||'', stock:Number(p.stock), active:p.is_active }; }
async function loadPublicSettings(){
  const {data,error}=await supabase.from('store_settings').select('value').eq('key','checkout').maybeSingle();
  if(!error && data?.value){settings.whatsapp=data.value.whatsapp||'';settings.deliveryFee=data.value.delivery_fee_confirmed?Number(data.value.delivery_fee_jod):null;}
}
async function loadProducts(){
  const {data,error}=await supabase.from('products').select('id,name_ar,name_en,category,subcategory,price_jod,image_url,stock,is_active').eq('is_active',true).order('created_at',{ascending:false});
  if(error){ console.error(error); $('#productGrid').innerHTML='<div class="empty-products"><b>تعذر تحميل المنتجات حالياً</b><p>تحقق من إعداد قاعدة البيانات وسياسات الوصول.</p></div>'; return; }
  products=data.map(productFromDb); syncCartPrices(); renderProducts(); renderCart();
}
function syncCartPrices(){ cart=cart.map(c=>{const p=products.find(x=>x.id===c.id);return p?{...c,name:p.name,price:p.price,stock:p.stock}:c;}).filter(c=>products.some(p=>p.id===c.id)); saveCart(); }
function renderProducts(){
  const list=products.filter(p=>p.active&&(filter==='all'||p.cat===filter)&&p.stock>0);
  $('#productGrid').innerHTML=list.length?list.map(p=>`<article class="product product-clickable" data-view="${p.id}" tabindex="0" role="button" aria-label="${esc(p.name)}"><div class="product-art">${p.image?`<img src="${esc(p.image)}" alt="${esc(p.name)}">`:'✿'}</div><small>${catLabel(p.cat)}${p.subcategory?` · ${esc(p.subcategory)}`:''}</small><h3>${esc(p.name)}</h3><div class="price">${money(p.price)}</div><button class="add" data-add="${p.id}">${lang==='en'?'Add to cart +':'أضف إلى السلة +'}</button><span class="product-view-hint">${lang==='en'?'View details':'عرض التفاصيل'}</span></article>`).join(''):`<div class="empty-products"><div style="font-size:30px;margin-bottom:10px">✿</div><b>${products.length?(lang==='en'?'No products in this category':'لا توجد منتجات متاحة في هذا القسم'):(lang==='en'?'Coming soon':'قريباً نضيف منتجاتنا')}</b><p>${lang==='en'?'Products will appear here once added in the ZAINA BEAUTY admin panel.':'ستظهر المنتجات هنا بعد إضافتها من لوحة إدارة ZAINA BEAUTY.'}</p></div>`;
}
function renderCart(){
  const count=cart.reduce((a,x)=>a+x.qty,0), total=cart.reduce((a,x)=>a+x.price*x.qty,0);
  $('#cartCount').textContent=count; $('#cartTotal').textContent=money(total);
  $('#cartItems').innerHTML=cart.length?cart.map(x=>`<div class="cart-line"><div><b>${esc(x.name)}</b><div>${x.qty} × ${money(x.price)}</div></div><button data-remove="${x.id}">حذف</button></div>`).join(''):'<p class="empty">سلتك فارغة حالياً</p>';
}
function renderAdmin(){
  $('#adminProducts').innerHTML=products.length?products.map(p=>`<div class="admin-item"><div class="admin-product-info"><b>${esc(p.name_ar)}</b><small>${catLabel(p.cat)}${p.subcategory?' / '+esc(p.subcategory):''} · ${Number(p.price).toFixed(2)} د.أ · المخزون: ${p.stock} · ${p.active?'ظاهر بالمتجر':'مخفي'}</small></div><div class="admin-product-actions"><button type="button" data-edit="${p.id}">تعديل</button><button type="button" data-toggle-active="${p.id}">${p.active?'إخفاء':'إظهار'}</button></div></div>`).join(''):'<p class="empty">لا توجد منتجات مضافة بعد</p>';
  $('#adminOrders').innerHTML=orders.length?orders.map(o=>`<article class="admin-order-card"><div class="admin-order-head"><div><b>#${o.order_number} · ${esc(o.customer_name)}</b><small>${esc(o.phone)} · ${esc(o.city)} · ${esc(o.area)} · ${Number(o.total_jod).toFixed(2)} د.أ</small><small>تاريخ الطلب: ${o.created_at?new Date(o.created_at).toLocaleString('ar-JO'): '—'}</small></div><span class="order-status-pill">${statusMap[o.order_status]||o.order_status}</span></div><div class="admin-order-actions"><select data-status="${o.id}" ${o.order_status==='cancelled'?'disabled':''}>${Object.entries(statusMap).map(([k,v])=>`<option value="${k}" ${o.order_status===k?'selected':''}>${v}</option>`).join('')}</select><button type="button" class="outline order-details-toggle" data-order-details="${o.id}">تفاصيل الطلب</button></div><div class="order-details" id="order-details-${o.id}" hidden><b>العنوان الكامل</b><p>${esc(o.address||'—')}</p><b>المنتجات</b><ul>${(o.items||[]).map(i=>`<li>${esc(i.product_name)} × ${i.quantity} — ${Number(i.line_total_jod||0).toFixed(2)} د.أ</li>`).join('')||'<li>لا توجد تفاصيل أصناف</li>'}</ul><p>المجموع الفرعي: ${Number(o.subtotal_jod||0).toFixed(2)} د.أ · التوصيل: ${Number(o.delivery_fee_jod||0).toFixed(2)} د.أ · الإجمالي: ${Number(o.total_jod||0).toFixed(2)} د.أ</p><p>الدفع: ${o.payment_method==='cod'?'عند الاستلام':'إلكتروني'} — ${o.payment_status==='paid'?'مدفوع':o.payment_status==='pending'?'بانتظار بوابة الدفع':o.payment_status==='failed'?'فشل الدفع':o.payment_status==='refunded'?'مسترد':'غير محصل'}</p>${o.customer_note?`<p>ملاحظات العميل: ${esc(o.customer_note)}</p>`:''}</div></article>`).join(''):'<p class="empty">لا توجد طلبات بعد</p>';
  $('#storeWhatsapp').value=settings.whatsapp||''; $('#deliveryFee').value=settings.deliveryFee??'';
}
function openDrawer(id){$('#overlay').classList.add('show');$(id).classList.add('open')}
function closeAll(){$('#overlay').classList.remove('show');$$('.drawer').forEach(x=>x.classList.remove('open'));$('#checkoutModal').classList.remove('show');$('#productDetailModal').classList.remove('show')}
function showAdminState(session){
  adminSession=session; const logged=!!session;
  $('#adminLogin').hidden=logged; $('#adminLogout').hidden=!logged; $('#adminWorkspace').hidden=!logged;
  $('#adminNotice').textContent=logged?'تم تسجيل الدخول. صلاحيات قاعدة البيانات ستتحقق من دور المدير.':'سجّل الدخول بحساب المدير المصرّح به.';
}
async function loadAdminData(){
  const {data:roleData,error:roleError}=await supabase.rpc('is_nura_admin');
  if(roleError||roleData!==true){ showAdminState(null); alert('هذا الحساب لا يملك صلاحية مدير ZAINA BEAUTY. يجب ضبط app_metadata.role = admin في Supabase.'); return; }
  const [{data:os,error:oe},{data:items,error:ie},{data:ps,error:pe},{data:ss}] = await Promise.all([
    supabase.from('orders').select('*').order('created_at',{ascending:false}),
    supabase.from('order_items').select('*'),
    supabase.from('products').select('id,name_ar,name_en,category,subcategory,price_jod,image_url,stock,is_active').order('created_at',{ascending:false}),
    supabase.from('store_settings').select('key,value')
  ]);
  if(oe||ie||pe){alert('تعذر تحميل بيانات الإدارة. راجع سياسات RLS ومخطط قاعدة البيانات.');console.error(oe,ie,pe);return;}
  orders=(os||[]).map(o=>({...o,items:(items||[]).filter(i=>i.order_id===o.id)}));
  products=(ps||[]).map(productFromDb);
  const checkout=(ss||[]).find(x=>x.key==='checkout')?.value||{}; settings.deliveryFee=checkout.delivery_fee_confirmed?Number(checkout.delivery_fee_jod):null; settings.whatsapp=checkout.whatsapp||'';
  renderAdmin(); renderProducts(); renderCart();
}
async function openAdmin(){openDrawer('#adminDrawer');const {data:{session}}=await supabase.auth.getSession();if(session){showAdminState(session);await loadAdminData()}else showAdminState(null)}
$('#cartBtn').onclick=()=>{renderCart();openDrawer('#cartDrawer')}; $('#mobileCartBtn')?.addEventListener('click',()=>{renderCart();openDrawer('#cartDrawer')}); $('#overlay').onclick=closeAll; $$('[data-close]').forEach(b=>b.onclick=closeAll);
function addProductToCart(p,b){if(!p||p.stock<1)return;const line=cart.find(x=>x.id===p.id);if(line&&line.qty>=p.stock){alert(lang==='en'?'Requested quantity is unavailable':'الكمية المطلوبة غير متوفرة');return}line?line.qty++:cart.push({...p,qty:1});saveCart();renderCart();if(b){const old=b.textContent;b.textContent=lang==='en'?'Added ✓':'تمت الإضافة ✓';setTimeout(()=>b.textContent=old,900)}}
function openProductDetails(p){if(!p)return;$('#detailImage').innerHTML=p.image?`<img src="${esc(p.image)}" alt="${esc(p.name)}">`:'✿';$('#detailCategory').textContent=catLabel(p.cat);$('#detailName').textContent=p.name||'';$('#detailSubcategory').textContent=p.subcategory||'';$('#detailPrice').textContent=money(p.price);$('#detailStock').textContent=lang==='en'?`${p.stock} available`:`المتوفر: ${p.stock}`;$('#detailAddBtn').textContent=lang==='en'?'Add to cart':'أضف إلى السلة';$('#detailAddBtn').dataset.add=p.id;$('#productDetailModal').classList.add('show')}
$('#detailAddBtn').onclick=()=>{const p=products.find(x=>x.id===$('#detailAddBtn').dataset.add);addProductToCart(p);};
$('#productGrid').onclick=e=>{const b=e.target.closest('[data-add]');if(b){e.stopPropagation();const p=products.find(x=>x.id===b.dataset.add);addProductToCart(p,b);return;}const card=e.target.closest('[data-view]');if(card)openProductDetails(products.find(x=>x.id===card.dataset.view));};
$('#productGrid').onkeydown=e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-view]')){e.preventDefault();openProductDetails(products.find(x=>x.id===e.target.dataset.view));}};
$('#cartItems').onclick=e=>{const b=e.target.closest('[data-remove]');if(!b)return;cart=cart.filter(x=>x.id!==b.dataset.remove);saveCart();renderCart()};
$('#filters').onclick=e=>{const b=e.target.closest('[data-filter]');if(!b)return;filter=b.dataset.filter;$$('#filters button').forEach(x=>x.classList.toggle('active',x===b));renderProducts()};
$$('.category').forEach(b=>b.onclick=()=>{const target=$(`#filters button[data-filter="${b.dataset.cat}"]`);if(target)target.click();location.hash='products';$('#products').scrollIntoView({behavior:'smooth'});});
function resetProductForm(){ $('#productForm').reset(); $('#pEditId').value=''; $('#pStock').value=0; $('#productSubmit').textContent='إضافة المنتج'; $('#cancelProductEdit').hidden=true; }
$('#cancelProductEdit').onclick=resetProductForm;
$('#productForm').onsubmit=async e=>{e.preventDefault();if(!adminSession)return;const editId=$('#pEditId').value;const payload={name_ar:$('#pName').value.trim(),category:$('#pCat').value,subcategory:$('#pSubcategory').value.trim()||null,price_jod:Number($('#pPrice').value),image_url:$('#pImage').value.trim()||null,stock:Number($('#pStock').value)};const result=editId?await supabase.from('products').update(payload).eq('id',editId):await supabase.from('products').insert({...payload,is_active:true});if(result.error){alert((editId?'تعذر تعديل المنتج: ':'لم تتم إضافة المنتج: ')+result.error.message);return}resetProductForm();await loadAdminData();alert(editId?'تم حفظ تعديلات المنتج بنجاح.':'تمت إضافة المنتج بنجاح.');};
$('#adminProducts').onclick=async e=>{if(!adminSession)return;const edit=e.target.closest('[data-edit]');if(edit){const p=products.find(x=>x.id===edit.dataset.edit);if(!p)return;$('#pEditId').value=p.id;$('#pName').value=p.name_ar||'';$('#pCat').value=p.cat;$('#pSubcategory').value=p.subcategory||'';$('#pPrice').value=p.price;$('#pImage').value=p.image||'';$('#pStock').value=p.stock;$('#productSubmit').textContent='حفظ التعديلات';$('#cancelProductEdit').hidden=false;$('#productForm').scrollIntoView({behavior:'smooth',block:'start'});return;}const toggle=e.target.closest('[data-toggle-active]');if(toggle){const p=products.find(x=>x.id===toggle.dataset.toggleActive);if(!p)return;const next=!p.active;if(!confirm(next?'إظهار المنتج في المتجر؟':'إخفاء المنتج من المتجر؟'))return;const {error}=await supabase.from('products').update({is_active:next}).eq('id',p.id);if(error){alert('تعذر تغيير حالة المنتج: '+error.message);return}await loadAdminData();return;}};
$('#adminOrders').onclick=e=>{const b=e.target.closest('[data-order-details]');if(!b)return;const panel=$('#order-details-'+b.dataset.orderDetails);const opening=panel.hidden;panel.hidden=!opening;b.textContent=opening?'إخفاء التفاصيل':'تفاصيل الطلب'};
$('#adminOrders').onchange=async e=>{const s=e.target.closest('[data-status]');if(!s||!adminSession)return;const order=orders.find(o=>o.id===s.dataset.status);if(!order)return;const nextStatus=s.value;if(nextStatus==='cancelled'){if(!confirm('تأكيد إلغاء الطلب؟ سيتم إرجاع كميات المنتجات إلى المخزون مرة واحدة.')){s.value=order.order_status;return}const {error}=await supabase.rpc('cancel_nura_order',{p_order_id:order.id});if(error){alert('تعذر إلغاء الطلب: '+error.message+'\nتأكد من تشغيل أمر إعداد الإلغاء في Supabase.');s.value=order.order_status;return}}else{const {error}=await supabase.from('orders').update({order_status:nextStatus,updated_at:new Date().toISOString()}).eq('id',order.id);if(error){alert('تعذر تحديث حالة الطلب: '+error.message);s.value=order.order_status;return}}await loadAdminData()};
$('#settingsForm').onsubmit=async e=>{e.preventDefault();if(!adminSession)return;settings.whatsapp=$('#storeWhatsapp').value.replace(/\D/g,'');const fee=$('#deliveryFee').value===''?0:Number($('#deliveryFee').value);const value={delivery_fee_jod:fee,delivery_fee_confirmed:$('#deliveryFee').value!=='',whatsapp:settings.whatsapp};const {error}=await supabase.from('store_settings').upsert({key:'checkout',value,updated_at:new Date().toISOString()});if(error){alert('تعذر حفظ الإعدادات: '+error.message);return}settings.deliveryFee=value.delivery_fee_confirmed?fee:null;alert('تم حفظ إعدادات التوصيل وواتساب في قاعدة البيانات.')};
$('#checkoutBtn').onclick=()=>{if(!cart.length){alert('السلة فارغة');return}$('#checkoutModal').classList.add('show')};
$('#checkoutForm').onsubmit=async e=>{
  e.preventDefault();if(!cart.length){alert('السلة فارغة');return}
  const btn=e.submitter; if(btn){btn.disabled=true;btn.textContent='جارٍ إرسال الطلب…'}
  try{
    const customerName=$('#buyerName').value.trim(), customerPhone=$('#buyerPhone').value.trim(), customerArea=$('#buyerArea').value.trim();
    const items=cart.map(x=>({product_id:x.id,quantity:x.qty}));
    const {data,error}=await supabase.rpc('place_nura_order',{p_customer_name:$('#buyerName').value.trim(),p_phone:$('#buyerPhone').value.trim(),p_city:$('#buyerCity').value,p_area:$('#buyerArea').value.trim(),p_address:$('#buyerAddress').value.trim(),p_payment_method:$('#buyerPayment').value,p_items:items,p_customer_note:null});
    if(error)throw error;const order=Array.isArray(data)?data[0]:data;
    cart=[];saveCart();renderCart();await loadProducts();closeAll();e.target.reset();
    const msg=`طلب جديد من ZAINA BEAUTY%0Aرقم الطلب: ${order.order_number}%0Aالاسم: ${customerName}%0Aالهاتف: ${customerPhone}%0Aالمنطقة: ${customerArea}%0Aالمجموع: ${Number(order.total_jod).toFixed(2)} د.أ`;
    alert($('#buyerPayment').value==='online'?'تم تسجيل الطلب. حالة الدفع معلّقة ولم يتم تحصيل أي مبلغ؛ يجب ربط بوابة دفع قبل تفعيل الدفع الإلكتروني.':'تم استلام طلبك بنجاح. سنتواصل معك لتأكيد التوصيل.');
    if(settings.whatsapp)window.open('https://wa.me/'+settings.whatsapp+'?text='+msg,'_blank');
  }catch(err){console.error(err);alert('لم يتم إرسال الطلب: '+(err.message||'خطأ غير معروف')+'\nتأكد من توفر المنتجات وحاول مجدداً.')}finally{if(btn){btn.disabled=false;btn.textContent='إرسال الطلب'}}
};
$('#exportOrders').onclick=()=>{const blob=new Blob([JSON.stringify(orders,null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='zaina-beauty-orders.json';a.click();URL.revokeObjectURL(a.href)};
$('#adminLogin').onsubmit=async e=>{e.preventDefault();const {data,error}=await supabase.auth.signInWithPassword({email:$('#adminEmail').value.trim(),password:$('#adminPassword').value});if(error){alert('تعذر تسجيل الدخول: '+error.message);return}showAdminState(data.session);await loadAdminData()};
$('#adminLogout').onclick=async()=>{await supabase.auth.signOut();showAdminState(null);orders=[];renderAdmin()};
supabase.auth.onAuthStateChange((_event,session)=>{showAdminState(session)});
$('#langBtn').onclick=()=>{lang=lang==='ar'?'en':'ar';document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr';document.body.classList.toggle('en',lang==='en');$$('[data-ar]').forEach(el=>el.innerHTML=el.dataset[lang]);$('#langBtn').textContent=lang==='ar'?'EN':'عربي';products=products.map(p=>({...p,name:lang==='en'?(p.name_en||p.name_ar):p.name_ar}));renderProducts();renderCart()};
$('#menuBtn').onclick=()=>$('#nav').classList.toggle('show');
$('#searchBtn').onclick=()=>{const q=prompt('ابحث عن منتج');if(q){const found=products.filter(x=>(x.name_ar||'').toLowerCase().includes(q.toLowerCase())||(x.name_en||'').toLowerCase().includes(q.toLowerCase()));alert(found.length?found.map(x=>x.name_ar+' — '+money(x.price)).join('\n'):'لم يتم العثور على منتجات مطابقة')}};
$('#allProducts').onclick=()=>{filter='all';$$('#filters button').forEach(x=>x.classList.toggle('active',x.dataset.filter==='all'));renderProducts()};
if(location.hash==='#admin')openAdmin();document.addEventListener('keydown',e=>{if(e.ctrlKey&&e.shiftKey&&e.key.toLowerCase()==='a')openAdmin();if(e.key==='Escape')closeAll()});
renderProducts();renderCart();loadPublicSettings();loadProducts();
