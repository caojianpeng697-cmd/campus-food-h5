"""Exercise the Pages build locally. Run node demo/build.cjs first."""
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright, expect

site = Path(__file__).resolve().parents[1] / '_site'
assert (site / 'sandbox.js').is_file(), 'Run node demo/build.cjs first'
handler = partial(SimpleHTTPRequestHandler, directory=str(site))

with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, sync_playwright() as w:
    Thread(target=server.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{server.server_port}/'
    b=w.chromium.launch(channel=os.getenv('PW_BROWSER_CHANNEL','msedge'))
    p=b.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True)
    p.set_default_timeout(16000)
    errors = []
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('dialog',lambda d:d.accept())
    p.goto(url,timeout=45000)
    f=p.frame_locator('#app')
    def click(s):f.locator(s).first.click()
    def role(s):p.locator('[data-role='+s+']').click()
    def action(s):click('[data-act="'+s+'"]:visible')
    action('choose');action('more');click('.dialogfoot button')
    click('.mpDock a[href="#merchant/cart"]')
    action('checkout');action('create')
    expect(f.locator('.orderLink').first).to_contain_text('待接单')
    print('created')
    role('delivery')
    for a in ['pickupAll','deliverAll']:
        click('[data-act=batch][data-id="'+a+'"]')
        action(a)
        expect(f.locator('dialog')).not_to_be_visible()
    print('delivered')
    role('merchant')
    p.select_option('#person','demo2')
    expect(f.locator('.mpLocation')).to_contain_text('5 号')
    click('.mpDock a[href="#merchant/orders"]')
    expect(f.locator('.orderLink')).to_contain_text('待签收')
    click('.orderLink');action('signGroup')
    expect(f.locator('.orderLink')).to_contain_text('已签收')
    print('signed')
    with p.expect_navigation():
        p.click('#reset')
    role('delivery')
    expect(f.locator('.task')).to_have_count(1)
    print('reset')
    assert not errors, errors
    b.close()
    server.shutdown()
