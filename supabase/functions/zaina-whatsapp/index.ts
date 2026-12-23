// Meta GET verification and signed webhooks share this endpoint with the internal scheduler.
const env=(key:string)=>Deno.env.get(key)||''
const storeNumbers=new Set(['962775566206','962791420493'])
const senderIds=(env('WA_PHONE_IDS')).split(',').filter(id=>/^\d+$/.test(id))
const secret=env('WA_APP_SECRET'),verify=env('WA_VERIFY_TOKEN'),access=env('WA_ACCESS_TOKEN')
const template=env('WA_MARKETING_TEMPLATE'),version=env('WA_GRAPH_VERSION')
const configured=senderIds.length&&secret&&verify&&access&&/^[a-z0-9_]+$/.test(template)&&/^v\d+\.\d+$/.test(version)
async function task(action_name:string,payload:Record<string,unknown>,bag=false){
 const key=env('SUPABASE_SERVICE_ROLE_KEY')
 const res=await fetch(env('SUPABASE_URL')+'/rest/v1/rpc/'+(bag?'zaina_bag_worker':'zaina_wa_tasks'),{
  method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},
  body:JSON.stringify({action_name,payload}),signal:AbortSignal.timeout(6000)
 })
 if(!res.ok)throw Error('Task unavailable')
 return res.json()
}
async function valid(body:ArrayBuffer,signature:string){
 if(!/^sha256=[0-9a-f]{64}$/.test(signature))return false
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify'])
 return crypto.subtle.verify('HMAC',key,Uint8Array.from(signature.slice(7).match(/../g)!,hex=>parseInt(hex,16)),body)
}
async function send(token:string,row:{recipient:string,promo:string}){
 const payload={token,...row}
 const p=await task('check',payload)
 let state='skipped'
 if(p){
  const fields=[p.title,String(p.amount)+(p.unit==='percent'?'%':' د.أ'),(p.kind==='coupon'?'كود الخصم ':'')+p.item,
   p.until?new Date(p.until).toLocaleString('ar-JO',{timeZone:'Asia/Amman'}):'حتى إيقاف العرض']
  const parameters=fields.map(s=>({type:'text',text:String(s).replace(/\s+/g,' ').trim().slice(0,190)}))
  const res=await fetch('https://graph.facebook.com/'+version+'/'+senderIds[0]+'/messages',{
   method:'POST',headers:{Authorization:'Bearer '+access,'Content-Type':'application/json'},
   body:JSON.stringify({messaging_product:'whatsapp',to:row.recipient,type:'template',template:{name:template,language:{code:'ar'},components:[{type:'body',parameters}]}}),
   signal:AbortSignal.timeout(10000)
  })
  state=res.ok?'sent':'failed'
  await res.body?.cancel()
 }
 await task('finish',{...payload,state})
}
Deno.serve(async(req:Request)=>{
 const params=new URL(req.url).searchParams
 if(req.method==='GET'){
  if(verify&&params.get('hub.mode')==='subscribe'&&params.get('hub.verify_token')===verify)
    return new Response(params.get('hub.challenge'),{headers:{'Content-Type':'text/plain'}})
  return new Response(null,{status:403})
 }
 if(req.method!=='POST'||!configured)return new Response(null,{status:503})
 try{
  const token=req.headers.get('x-zaina-worker')
  if(token){
   if(req.headers.get('x-zaina-kind')==='bag'){
    const name=env('WA_CART_TEMPLATE')
    if(!/^[a-z0-9_]+$/.test(name))return new Response(null,{status:503})
    const reminders=await task('claim',{token},true)
    for(const item of reminders){
     const input={...item,token}
     let state='skipped'
     if(await task('check',input,true)){
      try{
       const result=await fetch('https://graph.facebook.com/'+version+'/'+senderIds[0]+'/messages',{
        method:'POST',headers:{Authorization:'Bearer '+access,'Content-Type':'application/json'},
        body:JSON.stringify({messaging_product:'whatsapp',to:item.recipient,type:'template',template:{name,language:{code:'ar'}}}),
        signal:AbortSignal.timeout(4000)
       })
       state=result.ok?'sent':'failed'
       await result.body?.cancel()
      }catch{state='failed'}
     }
     await task('finish',{...input,state},true)
    }
    return new Response('ok')
   }
   const rows=await task('claim',{token})
   await Promise.all(rows.map((row:{recipient:string,promo:string})=>send(token,row)))
   return new Response('ok')
  }
  const raw=await req.arrayBuffer()
  if(!await valid(raw,req.headers.get('x-hub-signature-256')||''))return new Response(null,{status:403})
  const event=JSON.parse(new TextDecoder().decode(raw))
  if(event.object!=='whatsapp_business_account')return new Response(null,{status:400})
  for(const entry of event.entry||[])for(const change of entry.changes||[]){
   const value=change.value
   if(!senderIds.includes(value?.metadata?.phone_number_id)||!storeNumbers.has(String(value?.metadata?.display_phone_number).replace(/\D/g,'')))continue
   for(const msg of value.messages||[]){
    const word=msg.text?.body?.trim().toLowerCase()
    const reminder=word?.match(/^ذكرني بسلتي ([0-9a-f-]{36})$/)
    if(reminder)await task('join',{tag:reminder[1],recipient:msg.from,ts:msg.timestamp},true)
    if(['stop','إلغاء','الغاء','إلغاء الاشتراك'].includes(word))await task('stop',{recipient:msg.from,ts:msg.timestamp},true)
    if(['اشترك بعروض زينة بيوتي','subscribe to zaina beauty offers','stop','إلغاء','الغاء','إلغاء الاشتراك'].includes(word)){
     await task('consent',{recipient:msg.from,ts:msg.timestamp,join:word==='اشترك بعروض زينة بيوتي'||word==='subscribe to zaina beauty offers'})
    }
   }
  }
  return new Response('ok')
 }catch{return new Response(null,{status:500})}
})
