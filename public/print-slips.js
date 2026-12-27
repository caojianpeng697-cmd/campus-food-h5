'use strict';
(() => {
  const style = `
    @page {size:241mm 140mm;margin:6mm 14mm}
    *{box-sizing:border-box}
    body{margin:0;color:#111;background:#e7eaed;font:10pt/1.23 "Microsoft Yahei",sans-serif;font-variant-numeric:tabular-nums}
    nav{position:sticky;top:0;padding:12px 20px;background:#fff;display:flex;gap:20px;align-items:center;justify-content:center;box-shadow:0 1px 6px #0002}
    button{border-radius:8px;background:#076749;color:#fff;padding:10px 22px;border:0;font:inherit;cursor:pointer}
    article{margin:8mm auto;background:white;width:241mm;min-height:140mm;padding:6mm 14mm;box-shadow:0 1mm 4mm #0002}
    h1{font-size:16pt;margin:0 0 1mm}
    header{display:flex;align-items:center;justify-content:space-between;text-align:left;gap:4mm;border-bottom:2pt solid #111;padding-bottom:1.2mm;margin-bottom:1.3mm}
    header strong{font-size:17pt;border:3pt solid #111;padding:1.5mm 4mm;white-space:nowrap;letter-spacing:1pt}
    header strong.double{border:5pt double #111}
    table{border-collapse:collapse;width:100%;table-layout:fixed}
    thead{display:table-header-group}
    tr,footer,.ending{break-inside:avoid}
    td.signatures{padding:0;text-align:left;border:none}
    th,td{padding:0.95mm 1.3mm;border:0.7pt solid #333;text-align:center;overflow-wrap:anywhere}
    th{border-bottom:1.5pt solid #111}
    .head{padding:0 0 1mm;border:none;font-weight:400;text-align:left}
    .meta{display:flex;flex-wrap:wrap;gap:1mm 8mm;margin-bottom:1mm}
    td:nth-child(2),.left{text-align:left}
    .price{text-align:right}
    small{font-size:9pt;color:#333;margin-left:2mm}
    .pageNumber{margin-left:5mm;font-size:10pt;font-weight:400}
    .notes{max-height:none}
    nav{flex-wrap:wrap;gap:8px 16px}
    nav span{font-size:10pt}
    .sum{font-size:11pt;font-weight:bold;border-top:1.5pt solid #111;text-align:right}
    .sign{display:flex;justify-content:space-between;margin-top:5mm}
    footer{padding-top:1.5mm}
    .notes{white-space:pre-wrap;overflow-wrap:anywhere}
    .hint{font-size:9pt;margin-top:2mm}
    @media print{
      body{background:#fff}
      article{padding:0;margin:0;width:auto;min-height:0;box-shadow:none}
      article+article{break-before:page}
      nav{display:none}
    }`
  const num = n => Number(n.toFixed(2)).toString()
  const qty = (n,p) => n == null ? '待称' : num(n)+esc(p.unit)
  // 待发货时避免将未称重的订购量误报为实配。旧在途订单以原单为准。
  function actual(o,p) {
    if (p.weighable && p.weight == null && ['待接单','分拣中'].includes(o.status)) return null
    return p.weight ?? p.qty
  }
  const cents = (p,n) => Math.round(Math.round(p.price*100)*Math.round(n*100)/100)
  const cols = widths => '<colgroup>'+widths.map(w=>`<col style="width:${w}%">`).join('')+'</colgroup>'
  function head(o,title,labels,meta) {
    return `<thead><tr><th class="head" colspan="${labels.length}"><header>
      <div><h1>${title}</h1>${esc(o.supplier)}　配送日期 <b>${esc(o.date)}</b></div>
      <strong class="${o.campus==='西校区'?'double':''}">${esc(o.campus)}</strong>
      </header>${meta}</th></tr><tr>${labels.map(x=>'<th>'+x+'</th>').join('')}</tr></thead>`
  }
  function slip(o) {
    let total=0, incomplete=false
    const body=o.lines.map((p,i)=>{
      const n=p.actual ?? actual(o,p)
      const amount=n==null?null:cents(p,n)
      if (amount==null) incomplete=true
      else total+=amount
      return `<tr><td>${i+1}</td><td><b>${esc(p.name)}</b><small>${esc(p.spec)}</small></td>
        <td>${qty(p.qty,p)}</td><td><b>${qty(n,p)}</b></td><td class="price">${money(p.price)}/${esc(p.unit)}</td>
        <td class="price">${amount==null?'待称':money(amount/100)}</td></tr>`
    })
    const meta=`<div class="meta"><span>配送单号　${esc(o.id)}</span><span>主单号　${esc(mainNo(o))}</span></div>
      <div>档口　<b>${esc(o.store)}</b></div><div>地址　${esc(o.address||o.store)}</div>`
    return `<article><table>${cols([7,31,14,15,16,17])}
      ${head(o,'食材配送单',['序号','商品 / 规格','订购量',o.status==='已签收'?'实收量':'实配量','单价','金额'],meta)}
      <tbody>${body.slice(0,-1).join('')}</tbody><tbody class="ending">${body.at(-1)}<tr><td colspan="6" class="sum">共 ${o.lines.length} 项　合计　${incomplete?'待称重后核算':money(total/100)}</td></tr><tr><td class="signatures" colspan="6"><footer><div class="notes">备注　${esc(o.note||'无')}</div><div class="sign"><span>备货人 ______________</span><span>配送人 ______________</span><span>收货人 ______________</span></div></footer></td></tr></tbody></table></article>`
  }
  function prep(orders) {
    const goods=new Map()
    for(const o of orders)for(const p of o.lines){
      if(!goods.has(p.id))goods.set(p.id,{p,stores:new Map(),ordered:0,packed:0,pending:false})
      const g=goods.get(p.id)
      if(!g.stores.has(o.store))g.stores.set(o.store,{ordered:0,packed:0,pending:false})
      const n=actual(o,p)
      for(const entry of [g,g.stores.get(o.store)]){
        entry.ordered+=p.qty
        if(n==null)entry.pending=true
        else entry.packed+=Math.round(n*100)
      }
    }
    const pair=(x,p)=>qty(x.ordered,p)+' / '+qty(x.pending?null:x.packed/100,p)
    const body=[...goods.values()].sort((a,b)=>a.p.name.localeCompare(b.p.name,'zh-CN')).map((g,i)=>{
      const p=g.p
      return `<tr><td>${i+1}</td><td><b>${esc(p.name)}</b><small>${esc(p.spec)}</small></td>
        <td>${qty(g.ordered,p)}</td><td><b>${qty(g.pending?null:g.packed/100,p)}</b></td>
        <td class="left">${[...g.stores].map(([name,x])=>`<div>${esc(name)}　${pair(x,p)}</div>`).join('')}</td></tr>`
    })
    const meta=`共 ${goods.size} 种商品　${new Set(orders.map(o=>o.store)).size} 个档口　${orders.length} 张配送单`
    return `<article><table>${cols([7,25,13,13,42])}${head(orders[0],'食材备货单',['序号','商品 / 规格','总需求','总实配','档口分配（需求 / 实配）'],meta)}
      <tbody>${body.slice(0,-1).join('')}</tbody><tbody class="ending">${body.at(-1)}<tr><td class="signatures" colspan="5"><footer><div class="hint">待称表示仍有商品未录入实配量。</div>
      <div class="sign"><span>备货人 ______________</span><span>复核人 ______________</span></div></footer></td></tr></tbody></table></article>`
  }
  function layout(doc,pages) {
    const root=doc.querySelector('main')
    root.replaceChildren()
    for(const markup of pages){
      const template=doc.createElement('template')
      template.innerHTML=markup
      const sheet=template.content.firstElementChild
      const items=Array.from(sheet.querySelector('tbody').rows)
      const ending=sheet.querySelector('.ending')
      ending.remove()
      sheet.querySelector('tbody').replaceChildren()
      const numbers=[]
      let table,limit
      function next(){
        const copy=sheet.cloneNode(true)
        root.append(copy)
        table=copy.querySelector('table')
        const counter=doc.createElement('span')
        counter.className='pageNumber'
        counter.textContent='第 1 / 1 页'
        table.querySelector('header h1').append(counter)
        numbers.push(counter)
        limit=table.getBoundingClientRect().top+126*96/25.4
      }
      next()
      for(const row of [...items,ending]){
        const append=()=> (row===ending?table:table.tBodies[0]).append(row)
        const used=table.tBodies[0].rows.length
        append()
        if(used&&table.getBoundingClientRect().bottom>limit){
          row.remove()
          next()
          append()
        }
      }
      numbers.forEach((n,i)=>n.textContent=`第 ${i+1} / ${numbers.length} 页`)
    }
  }
  function preview(rows,byCampus) {
    const orders=rows.filter(o=>o.status!=='已取消')
    if(!orders.length)return alert('当前没有可打印的订单')
    const groups=new Map()
    if(byCampus)for(const order of orders){
      if(!groups.has(order.campus))groups.set(order.campus,[])
      groups.get(order.campus).push(order)
    }
    const pages=byCampus?[...groups.values()].map(prep):orders.map(slip)
    const title=(byCampus?'食材备货单':'食材配送单')+' · '+orders[0].supplier+' · '+orders[0].date
    const win=window.open('','_blank')
    if(!win)return alert('请允许本站打开打印预览窗口')
    const doc=win.document
    doc.open()
    doc.write(`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${style}</style></head>
      <body><nav><b>${esc(title)}</b><span>二分页连续纸　241 × 140 mm　缩放 100%　关闭页眉页脚</span><button type="button">打印 / 保存为 PDF</button></nav><main></main></body></html>`)
    doc.close()
    layout(doc,pages)
    doc.querySelector('button').addEventListener('click',()=>win.print())
    return win
  }
  window.printSlips=rows=>preview(rows,false)
  window.printPrep=rows=>preview(rows,true)
})()
