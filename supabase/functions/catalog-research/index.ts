import {research} from '../_shared/research.ts'
async function task(ticket_id:string,report?:unknown){
 const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
 const response=await fetch(Deno.env.get('SUPABASE_URL')+'/rest/v1/rpc/zaina_research',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({ticket_id,report})})
 if(!response.ok)throw Error('queue unavailable')
 return response.json()
}
Deno.serve(async req=>{
 if(req.method!=='POST')return new Response(null,{status:405})
 const ticket=(await req.json().catch(()=>null))?.ticket
 if(typeof ticket!=='string'||!/^[a-f0-9-]{36}$/.test(ticket))return new Response(null,{status:403})
 const row=await task(ticket)
 if(!row)return new Response(null,{status:403})
 const result=await research(row).catch(()=>({success:false,error:'network'}))
 await task(ticket,result)
 return new Response(null,{status:204})
})
