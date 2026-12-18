import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './supabase-config.js';

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
let products = [], promotions = [], promoRedemptions = [], cart = JSON.parse(localStorage.getItem('nura_cart') || '[]'), orders = [], settings = { whatsapp: '', deliveryFee: null }, filter = 'all', lang = 'ar', adminSession = null;
const cats = { skincare:['العناية بالبشرة','Skincare'], haircare:['العناية بالشعر','Hair care'], supplements:['الفيتامينات والمكملات','Vitamins & supplements'], baby:['الأم والطفل','Mother & baby'], medical:['المستلزمات الطبية','Medical essentials'], personal:['النظافة الشخصية','Personal hygiene'], bodycare:['العناية بالجسم','Body care'], makeup:['المكياج والجمال','Makeup & beauty'], wellness:['الصحة والعافية','Wellness'] };
const catLabel = key => (cats[key]||['',''])[lang==='en'?1:0];
const statusMap = { new:'جديد', preparing:'قيد التجهيز', ready:'جاهز للتوصيل', out_for_delivery:'خرج للتوصيل', delivered:'تم التسليم', cancelled:'ملغي' };
const reverseStatus = Object.fromEntries(Object.entries(statusMap).map(([k,v]) => [v,k]));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = n => `${Number(n || 0).toFixed(2)} JOD`;
function saveCart(){ localStorage.setItem('nura_cart', JSON.stringify(cart)); }
function productFromDb(p){ return { id:p.id, barcode:p.barcode||'', brand:p.brand||'', name:lang==='en'?(p.name_en||p.name_ar):p.name_ar, name_ar:p.name_ar, name_en:p.name_en, description_ar:p.description_ar||'', description_en:p.description_en||'', benefits_ar:p.benefits_ar||'', benefits_en:p.benefits_en||'', ingredients_ar:p.active_ingredients_ar||'', ingredients_en:p.active_ingredients_en||'', usage_ar:p.usage_ar||'', usage_en:p.usage_en||'', warnings_ar:p.warnings_ar||'', warnings_en:p.warnings_en||'', skin_type_ar:p.skin_type_ar||'', skin_type_en:p.skin_type_en||'', size:p.size_label||'', country:p.country_of_origin||'', manufacturer:p.manufacturer||'', cat:p.category, subcategory:p.subcategory||'', price:Number(p.price_jod), image:p.image_url||'', stock:Number(p.stock), active:p.is_active }; }
async function loadPublicSettings(){
  const {data,error}=await supabase.from('store_settings').select('value').eq('key','checkout').maybeSingle();
  if(!error && data?.value){settings.whatsapp=data.value.whatsapp||'';settings.deliveryFee=data.value.delivery_fee_confirmed?Number(data.value.delivery_fee_jod):null;}
}
async function loadProducts(){
  const {data,error}=await supabase.from('products').select('id,name_ar,name_en,description_ar,description_en,benefits_ar,benefits_en,active_ingredients_ar,active_ingredients_en,usage_ar,usage_en,warnings_ar,warnings_en,skin_type_ar,skin_type_en,size_label,country_of_origin,manufacturer,category,subcategory,brand,barcode,price_jod,image_url,stock,is_active').eq('is_active',true).order('created_at',{ascending:false});
  if(error){ console.error(error); $('#productGrid').innerHTML='<div class="empty-products"><b>تعذر تحميل المنتجات حالياً</b><p>تحقق من إعداد قاعدة البيانات وسياسات الوصول.</p></div>'; return; }
  products=data.map(productFromDb); const pr=await supabase.from('promotions').select('*').eq('is_active',true); promotions=pr.error?[]:(pr.data||[]); syncCartPrices(); renderProducts(); renderCart(); renderCampaignBanner();
}
function syncCartPrices(){ cart=cart.map(c=>{const p=products.find(x=>x.id===c.id);return p?{...c,name:p.name,price:p.price,stock:p.stock}:c;}).filter(c=>products.some(p=>p.id===c.id)); saveCart(); }
function activeNow(p){const now=Date.now();return (!p.starts_at||new Date(p.starts_at).getTime()<=now)&&(!p.ends_at||new Date(p.ends_at).getTime()>=now)}
function productPromotions(p){return promotions.filter(x=>x.promotion_type!=='coupon'&&x.is_active&&activeNow(x)&&((x.promotion_type==='product'&&x.target===p.id)||(x.promotion_type==='brand'&&p.brand&&String(x.target).trim().toLowerCase()===p.brand.trim().toLowerCase())))}
function productDiscount(p){const eligible=productPromotions(p);if(!eligible.length)return 0;return Math.min(p.price,Math.max(...eligible.map(x=>x.discount_type==='percent'?p.price*Number(x.discount_value)/100:Number(x.discount_value))))}
function shownPrice(p){return Math.max(0,p.price-productDiscount(p))}
function renderCampaignBanner(){const banner=$('#campaignBanner');if(!banner)return;const campaign=promotions.find(p=>p.promotion_type!=='coupon'&&p.is_active&&p.show_banner&&activeNow(p));if(!campaign){banner.hidden=true;return;}$('#campaignBannerText').textContent=campaign.title;$('#campaignBannerLink').textContent=lang==='en'?'Shop now →':'تسوقي الآن ←';banner.hidden=false;}
function renderProducts(){
  const list=products.filter(p=>p.active&&(filter==='all'||p.cat===filter)&&p.stock>0);
  $('#productGrid').innerHTML=list.length?list.map(p=>`<article class="product product-clickable" data-view="${p.id}" tabindex="0" role="button" aria-label="${esc(p.name)}"><div class="product-art">${productPromotions(p).some(x=>x.show_badge!==false)?`<span class="special-offer-badge">${lang==='en'?'Special offer':'عرض خاص'}</span>`:''}${p.image?`<img src="${esc(p.image)}" alt="${esc(p.name)}">`:'✿'}</div><small>${p.brand?esc(p.brand)+' · ':''}${catLabel(p.cat)}${p.subcategory?` · ${esc(p.subcategory)}`:''}</small><h3>${esc(p.name)}</h3><div class="price">${productDiscount(p)>0?`<s class="old-price">${money(p.price)}</s> <strong class="sale-price">${money(shownPrice(p))}</strong>`:money(p.price)}</div><button class="add" data-add="${p.id}">${lang==='en'?'Add to cart +':'أضف إلى السلة +'}</button><span class="product-view-hint">${lang==='en'?'View details':'عرض التفاصيل'}</span></article>`).join(''):`<div class="empty-products"><div style="font-size:30px;margin-bottom:10px">✿</div><b>${products.length?(lang==='en'?'No products in this category':'لا توجد منتجات متاحة في هذا القسم'):(lang==='en'?'Coming soon':'قريباً نضيف منتجاتنا')}</b><p>${lang==='en'?'Products will appear here once added in the ZAINA BEAUTY admin panel.':'ستظهر المنتجات هنا بعد إضافتها من لوحة إدارة ZAINA BEAUTY.'}</p></div>`;
}
function renderCart(){
  const count=cart.reduce((a,x)=>a+x.qty,0), total=cart.reduce((a,x)=>{const product=products.find(p=>p.id===x.id);return a+(product?shownPrice(product):x.price)*x.qty},0);
  $('#cartCount').textContent=count; $('#cartTotal').textContent=money(total);
  $('#cartItems').innerHTML=cart.length?cart.map(x=>`<div class="cart-line"><div><b>${esc(x.name)}</b><div>${x.qty} × ${money((products.find(p=>p.id===x.id)?shownPrice(products.find(p=>p.id===x.id)):x.price))}</div></div><button data-remove="${x.id}">حذف</button></div>`).join(''):'<p class="empty">سلتك فارغة حالياً</p>';
}
function renderAdmin(){
  const q=($('#adminProductSearch')?.value||'').trim().toLowerCase();const visibleProducts=products.filter(p=>!q||[p.name_ar,p.name_en,p.brand,p.barcode].some(v=>String(v||'').toLowerCase().includes(q)));$('#adminProducts').innerHTML=visibleProducts.length?visibleProducts.map(p=>`<div class="admin-item"><div class="admin-product-info"><b>${esc(p.name_ar)}</b><small>${p.barcode?'باركود: '+esc(p.barcode)+' · ':''}${p.brand?esc(p.brand)+' · ':''}${catLabel(p.cat)}${p.subcategory?' / '+esc(p.subcategory):''} · ${Number(p.price).toFixed(2)} د.أ · المخزون: ${p.stock} · ${p.active?'ظاهر بالمتجر':'مخفي'}</small></div><div class="admin-product-actions"><button type="button" data-edit="${p.id}">تعديل</button><button type="button" data-toggle-active="${p.id}">${p.active?'إخفاء':'إظهار'}</button></div></div>`).join(''):'<p class="empty">لا توجد منتجات مضافة بعد</p>';
  $('#adminOrders').innerHTML=orders.length?orders.map(o=>`<article class="admin-order-card"><div class="admin-order-head"><div><b>#${o.order_number} · ${esc(o.customer_name)}</b><small>${esc(o.phone)} · ${esc(o.city)} · ${esc(o.area)} · ${Number(o.total_jod).toFixed(2)} د.أ</small><small>تاريخ الطلب: ${o.created_at?new Date(o.created_at).toLocaleString('ar-JO'): '—'}</small></div><span class="order-status-pill">${statusMap[o.order_status]||o.order_status}</span></div><div class="admin-order-actions"><select data-status="${o.id}" ${o.order_status==='cancelled'?'disabled':''}>${Object.entries(statusMap).map(([k,v])=>`<option value="${k}" ${o.order_status===k?'selected':''}>${v}</option>`).join('')}</select><button type="button" class="outline order-details-toggle" data-order-details="${o.id}">تفاصيل الطلب</button></div><div class="order-details" id="order-details-${o.id}" hidden><b>العنوان الكامل</b><p>${esc(o.address||'—')}</p><b>المنتجات</b><ul>${(o.items||[]).map(i=>`<li>${esc(i.product_name)} × ${i.quantity} — ${Number(i.line_total_jod||0).toFixed(2)} د.أ</li>`).join('')||'<li>لا توجد تفاصيل أصناف</li>'}</ul><p>المجموع الفرعي: ${Number(o.subtotal_jod||0).toFixed(2)} د.أ · الخصم: ${Number(o.discount_jod||0).toFixed(2)} د.أ · التوصيل: ${Number(o.delivery_fee_jod||0).toFixed(2)} د.أ · الإجمالي: ${Number(o.total_jod||0).toFixed(2)} د.أ</p><p>الدفع: ${o.payment_method==='cod'?'عند الاستلام':'إلكتروني'} — ${o.payment_status==='paid'?'مدفوع':o.payment_status==='pending'?'بانتظار بوابة الدفع':o.payment_status==='failed'?'فشل الدفع':o.payment_status==='refunded'?'مسترد':'غير محصل'}</p>${o.customer_note?`<p>ملاحظات العميل: ${esc(o.customer_note)}</p>`:''}</div></article>`).join(''):'<p class="empty">لا توجد طلبات بعد</p>';
  $('#storeWhatsapp').value=settings.whatsapp||''; $('#deliveryFee').value=settings.deliveryFee??'';
}
function refreshPromotionProductOptions(){const s=$('#promoProduct');if(!s)return;s.innerHTML=products.map(p=>`<option value="${p.id}">${esc(p.name_ar)} — ${esc(p.brand||'بدون شركة')}</option>`).join('')||'<option value="">لا توجد منتجات</option>'}
function renderPromotionAnalytics(){
  const summary=$('#adminPromotionStats'), table=$('#adminPromotionStatsTable');
  if(!summary||!table)return;
  const discountedOrders=orders.filter(o=>Number(o.discount_jod||0)>0);
  const totalDiscount=orders.reduce((sum,o)=>sum+Number(o.discount_jod||0),0);
  const trackedOrderIds=new Set(promoRedemptions.map(x=>x.order_id));
  summary.innerHTML=`<div class="promo-stat-grid"><article class="promo-stat"><small>طلبات عليها خصم</small><b>${discountedOrders.length}</b></article><article class="promo-stat"><small>إجمالي الخصومات لكل الطلبات</small><b>${totalDiscount.toFixed(2)} د.أ</b></article><article class="promo-stat"><small>طلبات مسجلة ضمن إحصائيات العروض</small><b>${trackedOrderIds.size}</b></article></div><p class="admin-note">إجمالي الخصومات يشمل كل الطلبات المحفوظة. إحصائيات كل عرض بالتفصيل تبدأ من تاريخ تشغيل سجل الاستخدام الجديد.</p>`;
  if(!promoRedemptions.length){table.innerHTML='<p class="admin-note">لا توجد استخدامات مسجلة بعد. ستظهر نتائج كل عرض هنا بعد تشغيل تحديث قاعدة البيانات واستلام طلبات جديدة عليها خصومات.</p>';return;}
  const grouped=new Map();
  for(const p of promotions){grouped.set(p.id,{title:p.title,type:p.promotion_type,orders:new Set(),discount:0,quantity:0});}
  for(const row of promoRedemptions){const key=row.promotion_id||`deleted:${row.promotion_title}`;const current=grouped.get(key)||{title:row.promotion_title,type:row.promotion_type,orders:new Set(),discount:0,quantity:0};current.orders.add(row.order_id);current.discount+=Number(row.discount_jod||0);current.quantity+=Number(row.quantity||0);grouped.set(key,current);}
  table.innerHTML=`<div class="promo-stats-table-wrap"><table class="promo-stats-table"><thead><tr><th>العرض</th><th>النوع</th><th>الطلبات</th><th>المنتجات</th><th>إجمالي الخصم</th></tr></thead><tbody>${[...grouped.values()].sort((a,b)=>b.discount-a.discount).map(x=>`<tr><td>${esc(x.title)}</td><td>${x.type==='brand'?'شركة':x.type==='product'?'منتج':'كوبون'}</td><td>${x.orders.size}</td><td>${x.quantity}</td><td>${x.discount.toFixed(2)} د.أ</td></tr>`).join('')}</tbody></table></div>`;
}
function renderPromotionList(){const el=$('#adminPromotions');if(!el)return;el.innerHTML=promotions.length?promotions.map(p=>{const schedule=!p.is_active?'متوقف':p.starts_at&&new Date(p.starts_at)>Date.now()?'مجدول':p.ends_at&&new Date(p.ends_at)<Date.now()?'منتهي':'نشط الآن';const target=p.promotion_type==='brand'?`الشركة: ${esc(p.target)}`:p.promotion_type==='product'?`منتج: ${esc(products.find(x=>x.id===p.target)?.name_ar||'منتج')}`:`الكود: ${esc(p.code)}`;const value=p.discount_type==='percent'?`${p.discount_value}%`:`${Number(p.discount_value).toFixed(2)} د.أ`;return `<div class="admin-item"><div class="admin-product-info"><b>${esc(p.title)} · ${value}</b><small>${target} · ${schedule}${p.show_badge?' · شارة عرض':''}${p.show_banner?' · شريط علوي':''}${p.starts_at?' · يبدأ '+new Date(p.starts_at).toLocaleString('ar-JO'):''}${p.ends_at?' · ينتهي '+new Date(p.ends_at).toLocaleString('ar-JO'):''}</small></div><div class="admin-product-actions"><button type="button" data-promo-toggle="${p.id}">${p.is_active?'إيقاف':'تفعيل'}</button><button type="button" data-promo-delete="${p.id}">حذف</button></div></div>`}).join(''):'<p class="empty">لا توجد عروض مضافة بعد</p>'}
$('#promoType').onchange=()=>{const t=$('#promoType').value;$('#promoTargetLabel').hidden=t==='coupon';$('#promoProductLabel').hidden=t!=='product';$('#promoCodeLabel').hidden=t!=='coupon';$('#promoTargetLabel').querySelector('input').placeholder=t==='brand'?'اكتب اسم الشركة كما هو مسجل بالمنتجات':''};
$('#promoDiscountType').onchange=()=>{$('#promoValue').max=$('#promoDiscountType').value==='percent'?'100':''};
$('#promotionForm').onsubmit=async e=>{e.preventDefault();if(!adminSession)return;const type=$('#promoType').value;const val=Number($('#promoValue').value);if(!(val>0)||( $('#promoDiscountType').value==='percent'&&val>100)){alert('قيمة الخصم غير صحيحة');return}const payload={title:$('#promoTitle').value.trim(),promotion_type:type,target:type==='brand'?$('#promoTarget').value.trim():type==='product'?$('#promoProduct').value:null,code:type==='coupon'?$('#promoCode').value.trim().toUpperCase():null,discount_type:$('#promoDiscountType').value,discount_value:val,starts_at:$('#promoStart').value?new Date($('#promoStart').value).toISOString():null,ends_at:$('#promoEnd').value?new Date($('#promoEnd').value).toISOString():null,is_active:true,show_badge:type!=='coupon'&&$('#promoShowBadge').checked,show_banner:type!=='coupon'&&$('#promoShowBanner').checked};if(type==='coupon'&&!payload.code){alert('أدخل كود الخصم');return}if(type==='brand'&&!payload.target){alert('أدخل اسم الشركة');return}if(type==='product'&&!payload.target){alert('اختر المنتج');return}if(payload.starts_at&&payload.ends_at&&new Date(payload.ends_at)<=new Date(payload.starts_at)){alert('تاريخ نهاية العرض يجب أن يكون بعد تاريخ بدايته');return}const {error}=await supabase.from('promotions').insert(payload);if(error){alert('تعذر إضافة العرض: '+error.message);return}$('#promotionForm').reset();$('#promoType').dispatchEvent(new Event('change'));await loadAdminData();alert('تمت إضافة العرض بنجاح')};
$('#adminPromotions').onclick=async e=>{const t=e.target.closest('[data-promo-toggle]'),d=e.target.closest('[data-promo-delete]');if(t){const p=promotions.find(x=>x.id===t.dataset.promoToggle);if(!p)return;const {error}=await supabase.from('promotions').update({is_active:!p.is_active}).eq('id',p.id);if(error){alert(error.message);return}await loadAdminData()}if(d){if(!confirm('هل تريد حذف هذا العرض؟'))return;const {error}=await supabase.from('promotions').delete().eq('id',d.dataset.promoDelete);if(error){alert(error.message);return}await loadAdminData()}};
function openDrawer(id){$('#overlay').classList.add('show');$(id).classList.add('open')}
function closeAll(){$('#overlay').classList.remove('show');$$('.drawer').forEach(x=>x.classList.remove('open'));$('#checkoutModal').classList.remove('show');$('#productDetailModal').classList.remove('show')}
function showAdminState(session){
  adminSession=session; const logged=!!session;
  $('#adminLogin').hidden=logged; $('#adminLogout').hidden=!logged; $('#adminWorkspace').hidden=!logged; $('#adminRefresh').hidden=!logged;
  $('#adminNotice').textContent=logged?'تم تسجيل الدخول. صلاحيات قاعدة البيانات ستتحقق من دور المدير.':'سجّل الدخول بحساب المدير المصرّح به.';
}
async function loadAdminData(){
  const {data:roleData,error:roleError}=await supabase.rpc('is_nura_admin');
  if(roleError||roleData!==true){ showAdminState(null); alert('هذا الحساب لا يملك صلاحية مدير ZAINA BEAUTY. يجب ضبط app_metadata.role = admin في Supabase.'); return; }
  const [{data:os,error:oe},{data:items,error:ie},{data:ps,error:pe},{data:ss},{data:promoRows,error:promoError},{data:redemptionRows,error:redemptionError}] = await Promise.all([
    supabase.from('orders').select('*').order('created_at',{ascending:false}),
    supabase.from('order_items').select('*'),
    supabase.from('products').select('id,name_ar,name_en,description_ar,description_en,benefits_ar,benefits_en,active_ingredients_ar,active_ingredients_en,usage_ar,usage_en,warnings_ar,warnings_en,skin_type_ar,skin_type_en,size_label,country_of_origin,manufacturer,category,subcategory,brand,barcode,price_jod,image_url,stock,is_active').order('created_at',{ascending:false}),
    supabase.from('store_settings').select('key,value'),
    supabase.from('promotions').select('*').order('created_at',{ascending:false}),
    supabase.from('promotion_redemptions').select('*').order('created_at',{ascending:false})
  ]);
  if(oe||ie||pe){alert('تعذر تحميل بيانات الإدارة. راجع سياسات RLS ومخطط قاعدة البيانات.');console.error(oe,ie,pe);return;}
  if(promoError){console.warn('تعذر تحميل العروض:',promoError.message)} if(redemptionError){console.warn('إحصائيات العروض غير مفعلة بعد:',redemptionError.message);promoRedemptions=[];}else{promoRedemptions=redemptionRows||[];} promotions=promoRows||[]; orders=(os||[]).map(o=>({...o,items:(items||[]).filter(i=>i.order_id===o.id)}));
  products=(ps||[]).map(productFromDb);
  const checkout=(ss||[]).find(x=>x.key==='checkout')?.value||{}; settings.deliveryFee=checkout.delivery_fee_confirmed?Number(checkout.delivery_fee_jod):null; settings.whatsapp=checkout.whatsapp||'';
  renderAdmin(); renderProducts(); renderCart(); renderCampaignBanner(); renderPromotionList(); renderPromotionAnalytics(); refreshPromotionProductOptions();
}
async function openAdmin(){openDrawer('#adminDrawer');const {data:{session}}=await supabase.auth.getSession();if(session){showAdminState(session);await loadAdminData()}else showAdminState(null)}
$('#cartBtn').onclick=()=>{renderCart();openDrawer('#cartDrawer')}; $('#mobileCartBtn')?.addEventListener('click',()=>{renderCart();openDrawer('#cartDrawer')}); $('#overlay').onclick=closeAll; $$('[data-close]').forEach(b=>b.onclick=closeAll);
function addProductToCart(p,b){if(!p||p.stock<1)return;const line=cart.find(x=>x.id===p.id);if(line&&line.qty>=p.stock){alert(lang==='en'?'Requested quantity is unavailable':'الكمية المطلوبة غير متوفرة');return}line?line.qty++:cart.push({...p,qty:1});saveCart();renderCart();if(b){const old=b.textContent;b.textContent=lang==='en'?'Added ✓':'تمت الإضافة ✓';setTimeout(()=>b.textContent=old,900)}}
function openProductDetails(p){if(!p)return;$('#detailImage').innerHTML=p.image?`<img src="${esc(p.image)}" alt="${esc(p.name)}">`:'✿';$('#detailCategory').textContent=catLabel(p.cat);$('#detailName').textContent=p.name||'';$('#detailSubcategory').textContent=p.subcategory||'';$('#detailPrice').innerHTML=productDiscount(p)>0?`<s class="old-price">${money(p.price)}</s> <strong class="sale-price">${money(shownPrice(p))}</strong>`:money(p.price);$('#detailStock').textContent=lang==='en'?`${p.stock} available`:`المتوفر: ${p.stock}`;$('#detailAddBtn').textContent=lang==='en'?'Add to cart':'أضف إلى السلة';$('#detailAddBtn').dataset.add=p.id;const fields=lang==='en'?[['About this product',p.description_en],['Benefits',p.benefits_en],['Active ingredients',p.ingredients_en],['How to use',p.usage_en],['Warnings',p.warnings_en],['Suitable for',p.skin_type_en],['Size',p.size],['Country of origin',p.country],['Manufacturer',p.manufacturer]]:[['عن المنتج',p.description_ar],['الفوائد',p.benefits_ar],['المكونات الفعالة',p.ingredients_ar],['طريقة الاستخدام',p.usage_ar],['التحذيرات',p.warnings_ar],['مناسب لـ',p.skin_type_ar],['الحجم',p.size],['بلد المنشأ',p.country],['الشركة المصنّعة',p.manufacturer]];$('#detailExtra').innerHTML=fields.filter(x=>String(x[1]||'').trim()).map(x=>`<section class="detail-info-section"><h4>${esc(x[0])}</h4><p>${esc(x[1])}</p></section>`).join('');$('#productDetailModal').classList.add('show')}
$('#detailAddBtn').onclick=()=>{const p=products.find(x=>x.id===$('#detailAddBtn').dataset.add);addProductToCart(p);};
$('#productGrid').onclick=e=>{const b=e.target.closest('[data-add]');if(b){e.stopPropagation();const p=products.find(x=>x.id===b.dataset.add);addProductToCart(p,b);return;}const card=e.target.closest('[data-view]');if(card)openProductDetails(products.find(x=>x.id===card.dataset.view));};
$('#productGrid').onkeydown=e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-view]')){e.preventDefault();openProductDetails(products.find(x=>x.id===e.target.dataset.view));}};
$('#cartItems').onclick=e=>{const b=e.target.closest('[data-remove]');if(!b)return;cart=cart.filter(x=>x.id!==b.dataset.remove);saveCart();renderCart()};
$('#filters').onclick=e=>{const b=e.target.closest('[data-filter]');if(!b)return;filter=b.dataset.filter;$$('#filters button').forEach(x=>x.classList.toggle('active',x===b));renderProducts()};
$$('.category').forEach(b=>b.onclick=()=>{const target=$(`#filters button[data-filter="${b.dataset.cat}"]`);if(target)target.click();location.hash='products';$('#products').scrollIntoView({behavior:'smooth'});});
function fillProductForm(p){$('#pEditId').value=p.id;$('#pName').value=p.name_ar||'';$('#pBarcode').value=p.barcode||'';$('#pCat').value=p.cat||'skincare';$('#pSubcategory').value=p.subcategory||'';$('#pBrand').value=p.brand||'';$('#pPrice').value=p.price;$('#pImage').value=p.image||'';$('#pStock').value=p.stock;$('#pDescriptionAr').value=p.description_ar||'';$('#pDescriptionEn').value=p.description_en||'';$('#pBenefitsAr').value=p.benefits_ar||'';$('#pBenefitsEn').value=p.benefits_en||'';$('#pIngredientsAr').value=p.ingredients_ar||'';$('#pIngredientsEn').value=p.ingredients_en||'';$('#pUsageAr').value=p.usage_ar||'';$('#pUsageEn').value=p.usage_en||'';$('#pWarningsAr').value=p.warnings_ar||'';$('#pWarningsEn').value=p.warnings_en||'';$('#pSkinTypeAr').value=p.skin_type_ar||'';$('#pSkinTypeEn').value=p.skin_type_en||'';$('#pSize').value=p.size||'';$('#pCountry').value=p.country||'';$('#pManufacturer').value=p.manufacturer||'';$('#productSubmit').textContent='حفظ التعديلات';$('#cancelProductEdit').hidden=false;}
function resetProductForm(){ $('#productForm').reset(); $('#pEditId').value=''; $('#pBarcode').value=''; $('#pStock').value=0; $('#productSubmit').textContent='إضافة المنتج'; $('#cancelProductEdit').hidden=true; }
$('#cancelProductEdit').onclick=resetProductForm;

