const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict')
const app=fs.readFileSync('app.js','utf8'),inv=fs.readFileSync('inventory.js','utf8')
function part(a,b){assert(app.indexOf(b,app.indexOf(a))>app.indexOf(a)&&app.includes(a));return app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)))}
const saved=new Map(),button={dataset:{favorite:'x'},setAttribute(k,v){this[k]=v},querySelector(){return {}}}
function reload(){
  const ctx={localStorage:{getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)},lang:'ar',activeDetailId:'x',$:id=>id==='#detailFavorite'?button:{setAttribute(){}},$$:()=>[button]}
  vm.runInNewContext(part('let favorites=', 'function renderCategoryArt')+';this.has=id=>favorites.has(id)',ctx)
  return ctx
}
let c=reload()
c.toggleFavorite('x')
assert.equal(button['aria-pressed'],'true')
assert(reload().has('x'))
reload().toggleFavorite('x')
assert(!reload().has('x'))
console.log('PASS favorites add, pressed state, reload, remove')
const products=[{id:'x',stock:2,active:true,price:10},{id:'y',stock:0,active:true},{id:'z',stock:2,active:false}]
const promo={is_active:true,promotion_type:'product',target:'x',discount_type:'percent',discount_value:20,ends_at:new Date(Date.now()+60000)}
c={products,storeDay:'2026-12-22',promotions:[promo],placements:products.map(p=>({id:p.id,kind:'featured'}))}
vm.runInNewContext(part('function activeNow','function renderCampaignBanner')+part('function sellable','function productFromDb')+part('function displayGroups','function scheduleVersion'),c)
assert.equal(c.displayGroups().placed.length,1)
assert.equal(c.displayGroups().flash.length,1)
assert.equal(c.productDiscount(products[0]),2)
products[0].expiresOn='2026-12-21'
assert.equal(c.displayGroups().placed.length+c.displayGroups().flash.length,0)
products[0].expiresOn='2026-12-22'
assert.equal(c.displayGroups().flash.length,1)
promo.ends_at=new Date(0)
assert.equal(c.displayGroups().flash.length,0)
assert.equal(c.productDiscount(products[0]),0)
console.log('PASS availability, flash sale, discount, expiration')
async function test(){
  let patch, message
  const p={stock:4,price_jod:5,id:'x'}
  const chain={update(v){patch=v;return this},eq(){return this},select(){return {data:[]}}}
  const ctx={save:{},stock:{value:'3',checkValidity:()=>true},price:{value:'5',checkValidity:()=>true},authorized:false,p,db:{from:()=>chain},status:v=>message=v}
  vm.runInNewContext(inv.slice(inv.indexOf('save.onclick='),inv.indexOf(";row.append('الكمية")),ctx)
  await ctx.save.onclick()
  assert(!patch)
  ctx.authorized=true
  await ctx.save.onclick()
  assert.equal(JSON.stringify(patch),'{"stock":3}')
  assert(message&&p.stock===4)
  chain.select=()=>({data:[p]})
  ctx.render=()=>{}
  await ctx.save.onclick()
  assert.equal(p.stock,3)
  console.log('PASS inventory unauthorized guard, stock-only patch, conflict, save')
  const editor={adminSession:null}
  vm.runInNewContext(part('async function saveDisplay',"$('#displayList').onclick"),editor)
  await editor.saveDisplay([])
  console.log('PASS showcase unauthorized guard')
}
test().catch(e=>{console.error(e);process.exitCode=1})

const root={replaceChildren(){this.innerHTML=''}}
Object.assign(c,{catalogState:'ready',$:()=>root,tr:a=>a,productCard:()=>'<article>',esc:String,updateTimers(){}})
vm.runInNewContext(part('function scheduleVersion','function updateTimers'),c)
c.placements.push({kind:'banner',id:'x',image:'https://example.org/a.jpg',title:'Sale'},{kind:'banner',id:'x',image:'javascript:bad'})
c.renderShowcase(true)
assert(root.innerHTML.includes('data-view="x"')&&!root.innerHTML.includes('javascript:'))
c.renderShowcase(false)
assert.equal(root.innerHTML,'')
console.log('PASS banner target, unsafe URL exclusion, filtered view')
