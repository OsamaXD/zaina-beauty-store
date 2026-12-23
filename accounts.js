import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1/+esm';
import {SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY} from './supabase-config.js';

const $ = id => document.getElementById(id);
const role = document.body.dataset.role;
const customer = role === 'customer';
const db = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {auth:{
  storage:sessionStorage, storageKey:'zaina-'+role, detectSessionInUrl:false
}});
const profiles = () => db.from('zaina_'+role+'_profiles');
let userId;
function reset(){
  userId = null;
  $('details').reset();
  $('identity').textContent = '';
  $('profile').hidden = true;
  $('login').hidden = false;
  if(customer){
    $('guest').hidden = false;
    $('shop').hidden = true;
  }
}
function message(value){ $('notice').textContent = value; }
async function run(action){
  const buttons = document.querySelectorAll('button');
  buttons.forEach(b=>b.disabled=true);
  message('');
  try { await action(); }
  catch { message('تعذّر الاتصال بالخدمة. حاول مرة أخرى.'); }
  finally { buttons.forEach(b=>b.disabled=false); }
}
async function openProfile(){
  const {data:{user},error} = await db.auth.getUser();
  if(error || !user) throw Error();
  const result = await db.rpc('zaina_account_kind');
  if(result.error) throw result.error;
  if(result.data !== role){
    reset();
    await db.auth.signOut({scope:'local'});
    return message('هذا الحساب غير مصرح له بالدخول من هذه الصفحة.');
  }
  const {data,error:readError} = await profiles().select('*').eq('user_id',user.id).maybeSingle();
  if(readError) throw readError;
  userId = user.id;
  $('identity').textContent = user.email;
  $('fullName').value = data?.full_name || '';
  $('profile').hidden = false;
  $('login').hidden = true;
  if(customer){
    $('phone').value = data?.phone || '';
    $('guest').hidden = true;
    $('shop').hidden = false;
  }
}
$('login').onsubmit = event =>{
  event.preventDefault();
  const register = customer && event.submitter?.value === 'register';
  const credentials = {email:$('email').value.trim(),password:$('password').value};
  if(register && credentials.password.length < 8) return message('استخدم ٨ أحرف على الأقل.');
  $('password').value = '';
  run(async()=>{
    const {data,error} = register ? await db.auth.signUp(credentials) : await db.auth.signInWithPassword(credentials);
    if(error) return message(register?'تعذّر التسجيل. تحقق من البريد وقوة كلمة المرور.':'تحقق من بيانات الدخول وتفعيل البريد.');
    if(!data.session) return message('تحقق من بريدك لتفعيل الحساب، ثم عد لتسجيل الدخول.');
    $('login').reset();
    await openProfile();
  });
};
$('details').onsubmit = event =>{
  event.preventDefault();
  const row = {user_id:userId,full_name:$('fullName').value.trim()};
  if(!row.full_name) return message('أدخل الاسم الكامل.');
  if(customer) row.phone = $('phone').value.trim();
  run(async()=>{
    const {error} = await profiles().upsert(row).select('user_id').single();
    message(error?'تعذّر حفظ البيانات. تحقق من صلاحية الحساب.':'تم حفظ البيانات.');
  });
};
$('logout').onclick = ()=>run(async()=>{
  const {error} = await db.auth.signOut({scope:'local'});
  if(error) return message('تعذّر تسجيل الخروج. حاول مجددًا.');
  reset();
});
db.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT') reset();});
window.addEventListener('pageshow',event=>{if(event.persisted) location.reload();});
run(async()=>{
  const {data:{session}} = await db.auth.getSession();
  if(session) await openProfile();
});
