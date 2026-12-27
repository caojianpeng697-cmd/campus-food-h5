'use strict'

// 仅供本机和可信局域网联动演示。按登录账号分配角色，不接收真实订单。
const fs = require('node:fs')
const path = require('node:path')
const http = require('node:http')
const catalog = require('./catalog')
const weighable = new Set(require('./weighable.json'))
const campuses = ['东校区','西校区']
const root = path.join(__dirname, 'public')
const dataFile = process.env.DATA_FILE || path.join(__dirname, 'data', 'state.json')
const MB = 1024 * 1024
const day = 86400000
const chinaDay = ms => new Date(ms + 8 * 3600000).toISOString().slice(0, 10)
// 单价以分、数量以百分之一单位计算，每行独立四舍五入到分。
const sum = (lines, key) => lines.reduce((n, p) => n + Math.round(Math.round(p.price * 100) * Math.round(p[key] * 100) / 100), 0) / 100
const validWeight = (n,p) => Number.isFinite(n) && n >= 0 && Math.round(n*100)/100 === n &&
  Number.isSafeInteger(Math.round(n*100)*Math.round(p.price*100))
const serial = (prefix, ms, n) => prefix + chinaDay(ms).slice(5).replace('-', '') + String(n + 1).padStart(4, '0')

function check(ok, message, status = 400) {
  if (!ok) throw Object.assign(new Error(message), {status})
}
function str(value, label, size = 200, required = false) {
  const text = value == null ? '' : value
  check(typeof text === 'string' && text.length <= size, label + '最多 ' + size + ' 个字')
  check(!required || text.trim(), '请填写' + label)
  return text.trim()
}
function photo(url) {
  check(typeof url === 'string' && /^data:image\/(jpeg|png);base64,[a-z0-9+/]+={0,2}$/i.test(url), '请使用 JPEG 或 PNG 图片')
  const bytes = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')
  check(bytes.length <= MB, '请将每张图片压缩至 1 MB 内')
  const head = bytes.toString('hex', 0, 8)
  check(/^data:image\/jpeg/i.test(url) ? head.startsWith('ffd8ff') : head === '89504e470d0a1a0a', '图片格式不正确')
  return url
}
function issueDetails(order, issue) {
  check(issue && ['缺货', '质量问题', '数量不符'].includes(issue.type), '请选择到货异常类型')
  check(issue.actual && typeof issue.actual === 'object' && !Array.isArray(issue.actual)
    && Object.keys(issue.actual).length === order.lines.length, '请核对商品及实收数量')
  const actual = {}
  let changed = false
  for (const p of order.lines) {
    const n = issue.actual[p.id]
    const supplied = p.weight ?? p.qty
    if (p.weighable) check(validWeight(n,p), p.name + '实收量须为非负数，最多两位小数')
    else check(Number.isInteger(n) && n >= 0 && n <= 999, '请填写' + p.name + '的实收数量（0 至 999）')
    check(issue.type !== '缺货' || n <= supplied, '缺货时实收不能大于实配数量')
    if (n !== supplied) changed = true
    actual[p.id] = n
  }
  check(changed || issue.type === '质量问题', '请调整实收数量')
  const photos = issue.photos ?? []
  check(Array.isArray(photos) && photos.length <= 3, '最多添加 3 张图片')
  return {type:issue.type, note:str(issue.note, '异常说明', 300, true), actual, photos:photos.map(photo)}
}
// 截单时间仅控制可选配送日期。按北京时间计算，恰好到点即切换到下一批。
function earliestDelivery(s, now) {
  const time = new Date(now + 8 * 3600000).toISOString().slice(11, 16)
  return chinaDay(now + (time < s.cutoff ? day : 2 * day))
}
function editable(o, earliestDate) {
  return o.status === '待接单' && o.date >= earliestDate
}
function stateView(s, earliestDate=earliestDelivery(s,Date.now())) {
  return {...s, earliestDate, orders:s.orders.map(o=>({...o, editable:editable(o, earliestDate)}))}
}
function checkSnapshot(o, expected) {
  check(Array.isArray(expected), '缺少原订单明细，请刷新订单')
  const quantities = new Map(expected.map(p=>[p?.id, p?.qty]))
  check(expected.length === o.lines.length && o.lines.every(p=>quantities.get(p.id) === p.qty),
    '订单明细已变更，请重新核对', 409)
}
function editOrder(s, o, items, now) {
  check(Array.isArray(items) && items.length <= o.lines.length, '请检查订单明细')
  // 整单取消保留原明细和金额，便于回查。
  if (!items.length) return move(o, {type:'cancel'}, now)
  const originals = new Map(o.lines.map(p=>[p.id, p]))
  const lines = []
  for (const item of items) {
    const line = originals.get(item?.id)
    check(line, '只能调整原订单中的商品，且商品不得重复')
    originals.delete(item.id)
    check(Number.isInteger(item.qty) && item.qty >= 1 && item.qty <= 999, '数量须为 1 至 999 的整数')
    if (item.qty > line.qty) {
      check(s.stores.some(x=>x.name === o.store && x.active) &&
        s.vendors.some(x=>x.name === o.supplier && x.active) &&
        s.products.some(x=>x.id === line.id && x.active), '档口、供货商或商品已停用，不能加量', 409)
    }
    lines.push({...line, qty:item.qty})
  }
  o.lines = lines
  o.total = sum(lines, 'qty')
  o.updatedAt = now
}
function restoreOrderNumbers(orders) {
  const numbers = new Map()
  for (const o of orders) {
    if (!o.token) {o.orderNo ??= o.id; continue}
    const key = JSON.stringify([o.store,o.token])
    o.orderNo ??= numbers.get(key) || o.id
    numbers.set(key,o.orderNo)
  }
}
function createOrders(s, a, now) {
  const token = str(a.token, '提交标识', 120, true)
  const store = str(a.store, '档口', 100, true)
  const prior = s.orders.find(o => o.store === store && (o.token === token || o.additionalTokens?.includes(token)))
  if (prior) return {changed:false,createdOrderNo:prior.orderNo}
  const campus = s.stores.find(m=>m.name===store && m.active)?.campus
  check(campuses.includes(campus), '档口不可用，请重新选择', 409)
  const date = a.date
  check(typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date))
    && new Date(date).toISOString().slice(0, 10) === date, '请填写有效的送货日期')
  const earliest = earliestDelivery(s, now)
  check(date >= earliest, '该配送日已截单，最早可选 ' + earliest, 409)
  const address = str(a.address ?? store, '收货点', 150, true)
  const note = str(a.note, '采购备注', 300)
  check(Array.isArray(a.items) && a.items.length && a.items.length <= s.products.length, '请检查采购商品')
  const groups = new Map()
  const seen = new Set()
  for (const item of a.items) {
    const p = s.products.find(p => p.id === item?.id)
    check(p && p.active && s.vendors.some(v => v.name === p.supplier && v.active), '商品或供货商已停用，请重新选购', 409)
    check(item.price === undefined || item.price === p.price, p.name + '价格已更新，请重新确认', 409)
    check(!seen.has(p.id), '同一规格商品请合并填写')
    seen.add(p.id)
    check(Number.isInteger(item.qty) && item.qty > 0 && item.qty <= 999, '数量须为 1 至 999 的整数')
    if (!groups.has(p.supplier)) groups.set(p.supplier, [])
    groups.get(p.supplier).push({...p, qty:item.qty, actual:null})
  }
  // 列表按新建顺序倒排，同档口、同地址、同日期的最近可改主单优先。
  const open = s.orders.filter(o => o.store === store && o.address === address && o.date === date && editable(o, earliest))
  const orderNo = open[0]?.orderNo || serial('SC', now, s.orders.length)
  const created = []
  for (const [supplier, lines] of groups) {
    const pending = open.filter(o => o.orderNo === orderNo && o.supplier === supplier)
    const fresh = []
    const touched = new Set()
    for (const line of lines) {
      // 同一商品编号不可在子单中重复。价格改变时保留旧价，另开子单记录新价。
      const target = pending.find(o=>o.lines.some(p=>p.id===line.id && p.price===line.price))
        || pending.find(o=>!o.lines.some(p=>p.id===line.id))
      if (!target) {fresh.push(line); continue}
      const original = target.lines.find(p=>p.id===line.id)
      if (original) {
        check(original.qty + line.qty <= 999, line.name + '合单后超过 999，请减少数量后重试', 409)
        original.qty += line.qty
      } else target.lines.push(line)
      touched.add(target)
    }
    for (const o of touched) {
      o.total = sum(o.lines,'qty')
      o.updatedAt = now
      if (note) o.note = [o.note,note].filter(Boolean).join('\n')
    }
    if (fresh.length) created.push({
      id:serial('SC', now, s.orders.length + created.length), orderNo, token, store, campus, address, date, note,
      supplier, lines:fresh, total:sum(fresh, 'qty'), status:'待接单', createdAt:now, receivedAt:null,
      driver:'', deliveredAt:null, deliveryNote:'', proof:'', receivedTotal:null, issue:null, rejectNote:''
    })
  }
  // 纯追加没有新子单承载 token，单独保存防止重试重复加量。
  if (!created.length) (open[0].additionalTokens ??= []).push(token)
  s.orders.unshift(...created)
  return {changed:true,createdOrderNo:orderNo}
}
const transitions = {
  accept:['待接单','分拣中'], ship:['分拣中','待取货'], pickup:['待取货','配送中'],
  deliver:['配送中','待签收'], sign:['待签收','已签收'], cancel:['待接单','已取消'],
  report:['待签收','待校方确认'], approve:['待校方确认','已签收'], reject:['待校方确认','待签收']
}
// 每家供货商按校区绑定演示司机，归属取自服务端配置，不采信请求中自报的姓名或供货商。
const defaultDrivers = [
  {id:'demoA',name:'配送员甲',supplier:'鲜蔬示例'},
  {id:'demoB',name:'配送员乙',supplier:'田园示例'},
  {id:'demoC','name':'配送员丙',supplier:'丰收示例'}
].flatMap((d,i)=>[
  {...d,campus:'东校区'},
  {...d,id:d.id+'-west',name:['配送员丁','配送员戊','配送员己'][i],campus:'西校区'}
])
const driverOps = new Set(['pickup','deliver','pickupAll','deliverAll'])
function identity(id,drivers) {
  const driver = drivers.find(d=>d.id===id)
  check(driver, '请选择有效的配送司机', 403)
  return driver
}
function belongs(o, driver) {
  return o.supplier===driver.supplier && o.campus===driver.campus && (!o.driverId || o.driverId===driver.id)
}
function driverView(s, driver) {
  const orders = s.orders.filter(o=>belongs(o,driver) &&
    (o.status==='待取货'||o.status==='配送中'||o.deliveredAt)).map(o=>{
    // 原演示在途订单没有司机编号，按供货商接续；历史凭证保留原始签名。
    const {token,additionalTokens,issue,lastRejected,rejectNote,...row}=o
    if(row.status==='配送中' && !row.driverId) row.driver=driver.name
    return row
  })
  return {rev:s.rev,driver,orders}
}
function driverMove(s, a, driver) {
  check(driverOps.has(a.type), '配送端只支持取货和送达',403)
  const bulk=a.type.endsWith('All')
  const ids=bulk?a.ids:[a.id]
  const type=bulk?a.type.slice(0,-3):a.type
  check(Array.isArray(ids) && ids.length && ids.every(id=>typeof id==='string' && id.length>0)
    && new Set(ids).size===ids.length, '请选择有效且不重复的订单')
  const index=new Map(s.orders.map(o=>[o.id,o]))
  const rows=ids.map(id=>index.get(id))
  check(rows.every(o=>o && belongs(o,driver)), '只能操作本供货商、本校区的配送任务',403)
  check(rows.every(o=>o.status===transitions[type][0]), '订单状态已变化，本次未处理任何订单',409)
  const at=Date.now()
  for(const o of rows) {
    if(type==='deliver' && !o.driverId) o.driver=driver.name
    move(o,{type,driver:driver.name,proof:bulk?'':a.proof,note:bulk?'':a.note},at)
    o.driverId=driver.id
  }
}
function move(o, a, now) {
  const [from, to] = transitions[a.type]
  check(o.status === from, '订单状态已更新，请刷新后重试', 409)
  switch (a.type) {
    case 'accept': o.acceptedAt = now; break
    case 'ship':
      check(o.lines.every(p=>!p.weighable || (validWeight(p.weight,p) && p.weight>0)), '请先录完所有称重商品的实配量',409)
      o.shippedAt = now
      break
    case 'pickup':
      o.driver = str(a.driver, '配送人', 40, true)
      o.pickedAt = now
      break
    case 'deliver':
      if (a.driver) check(a.driver === o.driver, '请由取货人确认送达', 409)
      o.deliveryNote = str(a.note, '送达备注', 300)
      o.proof = a.proof ? photo(a.proof) : ''
      o.deliveredAt = now
      break
    case 'report':
      o.issue = issueDetails(o, a.issue)
      o.reportedAt = now
      o.rejectNote = ''
      break
    case 'reject':
      o.rejectNote = str(a.note, '退回说明', 300, true)
      o.lastRejected = {...o.issue, rejectNote:o.rejectNote, rejectedAt:now}
      o.issue = null
      break
    case 'approve':
    case 'sign':
      for (const line of o.lines) line.actual = o.issue ? o.issue.actual[line.id] : (line.weight ?? line.qty)
      o.receivedTotal = sum(o.lines, 'actual')
      o.receivedAt = now
      o.rejectNote = ''
      break
    case 'cancel': o.cancelledAt = now; break
  }
  o.status = to
}
function receiveGroup(s, a, now) {
  const orderNo = str(a.orderNo, '订单号', 100, true)
  const active = s.orders.filter(o=>o.orderNo === orderNo && o.status !== '已取消')
  check(active.length, '订单不存在或已取消', 409)
  check(active.every(o=>o.status==='待签收'||o.status==='已签收'), '请等待全部送达且无待审核异常后再签收', 409)
  const pending = new Map(active.filter(o=>o.status==='待签收').map(o=>[o.id,o]))
  check(pending.size, '订单已签收，请刷新查看', 409)
  if (a.type === 'reportGroup') {
    check(Array.isArray(a.issues) && a.issues.length && a.issues.length <= pending.size, '请填写有效的异常明细')
    for (const entry of a.issues) {
      const o = pending.get(entry?.id)
      check(o, '异常明细重复或不属于本订单待签收商品')
      pending.delete(o.id)
      move(o,{type:'report',issue:entry.issue},now)
    }
  }
  for (const o of pending.values()) move(o,{type:'sign'},now)
}
function acceptAll(s,a,now) {
  check(a.campus==='全部'||campuses.includes(a.campus), '请选择校区')
  check(typeof a.date==='string' && /^\d{4}-\d{2}-\d{2}$/.test(a.date), '请选择配送日期')
  check(s.vendors.some(v=>v.name===a.supplier), '请选择有效的供货商',403)
  check(Array.isArray(a.items) && a.items.length && a.items.length<=s.orders.length, '请选择待接订单')
  const orders = new Map(s.orders.map(o=>[o.id,o]))
  const selected = a.items.map(item=>{
    const o = orders.get(item?.id)
    check(o, '订单不存在或重复提交')
    orders.delete(o.id)
    check(o.supplier===a.supplier && (a.campus==='全部'||o.campus===a.campus), '只能接收本供货商、所选校区的订单',403)
    check(o.date===a.date && o.status==='待接单', '订单日期或状态已变化，请刷新重试',409)
    checkSnapshot(o,item.expectedItems)
    return o
  })
  for (const o of selected) move(o,{type:'accept'},now)
}
function weigh(s,a,now) {
  const o = s.orders.find(o=>o.id===a.id)
  check(o,'订单不存在',404)
  check(o.supplier===a.supplier,'只能修改本供货商的订单',403)
  check(o.status==='分拣中','只能在分拣时录入实配量',409)
  const pending = new Map(o.lines.filter(p=>p.weighable).map(p=>[p.id,p]))
  check(Array.isArray(a.items) && pending.size && a.items.length===pending.size, '请填写全部称重商品的实配量')
  for (const item of a.items) {
    const p = pending.get(item?.id)
    check(p, '请检查称重商品是否重复或无效')
    pending.delete(p.id)
    check(validWeight(item.weight,p) && item.weight>0,p.name + '实配量须为正数，最多两位小数')
    p.weight = item.weight
  }
  o.weighedAt = now
}
function apply(s, a, now = Date.now()) {
  check(a && typeof a.type === 'string', '请指定操作')
  const {type, id} = a
  check(!driverOps.has(type), '请使用绑定供货商的司机身份操作', 403)
  if (type === 'create') return createOrders(s, a, now)
  if((type==='weigh'||type==='ship')&&a.expectedWeighedAt!==undefined){
    const current=s.orders.find(o=>o.id===a.id)
    check(current&&(current.weighedAt??null)===a.expectedWeighedAt,'其他人已更新实配量，请重新核对',409)
  }
  if (type === 'acceptAll') acceptAll(s,a,now)
  else if (type === 'weigh') weigh(s,a,now)
  else if (type === 'signGroup' || type === 'reportGroup') {
    receiveGroup(s,a,now)
  } else if (type === 'editGroup') {
    const orderNo = str(a.orderNo, '订单号', 100, true)
    const changes = a.changes
    check(Array.isArray(changes) && changes.length && changes.length <= s.orders.length, '请指定要修改的订单明细')
    const children = new Map(s.orders.filter(o=>o.orderNo === orderNo).map(o=>[o.id,o]))
    if(a.cancelAll){
      const active=[...children.values()].filter(o=>o.status!=='已取消')
      check(active.length===changes.length && changes.every(c=>c?.items?.length===0 && active.some(o=>o.id===c.id)),
        '订单内容已变更，请重新核对',409)
    }
    for (const change of changes) {
      check(children.delete(change?.id), '明细不属于该订单或重复提交')
      apply(s, {type:'editOrder',id:change.id,items:change.items,expectedItems:change.expectedItems}, now)
    }
  } else if (type === 'setCutoff') {
    check(typeof a.cutoff === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(a.cutoff), '请填写有效的截单时间（HH:mm）')
    s.cutoff = a.cutoff
  } else if (type === 'editOrder' || Object.hasOwn(transitions, type)) {
    const o = s.orders.find(o => o.id === id)
    check(o, '订单不存在', 404)
    if (type === 'sign' || type === 'report') {
      check(!s.orders.some(x=>x.orderNo===o.orderNo && x.id!==o.id && x.status!=='已取消'), '请从订单详情整单签收或登记异常', 409)
    }
    if (type === 'editOrder' || type === 'cancel') {
      check(editable(o, earliestDelivery(s, now)), '订单已截单或状态已变化，无法修改或取消', 409)
    }
    if (type === 'editOrder' || (['accept','cancel'].includes(type) && a.expectedItems !== undefined)) {
      checkSnapshot(o, a.expectedItems)
    }
    if (type === 'editOrder') editOrder(s, o, a.items, now)
    else move(o, a, now)
  } else if (['vendor','store','product'].includes(type)) {
    const x = type === 'product' ? s.products.find(x => x.id === id) : s[type + 's'].find(x => x.name === a.name)
    check(x, '记录不存在', 404)
    check(typeof a.active === 'boolean', '请选择启用状态')
    x.active = a.active
  } else if (type === 'setPrices') {
    const supplier = str(a.supplier, '供货商', 100, true)
    const note = str(a.note, '调价原因', 300)
    check(s.vendors.some(v=>v.name===supplier && v.active), '供货商不存在或已停用', 409)
    check(Array.isArray(a.items) && a.items.length && a.items.length <= s.products.length, '请选择要调价的商品')
    const products = new Map(s.products.map(p=>[p.id,p]))
    const history = []
    for (const item of a.items) {
      const p = products.get(item?.id)
      check(p, '商品不存在或重复提交')
      products.delete(p.id)
      check(p.supplier===supplier, '只能修改本供货商的商品价格', 403)
      check(p.active, p.name + '已停用，请刷新商品列表', 409)
      const {price,oldPrice} = item
      check(oldPrice === p.price, p.name + '价格已更新，请刷新核对后重试', 409)
      check(Number.isFinite(price) && price > 0 && price <= 99999.99 && Math.round(price * 100) / 100 === price,
        '价格应在 0.01 至 99999.99 元之间，最多两位小数')
      check(price !== oldPrice, p.name + '价格未变动')
      history.push({id:serial('BJ',now,s.quotes.length + history.length), productId:p.id,
        supplier, oldPrice, price, createdAt:now, status:'已生效', note})
      p.price = price
    }
    s.quotes.unshift(...history)
  } else if (['quote','pricePass','priceReject'].includes(type)) {
    check(false, '请刷新后由供货商直接修改商品价格', 410)
  } else check(false, '未知操作')
  return true
}

