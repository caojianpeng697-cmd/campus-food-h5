import os
import sys,tempfile
sys.path.insert(0,'tests')
from accounts import service,Client
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from urllib.parse import quote
with tempfile.TemporaryDirectory() as tmp, service(Path(tmp)) as base, sync_playwright() as w:
 admin=Client(base)
 admin.login(*Path(tmp,'登录账号.txt').read_text('utf8').splitlines()[1].split('\t')[:2])
 for u in ['merchantshared','演示店（甲）']:
  data=dict(type='create',role='merchant',account=u,campus='西校区',username=u,newEntity=True,password='testDemo456')
  if u=='merchantshared':data['additionalStores']=[dict(name='示例档口乙',campus='东校区')]
  admin.call('accounts',data)
 b=w.chromium.launch(channel=os.getenv("PW_BROWSER_CHANNEL", "msedge"))
 p=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
 p.set_default_timeout(4500)
 p.on('pageerror',lambda e:print(e))
 p.on("dialog",lambda d:d.accept())
 def login(u):
  p.goto(base)
  p.fill('[name=username]',u)
  p.fill('[name=password]','testDemo456')
  p.click('#signIn button')
 login('演示店(甲)')
 p.wait_for_selector('.mpCard')
 p.click('[data-act=logout]')
 p.wait_for_selector('#signIn')
 login('merchantshared')
 p.click('[data-store="0"]')
 p.wait_for_selector('.mpCard')
 print(p.locator('.mpLocation').inner_text())
 p.locator('[data-act=choose]').first.click()
 p.locator('[data-act=more]').first.click()
 p.click('.dialogfoot button')
 expect(p.locator('#cartBadge')).to_have_text('1')
 p.click('.storeSwitch')
 p.click('[data-store="1"]')
 expect(p.locator('.mpLocation')).to_contain_text('示例档口乙')
 expect(p.locator('#cartBadge')).to_have_text('')
 h={'X-Harvest-Store':quote('示例档口乙',safe='')}
 assert p.request.post(base+'/api/action',headers=h,data={'type':'create','store':'merchantshared'}).status==403
 assert p.request.get(base+'/api/state',headers={'X-Harvest-Store':quote('演示店（甲）')}).status==403
 p.set_viewport_size({'width':1280,'height':800})
 p.click('.storeSwitch')
 p.click('[data-store="0"]')
 p.wait_for_selector('main')
 p.set_viewport_size({'width':390,'height':844})
 expect(p.locator('#cartBadge')).to_have_text('1')
 print('PASS')
 b.close()