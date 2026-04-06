# API Test Agent Frontend

用于联调 `api-test-agent` 后端的前端工作台，提供以下能力：

1. 发起 A1-A5 任务。
2. 自动轮询任务状态并查看结果。
3. 保存最近任务，支持回查。
4. 调用 `get-method-source` 和 `get-git-diff` 两个工具接口。
5. 直接预览任务产物内容，例如 `trace-summary.json`、`source-context.md`、`git-diff.patch`。

## 技术选型

当前前端目录为空，仓库中未发现既有 Vue 工程或 `package.json`，因此这里初始化为独立的 Vue 3 + JavaScript + Vite 工程，避免与现有项目发生版本混用。

## 启动

```bash
npm install
npm run dev
```

默认开发地址为 `http://localhost:5173`，并通过 Vite 代理把 `/api` 转发到 `http://localhost:8080`。

如果后端不在默认地址，可以在页面顶部直接填写自定义后端地址，例如 `http://127.0.0.1:8080`。

## 构建

```bash
npm run build
```