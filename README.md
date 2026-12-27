# 校园食采 · Campus Food H5

[![CI](https://github.com/caojianpeng697-cmd/campus-food-h5/actions/workflows/ci.yml/badge.svg)](https://github.com/caojianpeng697-cmd/campus-food-h5/actions/workflows/ci.yml) · [English](README.en.md) · [在线体验](https://caojianpeng697-cmd.github.io/campus-food-h5/) · [架构与流程图](docs/architecture.md) · [路线图](ROADMAP.md) · [版本记录](CHANGELOG.md)

**一笔食堂采购单，从档口下单到学校对账。** 学校、商户、供货商和配送员共用一个 H5 入口，登录后按账号进入各自的工作台。

[快速安装](docs/installation.md) · [操作手册](docs/usage.md) · [运行测试](CONTRIBUTING.md) · [MIT 许可](LICENSE)

![学校端采购总览，展示采购金额、订单状态、趋势和最近订单](docs/screenshots/overview.png)

## 你可以试什么

档口订了 20 斤菠菜，供货商实际称出 19.8 斤。采购单需要保留下单时的报价，配送员要知道送到哪个校区，签收时还要能记录少收的数量。校园食采用一张订单串起这些操作，学校可以追溯每笔订单的状态和价格变化。

| 商户选购 | 供货商接单 | 配送员取货 | 学校看板 |
| :---: | :---: | :---: | :---: |
| ![商户选购与多家报价](docs/screenshots/merchant.png) | ![供货商按校区接单和备货](docs/screenshots/supplier.png) | ![配送员核对待取货的订单和实配量](docs/screenshots/delivery.png) | ![学校手机端采购概览](docs/screenshots/school.png) |

截图来自本地临时库。演示目录含两个校区、六个档口、三家供货商、六名配送员和十二条虚拟报价。新安装的订单列表为空。

**免登录体验**　用顶部工具栏切换角色。试试选择「配送员」领取东校区的示例订单，送达后切换到「商户」的一餐厅 5 号档口确认签收。在线版使用浏览器内存，刷新即重置。账号管理、图片上传和微信登录仅在本机版提供。

## 快速启动

准备 [Node.js 24](https://nodejs.org/) 和浏览器。运行只用 Node.js 内置模块，无需安装 npm 依赖或单独配置数据库。

```bash
git clone https://github.com/caojianpeng697-cmd/campus-food-h5.git
cd campus-food-h5
node server.js
```

打开 [本机登录页](http://127.0.0.1:17865/)，从本机生成的 `data/登录账号.txt` 读取账号和随机密码。Windows 也可解压 [源码 ZIP](https://github.com/caojianpeng697-cmd/campus-food-h5/archive/refs/heads/main.zip) 后双击 `启动H5.cmd`。

> 仅用于本地演示和开发。默认只监听本机。请使用虚拟资料，切勿公开初始密码文件、上传业务数据或将 HTTP 演示端口直接开放到公网。

## 跑通第一笔订单

按下表顺序退出并切换账号，或使用独立的浏览器配置文件。不同标签页通常共享登录状态。

| 步骤 | 演示账号 | 操作与结果 |
| --- | --- | --- |
| 1 · 下单 | `merchant01` | 搜索菠菜，选择「鲜蔬示例」的报价，在购物车填 20 斤，按默认配送日提交。记下订单号。 |
| 2 · 备货 | `supplier01` | 按相同配送日接单，在备货页填写实配量 19.8 斤并通知取货。 |
| 3 · 配送 | `driver01` | 在东校区任务中核对订单，依次取货、确认送达。 |
| 4 · 验收 | `merchant01` | 在订单详情核对实配量后签收。也可尝试登记数量不符，交给学校审核。 |
| 5 · 对账 | `school` | 查看订单和异常处理，在月结中核对已签收的明细。 |

使用初始单价 2.11 元，按 19.8 斤正常签收时，这行金额为 **41.78 元**。同一商品后续调价会影响新单，历史订单保留下单价。

## 运行方式与边界

- **前端**使用原生 HTML、CSS 和 JavaScript。电脑端适合对账和打印，手机端适合选购、称重和送达。
- **服务端**在 `server.js` 处理订单状态、角色权限和校区范围。`auth.js` 管理账号与会话，`wechat.js` 提供可选的微信网页授权。
- **数据**由单个 Node.js 进程写入本地 JSON 文件。购物车和收藏保存在浏览器。切换设备时，这些偏好不会自动同步。
- **微信登录**默认关闭。仓库测试模拟授权回调，真实服务号需另行配置和验证。
- **扩展与反馈**请阅读 [贡献指南](CONTRIBUTING.md)。提交问题时只使用可复现的虚拟数据。

## 许可与素材

项目原创代码按 [MIT](LICENSE) 许可发布。食材照片、Lucide 图标和二维码库沿用各自条款，详见[素材来源](public/SOURCES.md)、[图标许可](public/lucide-license.txt)和[二维码库许可](public/qrcode-license.txt)。
