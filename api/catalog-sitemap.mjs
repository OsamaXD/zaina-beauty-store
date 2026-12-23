import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY} from '../supabase-config.js'
export default async function sitemap(req,res){
 const host='https://zaina-beauty.vercel.app'
 const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Amman'}).format(new Date())
 const urls=new Set(['/','/privacy.html'])
 try{
  for(let offset=0;offset<50000;offset+=500){
   const endpoint=SUPABASE_URL+'/rest/v1/products?select=id,product_expiry(expires_on)&is_active=eq.true&stock=gt.0&order=id.asc&limit=500&offset='+offset
   const r=await fetch(endpoint,{headers:{apikey:SUPABASE_PUBLISHABLE_KEY},signal:AbortSignal.timeout(5000)})
   if(!r.ok)throw Error()
   const list=await r.json()
   for(const row of list){
    const expiry=row.product_expiry?.expires_on||row.product_expiry?.[0]?.expires_on
    if(/^[a-f0-9-]{36}$/.test(row.id)&&(!expiry||expiry>=day))urls.add('/?product='+row.id)
   }
   if(list.length<500)break
  }
  res.setHeader('Content-Type','application/xml; charset=utf-8')
  res.setHeader('Cache-Control','public, max-age=0, s-maxage=60, stale-while-revalidate=60')
  res.end('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+[...urls].slice(0,50000).map(path=>'<url><loc>'+host+path+'</loc></url>').join('\n')+'\n</urlset>')
 }catch{res.statusCode=503;res.end('Temporarily unavailable')}
}