// 只加载已核对的上架商品，首次启动不创建模拟历史订单。
function seed() {
  const enabled = name => ({name, active:true})
  const s = {rev:1, cutoff:'20:00', products:catalog.map(p => ({...p, active:true})),
    vendors:[...new Set(catalog.map(p => p.supplier))].map(enabled),
    stores:['一餐厅 · 3 号档口','一餐厅 · 5 号档口','一餐厅 · 7 号档口',
      '二餐厅 · 6 号档口','二餐厅 · 1 号档口','二餐厅 · 8 号档口'].map(enabled),
    orders:[], quotes:[]}
  return s
}

function save(state) {
  fs.mkdirSync(path.dirname(dataFile), {recursive:true})
  const temporary = dataFile + '.' + process.pid + '.tmp'
  try {
    fs.writeFileSync(temporary, JSON.stringify(state), {encoding:'utf8', flush:true})
    fs.renameSync(temporary, dataFile)
  } finally {
    if (fs.existsSync(temporary)) fs.unlinkSync(temporary)
  }
}
function json(res, status, value) {
  res.writeHead(status, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'})
  res.end(JSON.stringify(value))
}
async function body(req) {
  check(/^application\/json\b/i.test(req.headers['content-type'] || ''), '请求需使用 JSON', 415)
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    check(size < 5*MB, '提交数据过大，请压缩照片', 413)
    chunks.push(chunk)
  }
  try {return JSON.parse(Buffer.concat(chunks).toString('utf8'))}
  catch {check(false, '无法读取请求内容')}
}
const types = {
  '.webmanifest':'application/manifest+json', '.woff':'font/woff', '.avif':'image/avif',
  '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.mjs':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.png':'image/png', '.svg':'image/svg+xml',
  '.webp':'image/webp', '.woff2':'font/woff2', '.ico':'image/x-icon', '.json':'application/json; charset=utf-8'
}
function serve(res, route) {
  let local
  try {local = decodeURIComponent(route)} catch {check(false, '路径无效')}
  if (local.endsWith('/')) local += 'index.html'
  const file = path.resolve(root, '.' + local)
  const type = types[path.extname(file).toLowerCase()]
  check(file.startsWith(root + path.sep) && !local.includes(':') && !local.includes('\0') && type, '文件不存在', 404)
  check(fs.statSync(file, {throwIfNoEntry:false})?.isFile(), '文件不存在', 404)
  const bytes = fs.readFileSync(file)
  res.writeHead(200, {'Content-Type':type,'Content-Length':bytes.length,'Cache-Control':'no-cache'})
  res.end(bytes)
}
const categoryGroups={
  蔬菜:['蔬菜'],肉禽蛋:['鲜荤','肉禽蛋','禽蛋'],水产冻品:['水产、冻品','冻品'],
  豆制品与面食:['豆制品面条','豆制品','鲜面类'],粮油副食:['粮油副食','粮油','食用油'],
  干货南货:['干货','干货类','南货'],调味品:['调味品','其它调味类','调味粉类'],
  餐厨用品:['一次性酒店用品','低值易耗品、一次性','日化类']
}
const displayCategories=new Map(Object.entries(categoryGroups).flatMap(([key,values])=>values.map(x=>[x,key])))
function applyCategories(products){
  for(const p of products){
    p.sourceCategory ??= p.category
    p.category=displayCategories.get(p.sourceCategory)||p.sourceCategory
  }
}
function restoreCampusAndWeight(s) {
  s.stores.forEach((store,i)=>{store.campus ??= campuses[i < s.stores.length/2 ? 0 : 1]})
  for (const p of s.products) p.weighable = weighable.has(p.id)
  for (const o of s.orders) {
    o.campus ??= s.stores.find(store=>store.name===o.store)?.campus
    for (const p of o.lines) p.weighable = weighable.has(p.id)
    if (!o.driverId && (o.status==='配送中' || o.pickedAt || o.deliveredAt)) {
      const driver = defaultDrivers.find(d=>d.supplier===o.supplier && d.campus===o.campus)
      if (driver) {
        o.driverId = driver.id
        if (o.status==='配送中') o.driver = driver.name
      }
    }
  }
}
const {networkInterfaces} = require('node:os')
const {randomBytes} = require('node:crypto')