$('#aiAutofillBtn').onclick=async()=>{
  if(!adminSession){alert('سجّل الدخول بحساب المدير أولاً.');return;}
  const name=$('#pName').value.trim();
  const barcode=$('#pBarcode').value.trim();
  if(!name&&!barcode){alert('أدخل اسم المنتج أو امسح الباركود أولاً.');$('#pName').focus();return;}
  const button=$('#aiAutofillBtn');
  const status=$('#aiAutofillStatus');
  const verification=$('#aiVerificationNote');
  button.disabled=true;
  button.textContent='جارٍ تجهيز التفاصيل...';
  status.textContent='يتم إعداد معلومات المنتج بالعربية والإنجليزية. قد يستغرق ذلك عدة ثوانٍ.';
  verification.hidden=true;
  try{
    const {data,error}=await supabase.functions.invoke('ai-product-autofill',{
      body:{name,barcode,brand:$('#pBrand').value.trim(),size:$('#pSize').value.trim()}
    });
    if(error) throw error;
    if(!data?.success||!data?.product) throw new Error(data?.error||'لم تصل بيانات المنتج من خدمة الذكاء الاصطناعي.');
    const p=data.product;
    const fields={
      description_ar:'#pDescriptionAr',
      description_en:'#pDescriptionEn',
      benefits_ar:'#pBenefitsAr',
      benefits_en:'#pBenefitsEn',
      active_ingredients_ar:'#pIngredientsAr',
      active_ingredients_en:'#pIngredientsEn',
      usage_ar:'#pUsageAr',
      usage_en:'#pUsageEn',
      warnings_ar:'#pWarningsAr',
      warnings_en:'#pWarningsEn',
      skin_type_ar:'#pSkinTypeAr',
      skin_type_en:'#pSkinTypeEn',
      size_label:'#pSize',
      country_of_origin:'#pCountry',
      manufacturer:'#pManufacturer'
    };
    for(const [key,selector] of Object.entries(fields)){
      if(typeof p[key]==='string'&&p[key].trim()) $(selector).value=p[key].trim();
    }
    const notes=[p.verification_note_ar,p.verification_note_en].filter(x=>typeof x==='string'&&x.trim());
    verification.textContent=notes.length?notes.join('\n\n'):'يرجى مراجعة جميع المعلومات ومقارنتها بعبوة المنتج أو مصدر الشركة المصنّعة قبل الحفظ.';
    verification.hidden=false;
    status.textContent='تم تجهيز التفاصيل. راجع الحقول والملاحظات قبل حفظ المنتج.';
  }catch(error){
    console.error('AI Auto-Fill error:',error);
    status.textContent='تعذر تجهيز التفاصيل: '+(error?.message||'حدث خطأ غير معروف');
  }finally{
    button.disabled=false;
    button.textContent='✦ AI Auto-Fill';
  }
};

