// Storefront navigation is separate from inventory and order category codes.
export const groups = {
  beauty:['الجمال والعناية','Beauty & care','M12 21C2 16 4 8 4 8s5 0 8 6c3-6 8-6 8-6s2 8-8 13ZM9 9q0-3 3-6 3 3 3 6'],
  dental:['الفم والأسنان','Oral care','M12 5C3 0 2 8 5 13c1 2 1 8 4 8 2 0 1-7 3-7s1 7 3 7c3 0 3-6 4-8 3-5 2-13-7-8Zm0 0 3 1'],
  health:['مستلزمات طبية','Medical supplies','M5 5h14q2 0 2 2v12H3V7q0-2 2-2Zm4 0V3h6v2m-3 4v7m-3.5-3.5h7'],
  food:['الغذاء والمكملات','Nutrition','M12 20C2 18 3 7 7 7q2-1 5 1 3-2 5-1c5 1 4 12-5 13Zm0-12q0-6 6-6-1 4-6 4M9 3l3 5'],
  private:['العناية الحميمة','Intimate care','M12 22S4 18 4 11V5l8-3 8 3v6q0 7-8 11ZM12 15l-3-3c-3-3 1-6 3-3 2-3 6 0 3 3Z'],
  family:['الطفل والمنزل','Baby & home','M2 11 12 3l10 8M5 9v12h14V9M9 21v-7h6v7']
}
const sections = {
  beauty:['skincare','haircare','bodycare','personal','makeup','lipcare','nailcare','shaving'],
  dental:['paste','rinse','white','gumcare','denture','oralcare'],
  health:['medical','sanitize','wellness','woundcare'],
  food:['healthysnacks','drinks','sports','supplements'],
  private:['hygiene','protection','gel','sexualcare'],
  family:['baby','pestcontrol','other']
}
export const titles = {
  paste:['معاجين وجل الأسنان','Toothpaste & gels'],rinse:['غسول الفم','Mouthwash'],
  white:['تبييض الأسنان','Teeth whitening'],gumcare:['اللثة وتقرحات الفم','Gums & ulcers'],
  denture:['العناية بأطقم الأسنان','Denture care'],oralcare:['مستلزمات الفم الأخرى','Other oral care'],
  sanitize:['المعقمات','Sanitizers'],drinks:['المشروبات الغذائية','Nutrition drinks'],
  sports:['التغذية الرياضية','Sports nutrition'],hygiene:['النظافة الحميمة','Intimate hygiene'],
  protection:['الواقيات','Condoms'],gel:['المزلقات','Lubricants'],sexualcare:['العناية الخاصة','Special care'],
  other:['منتجات أخرى','Other products']
}
const parent=Object.fromEntries(Object.entries(sections).flatMap(([id,keys])=>keys.map(k=>[k,id])))
function classify(p){
  const sub=p.subcategory.trim().toLowerCase()
  const name=[p.name_ar,p.name_en].join(' ').toLowerCase()
  const info=sub+' '+name
  switch(p.cat){
    case 'throatcare':return 'oralcare'
    case 'oralcare':
      if(/ulcer|gingival gel|تقرح|afta/.test(info))return 'gumcare'
      if(/adhesive|denture|أطقم/.test(info))return 'denture'
      if(/mouth\s*wash|gargle|mouth rinse|غسول|مضمضة/.test(info))return 'rinse'
      if(/whitening (serum|strips)|شرائط|لصقات تبييض/.test(info))return 'white'
      if(/tooth\s*(paste|gel)|معجون|جل أسنان/.test(info))return 'paste'
      break
    case 'healthysnacks':
    case 'supplements':
      if(/\bgym\b|whey|creatine|كرياتين/.test(info))return 'sports'
      if(/drink|مشروب/.test(info))return 'drinks'
      break
    case 'sexualcare':
      if(/واقي|condom/.test(info))return 'protection'
      if(/lubric|\blube\b|مزلق/.test(info))return 'gel'
      if(/wash|deodorant|intimate (cream|package)|غسول/.test(info))return 'hygiene'
      break
    case 'medical':
      if(/saniti[zs]er|معقم/.test(info))return 'sanitize'
      break
    case 'baby':
      if(sub==='skin wipes'&&!/baby|أطفال/.test(name))return 'personal'
  }
  return Object.hasOwn(parent,p.cat)?p.cat:'other'
}
export function placement(p){
  const leaf=classify(p)
  return {leaf,group:parent[leaf]}
}
export function navigation(products){
  const counts=new Map()
  for(const {leaf} of products) counts.set(leaf,(counts.get(leaf)||0)+1)
  return Object.entries(sections).map(([id,keys])=>{
    const children=keys.filter(key=>counts.has(key))
    return {id,children,total:children.reduce((n,key)=>n+counts.get(key),0)}
  }).filter(item=>item.total)
}
