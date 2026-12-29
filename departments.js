// Storefront navigation is separate from inventory and order category codes.
export const groups = {
  beauty:['الجمال والعناية','Beauty & care','M12 21C2 16 4 8 4 8s5 0 8 6c3-6 8-6 8-6s2 8-8 13ZM9 9q0-3 3-6 3 3 3 6'],
  dental:['الفم والأسنان','Oral care','M12 5C3 0 2 8 5 13c1 2 1 8 4 8 2 0 1-7 3-7s1 7 3 7c3 0 3-6 4-8 3-5 2-13-7-8Zm0 0 3 1'],
  health:['مستلزمات طبية','Medical supplies','M5 5h14q2 0 2 2v12H3V7q0-2 2-2Zm4 0V3h6v2m-3 4v7m-3.5-3.5h7'],
  food:['الغذاء والمكملات','Nutrition','M12 20C2 18 3 7 7 7q2-1 5 1 3-2 5-1c5 1 4 12-5 13Zm0-12q0-6 6-6-1 4-6 4M9 3l3 5'],
  private:['العناية الحميمة','Intimate care','M12 22S4 18 4 11V5l8-3 8 3v6q0 7-8 11ZM12 15l-3-3c-3-3 1-6 3-3 2-3 6 0 3 3Z'],
  family:['الطفل والمنزل','Baby & home','M2 11 12 3l10 8M5 9v12h14V9M9 21v-7h6v7']
}
export const cats = { skincare:['العناية بالبشرة','Skincare'], haircare:['العناية بالشعر','Hair care'], supplements:['الفيتامينات والمكملات','Vitamins & supplements'], baby:['الأم والطفل','Mother & baby'], medical:['أجهزة طبية','Medical devices'], personal:['النظافة الشخصية','Personal hygiene'], bodycare:['العناية بالجسم','Body care'], makeup:['المكياج والجمال','Makeup & beauty'], wellness:['كريمات العضلات والمفاصل','Muscle & Joint Creams'], sexualcare:['العناية الجنسية','Sexual Care'], oralcare:['العناية بالأسنان والفم','Oral Care'], shaving:['الحلاقة وإزالة الشعر','Shaving & Hair Removal'], pestcontrol:['مكافحة الحشرات والقوارض','Pest Control'], healthysnacks:['وجبات خفيفة ومحليات','Snacks & Sweeteners'], throatcare:['العناية بالحلق والاستحلاب','Throat Care & Lozenges'], woundcare:['العناية بالجروح واللصقات','Wound Care & Bandages'], lipcare:['العناية بالشفاه','Lip Care'], nailcare:['العناية بالأظافر','Nail Care'] };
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
const clean=value=>String(value||'').normalize('NFC').trim().replace(/\s+/g,' ')
// Keep manual inventory names stable across language changes and edits.
const deviceNames=new Set([
  ['موازين الحرارة الرقمية','Digital thermometers','digital thermometer'],
  ['مصححات الأذن','Ear correctors'],
  ['سدادات الأذن','Earplugs','ear plugs'],
  ['بطاريات سماعات الأذن الطبية','Hearing aid batteries'],
  ['إبر وخز الإصبع','Lancets'],
  ['بطاريات الليثيوم','Lithium batteries','lithium battery'],
  ['اختبارات الحمل والإباضة','Pregnancy and ovulation tests','pregnancy test device'],
  ['موازين الحرارة','إبر وخز الاصبع','اختبارات الحمل','Pregnancy tests','Pregnancy test','Thermometers']
].flat().map(name=>name.toLowerCase().replace(/[إأآ]/g,'ا')))
const translations = [
  ['صحة الدماغ والأعصاب','Brain and nerves','brain & nerves'],
  ['صحة القلب والأوعية الدموية','Cardiovascular health','cardiovascular'],
  ['اللياقة البدنية','Fitness','gym'],
  ['الالتهابات','Inflammation'],
  ['مكملات الحديد','Iron supplements'],
  ['مكملات المفاصل','Joint supplements'],
  ['لصقات الأنف للتنفس','Nasal strips','breathing nose plaster'],
  ['محاليل العدسات اللاصقة','Contact lens solutions','eye lenses water'],
  ['لصقات تخفيف الألم','Pain relief patches','pain plaster'],
]
const labels=new Map()
for(const pair of translations)for(const alias of pair)labels.set(alias.toLowerCase(),pair)
const translated=new Map()
const manualKey=(group,name)=>group+':'+clean(name).toLowerCase()
function manualLabels(name,group){
  const stored=translated.get(manualKey(group,name))
  if(stored)return stored
  const parts=name.split('|').map(clean)
  if(parts.length===2&&parts.every(Boolean))return /[ء-ي]/.test(parts[0])?parts:parts.reverse()
  return labels.get(name.toLowerCase())||[name,name]
}
export function leafName(key,lang='ar'){
  const pair=key.includes(':')?manualLabels(key.slice(key.indexOf(':')+1),key.split(':')[0]):titles[key]||cats[key]
  return pair[lang==='en'?1:0]
}
export function placement(p){
  if(Object.hasOwn(groups,p.cat)){
    const name=clean(p.subcategory)
    if(p.cat==='health'&&deviceNames.has(name.toLowerCase().replace(/[إأآ]/g,'ا'))){
      return {group:'health',leaf:'medical'}
    }
    if(p.subcategory_translation){
      const pair=[name,p.subcategory_translation]
      translated.set(manualKey(p.cat,name),/[ء-ي]/.test(name)?pair:pair.reverse())
    }
    const match=sections[p.cat].find(key=>(titles[key]||cats[key]).some(label=>label.toLowerCase()===name.toLowerCase()))
    return {group:p.cat,leaf:match||p.cat+':'+name}
  }
  const leaf=classify(p)
  return {leaf,group:parent[leaf]}
}
export function navigation(products){
  const counts=new Map()
  for(const {leaf} of products) counts.set(leaf,(counts.get(leaf)||0)+1)
  return Object.entries(sections).map(([id,keys])=>{
    const custom=[...counts.keys()].filter(k=>k.startsWith(id+':')).sort((a,b)=>a.localeCompare(b,'ar'))
    const children=keys.filter(key=>counts.has(key)).concat(custom)
    return {id,children,total:children.reduce((n,key)=>n+counts.get(key),0)}
  }).filter(item=>item.total)
}

