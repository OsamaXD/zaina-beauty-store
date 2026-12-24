// Decode locally and export a single frame without camera metadata.
async function prepare(file){
  if(!/^image\/(jpeg|webp|png)$/i.test(file.type))throw Error('اختاري صورة JPG أو PNG أو WebP.')
  if(file.size>20*1024*1024)throw Error('حجم الصورة يتجاوز 20 ميغابايت.')
  const bitmap=await createImageBitmap(file,{imageOrientation:'from-image'}).catch(()=>null)
  if(!bitmap)throw Error('تعذّر قراءة الصورة. اختاري ملفاً آخر.')
  try{
    const canvas=document.createElement('canvas')
    const scale=Math.min(1,1400/Math.max(bitmap.width,bitmap.height))
    canvas.width=Math.max(1,Math.round(bitmap.width*scale))
    canvas.height=Math.max(1,Math.round(bitmap.height*scale))
    canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height)
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.87))
    if(!blob||blob.size>2097152)throw Error('تعذّر ضغط الصورة. اختاري صورة أصغر.')
    return blob
  }finally{bitmap.close()}
}
export function photoField(root,db,id){
  root.classList.add('photo-field')
  root.innerHTML=`<label>رابط صورة المنتج<input type="url" id="${id}" dir="ltr" placeholder="https://..." pattern="https://.+" title="أدخلي رابطاً يبدأ بـ https://"></label>
    <label>أو اختاري صورة من جهازك<input type="file" accept="image/jpeg,image/png,image/webp"></label>
    <small>JPG، PNG، WebP · حتى 20 ميغابايت</small>
    <div class="photo-result"><img hidden alt="معاينة صورة المنتج" referrerpolicy="no-referrer">
    <button type="button" hidden>إزالة الصورة</button><button type="button" hidden>استعادة الأصلية</button></div>
    <small role="status" aria-live="polite"></small>`
  const [url,file]=root.querySelectorAll('input')
  const [remove,restore]=root.querySelectorAll('button')
  const preview=root.querySelector('img'), status=root.querySelector('[role=status]')
  let original='', value='', pending=null, version=0
  function show(src){
    preview.hidden=!src
    if(src)preview.src=src
    else preview.removeAttribute('src')
    remove.hidden=!src&&!url.value
    restore.hidden=!original||original===src
  }
  preview.onerror=()=>{preview.hidden=true;status.textContent='تعذّر عرض المعاينة. تحققي من الرابط.'}
  function select(src){
    version++;pending=null;file.value='';value=src
    url.value=src.startsWith('data:')?'':src
    status.textContent=''
    show(src)
  }
  function reset(src=''){original=src||'';select(original)}
  remove.onclick=()=>select('')
  restore.onclick=()=>select(original)
  url.oninput=()=>{
    version++;pending=null;file.value='';value=url.value.trim();status.textContent=''
    show(url.validity.valid?value:'')
  }
  file.onchange=()=>{
    const choice=file.files[0]
    if(!choice)return
    const current=++version
    url.value='';value='';show('');remove.hidden=false
    status.textContent='جارٍ تجهيز الصورة…'
    pending=prepare(choice).then(blob=>{
      if(current!==version)return
      const reader=new FileReader()
      reader.onload=()=>{if(current===version)show(reader.result)}
      reader.readAsDataURL(blob)
      status.textContent='الصورة جاهزة للرفع عند الحفظ.'
      return {blob}
    }).catch(error=>{
      if(current===version)status.textContent=error.message
      return {error}
    })
  }
  async function save(){
    if(!pending)return value||null
    const current=version
    const check=()=>{if(current!==version)throw Error('تغيّر الاختيار. راجعي الصورة قبل الحفظ.')}
    const result=await pending
    check()
    if(result.error)throw result.error
    if(!result.upload){
      const bucket=db.storage.from('catalog-photos')
      const path=crypto.randomUUID()+(result.blob.type==='image/png'?'.png':'.webp')
      status.textContent='جارٍ رفع الصورة…'
      result.upload=bucket.upload(path,result.blob,{contentType:result.blob.type,cacheControl:'31536000'}).then(({error})=>{
        if(error)throw error
        return bucket.getPublicUrl(path).data.publicUrl
      })
    }
    try{
      const link=await result.upload
      check()
      status.textContent='تم رفع الصورة.'
      return link
    }catch(e){
      check()
      result.upload=null
      status.textContent='تعذّر رفع الصورة. تحققي من الاتصال وصلاحية الدخول ثم أعيدي المحاولة.'
      throw Error(status.textContent)
    }
  }
  return {reset,save}
}
