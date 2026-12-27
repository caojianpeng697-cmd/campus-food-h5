'use strict'
const accountUI=(()=>{
 const titles={merchant:'商户',supplier:'供货商',delivery:'配送员'}
 let filterRole='',term='',status='',busy=false
 const option=(value,label,chosen=false)=>`<option value="${esc(value)}" ${chosen?'selected':''}>${esc(label)}</option>`
 const rolesHTML=(chosen)=>Object.entries(titles).map(([key,title])=>option(key,title,chosen===key)).join('')
 function rows(){
  const list=(S.accounts||[]).filter(a=>(!filterRole||a.role===filterRole)&&
   (!status||(a.active&&!a.blocked?'on':'off')===status)&&
   [a.account,a.username,a.campus,a.supplier,...(a.stores||[]).map(v=>v.campus+v.name)].join(' ').toLowerCase().includes(term.trim().toLowerCase()))
  return `<div class="amCount">共 ${list.length} 个账号</div>`+(list.map(a=>{
   const detail=[titles[a.role]||'学校管理员',a.campus&&a.campus,a.role==='delivery'&&a.supplier].filter(Boolean).join(' · ')
   const name=esc(a.username)
   return `<div class="amCard">
    <div><b>${esc(a.account)}</b><small>${esc(detail)}</small>${(a.stores||[]).slice(1).map(v=>`<b>${esc(v.name)}</b><small>共用账号 · ${esc(v.campus)}</small>`).join('')}</div>
    <div>${name}<small>登录账号</small></div>
    <div>${pill(a.active?(a.blocked?'单位停用':'正常'):'停用')}</div>
    <div class="amActions"><button data-am="wechat" data-user="${name}">微信 (${a.wechats?.length||0})</button>${a.role==='school'?'':`<button data-am="reset" data-user="${name}">重置密码</button>
    <button data-am="toggle" data-user="${name}" class="${a.active?'amStop':''}">${a.active?'停用':'启用'}</button>`}</div>
   </div>`
  }).join('')||empty('暂无匹配的账号'))
 }
 function view(){
  return `<div class="amPage"><div class="amTools">
   <label>${icon('search',18)}<input id="amSearch" aria-label="搜索账号" placeholder="搜索账号、名称或校区" type="search" value="${esc(term)}"></label>
   <select id="amFilter" aria-label="账号类型">${option('','全部类型')+rolesHTML(filterRole)+option('school','学校管理员',filterRole==='school')}</select>
   <select id="amStatus" aria-label="账号状态">${option('','全部状态')+option('on','正常',status==='on')+option('off','停用',status==='off')}</select>
   <button data-am="create" class="primary">${icon('plus',16)}新增账号</button></div>
   <div id="amRows">${rows()}</div></div>`
 }
 function binding(){
  const r=$('#amRole').value,driver=r==='delivery',merchant=r==='merchant'
  const label=driver?'配送员姓名':merchant?'档口':'供货商'
  const choices=(merchant?S.stores:S.vendors).filter(x=>x.active).map(x=>option(x.name,merchant?x.campus+' · '+x.name:x.name)).join('')
  const campus=`<label>所属校区<select required name="campus">${option('','请选择校区')+option('东校区','东校区')+option('西校区','西校区')}</select></label>`
  const field=`<label>${label}${driver?'':'名称'}<input name="account" required maxlength="50" placeholder="请输入${label}"></label>`
  if(driver)return field+`<label>所属供货商<select name="supplier" required>${option('','请选择供货商')+choices}</select></label>`+campus
  return `<label>绑定${label}<select id="amMode" name="mode">${option('existing','选择已有'+label)+option('new','同时新增'+label,!choices)}</select></label>
   <div id="amExisting" ${choices?'':'hidden'}><label>选择${label}<select name="existing" required ${choices?'':'disabled'}>${option('','请选择'+label)+choices}</select></label><small>同一${label}的账号共享订单和业务数据。</small></div>
   <div id="amNew" ${choices?'hidden':''}>${field}${merchant?campus:''}</div>`
 }
 function mode(){
  const fresh=$('#amMode')?.value==='new'
  if(!$('#amMode'))return
  for(const [selector,hide] of [['#amNew',!fresh],['#amExisting',fresh]]){
   const group=$(selector)
   group.hidden=hide
   for(const el of group.querySelectorAll('input,select'))el.disabled=hide
  }
 }
 function dialog(type,user){
  const a=S.accounts.find(x=>x.username===user)
  const adding=type==='create',toggle=type==='toggle'
  if(!adding&&!a)return
  if(type==='wechat'){
   const links=a.wechats||[]
   modal('微信绑定',`<div class="amForm"><b>${esc(a.account)} · ${esc(user)}</b>${links.map((w,i)=>`<div class="amWx"><div>${esc(w.label||'微信 '+(i+1))}<small>绑定于 ${esc(cn(w.createdAt))}</small></div><button type="button" data-wx-index="${i}">解绑</button></div>`).join('')||'<p>暂未绑定微信</p>'}<p id="amError" role="alert"></p></div>`,btn('关闭','close'))
   for(const el of panel.querySelectorAll('[data-wx-index]'))el.onclick=async()=>{
    const i=Number(el.dataset.wxIndex),w=links[i]
    if(busy||!confirm('确认解除「'+(w.label||'微信 '+(i+1))+'」与 '+user+' 的绑定吗？'))return
    busy=true
    try{
     const res=await apiFetch('/api/accounts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:'unbind',username:user,bindingId:w.id})})
     const result=await res.json()
     if(!res.ok)throw Error(result.error||'解绑失败')
     S.accounts=result.accounts
     if(el.isConnected&&panel.open)panel.close()
     render()
     toast('已解除微信绑定')
    }catch(e){toast(e.message)}
    finally{busy=false}
   }
   return
  }
  if(a?.role==='school')return
  const title=adding?'新增账号':toggle?(a.active?'停用账号':'启用账号'):'重置密码'
  const body=adding?`<label>账号类型<select id="amRole" name="role">${rolesHTML(filterRole)}</select></label>
   <label>登录账号<input name="username" required maxlength="60" minlength="2" autocomplete="off" autocapitalize="none" placeholder="手机号、商户名或英文账号"></label><div id="amBinding"></div>`:
   `<b>${esc(a.account)} · ${esc(user)}</b>
    <p>${toggle?(a.active?(a.inTransit?'这位配送员还有 '+a.inTransit+' 笔在途订单。停用后将无法继续送达，请先完成配送。':'停用后，该账号将立即退出，已有订单和其他账号不受影响。'):a.blocked?'所属单位已停用，需启用单位后才能登录。':'启用后可使用当前密码登录。'):'重置后，旧密码失效，该账号将立即退出，所有微信绑定将被解除。'}</p>`
  modal(title,`<div class="amForm">${body}${toggle?'':`<label>${adding?'初始密码':'新密码'}<input type="password" name="password" minlength="8" maxlength="64" autocomplete="new-password" placeholder="8 至 64 位，留空自动生成"></label>`}
   <p role="alert" id="amError"></p></div>`,btn('取消','close')+`<button class="primary" id="amSave" type="submit">${adding?'创建账号':toggle?'确认'+title.slice(0,2):'确认重置'}</button>`)
  if(adding){$('#amBinding').innerHTML=binding();mode()}
  const form=$('#dialogForm')
  form.onsubmit=async e=>{
   e.preventDefault()
   if(busy)return
   const fields=Object.fromEntries(new FormData(form))
   const data={type,username:user}
   if(adding){
    data.role=fields.role
    data.username=fields.username.trim()
    data.account=(fields.existing||fields.account||'').trim()
    data.newEntity=fields.mode==='new'
    data.campus=fields.campus||S.stores.find(s=>s.name===fields.existing)?.campus
    data.supplier=fields.supplier
   }
   if(toggle)data.active=!a.active
   else if(fields.password)data.password=fields.password
   const error=form.querySelector('#amError')
   error.textContent=''
   busy=true
   form.querySelectorAll('button').forEach(el=>el.disabled=true)
   const prevent=e=>e.preventDefault()
   panel.addEventListener('cancel',prevent)
   try{
    const res=await apiFetch('/api/accounts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
    const result=await res.json()
    if(!res.ok){error.textContent=result.error||'操作失败，请重试';return}
    if(result.accounts)S.accounts=result.accounts
    if(adding)term=filterRole=status=''
    panel.close()
    await sync(true)
    if(!$('.amPage'))return
    render()
    if(!toggle&&result.password&&!fields.password){
     modal(adding?'账号已创建':'密码已重置',`<div class="amForm"><label>登录账号<input readonly value="${esc(data.username.toLowerCase())}"></label>
      <label>新密码<input readonly id="amGenerated" value="${esc(result.password)}"></label>
      <p>密码仅在此显示一次，请妥善保存并单独告知使用者。</p></div>`,btn('已保存','close','','primary'))
     const field=$('#amGenerated')
     const clean=()=>{if(panel.open&&field.isConnected)return;field.removeAttribute('value');field.value='';panel.removeEventListener('close',clean)}
     panel.addEventListener('close',clean)
    }else toast(adding?'账号已创建':toggle?(a.active?'账号已停用':'账号已启用'):'密码已重置')
   }catch{error.textContent='连接失败，请确认账号状态后重试'}
   finally{
    busy=false
    panel.removeEventListener('cancel',prevent)
    form.querySelectorAll('button').forEach(el=>el.disabled=false)
   }
  }
 }
 document.addEventListener('click',e=>{
  const el=e.target.closest('.amPage [data-am]')
  if(el&&!busy&&role==='school')dialog(el.dataset.am,el.dataset.user)
 })
 document.addEventListener('input',e=>{
  if(e.target.id==='amSearch'){term=e.target.value;$('#amRows').innerHTML=rows()}
 })
 document.addEventListener('change',e=>{
  switch(e.target.id){
   case 'amRole':$('#amBinding').innerHTML=binding();mode();break
   case 'amMode':mode();break
   case 'amFilter':filterRole=e.target.value;$('#amRows').innerHTML=rows();break
   case 'amStatus':status=e.target.value;$('#amRows').innerHTML=rows();break
  }
 })
 return view
})()
function accountManagement(){return accountUI()}
