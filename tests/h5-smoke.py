"""四端 H5 联动回归。需 Node.js、Python Playwright 及 Microsoft Edge（可设 PW_BROWSER_CHANNEL=chromium）。
运行 python tests/h5-smoke.py。使用临时库，禁用局域网监听，不操作真实订单。
"""
import os
import socket
import subprocess
import tempfile
import time
from contextlib import contextmanager
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]


@contextmanager
def isolated_service():
    with tempfile.TemporaryDirectory() as d, socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
        sock.close()
        data = Path(d) / "smoke.json"
        env = dict(os.environ, PORT=str(port), DATA_FILE=str(data), H5_LAN="0")
        server = subprocess.Popen(["node", "server.js"], cwd=ROOT, env=env)
        try:
            accounts = data.with_name("登录账号.txt")
            for _ in range(300):
                if server.poll() is not None:
                    raise RuntimeError("测试服务退出")
                if data.exists() and accounts.exists():
                    try:
                        with socket.create_connection(("127.0.0.1", port), timeout=.2):
                            break
                    except OSError:
                        pass
                time.sleep(.05)
            else:
                raise RuntimeError("临时库未就绪，终止测试")
            rows = accounts.read_text("utf-8-sig").splitlines()[1:]
            yield f"http://127.0.0.1:{port}/", [row.split("\t") for row in rows if row]
        finally:
            server.terminate()
            server.wait(timeout=8)