function barcodeMessage(message,type='info'){const el=$('#barcodeFeedback');if(el){el.textContent=message;el.className='barcode-feedback '+type}}
function startProductFromBarcode(code){const clean=String(code||'').trim();if(!clean){barcodeMessage('امسح باركوداً أولاً.','error');return}const found=products.find(p=>String(p.barcode||'').trim()===clean);if(found){fillProductForm(found);$('#pBarcode').value=found.barcode||clean;barcodeMessage(`تم العثور على المنتج: ${found.name_ar}. يمكنك تعديل السعر أو المخزون ثم حفظ التعديلات.`,'success');$('#productForm').scrollIntoView({behavior:'smooth',block:'start'});$('#pPrice').focus();}else{resetProductForm();$('#pBarcode').value=clean;barcodeMessage(`الباركود ${clean} غير مسجل. أدخل اسم المنتج وباقي بياناته لإضافته.`,'new');$('#productForm').scrollIntoView({behavior:'smooth',block:'start'});$('#pName').focus();}}
$('#barcodeScanner').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();startProductFromBarcode($('#barcodeScanner').value);$('#barcodeScanner').select();}});
$('#barcodeFindBtn').onclick=()=>{startProductFromBarcode($('#barcodeScanner').value);$('#barcodeScanner').select()};
$('#adminProductSearch')?.addEventListener('input',()=>renderAdmin());
$('#adminRefresh')?.addEventListener('click',()=>loadAdminData());
$('#productForm').onsubmit=async e=>{e.preventDefault();if(!adminSession)return;const editId=$('#pEditId').value;const payload={name_ar:$('#pName').value.trim(),barcode:$('#pBarcode').value.trim()||null,brand:$('#pBrand').value.trim()||null,category:$('#pCat').value,subcategory:$('#pSubcategory').value.trim()||null,price_jod:Number($('#pPrice').value),image_url:$('#pImage').value.trim()||null,stock:Number($('#pStock').value),description_ar:$('#pDescriptionAr').value.trim()||null,description_en:$('#pDescriptionEn').value.trim()||null,benefits_ar:$('#pBenefitsAr').value.trim()||null,benefits_en:$('#pBenefitsEn').value.trim()||null,active_ingredients_ar:$('#pIngredientsAr').value.trim()||null,active_ingredients_en:$('#pIngredientsEn').value.trim()||null,usage_ar:$('#pUsageAr').value.trim()||null,usage_en:$('#pUsageEn').value.trim()||null,warnings_ar:$('#pWarningsAr').value.trim()||null,warnings_en:$('#pWarningsEn').value.trim()||null,skin_type_ar:$('#pSkinTypeAr').value.trim()||null,skin_type_en:$('#pSkinTypeEn').value.trim()||null,size_label:$('#pSize').value.trim()||null,country_of_origin:$('#pCountry').value.trim()||null,manufacturer:$('#pManufacturer').value.trim()||null};const result=editId?await supabase.from('products').update(payload).eq('id',editId):await supabase.from('products').insert({...payload,is_active:true});if(result.error){alert((editId?'تعذر تعديل المنتج: ':'لم تتم إضافة المنتج: ')+result.error.message);return}resetProductForm();await loadAdminData();alert(editId?'تم حفظ تعديلات المنتج بنجاح.':'تمت إضافة المنتج بنجاح.');};
$('#adminProducts').onclick=async e=>{if(!adminSession)return;const edit=e.target.closest('[data-edit]');if(edit){const p=products.find(x=>x.id===edit.dataset.edit);if(!p)return;fillProductForm(p);$('#productForm').scrollIntoView({behavior:'smooth',block:'start'});return;}const toggle=e.target.closest('[data-toggle-active]');if(toggle){const p=products.find(x=>x.id===toggle.dataset.toggleActive);if(!p)return;const next=!p.active;if(!confirm(next?'إظهار المنتج في المتجر؟':'إخفاء المنتج من المتجر؟'))return;const {error}=await supabase.from('products').update({is_active:next}).eq('id',p.id);if(error){alert('تعذر تغيير حالة المنتج: '+error.message);return}await loadAdminData();return;}};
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
    const {data,error}=await supabase.rpc('place_nura_order',{p_customer_name:$('#buyerName').value.trim(),p_phone:$('#buyerPhone').value.trim(),p_city:$('#buyerCity').value,p_area:$('#buyerArea').value.trim(),p_address:$('#buyerAddress').value.trim(),p_payment_method:$('#buyerPayment').value,p_items:items,p_customer_note:null,p_coupon_code:$('#buyerCoupon').value.trim()||null});
    if(error)throw error;const order=Array.isArray(data)?data[0]:data;
    cart=[];saveCart();renderCart();await loadProducts();closeAll();e.target.reset();
    const msg=`طلب جديد من ZAINA BEAUTY%0Aرقم الطلب: ${order.order_number}%0Aالاسم: ${customerName}%0Aالهاتف: ${customerPhone}%0Aالمنطقة: ${customerArea}%0Aالخصم: ${Number(order.discount_jod||0).toFixed(2)} د.أ%0Aالمجموع: ${Number(order.total_jod).toFixed(2)} د.أ`;
    alert($('#buyerPayment').value==='online'?'تم تسجيل الطلب. حالة الدفع معلّقة ولم يتم تحصيل أي مبلغ؛ يجب ربط بوابة دفع قبل تفعيل الدفع الإلكتروني.':(Number(order.discount_jod||0)>0?`تم استلام طلبك بنجاح! تم تطبيق خصم ${Number(order.discount_jod).toFixed(2)} د.أ. سنتواصل معك لتأكيد التوصيل.`:'تم استلام طلبك بنجاح. سنتواصل معك لتأكيد التوصيل.'));
    if(settings.whatsapp)window.open('https://wa.me/'+settings.whatsapp+'?text='+msg,'_blank');
  }catch(err){console.error(err);alert('لم يتم إرسال الطلب: '+(err.message||'خطأ غير معروف')+'\nتأكد من توفر المنتجات وحاول مجدداً.')}finally{if(btn){btn.disabled=false;btn.textContent='إرسال الطلب'}}
};
$('#exportOrders').onclick=()=>{const blob=new Blob([JSON.stringify(orders,null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='zaina-beauty-orders.json';a.click();URL.revokeObjectURL(a.href)};
$('#adminLogin').onsubmit=async e=>{e.preventDefault();const {data,error}=await supabase.auth.signInWithPassword({email:$('#adminEmail').value.trim(),password:$('#adminPassword').value});if(error){alert('تعذر تسجيل الدخول: '+error.message);return}showAdminState(data.session);await loadAdminData();$('#barcodeScanner')?.focus()};
$('#adminLogout').onclick=async()=>{await supabase.auth.signOut();showAdminState(null);orders=[];renderAdmin()};
supabase.auth.onAuthStateChange((_event,session)=>{showAdminState(session)});
$('#langBtn').onclick=()=>{lang=lang==='ar'?'en':'ar';document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr';document.body.classList.toggle('en',lang==='en');$$('[data-ar]').forEach(el=>el.innerHTML=el.dataset[lang]);$('#langBtn').textContent=lang==='ar'?'EN':'عربي';products=products.map(p=>({...p,name:lang==='en'?(p.name_en||p.name_ar):p.name_ar}));renderProducts();renderCart();renderCampaignBanner()};
$('#menuBtn').onclick=()=>$('#nav').classList.toggle('show');
$('#searchBtn').onclick=()=>{const q=prompt('ابحث عن منتج');if(q){const found=products.filter(x=>(x.name_ar||'').toLowerCase().includes(q.toLowerCase())||(x.name_en||'').toLowerCase().includes(q.toLowerCase()));alert(found.length?found.map(x=>x.name_ar+' — '+money(x.price)).join('\n'):'لم يتم العثور على منتجات مطابقة')}};
$('#allProducts').onclick=()=>{filter='all';$$('#filters button').forEach(x=>x.classList.toggle('active',x.dataset.filter==='all'));renderProducts()};
if(location.hash==='#admin')openAdmin();document.addEventListener('keydown',e=>{if(e.ctrlKey&&e.shiftKey&&e.key.toLowerCase()==='a')openAdmin();if(e.key==='Escape')closeAll()});
renderProducts();renderCart();loadPublicSettings();loadProducts();
