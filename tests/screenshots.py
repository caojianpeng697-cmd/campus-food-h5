"""在临时服务中生成虚拟采购订单并截取四端界面。"""
import os
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
from accounts import service, Client

OUT = Path(__file__).resolve().parents[1] / 'docs' / 'screenshots'

def capture(url, rows, browser):
    def client(name):
        c = Client(url)
        c.login(name, rows[name][1])
        return c

    school = client('school')
    date = school.call('state')['earliestDate']
    supplier = client('supplier01')
    for i in range(1, 7):
        name = f'merchant{i:02}'
        store = rows[name][3]
        items = [{'id': f'DEMO{j:03}', 'qty': (i*7 + j*3)%24 + 8}
                 for j in (1, 2, 4, 7, 12)]
        client(name).call('action', dict(type='create', token=f'example-{i}',
            store=store, date=date, items=items))

    def shot(name, route, filename, desktop=False):
        w, h = (1440, 930) if desktop else (390, 844)
        p = browser.new_page(viewport=dict(width=w, height=h),
                             device_scale_factor=1 if desktop else 2,
                             is_mobile=not desktop, has_touch=not desktop)
        r = p.request.post(url+'/api/login', headers={'Origin':url},
                           data=dict(username=name,password=rows[name][1]))
        assert r.ok
        p.goto(url+'/#'+route)
        p.wait_for_timeout(1000)
        assert p.url.endswith(route), p.url
        p.screenshot(path=OUT/(filename+'.png'),animations='disabled')
        p.close()

    shot('merchant01', 'merchant/buy', 'merchant')
    shot('supplier01', 'supplier/tasks', 'supplier')
    for o in supplier.call('state')['orders']:
        if o['campus']!='东校区':
            continue
        supplier.call('action',dict(type='accept',id=o['id']))
        supplier.call('action',dict(type='weigh',id=o['id'],supplier=o['supplier'],
            items=[dict(id=x['id'],weight=x['qty']+0.25) for x in o['lines']]))
        supplier.call('action',dict(type='ship',id=o['id']))
    shot('driver01', 'delivery/delivery', 'delivery')
    shot('school', 'school/home', 'school')
    shot('school', 'school/home', 'overview', True)

if __name__ == '__main__':
    OUT.mkdir(exist_ok=True,parents=True)
    with tempfile.TemporaryDirectory() as tmp, service(Path(tmp)) as url, sync_playwright() as pw:
        rows = [s.split('\t') for s in Path(tmp,'登录账号.txt').read_text('utf-8-sig').splitlines()[1:]]
        browser = pw.chromium.launch(channel=os.getenv("PW_BROWSER_CHANNEL", "msedge"))
        try:
            capture(url, {r[0]:r for r in rows}, browser)
        finally:
            browser.close()
