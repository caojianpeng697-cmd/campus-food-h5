'use strict'

function priceHistory(){
 return '<school-price-history></school-price-history>'
}

;(()=>{
 const reset=()=>({supplier:'',from:'',to:'',term:''})
 let filter=reset()
 const delta=p=>p.change===0?'持平':(p.change>0?'+':'−')+money(Math.abs(p.change))
 function records(){
  const products=new Map(S.products.map(p=>[p.id,p]))
  return S.quotes.filter(q=>q.status==='已生效'||q.status==='已通过').map(q=>{
   const p=products.get(q.productId)
   const time=q.status==='已通过'?q.reviewedAt??q.createdAt:q.createdAt
   return {...q,time,stamp:cn(time),name:p?.name||q.productId,spec:p?.spec||'',unit:p?.unit||'',
    change:(Math.round(q.price*100)-Math.round(q.oldPrice*100))/100}
  }).sort((a,b)=>b.time-a.time)
 }
 function download(rows){
  const cells=[['生效时间（北京时间）','供货商','商品编号','品名','销售规格','计价单位','原价（元）','新价（元）','涨跌（元）','备注'],
   ...rows.map(r=>[r.stamp,r.supplier,r.productId,r.name,r.spec,r.unit,r.oldPrice,r.price,r.change,r.note])]
  const quote=v=>{
   if(typeof v==='number')return v.toFixed(2)
   let text=String(v??'')
   if(/^\s*[=+@-]/.test(text))text="'"+text
   return '"'+text.replaceAll('"','""')+'"'
  }
  const blob=new Blob(['\uFEFF'+cells.map(r=>r.map(quote).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'})
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob)
  a.download='价格变动记录-'+day()+'.csv'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
 customElements.define('school-price-history',class extends HTMLElement{
  connectedCallback(){
   const all=records()
   const vendors=[...new Set([...S.vendors.map(v=>v.name),...all.map(q=>q.supplier)])]
   this.innerHTML=`<div class="tools solo">
    <label>供货商<select name="supplier">${['',...vendors].map(v=>`<option value="${esc(v)}" ${filter.supplier===v?'selected':''}>${esc(v)||'全部供货商'}</option>`).join('')}</select></label>
    <label>开始日期<input type="date" name="from" value="${esc(filter.from)}"></label>
    <label>结束日期<input type="date" name="to" value="${esc(filter.to)}"></label>
    <label>品名<input name="term" type="search" value="${esc(filter.term)}" placeholder="搜索品名或商品编号"></label>
    <button type="button" class="link" name="reset">重置</button>
   </div>
   <div class="box">
    <div class="apart ph-head"><div><b aria-live="polite"></b><small>仅显示已生效的价格，时间为北京时间</small></div>
    <button type="button" class="btn" name="csv">${icon('download',16)}导出 CSV</button></div>
    <div class="ph-list"></div>
   </div>`
   const csv=this.querySelector('[name=csv]')
   const display=()=>{
    const {supplier,from,to,term}=filter
    const invalid=from&&to&&from>to
    const text=term.trim().toLowerCase()
    const rows=all.filter(r=>(!supplier||supplier===r.supplier)&&(!from||r.stamp.slice(0,10)>=from)&&(!to||r.stamp.slice(0,10)<=to)
     &&(r.name+' '+r.productId).toLowerCase().includes(text))
    this.querySelector('.ph-head b').textContent='共 '+rows.length+' 条变动'
    csv.disabled=!rows.length
    csv.onclick=()=>download(rows)
    this.querySelector('.ph-list').innerHTML=rows.length?rows.map(r=>`<article>
      <div><strong>${esc(r.name)}</strong><small>${esc(r.spec)} · ${esc(r.productId)}</small></div>
      <div>${esc(r.supplier)}<small>${r.stamp}</small></div>
      <div class="ph-price">${money(r.oldPrice)} → <strong>${money(r.price)}</strong>${r.unit?'/'+esc(r.unit):''}</div>
      <b class="${r.change>0?'ph-up':r.change<0?'ph-down':''}">${delta(r)}</b>
      ${r.note?`<div class="ph-note">备注　${esc(r.note)}</div>`:''}
     </article>`).join(''):empty(invalid?'结束日期不能早于开始日期':all.length?'没有符合条件的变动记录':'暂无已生效的价格变动')
   }
   this.querySelectorAll('input,select').forEach(el=>{
    el.oninput=el.onchange=()=>{filter[el.name]=el.value;display()}
   })
   this.querySelector('[name=reset]').onclick=()=>{filter=reset();this.connectedCallback()}
   display()
  }
 })
})()
