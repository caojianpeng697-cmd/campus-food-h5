# 参与开发

欢迎提交可复现的问题和小范围改动。请在 Issue 中写明系统、Node.js 版本、角色、最短操作步骤、期望与实际结果。只使用示例档口和虚拟订单；截图需遮挡密码、二维码和网络地址。敏感问题不要公开粘贴凭据或业务资料。

## 本地检查

在仓库根目录使用 Node.js 24。以下两项分别测试微信模拟授权与账号管理，后一项需要 Python 3.10 或更高版本。

```bash
node tests/wechat.js
python tests/accounts.py
```

## 浏览器回归

另需安装 Microsoft Edge 与 Python Playwright。建议使用独立虚拟环境。在部分系统中请将 python 替换为 python3。

```bash
python -m pip install playwright
python tests/h5-smoke.py
python tests/multi-store.py
```

四端测试覆盖调价、同品比价、下单、称重、打印、跨校区权限、配送、签收、复购和月结。多档口测试检查同账号切换档口时的购物车隔离。测试使用临时库，运行前请清除用于正式服务的微信环境变量。

## 更新截图

执行 `python tests/screenshots.py`。脚本在本机临时端口启动示例服务，用虚拟订单生成五张 PNG，覆盖 docs/screenshots 下的同名文件。请检查图片再提交。

提交前查看 `git diff --cached --stat`。数据目录、数据库、导出表、密码和服务配置不得入库。修改订单流程时请附对应角色的验证步骤。

## 持续集成与在线演示

[CI](.github/workflows/ci.yml) 在 Ubuntu 上使用 Node.js 24、Python 3.13 和 Chromium。复现云端浏览器环境时，先运行 `python -m playwright install chromium`，再将环境变量 `PW_BROWSER_CHANNEL` 设为 `chromium`。未设置时本地浏览器测试使用 Edge。

运行 `node demo/build.cjs` 将网页和订单规则打包到新的 `_site/` 目录，随后执行 `python -m http.server 8080 --bind 127.0.0.1 --directory _site`，访问 http://127.0.0.1:8080/ 。重新构建前请将旧的输出目录移走。构建器只截取服务端指定范围的函数，改动相应边界后应验证脚本仍能构建、四个角色都能加载且切换时保留同一笔订单。

反馈请使用[问题模板](https://github.com/caojianpeng697-cmd/campus-food-h5/issues/new/choose)。提交代码时请注明关联问题、涉及的角色与已运行的测试。
构建后执行 `python tests/pages.py`，可在临时本机端口验证静态演示下单、配送、签收和重置。