export function categoryFields(main,sub,products){
  main.replaceChildren(...Object.entries(groups).map(([id,[label]])=>new Option(label,id)))
  const list=document.createElement('datalist')
  list.id=sub.id+'Hints'
  sub.setAttribute('list',list.id)
  sub.after(list)
  let original
  const savedNames=new Map()
  function refresh(){
    const names=new Set(sections[main.value].map(k=>leafName(k)))
    savedNames.clear()
    for(const p of products())if(p.group===main.value){
      names.add(leafName(p.leaf))
      if(p.leaf.includes(':')){
        for(const label of manualLabels(clean(p.subcategory),main.value))savedNames.set(label.toLowerCase(),p.subcategory)
      }
    }
    list.replaceChildren(...Array.from(names,name=>new Option(name,name)))
  }
  function edit(p){
    original=p
    main.value=p?.group||'beauty'
    sub.value=p?leafName(p.leaf):''
    refresh()
  }
  main.onchange=()=>{sub.value='';refresh()}
  function values(){
    const category=main.value
    const name=clean(sub.value)
    const existing=Array.from(list.options).find(option=>option.value.toLowerCase()===name.toLowerCase())
    const subcategory=existing?.value||name
    // Keep legacy product metadata intact when only price, image or stock changes.
    if(original&&original.group===category&&leafName(original.leaf)===subcategory){
      return {category:original.cat,subcategory:original.subcategory||null}
    }
    return {category,subcategory:savedNames.get(subcategory.toLowerCase())||subcategory}
  }
  edit()
  return {edit,refresh,values}
}

// Translate only unfamiliar manual names. The original category remains the filter key.
export async function translateCategory(db,fields){
  const {category,subcategory}=fields
  if(!Object.hasOwn(groups,category)||!subcategory)return {}
  const name=clean(subcategory)
  const known=translated.get(manualKey(category,name))
  if(known)return {subcategory_translation:known[/[ء-ي]/.test(name)?1:0]}
  const leaf=placement({cat:category,subcategory:name}).leaf
  if(!leaf.includes(':')||leafName(leaf,'ar')!==leafName(leaf,'en'))return {subcategory_translation:null}
  try{
    const {data,error}=await db.functions.invoke('category-translation',{
      body:{group:category,label:name},signal:AbortSignal.timeout(14000)
    })
    if(!error&&data?.translation)return {subcategory_translation:data.translation}
  }catch{}
  return {subcategory_translation:null,pendingTranslation:true}
}

export async function retryCategories(db,rows){
  const pending=new Map()
  for(const row of rows){
    if(!Object.hasOwn(groups,row.category)||!row.subcategory||row.subcategory_translation)continue
    const k=placement({cat:row.category,subcategory:row.subcategory}).leaf
    if(k.includes(':')&&leafName(k,'ar')===leafName(k,'en'))pending.set(k,row)
  }
  for(const row of pending.values()){
    const result=await translateCategory(db,row)
    if(!result.subcategory_translation)continue
    await db.from('products').update({subcategory_translation:result.subcategory_translation})
      .eq('category',row.category).eq('subcategory',row.subcategory).is('subcategory_translation',null)
  }
}
