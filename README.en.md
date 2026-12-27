# Campus Food H5 · 校园食采

[![CI](https://github.com/caojianpeng697-cmd/campus-food-h5/actions/workflows/ci.yml/badge.svg)](https://github.com/caojianpeng697-cmd/campus-food-h5/actions/workflows/ci.yml) · [Try the demo](https://caojianpeng697-cmd.github.io/campus-food-h5/) · [Releases](https://github.com/caojianpeng697-cmd/campus-food-h5/releases)

[简体中文](README.md) · **English** · [Architecture](docs/architecture.md) · [Roadmap](ROADMAP.md) · [Contributing](CONTRIBUTING.md)

Campus Food H5 is a browser-based procurement demo for school cafeterias. A food stall orders ingredients, a supplier weighs and packs them, a driver delivers them, and the school reconciles the bill. Everyone signs in at the same URL and sees the workspace for their role.

![School dashboard showing projected spending, order status, purchasing trends, and recent orders](docs/screenshots/overview.png)

The [interactive demo](https://caojianpeng697-cmd.github.io/campus-food-h5/) uses fictional orders and a Chinese interface. Switch roles in the toolbar. Refresh to reset. Account management, uploads and WeChat sign-in require the local version.

## Why track three quantities?

A stall orders 20 jin of spinach. The supplier packs 19.8 jin. If the stall receives less than that, it can record the discrepancy for the school to review. The order keeps the original unit price even if the supplier changes tomorrow’s quote. This lets the school trace a monthly statement back to the order and the quantity accepted.

| Stall | Supplier | Driver | School |
| :---: | :---: | :---: | :---: |
| ![Browse produce and compare quotes](docs/screenshots/merchant.png) | ![Accept orders by date and campus](docs/screenshots/supplier.png) | ![Check pickup tasks and packed weights](docs/screenshots/delivery.png) | ![Review spending and delivery exceptions](docs/screenshots/school.png) |

These screenshots use temporary sample orders. A fresh installation starts with an empty order list, two campuses, six stalls, three suppliers, six drivers, and twelve sample quotes. The interface is in Simplified Chinese.

## Run locally

Install [Node.js 24](https://nodejs.org/) and open a terminal. The server uses built-in Node.js modules. You can run it without installing npm packages or a separate database.

```bash
git clone https://github.com/caojianpeng697-cmd/campus-food-h5.git
cd campus-food-h5
node server.js
```

On Windows, you can also [download the source ZIP](https://github.com/caojianpeng697-cmd/campus-food-h5/archive/refs/heads/main.zip), extract it, and double-click `启动H5.cmd`.

1. Open [the local sign-in page](http://127.0.0.1:17865/).
2. Find `data/登录账号.txt` in the project directory. The server generates this file on first launch. The first two columns contain the username and a randomly generated password.
3. Sign in as `merchant01` to start the walkthrough. Keep the terminal open while using the app. Press Ctrl+C to stop the server.

> Use fictional data. Keep the initial password list private and out of Git. The demo listens on localhost by default and uses plain HTTP. Do not expose the port to the public internet.

## Follow one order

Sign out between steps or use separate browser profiles. Tabs in the same profile normally share a session. One **jin** (斤) equals 500 grams.

| Step | Account | What to do |
| --- | --- | --- |
| 1. Order | `merchant01` | Search for 菠菜 (spinach). Choose 鲜蔬示例, enter 20 in the cart, and submit with the default delivery date. Note the order number and date. |
| 2. Pack | `supplier01` | Select that date, accept the order, enter 19.8 as the packed weight in 备货, and mark it ready for pickup. |
| 3. Deliver | `driver01` | Find the order under 东校区 (East Campus). Confirm pickup, then confirm delivery. |
| 4. Receive | `merchant01` | Open the order and accept the packed quantity. To try the exception workflow instead, report a quantity mismatch for school review. |
| 5. Reconcile | `school` | Review the order and any exceptions. Find the accepted line item in 月结对账 (monthly reconciliation). |

At the sample price of ¥2.11 per jin, accepting 19.8 jin gives a line total of **¥41.78**, rounded to the nearest cent. If the driver sees no tasks, check the supplier, campus, delivery date, and pickup status. The default cutoff is 20:00 Beijing time. Orders placed after cutoff have a later earliest delivery date.

## How it works

- **Client** — HTML, CSS, and JavaScript provide mobile workflows for ordering and delivery, plus desktop views for reconciliation and printing.
- **Server** — `server.js` handles order transitions and enforces role and campus permissions. `auth.js` manages accounts and sessions. Optional WeChat sign-in in `wechat.js` is disabled by default.
- **Storage** — One Node.js process writes local JSON files. Carts and favorites stay in the browser. Restarting the server ends active sessions but preserves accounts and orders.
- **Scope** — This repository supports local development and demonstrations. The WeChat tests simulate authorization callbacks. A live integration requires separate credentials, configuration, and verification.

For phone access on a trusted LAN, see the [installation guide](docs/installation.md). The [user guide](docs/usage.md) covers accounts, multi-stall access, printing, and WeChat configuration. Both guides are in Chinese.

## Test and contribute

From the repository root, run the simulated WeChat sign-in test with Node.js and the account management test with Python 3.10 or later.

```bash
node tests/wechat.js
python tests/accounts.py
```

For the browser tests, install Microsoft Edge and use a Python virtual environment. These tests start temporary local services with isolated data.

```bash
python -m pip install playwright
python tests/h5-smoke.py
python tests/multi-store.py
```

The browser suite exercises quote changes, ordering, weighing, printing, campus permissions, delivery, receipt, repeat orders, monthly reconciliation, and cart isolation across stalls.

See the [roadmap](ROADMAP.md) and [contribution guide](CONTRIBUTING.md). When reporting a bug, include the role, Node.js version, steps to reproduce, and expected and actual behavior. Use fictional orders and remove credentials, QR codes, and network addresses from screenshots.

## License and credits

Original code is available under the [MIT License](LICENSE). Food photography, Lucide icons, and the QR code library retain their respective terms. See [asset sources](public/SOURCES.md), the [icon license](public/lucide-license.txt), and the [QR code license](public/qrcode-license.txt).
