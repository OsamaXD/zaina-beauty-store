import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1/+esm';
import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY} from './supabase-config.js';
const fill = document.createElement('button');
fill.type = 'button';
fill.className = 'outline full';
fill.dataset.ar = 'استخدام بيانات حسابي';
fill.dataset.en = 'Use my saved details';
fill.hidden = true;
document.getElementById('accountHint').after(fill);
const db = createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,{auth:{
  storage:sessionStorage,storageKey:'zaina-customer',detectSessionInUrl:false
}});
db.auth.onAuthStateChange((event,session)=>{
  fill.hidden = !session;
  fill.textContent = document.documentElement.lang==='en'?fill.dataset.en:fill.dataset.ar;
});
fill.onclick = async()=>{
  fill.disabled = true;
  try{
    const {data:{user}} = await db.auth.getUser();
    if(!user) throw Error();
    const {data} = await db.from('zaina_customer_profiles').select('full_name,phone').eq('user_id',user.id).single();
    if(!data) throw Error();
    if(!document.getElementById('checkoutModal').classList.contains('show')) return;
    document.getElementById('buyerName').value = data.full_name;
    if(data.phone) document.getElementById('buyerPhone').value = data.phone;
  } catch {
    alert(document.documentElement.lang==='en'?'Saved details unavailable. Enter them manually.':'تعذّر جلب البيانات المحفوظة. يمكنك إدخالها يدويًا.');
  } finally {fill.disabled = false;}
};

export {db as customerDb};
