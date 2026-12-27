const fs = require('node:fs')
const path = require('node:path')
const base = path.resolve(__dirname, '..')
const out = path.join(base, '_site')
const read = name => fs.readFileSync(path.join(base, name), 'utf8')
const write = (name, data) => fs.writeFileSync(path.join(out, name), data)
fs.mkdirSync(out, {recursive:true})
if (fs.readdirSync(out).length) throw Error('Build in a clean workspace with an empty _site directory.')

// Bundle only the data-independent business rules. Fail if a boundary moves.
const server = read('server.js')
function section(start, end) {
  const a = server.indexOf(start), b = server.indexOf(end, a)
  if (a < 0 || b <= a) throw Error('Check demo source boundary: ' + start)
  return server.slice(a, b)
}
const rules = [
  section('const campuses =', 'const root ='),
  section('const MB =', 'function photo('),
  section('function issueDetails(', 'function save('),
  section('const categoryGroups=', 'const {networkInterfaces}'),
  section('function scopedView(', 'function makeAccess(')
].join('\n')
if (/require\(|process\.|fs\.|__dirname|Buffer\./.test(rules)) throw Error('Node dependency in demo')
const seedData = 'const catalog=' + JSON.stringify(require('../catalog')) +
  ';const weighable=new Set(' + JSON.stringify(require('../weighable.json')) + ');'
write('sandbox.js', "(()=>{'use strict';\n"+seedData+'\n'+rules+'\n'+read('demo/runtime.js')+'\n})()')
write('index.html', read('demo/index.html'))
write('demo.css', read('demo/demo.css'))
write('LICENSE.txt', read('LICENSE'))
const html = read('public/index.html')
const relative = s => s.replace(/\/(images|driver-icons|icons)\//g,'./$1/')
for (const [,name] of html.matchAll(/(?:src|href)="\/([\w.-]+\.(?:js|css))"/g)) {
  let text = relative(read('public/'+name))
  if (name.endsWith('.js')) text = text.replace(/\b(?:localStorage|sessionStorage)\b/g, 'parent.demoStorage')
  if (name==='h5.js') text = text.replace(/\bfetch\(/g, 'parent.demoFetch(')
  write(name,text)
}
write('app.html',html.replaceAll('="/','="./').replace('<head>', '<head><meta http-equiv="Content-Security-Policy" content="default-src \'self\'; connect-src \'none\'; img-src \'self\' data: blob:; style-src \'self\' \'unsafe-inline\'; form-action \'none\'; object-src \'none\'">').replace('</body>', '<script src="guard.js"></script></body>'))
write('guard.js',read('demo/guard.js'))
for (const dir of ['images','icons','driver-icons']) {
  fs.mkdirSync(path.join(out,dir))
  for(const name of fs.readdirSync(path.join(base,'public',dir))) {
    if(/\.(jpg|png)$|^LICENSE\.txt$/.test(name)) fs.copyFileSync(path.join(base,'public',dir,name),path.join(out,dir,name))
  }
}
for(const name of ['SOURCES.md','lucide-license.txt','qrcode-license.txt']) write(name,read('public/'+name))