function privateIPv4(ip){
  return /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(ip)
}
function localInterfaces(){
  return [...new Set(Object.values(networkInterfaces()).flat()
    .filter(n=>n.family==='IPv4' && !n.internal && privateIPv4(n.address))
    .map(n=>n.address))]
}

async function allowH5(req,res,route,access,wx){
  const addr=req.socket.localAddress.replace(/^::ffff:/,'')
  const remote=req.socket.remoteAddress.replace(/^::ffff:/,'')
  const local=addr==='127.0.0.1'&&remote==='127.0.0.1'
  const suffix=req.socket.localPort===80?'':':'+req.socket.localPort
  const host=req.headers.host?.toLowerCase()
  // Only the local TLS reverse proxy may forward the configured public origin.
  if(local&&wx&&host===wx.host&&req.headers['x-forwarded-proto']==='https'){
    check(route!=='/api/local-info','仅限本机访问',403)
    check(!req.headers.origin||req.headers.origin===wx.origin,'请从校园食采页面操作',403)
    if(req.method==='POST')check(req.headers.origin===wx.origin,'登录来源不符',403)
    req.harvestHttps=true
    return true
  }
  check(local||privateIPv4(addr)&&privateIPv4(remote)&&access.urls.includes('http://'+addr+suffix+'/'),'仅限本机或校内局域网使用',403)
  check(host===addr+suffix||local&&host==='localhost'+suffix,'请使用启动窗口显示的网址',403)
  check(!req.headers.origin||req.headers.origin==='http://'+host,'请从校园食采页面操作',403)
  check(!['cross-site','same-site'].includes(req.headers['sec-fetch-site'])||req.method==='GET'&&route==='/','请直接打开校园食采网址',403)
  if(route==='/api/local-info'){
    check(local&&req.method==='GET','仅限本机访问',403)
    json(res,200,{urls:access.urls})
    return false
  }
  return true
}
const instanceTag=randomBytes(8).toString('hex')
function sendState(req,res,state,user,driver,auth){
  const date=earliestDelivery(state,Date.now())
  const tag='"'+[instanceTag,state.rev,date,encodeURIComponent(user.username),encodeURIComponent(user.account)].join('.')+'"'
  res.setHeader('ETag',tag)
  const known=(req.headers['if-none-match']||'').split(',').map(v=>v.trim().replace(/^W\//,''))
  if(known.includes(tag)||known.includes('*')){
    res.writeHead(304,{'Cache-Control':'no-store'})
    return res.end()
  }
  return json(res,200,driver?driverView(state,driver):scopedView(state,user,date,auth))
}
function scopedView(s,user,date,auth){
  if(user.role==='school')return {...stateView(s,date),accounts:auth.list(s)}
  const merchant=user.role==='merchant'
  const own=s.orders.filter(o=>merchant?o.store===user.account:o.supplier===user.account)
  const view=stateView({...s,orders:own},date)
  if(merchant){
    view.stores=s.stores.filter(m=>m.name===user.account)
    view.quotes=[]
  }else{
    view.orders=view.orders.map(({token,additionalTokens,...o})=>o)
    view.stores=s.stores.filter(m=>own.some(o=>o.store===m.name))
    view.vendors=s.vendors.filter(v=>v.name===user.account)
    view.products=s.products.filter(p=>p.supplier===user.account)
    view.quotes=s.quotes.filter(q=>q.supplier===user.account)
  }
  return view
}
function authorize(s,user,a){
  const {role,account}=user
  const allowed={
    school:['setCutoff','vendor','store','reject','approve'],
    supplier:['acceptAll','accept','weigh','ship','setPrices','product'],
    merchant:['create','editGroup','reportGroup','signGroup','editOrder','report','sign','cancel']
  }
  const requireOwn=ok=>check(ok,'当前账号无权操作此记录',403)
  requireOwn(allowed[role]?.includes(a?.type))
  if(role==='school')return
  if(role==='merchant'){
    if(a.type==='create')return requireOwn(a.store===account)
    if(a.type.endsWith('Group')){
      const parts=s.orders.filter(o=>o.orderNo===a.orderNo)
      return requireOwn(parts.length&&parts.every(o=>o.store===account))
    }
    return requireOwn(s.orders.some(o=>o.id===a.id&&o.store===account))
  }
  if(a.type==='product')return requireOwn(s.products.some(p=>p.id===a.id&&p.supplier===account))
  if(['acceptAll','setPrices'].includes(a.type))return requireOwn(a.supplier===account)
  requireOwn(s.orders.some(o=>o.id===a.id&&o.supplier===account))
}
function makeAccess(){return {urls:[]}}
function showAddresses(port,access){
  console.log('校园食采 H5  统一登录  http://127.0.0.1:'+port+'/')
  for(const url of access.urls)console.log('同网手机浏览器  '+url)
  console.log('初始账号清单  '+path.join(path.dirname(dataFile),'登录账号.txt'))
  console.log('保持窗口开启，按 Ctrl+C 停止。')
}
function createServer(access=makeAccess()) {
  let state
  if (fs.existsSync(dataFile)) state = JSON.parse(fs.readFileSync(dataFile,'utf8'))
  else {state=seed();save(state)}
  restoreCampusAndWeight(state)
  state.cutoff ??= '20:00'
  state.quotes ??= []
  const pendingPrices = state.quotes.filter(q=>q.status==='待审核')
  if (pendingPrices.length) {
    for (const q of pendingPrices) q.status='未生效'
    state.rev++
    save(state)
  }
  const legacy=state.orders.filter(o=>!o.orderNo)
  restoreOrderNumbers(state.orders)
  if(legacy.length){
    const earliest=earliestDelivery(state,Date.now())
    const locked=new Set(state.orders.filter(o=>!editable(o,earliest)).map(o=>o.orderNo))
    const open=new Map()
    // 旧演示数据未设主单号。仅归并整单仍可编辑的同档口、收货点、配送日记录，保留内部单号和明细。
    for(const o of [...legacy].sort((a,b)=>a.createdAt-b.createdAt)){
      if(locked.has(o.orderNo))continue
      const key=JSON.stringify([o.store,o.address,o.date])
      if(!open.has(key))open.set(key,o.orderNo)
      o.orderNo=open.get(key)
    }
    save(state)
  }
  applyCategories(state.products)
  const drivers=defaultDrivers.slice()
  function profile(user){
    if(!user.stores)return user
    const stores=user.stores.map(v=>({...v,active:state.stores.some(m=>m.name===v.name&&m.campus===v.campus&&m.active)}))
    return {...user,stores}
  }
  function isActive(user){
    if(user.stores)return profile(user).stores.some(v=>v.active)
    if(user.role==='school')return true
    if(user.role==='merchant')return state.stores.some(m=>m.name===user.account&&m.active)
    const supplier=user.role==='delivery'?identity(user.driverId,drivers).supplier:user.account
    return state.vendors.some(v=>v.name===supplier&&v.active)
  }
  const auth=require('./auth')({state,drivers,dataFile,check,json,isActive,profile})
  const wx=require('./wechat')
  const settings=wx.config()
  const handleWechat=wx.createWechat({settings,auth,json,check,body,state:()=>state})
  return http.createServer(async (req,res) => {
    res.setHeader('X-Content-Type-Options','nosniff')
    try {
      const url = new URL(req.url, 'http://127.0.0.1')
      const route = url.pathname
      res.setHeader('X-Frame-Options','DENY')
      res.setHeader('Cross-Origin-Resource-Policy','same-origin')
      if(!await allowH5(req,res,route,access,settings))return
      if(route.startsWith('/wechat/')||route.startsWith('/api/wechat/'))return await handleWechat(req,res,url)
      if(req.method==='POST'&&route==='/api/login')return await auth.login(req,res,await body(req))
      if(req.method==='POST'&&route==='/api/logout')return auth.logout(req,res)
      const session=auth.current(req)
      let user=session
      if(route.startsWith('/api/')){
        check(user&&isActive(user),'请重新登录',401)
        check(!req.headers['x-harvest-user']||req.headers['x-harvest-user']===encodeURIComponent(user.username),'账号已变更，请刷新',401)
      }
      if(req.method==='GET'&&route==='/api/session')return json(res,200,{user:profile(user)})
      if(user?.stores&&route.startsWith('/api/')){
        const key=req.headers['x-harvest-store']
        const selected=profile(user).stores.find(v=>v.active&&encodeURIComponent(v.name)===key)
        check(selected,'请选择当前账号可用的档口',403)
        user={...user,account:selected.name,stores:undefined}
      }
      const driver=user?.role==='delivery'?identity(user.driverId,drivers):null
      if(route==='/api/accounts'){
        check(user.role==='school','仅学校管理员可管理账号',403)
        if(req.method==='GET')return json(res,200,{accounts:auth.list(state)})
        check(req.method==='POST','请求方法无效',405)
        const input=await body(req)
        check(auth.current(req)===session,'请重新登录',401)
        return json(res,200,auth.manage(input,state))
      }
      if(req.method==='GET'&&route==='/api/state'){
        check(!driver,'请使用配送任务页',403)
        return sendState(req,res,state,user,null,auth)
      }
      if(req.method==='GET'&&route==='/api/drivers'){
        check(driver||user.role==='school','无权查看司机',403)
        return json(res,200,{drivers:driver?[driver]:drivers})
      }
      if(req.method==='GET'&&route==='/api/driver/state'){
        const requested=url.searchParams.get('driverId')
        check(driver&&(!requested||requested===driver.id),'只能查看自己的任务',403)
        return sendState(req,res,state,user,driver)
      }
      if(req.method==='POST'&&(route==='/api/action'||route==='/api/driver/action')){
        const input=await body(req)
        check(auth.current(req)===session&&isActive(user),'请重新登录',401)
        check(!!driver===(route==='/api/driver/action'),'无权执行此操作',403)
        if(driver)check(input?.driverId===driver.id,'只能操作自己的任务',403)
        else authorize(state,user,input)
        // 读取完请求体后再创建快照。变更、写盘和切换快照同步完成，防止并发覆盖。
        const next = structuredClone(state)
        if (driver) driverMove(next,input,driver)
        const result = driver ? true : apply(next,input)
        if (result === true || result.changed) {
          next.rev++
          save(next)
          state = next
        }
        if (driver) return json(res,200,driverView(state,driver))
        const view = scopedView(state,user,undefined,auth)
        if (result.createdOrderNo) view.createdOrderNo = result.createdOrderNo
        return json(res,200,view)
      }
      check(!route.startsWith('/api/'), '接口不存在', 404)
      check(req.method === 'GET' || req.method === 'HEAD', '不支持此操作', 405)
      serve(res,route)
    } catch (error) {
      if (!error.status) console.error(error)
      json(res,error.status || 500,{error:error.status ? error.message : '本机读写失败，请检查磁盘空间和权限'})
    }
  })
}
if (require.main === module) {
  const port = Number(process.env.PORT || 17865)
  const access=makeAccess()
  const server=createServer(access)
  server.on('error',e=>{
    console.error(e.code==='EADDRINUSE'?'端口已被占用，请检查演示服务是否已启动。':e.message)
    process.exitCode=1
  })
  server.listen(port,'127.0.0.1',async()=>{
    const bound=server.address().port
    const ips=process.env.H5_LAN==='1'?localInterfaces():[]
    await Promise.all(ips.map(ip=>new Promise(resolve=>{
      const lan=http.createServer(server.listeners('request')[0])
      lan.on('error',err=>{console.warn(ip+' 无法监听：'+err.message);resolve()})
      lan.listen(bound,ip,()=>{
        access.urls.push('http://'+ip+(bound===80?'':':'+bound)+'/')
        resolve()
      })
    })))
    showAddresses(bound,access)
  })
}
module.exports={createServer,showAddresses}
