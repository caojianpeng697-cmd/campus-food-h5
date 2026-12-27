// Loaded inside the business-rule closure by build.cjs. No server, tokens or cookies.
function photo() { throw Error('在线演示不接收图片') }
const state = seed()
restoreCampusAndWeight(state)
applyCategories(state.products)
const people = [
  {role:'school',account:'后勤管理处'},
  ...state.stores.map(s=>({role:'merchant',account:s.name,campus:s.campus})),
  ...state.vendors.map(s=>({role:'supplier',account:s.name})),
  ...defaultDrivers.map(d=>({role:'delivery',account:d.name,driverId:d.id,campus:d.campus,supplier:d.supplier}))
].map((p,i)=>({...p,active:true,username:'demo'+i}))
const sampleDate = earliestDelivery(state,Date.now())
for (const [i,store] of state.stores.entries()) {
  apply(state,{type:'create',token:'sample'+i,store:store.name,date:sampleDate,
    items:[{id:'DEMO001',qty:20+i},{id:'DEMO002',qty:6+i}]})
  const o = state.orders[0]
  if (i===1 || i===4) {
    apply(state,{type:'accept',id:o.id})
    apply(state,{type:'weigh',supplier:o.supplier,id:o.id,items:o.lines.map(l=>({id:l.id,weight:l.qty-0.2}))})
    apply(state,{type:'ship',id:o.id})
  }
}
const memory=new Map()
window.demoStorage={
  getItem:k=>memory.get(k)??null,
  setItem:(k,v)=>memory.set(k,String(v)),
  removeItem:k=>memory.delete(k)
}
const person=document.querySelector('#person')
const frame=document.querySelector('#app')
const buttons=document.querySelectorAll('[data-role]')
const hints={
 merchant:'选购菠菜 → 选择「鲜蔬示例」→ 提交后切换至供货商。',
 supplier:'按配送日接单，在备货页填写实配量，再通知取货。',
 delivery:'核对餐厅与档口，取货后确认送达，再切换至对应商户签收。',
 school:'查看订单，核对异常和月结。账号管理仅供查看。'
}
let user
function switchUser(){
  user=people.find(p=>p.username===person.value)
  frame.src='./app.html?role='+user.username
}
function roleView(role){
  for(const button of buttons) button.setAttribute('aria-pressed',button.dataset.role===role)
  person.replaceChildren(...people.filter(p=>p.role===role).map(p=>
    new Option([p.campus,p.supplier,p.account].filter(Boolean).join(' · '),p.username)))
  document.querySelector('#hint').textContent=hints[role]
  switchUser()
}
window.demoFetch=async function(url,options={}){
  try {
    if(url==='/api/session') return Response.json({user})
    const driver=defaultDrivers.find(d=>d.id===user.driverId)
    let result
    if(options.method==='POST'){
      check(url===(driver?'/api/driver/action':'/api/action'),'该操作需在本机完整版中进行')
      const input=JSON.parse(options.body)
      const next=structuredClone(state)
      if(driver) driverMove(next,input,driver)
      else {
        authorize(next,user,input)
        result=apply(next,input)
      }
      Object.assign(state,next,{rev:state.rev+1})
    }else check(url===(driver?'/api/driver/state':'/api/state'),'该功能仅限本机完整版')
    const view=driver?driverView(state,driver):scopedView(state,user,undefined,{list:()=>people})
    if(result?.createdOrderNo)view.createdOrderNo=result.createdOrderNo
    return Response.json(view)
  }catch(error){
    return Response.json({error:error.message},{status:error.status||400})
  }
}
for(const button of buttons) button.onclick=()=>roleView(button.dataset.role)
person.onchange=switchUser
document.querySelector('#reset').onclick=()=>{if(confirm('清空本次操作并恢复示例订单？'))location.reload()}
roleView(matchMedia('(max-width:760px)').matches?'merchant':'school')
