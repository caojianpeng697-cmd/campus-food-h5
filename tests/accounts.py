"""测试学校账号管理。仅启动临时本机服务，不连接正在使用的数据库。"""
from contextlib import contextmanager
from http.cookiejar import CookieJar
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, build_opener, HTTPCookieProcessor, ProxyHandler
import json
import os
import socket
import subprocess
import tempfile
import time


@contextmanager
def service(directory):
    root = Path(__file__).resolve().parents[1]
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    env = dict(os.environ, DATA_FILE=str(directory / "state.json"), H5_LAN="0", PORT=str(port))
    server = subprocess.Popen(["node", "server.js"], cwd=root, env=env)
    try:
        for _ in range(300):
            if server.poll() is not None:
                raise RuntimeError("临时服务意外退出")
            try:
                with socket.create_connection(("127.0.0.1", port), timeout=.2):
                    break
            except OSError:
                time.sleep(.05)
        else:
            raise RuntimeError("临时服务未就绪")
        yield f"http://127.0.0.1:{port}"
    finally:
        if server.poll() is None:
            server.terminate()
        server.wait(timeout=8)


class Client:
    def __init__(self, base):
        self.base = base
        self.http = build_opener(ProxyHandler({}), HTTPCookieProcessor(CookieJar()))

    def call(self, path, data=None, expected=(200, 201)):
        body = json.dumps(data).encode() if data is not None else None
        req = Request(self.base + "/api/" + path, data=body,
                      headers={"Origin": self.base, "Content-Type": "application/json"})
        try:
            response = self.http.open(req, timeout=10)
        except HTTPError as exc:
            response = exc
        with response:
            result = json.load(response)
            assert response.status in expected, (path, response.status, result.get("error"))
            return result

    def login(self, username, password, expected=(200,)):
        return self.call("login", dict(username=username, password=password), expected)


def run(directory):
    with service(directory) as base:
        rows = (directory / "登录账号.txt").read_text("utf-8-sig").splitlines()[1:]
        school = next(line.split("\t")[:2] for line in rows if line.split("\t")[2] == "school")
        admin = Client(base)
        admin.login(*school)
        initial = admin.call("state")
        vendor, store = initial["vendors"][0], initial["stores"][0]
        specs = [
            dict(role="supplier", account="测试菜场", newEntity=True),
            dict(role="merchant", account="测试档口", campus="西校区", newEntity=True),
            dict(role="delivery", account="测试司机", supplier="测试菜场", campus="西校区"),
            dict(role="supplier", account=vendor["name"], newEntity=False),
            dict(role="merchant", account=store["name"], campus=store["campus"], newEntity=False),
            dict(role="delivery", account="备用司机", supplier=vendor["name"], campus="东校区"),
        ]
        credentials = {}
        clients = []
        for i, spec in enumerate(specs):
            name = f"test_{i}"
            create = dict(type="create", username=name, **spec)
            if i == 0:
                create["password"] = "TestVendor!2026"
                Client(base).call("accounts", create, (401,))
            result = admin.call("accounts", create)
            credentials[name] = create.get("password") or result["password"]
            assert any(a["username"] == name for a in result["accounts"])
            client = Client(base)
            clients.append(client)
            user = client.login(name, credentials[name])["user"]
            assert user["role"] == spec["role"] and user["account"] == spec["account"]
            client.call("accounts", dict(type="reset", username=name), (403,))
            if spec["role"] == "delivery":
                driver = client.call("driver/state")["driver"]
                for field in ("campus", "supplier"):
                    assert driver[field] == spec[field]
                assert driver["name"] == spec["account"]
            else:
                view = client.call("state")
                assert "accounts" not in view
                key = "vendors" if spec["role"] == "supplier" else "stores"
                assert [r["name"] for r in view[key]] == [spec["account"]]
        admin.call("accounts", create, (400, 409))
        admin.call("accounts", dict(type="create", username="trap", role="school",
                                    account="测试"), (400, 403, 409))
        view = admin.call("state")
        assert len(view["accounts"]) == len(initial["accounts"]) + len(specs)
        assert all(not {"password", "hash", "salt"}.intersection(a) for a in view["accounts"])
        assert len(view["vendors"]) == len(initial["vendors"]) + 1
        assert len(view["stores"]) == len(initial["stores"]) + 1

        second = Client(base)
        second.login("test_1", credentials["test_1"])
        reset = admin.call("accounts", dict(type="reset", username="test_1"))
        for c in (clients[1], second):
            c.call("session", expected=(401,))
        Client(base).login("test_1", credentials["test_1"], (401,))
        credentials["test_1"] = reset["password"]
        second.login("test_1", credentials["test_1"])
        toggle = dict(type="toggle", username="test_2", active=False)
        admin.call("accounts", toggle)
        clients[2].call("driver/state", expected=(401,))
        Client(base).login("test_2", credentials["test_2"], (401, 403))
        assert clients[0].call("session")["user"]["username"] == "test_0"

    with service(directory) as base:
        admin = Client(base)
        admin.login(*school)
        assert len(admin.call("state")["accounts"]) == len(view["accounts"])
        Client(base).login("test_2", credentials["test_2"], (401, 403))
        admin.call("accounts", dict(toggle, active=True))
        for name, password in credentials.items():
            client = Client(base)
            client.login(name, password)
            if name == "test_2":
                assert client.call("driver/state")["driver"]["supplier"] == "测试菜场"
        print("PASS 账号新建、绑定、权限、重置、停用、重新启用及重启持久化")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as directory:
        run(Path(directory))