def run(base, credentials, browser):
    errors = []
    page = browser.new_page(viewport={"width": 390, "height": 844}, has_touch=True)
    page.set_default_timeout(6000)
    page.on("pageerror", lambda exc: (errors.append(str(exc)),print(str(exc))))

    def post(endpoint, data):
        return page.request.post(base + "api/" + endpoint, data=data,
                                 headers={"Origin": base.rstrip("/")})

    def login(role, account=None, driver_id=None):
        # 停止旧页面的自动同步，避免与注销请求并发。
        page.goto("about:blank")
        if page.context.cookies(base):
            assert post("logout", {}).ok
            assert page.request.get(base + "api/state").status == 401
        row = next(r for r in credentials if r[2] == role and
                   (account is None or r[3] == account) and
                   (driver_id is None or r[4] == driver_id))
        res = post("login", {"username": row[0], "password": row[1]})
        assert res.ok, (role, res.status)
        user = res.json()["user"]
        assert user["role"] == role and user["username"] == row[0]

    def go(route, selector):
        page.goto(base + "#" + route)
        page.reload()
        page.wait_for_selector(selector)
        expect(page.locator("#account:visible,#driver:visible,[data-act=roles]:visible")).to_have_count(0)
        assert not errors, errors
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1"), route

    def click(action):
        page.locator(f'[data-act="{action}"]:visible').first.click()

    def save(action, driver=False):
        path = "driver/action" if driver else "action"
        with page.expect_response(base + "api/" + path) as pending:
            click(action)
        res = pending.value
        assert res.ok, (action, res.text()[:120])
        return res.json()

    def state():
        return page.request.get(base + "api/state").json()

    assert page.request.get(base + "api/state").status == 401
    assert post("action", {"type": "setCutoff", "cutoff": "20:05"}).status == 401
    assert post("login", {"username": credentials[0][0], "password": "wrong-password"}).status == 401
    login("school")
    initial = state()
    drivers = page.request.get(base + "api/drivers").json()["drivers"]
    assert not initial["orders"], "测试必须使用独立空库"
    vendor = initial["vendors"][0]["name"]
    product = next(x for x in initial["products"] if x["supplier"] == vendor and
                   x["name"] == "菠菜" and x["weighable"])
    rate = 3.15 if product["price"] != 3.15 else 3.20
    login("supplier", vendor)
    go("supplier/tasks", ".prepBar")
    go("supplier/goods", "#search")
    page.fill("#search", product["name"])
    page.locator(f'[data-price-id="{product["id"]}"]').fill(str(rate))
    assert save("setPrices")["quotes"][0]["price"] == rate
    login("school")
    go("school/home", ".phoneSchool")
    go("school/quotes", "school-price-history")
    expect(page.locator("school-price-history")).to_contain_text(f"{rate:.2f}")

    stores = [next(x for x in initial["stores"] if x["campus"] == campus)
              for campus in ["东校区", "西校区"]]
    single = next(x for x in initial["products"] if x["supplier"] != vendor and
                  sum(y["name"] == x["name"] for y in initial["products"]) == 1)
    offers = [x for x in initial["products"] if x["name"] == product["name"]]
    assert len({x["supplier"] for x in offers}) > 1

    def choose(item):
        page.fill("#search", item["name"])
        card = page.locator(".mpCard").filter(has=page.get_by_text(item["name"], exact=True))
        expect(card).to_have_count(1)
        card.locator('[data-act="choose"]').click()

    cart_link = page.locator('.mpDock a[href="#merchant/cart"]')
    qty = page.locator(f'[data-qty="{product["id"]}"]')
    extra = page.locator(f'[data-qty="{single["id"]}"]')
    created = {}
    for store in stores:
        login("merchant", store["name"])
        assert not state()["orders"]
        assert post("action", {"type": "setCutoff", "cutoff": "20:05"}).status == 403
        go("merchant/buy", ".mpCard")
        if store == stores[0]:
            expect(page.locator(".mpDock a")).to_have_count(5)
            expect(page.locator(".mpTime")).to_contain_text(initial["cutoff"])
            page.locator('.mpDock a[href="#merchant/category"]').click()
            page.locator(f'.mpRail [data-id="{product["category"]}"]').click()
            page.fill("#search", product["name"])
            page.get_by_text(product["name"], exact=True).click()
            expect(page.locator(".mpDetail h2")).to_have_text(product["name"])
            page.locator(".favToggle").click()
            page.locator('.mpDock a[href="#merchant/mine"]').click()
            expect(page.locator(".mpMine")).to_contain_text(store["name"])
            page.locator('.mmMenu a[href="#merchant/saved"]').click()
            expect(page.locator(".mpName")).to_have_text(product["name"])
            page.locator('.mpDock a[href="#merchant/buy"]').click()
            expect(page.locator(".mpTime")).to_be_visible()
            choose(single)
            expect(page.locator("dialog")).not_to_be_visible()
            expect(page.locator("#cartBadge")).to_have_text("1")
        choose(product)
        expect(page.locator("dialog .vendorLine")).to_have_count(len(offers))
        for offer in offers:
            row = page.locator("dialog .vendorLine").filter(has_text=offer["supplier"])
            price = rate if offer["id"] == product["id"] else offer["price"]
            expect(row).to_contain_text(f"{price:.2f}")
        page.locator(f'[data-act="more"][data-id="{product["id"]}"]').click()
        page.locator(".dialogfoot button").click()
        cart_link.click()
        expect(qty).to_have_value("1")
        if store == stores[0]:
            expect(extra).to_have_value("1")
            page.locator('[data-mc="all"]').click()
            expect(page.locator('[data-act="checkout"]')).to_be_disabled()
            page.locator(f'[data-mc="vendor"][data-key="{vendor}"]').click()
        else:
            expect(extra).to_have_count(0)
        qty.fill("50")
        qty.press("Tab")
        click("checkout")
        expect(page.locator("#arrival")).to_be_visible()
        res = save("create")
        o = next(x for x in res["orders"] if x["orderNo"] == res["createdOrderNo"])
        assert o["campus"] == store["campus"]
        assert len(res["orders"]) == 1 and len(o["lines"]) == 1
        assert o["lines"][0]["qty"] == 50 and o["lines"][0]["price"] == rate
        created[o["campus"]] = o
        expect(page.locator(".orderLink")).to_contain_text(o["orderNo"])
        expect(page.locator(".orderLink")).to_contain_text("待接单")
        if store == stores[0]:
            cart_link.click()
            expect(extra).to_have_value("1")
            expect(qty).to_have_count(0)
            page.once("dialog", lambda d: d.dismiss())
            click("emptyCart")
            expect(extra).to_have_value("1")
            page.once("dialog", lambda d: d.accept())
            click("emptyCart")
            expect(page.locator(".mc-empty")).to_be_visible()

    login("supplier", single["supplier"])
    assert not state()["orders"], "供货商不能查看别家的订单"
    login("supplier", vendor)
    go("supplier/tasks", ".prepBar")
    expect(page.locator(".phoneSupplier .mpDock a")).to_have_count(5)
    page.select_option("#campusFilter","西校区")
    expect(page.locator(".opsTodo")).to_have_count(1)
    page.locator('[data-stage="待接单"]').click()
    expect(page.locator(".psCard")).to_have_count(1)
    expect(page.locator(".psCard")).to_contain_text("西校区")
    page.locator('.mpDock a[href="#supplier/tasks"]').click()
    expect(page.locator(".opsTodo")).to_have_count(2)
    click("askAcceptAll")
    res = save("acceptAll")
    assert len(res["orders"]) == 2 and all(o["status"] == "分拣中" for o in res["orders"])
    go("supplier/pick", ".prepBlock")

    def print_test(action):
        with page.expect_popup() as popup:
            click(action)
        tab = popup.value
        expect(tab.locator("article")).to_have_count(2)
        for campus in created:
            expect(tab.locator("main")).to_contain_text(campus)
        assert tab.pdf(prefer_css_page_size=True).startswith(b"%PDF")
        tab.close()

    print_test("prepPrint")
    for order in created.values():
        page.locator(f'.prepOrder [data-act="detail"][data-id="{order["id"]}"]').click()
        expect(page.locator('[data-act="ship"]')).to_be_disabled()
        page.locator("[data-weight]").fill("49.55")
        save("weigh")
        expect(page.locator('[data-act="ship"]')).to_be_enabled()
        save("ship")
        expect(page.locator("dialog")).not_to_be_visible()
    print_test("slips")

    for campus, order in created.items():
        driver = next(d for d in drivers if d["supplier"] == vendor and d["campus"] == campus)
        login("delivery", driver_id=driver["id"])
        own = page.request.get(base + "api/drivers").json()["drivers"]
        assert [d["id"] for d in own] == [driver["id"]]
        go("delivery/delivery", ".phoneDelivery")
        expect(page.locator(".task")).to_have_count(1)
        expect(page.locator(".task")).to_contain_text(order["id"])
        expect(page.locator(".phoneDelivery .mpDock a")).to_have_count(3)
        page.locator(".task").click()
        expect(page.locator(".pdDetail")).to_contain_text("49.55")
        page.locator("dialog [data-pd-route]").click()
        expect(page.locator("#content")).to_contain_text(order["id"])
        expect(page.locator(".pdHeading.pdGreen")).to_contain_text(campus)
        page.locator('.mpDock a[href="#delivery/delivery"]').click()
        expect(page.locator(".task")).to_have_count(1)
        wrong = next(x for c, x in created.items() if c != campus)
        denied = post("driver/action", {
            "type": "pickupAll", "driverId": driver["id"], "ids": [wrong["id"]]})
        assert denied.status == 403
        for action in ["pickupAll", "deliverAll"]:
            page.locator(f'[data-act="batch"][data-id="{action}"]').click()
            res = save(action, driver=True)
            assert all(x["campus"] == campus for x in res["orders"])
            expect(page.locator("dialog")).not_to_be_visible()

        page.locator('.mpDock a[href="#delivery/history"]').click()
        expect(page.locator("#content")).to_contain_text(order["id"])
    total = (Decimal(str(rate))*Decimal("49.55")).quantize(Decimal(".01"), rounding=ROUND_HALF_UP)
    page.on("dialog", lambda d: d.accept())
    for store in stores:
        login("merchant", store["name"])
        go("merchant/orders", ".mpDock")
        expect(page.locator("dialog")).not_to_be_visible()
        expect(page.locator(".merchantTabs button")).to_have_text(
            ["全部", "待接单", "待配送", "待签收", "已签收", "已取消"])
        page.locator('.merchantTabs [data-id="待接单"]').click()
        expect(page.locator(".mpEmpty")).to_be_visible()
        click("clear")
        expect(page.locator(".orderLink")).to_contain_text(created[store["campus"]]["orderNo"])
        expect(page.locator(".orderLink")).to_contain_text("待签收")
        page.locator(".orderLink").click()
        expect(page.locator("dialog")).to_contain_text("49.55")
        save("signGroup")
        expect(page.locator(".orderLink")).to_contain_text("已签收")
        page.locator('.mpHead a[href="#merchant/bills"]').click()
        expect(page.locator(".mmReceipt")).to_contain_text(str(total))
        expect(page.locator(".mmBill")).to_contain_text(str(total))

    # 历史订单保留原结算价，再来一单使用最新报价和原采购数量。
    login("supplier", vendor)
    go("supplier/goods", "#search")
    page.fill("#search", product["name"])
    page.locator(f'[data-price-id="{product["id"]}"]').fill("3.88")
    save("setPrices")
    login("merchant", stores[-1]["name"])
    go("merchant/orders", ".mpDock")
    page.locator(".repeatOrder").click()
    expect(qty).to_have_value("50")
    expect(page.locator(".mc-line")).to_contain_text("3.88")
    login("school")
    go("school/bills", ".scSummary")
    expect(page.locator(".scSummary")).to_contain_text(str(total*2))
    assert all(o["receivedTotal"] == float(total) for o in state()["orders"])
    assert not errors, errors
    print("PASS 四端 H5 登录、权限隔离、调价、单家加购、多家选价、部分结算、清空购物车、备货、称重、二分页打印、校区隔离、配送、签收、最新价复购和月结", total*2)


if __name__ == "__main__":
    with isolated_service() as (url, credentials), sync_playwright() as pw:
        browser = pw.chromium.launch(channel=os.getenv("PW_BROWSER_CHANNEL", "msedge"))
        try:
            run(url, credentials, browser)
        finally:
            browser.close()
