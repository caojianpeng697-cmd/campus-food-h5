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
