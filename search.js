const normalize=s=>String(s??'').toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'').replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
const names=new Map(Object.entries({'سيرافي':'cerave','سيرافيه':'cerave','سيرافى':'cerave','كولجيت':'colgate','اورمون':'omron','اومرون':'omron','بيورر':'beurer','بيورير':'beurer','buerer':'beurer','سيباميد':'sebamed','جونسن':'johnson','ديوريكس':'durex','دوركس':'durex','بيروت':'pierrot','هيدرو':'hydro','معجون':'toothpaste','مرطب':'moisturizer','شامبو':'shampoo','غسول':'cleanser','فرشاه':'toothbrush','ضغط':'pressure','كريم':'cream','واقي':'sunscreen','جل':'gel','مناديل':'wipes'}))
function words(s){return normalize(s).split(' ').filter(Boolean).map(w=>names.get(w)||w)}
function near(a,b){
 if(a.length<4||/\d/.test(a+b)||Math.abs(a.length-b.length)>1)return false
 let i=0
 while(i<a.length&&a[i]===b[i])i++
 if(a.length!==b.length)return a.length>b.length?a.slice(i+1)===b.slice(i):b.slice(i+1)===a.slice(i)
 return a.slice(i+1)===b.slice(i+1)||(a[i]===b[i+1]&&b[i]===a[i+1]&&a.slice(i+2)===b.slice(i+2))
}
const tokens=new WeakMap()
export function searchScore(p,q){
 if(!q)return 1
 if(!tokens.has(p))tokens.set(p,words([p.brand,p.name_ar,p.name_en,p.subcategory,p.barcode].join(' ')))
 const hay=tokens.get(p)
 const ranks=words(q).map(w=>hay.some(t=>t===w)?6:hay.some(t=>t.startsWith(w))?4:hay.some(t=>t.includes(w))?3:hay.some(t=>near(w,t))?1:0)
 return ranks.length&&ranks.every(Boolean)?ranks.reduce((a,b)=>a+b,0):0
}
