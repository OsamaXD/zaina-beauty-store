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

async function verifyExpiryForm(){
  for(const scenario of ['insert','update','missing','wrong date','wrong id','read failure','write failure']){
    const p={id:'a'}
    if(scenario==='update')p.product_expiry={expires_on:'2028-01-01'}
    const fields={expiry:{value:'2030-01-01'},tools:{},toolStatus:{textContent:'تم الحفظ'},dates:{}}
    let calls=0
    const db={from(name){
      assert.equal(name,'product_expiry')
      const n=++calls
      return {
        insert(){assert.notEqual(scenario,'update');return this},
        update(){assert.equal(scenario,'update');return this},
        select(){return this},eq(k,v){if(k==='product_id')assert.equal(v,p.id);return this},
        async single(){
          assert(!fields.toolStatus.textContent.startsWith('تم'))
          if(scenario===(n===1?'write failure':'read failure'))return {error:new Error('failed')}
          if(n===2&&scenario==='missing')return {data:null}
          return {data:{product_id:n===2&&scenario==='wrong id'?'b':'a',expires_on:n===2&&scenario==='wrong date'?'2029-12-31':fields.expiry.value}}
        }
      }
    }}
    const ctx={db,authorized:true,products:[p],chosen:{p},$:id=>fields[id],expiryOf:x=>x.product_expiry?.expires_on,status(){},render(){},openTools(){}}
    vm.runInNewContext(inv.slice(inv.indexOf('async function saveTool'),inv.indexOf('function place(')),ctx)
    await fields.dates.onsubmit({preventDefault(){}})
    const success=['insert','update'].includes(scenario)
    assert.equal(calls,scenario==='write failure'?1:2)
    assert.equal(fields.toolStatus.textContent.startsWith('تم حفظ تاريخ'),success)
    assert.equal(p.product_expiry?.expires_on===fields.expiry.value,success)
  }
  console.log('PASS independent read required for expiry confirmation (7 cases)')
}
verifyExpiryForm().catch(e=>{console.error(e);process.exitCode=1})
