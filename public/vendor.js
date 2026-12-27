'use strict'
const vendorDrafts=new Map()
let priceFilter='',priceOwner=''
function ownDrafts(){
 if(!vendorDrafts.has(account))vendorDrafts.set(account,new Map())
 return vendorDrafts.get(account)
}
function priceDelta(p,d){
 if(!d)return ''
 if(d.oldPrice!==p.price)return '现价已变，请重新输入'
 if(!/^\d{1,5}(\.\d{1,2})?$/.test(d.text)||Number(d.text)<=0)return '请输入正数，最多两位小数'
 const diff=Number(d.text)-p.price
 return (diff>=0?'涨 ':'降 ')+Math.abs(diff/p.price*100).toFixed(1)+'%'
}
function draftBar(){
 const drafts=ownDrafts()
 return `<div><strong>已改 ${drafts.size} 项</strong><small>保存后立即生效</small></div><div class="flex">${btn('撤销修改','discardPrices','','link')}${btn('保存价格','setPrices','','primary')}</div>`
}
function priceForm(){
 if(account!==priceOwner){priceOwner=account;priceFilter='';category=''}
 const drafts=ownDrafts()
 const products=S.products.filter(p=>p.supplier===account)
 const aliases=new Map()
 for(const p of products)aliases.set(p.name,(aliases.get(p.name)||0)+1)
 const latest=new Map()
 for(const q of S.quotes){
   if(q.supplier!==account||!['已生效','已通过'].includes(q.status))continue
   const prev=latest.get(q.productId)
   if(!prev||(q.reviewedAt||q.createdAt)>(prev.reviewedAt||prev.createdAt))latest.set(q.productId,q)
 }
 const selected=products.filter(p=>matches(p.name,p.category,p.id,p.vendorCode)&&(!category||category===p.category)&&
   (!priceFilter||(priceFilter==='已修改'?drafts.has(p.id):priceFilter==='最近调价'?latest.has(p.id):p.active===(priceFilter==='在售'))))
 if(priceFilter==='最近调价')selected.sort((a,b)=>latest.get(b.id).createdAt-latest.get(a.id).createdAt)
 const visible=selected.map(p=>{
  const d=drafts.get(p.id),last=latest.get(p.id)
  return `<div class="vpRow ${d?'vpDirty':''}">
   <div class="vpItem">${thumb(p)}<div><b>${esc(p.name)}</b><small>${esc(p.category)} · ${esc(specName(p))}${aliases.get(p.name)>1?' · '+esc(p.id):''}</small>
   ${last?`<small>${cn(last.reviewedAt||last.createdAt).slice(5)}　${money(last.oldPrice)} → ${money(last.price)}</small>`:''}</div></div>
   <div class="vpNow"><small>现价 / ${esc(p.unit)}</small><strong>${money(p.price)}</strong></div>
   <label class="vpEdit"><input aria-label="${esc(p.name)}新价" data-price-id="${esc(p.id)}" ${p.active?'':'disabled'} inputmode="decimal" autocomplete="off" placeholder="${p.active?'新价':'已下架'}" value="${esc(d?.text||'')}"><small>${priceDelta(p,d)}</small></label>
   ${btn(p.active?'下架':'上架','product',p.id,p.active?'link vpToggle':'btn vpToggle')}
  </div>`
 }).join('')
 return `<div class="tools solo vpFilter">${search('搜索品名或商品编号')}${select('category',['',...new Set(products.map(p=>p.category))],category,'全部分类')}${select('priceFilter',['','在售','已下架','已修改','最近调价'],priceFilter,'全部状态')}${btn('重置','clear','','link')}</div>
 <div class="apart results"><span>共 <b>${selected.length}</b> 种商品</span><small>输入新价，可一次保存多项</small></div>
 <div class="box vpList">${visible||empty('没有匹配的商品')}</div>
 <div id="priceSaveBar" class="apart sticky" ${drafts.size?'':'hidden'}>${draftBar()}</div>`
}
document.addEventListener('input',e=>{
 const field=e.target,id=field.dataset.priceId
 if(!id||page!=='goods')return
 const p=product(id),text=field.value.trim(),drafts=ownDrafts()
 if(!text||Number(text)===p.price)drafts.delete(id)
 else drafts.set(id,{oldPrice:p.price,text})
 field.nextElementSibling.textContent=priceDelta(p,drafts.get(id))
 field.closest('.vpRow').classList.toggle('vpDirty',drafts.has(id))
 const bar=$('#priceSaveBar')
 bar.hidden=!drafts.size
 bar.innerHTML=draftBar()
})
document.addEventListener('focusin',e=>{if(e.target.dataset.priceId)e.target.select()})
function preparePrices(data){
 const items=[]
 for(const [id,d] of ownDrafts()){
   const p=product(id),price=Number(d.text)
   if(!p||p.supplier!==account||p.price!==d.oldPrice||!/^\d{1,5}(\.\d{1,2})?$/.test(d.text)||price<=0){
     toast((p?.name||'商品')+' · '+(p?priceDelta(p,d):'商品不存在'))
     return false
   }
   items.push({id,price,oldPrice:d.oldPrice})
 }
 if(!items.length)return false
 Object.assign(data,{supplier:account,items})
 return true
}
