'use strict'
;(()=>{
  // Keep each stall's checkboxes separate, including when a user switches back.
  const skips = new Map()
  const omitted = ()=>{
    if(!skips.has(account))skips.set(account,new Set())
    const set=skips.get(account)
    for(const id of set)if(!cart[id])set.delete(id)
    return set
  }
  window.mobileCartReset=()=>skips.delete(account)
  const available=()=>S.products.filter(p=>cart[p.id]&&purchasable(p))
  window.mobileCartIds=()=>{
    const skip=omitted()
    return available().filter(p=>!skip.has(p.id)).map(p=>p.id)
  }
  const bin='<svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></svg>'
  const tick=(mode,key,label,on,disabled=false)=>`<button type="button" class="mc-tick" role="checkbox" aria-checked="${on}" aria-label="${esc(label)}" data-mc="${mode}" data-key="${esc(key)}" ${disabled?'disabled':''}><span>${on?icon('check',17):''}</span>${mode==='all'?'全选':''}</button>`
  function line(p,selected){
    const on=purchasable(p),qty=cart[p.id],id=esc(p.id),label=esc(p.supplier+p.name)
    return `<div class="mc-line">
     ${tick('one',p.id,'选择'+p.name,selected.has(p.id),!on)}
     <button class="mc-pic" type="button" aria-label="查看${label}" ${on?'data-act="mpProduct" data-id="'+id+'"':'disabled'}>${thumb(p)}</button>
     <div class="mc-main"><div class="mc-row"><b>${esc(p.name)}</b><button type="button" class="mc-remove" data-act="removeItem" data-id="${id}">${bin}删除</button></div>
     <small>${on?'':'暂停售卖 · '}${esc(specName(p))} · ${money(p.price)} /${esc(p.unit)}</small>
     <div class="mc-row mc-count"><strong>${money(qty*p.price)}</strong>
     ${on?`<div class="mc-step">
       <button type="button" aria-label="减少${label}" data-act="sub" data-id="${id}">${icon('minus',17)}</button>
       <input type="number" inputmode="numeric" min="0" max="999" step="1" aria-label="${label}数量" data-qty="${id}" value="${qty}">
       <button type="button" aria-label="增加${label}" data-act="add" data-id="${id}">${icon('plus',17)}</button>
     </div>`:`<small>× ${qty}${esc(p.unit)}</small>`}</div></div></div>`
  }
  window.mobileCart=()=>{
    const count=Object.keys(cart).length,stall=S.stores.find(s=>s.name===account)
    const heading=`<div class="mc-store">${esc(stall?.campus)} · ${esc(account)}</div>`
    if(!count){
      mobileCartReset()
      return `<div class="mp-cart">${heading}<div class="mc-empty">${icon('shopping-cart',46)}<h3>购物车还是空的</h3><small>点食材旁的加号即可加入</small>${btn('去选食材','go','buy','primary')}</div></div>`
    }
    const rows=S.products.filter(p=>cart[p.id]),groups=new Map()
    for(const p of rows){
      if(!groups.has(p.supplier))groups.set(p.supplier,[])
      groups.get(p.supplier).push(p)
    }
    const selected=new Set(mobileCartIds())
    const total=sum(rows.filter(p=>selected.has(p.id)),p=>cart[p.id]*p.price)
    const all=rows.filter(purchasable)
    return `<div class="mp-cart">${heading}
      <div class="mc-row mc-head"><b>共 ${count} 项商品</b><button class="mc-remove" type="button" data-act="emptyCart">${bin}清空购物车</button></div>
      ${count>rows.length?`<small>${count-rows.length} 项商品已移出商品库，清空时将一并删除。</small>`:''}
      ${Array.from(groups,([name,lines])=>{
        const enabled=lines.filter(purchasable)
        return `<section class="mc-group"><div class="mc-company">
          ${tick('vendor',name,'全选'+name,enabled.length>0&&enabled.every(p=>selected.has(p.id)),!enabled.length)}
          <button type="button" data-act="mpVendor" data-id="${esc(name)}">${icon('store',19)}${esc(name)}${icon('chevron-right',16)}</button>
        </div>${lines.map(p=>line(p,selected)).join('')}</section>`
      }).join('')}
      <div class="mc-footer sticky">
       ${tick('all','','全选',!!all.length&&all.length===selected.size,!all.length)}
       <div>合计 <strong>${money(total)}</strong></div>
       <button class="primary" type="button" data-act="checkout" ${!selected.size?'disabled':''}>去下单（${selected.size}）</button>
      </div></div>`
  }
  document.addEventListener('click',e=>{
    const toggle=e.target.closest('.mp-cart [data-mc]')
    if(!toggle||toggle.disabled||sending)return
    const {mc,key}=toggle.dataset
    const skip=omitted(),exclude=toggle.getAttribute('aria-checked')==='true'
    for(const p of available()){
      if(mc==='all'||(mc==='vendor'?p.supplier===key:p.id===key)){
        if(exclude)skip.add(p.id)
        else skip.delete(p.id)
      }
    }
    render()
  })
  document.addEventListener('focusin',e=>{if(e.target.matches('.mc-step input'))e.target.select()})
  document.addEventListener('keydown',e=>{
    if(e.key==='Enter'&&e.target.matches('.mc-step input')){e.preventDefault();e.target.blur()}
  })
})()
