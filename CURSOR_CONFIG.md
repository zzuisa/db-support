# Cursor MCP 配置指南

## DB Timetable MCP Server 配置

本指南将帮助您将 DB Timetable MCP Server 配置到 Cursor 中。

## 前提条件

1. 确保已安装 Node.js 18 或更高版本
2. 确保已安装项目依赖：`npm install`
3. 确保已编译项目：`npm run build`
4. 确保已配置 `.env` 文件，包含 DB API 凭证

## 配置方式

### 方法一：使用 SSE HTTP 模式（推荐）

#### 1. 启动服务器

在项目目录下运行：

```bash
# 开发模式
npm run dev:sse

# 或生产模式
TRANSPORT_TYPE=sse npm start
```

服务器将在 `http://localhost:3000` 启动。

#### 2. 在 Cursor 中配置

打开 Cursor 设置，找到 MCP Servers 配置部分，添加以下配置：

**配置名称**: `db-timetable`

**配置类型**: SSE (Server-Sent Events)

**URL**: `http://localhost:3000/sse`

或者使用 JSON 配置：

```json
{
  "mcpServers": {
    "db-timetable": {
      "url": "http://localhost:3000/sse",
      "transport": "sse"
    }
  }
}
```

### 方法二：使用 stdio 模式

#### 1. 在 Cursor 中配置

**配置名称**: `db-timetable`

**Command**: `node`

**Args**: 
```json
["C:\\Users\\awx1302580\\Desktop\\codes\\db-timetable-mcp\\dist\\index.js"]
```

**注意**: 
- Windows 路径中的反斜杠需要转义为 `\\`
- 确保使用绝对路径
- 或者使用相对路径 + 工作目录（Cwd）

**Cwd** (可选，如果使用相对路径):
```
C:\Users\awx1302580\Desktop\codes\db-timetable-mcp
```

**Args** (使用相对路径时):
```json
["dist/index.js"]
```

## 环境变量配置

确保在 `.env` 文件中配置了以下变量：

```env
DB_TIMETABLE_CLIENT_ID=你的客户端ID
DB_TIMETABLE_CLIENT_SECRET=你的客户端密钥
TRANSPORT_TYPE=sse
PORT=3000
SSE_ENDPOINT=/sse
LOG_LEVEL=info
```

## 验证配置

### 1. 检查服务器是否运行

访问健康检查端点：
```
http://localhost:3000/health
```

应该返回：
```json
{
  "status": "ok",
  "service": "DB Timetables MCP Server",
  "version": "1.0.0"
}
```

### 2. 检查工具列表

访问工具列表端点：
```
http://localhost:3000/tools
```

### 3. 运行测试脚本

```bash
tsx test-server.ts
```

### 4. 在 Cursor 中测试

配置完成后：
1. **重启 Cursor**（重要！）
2. 检查 Cursor 的 MCP 服务器状态，应该显示 "Connected"
3. 尝试在对话中使用：
   - "帮我查找 Frankfurt 的火车站"
   - "获取 Frankfurt Hbf 的当前时刻表"
   - "查找最近的时刻表变更"

## 可用工具

配置成功后，以下工具将在 Cursor 中可用：

1. **getCurrentTimetable** - 获取当前时刻表
   - 参数: `evaNo` (EVA 编号，如 8000105)

2. **getRecentChanges** - 获取最近的变更
   - 参数: `evaNo` (EVA 编号)

3. **getPlannedTimetable** - 获取计划时刻表
   - 参数: `evaNo`, `date` (YYMMDD), `hour` (HH)

4. **findStations** - 查找车站
   - 参数: `pattern` (搜索模式)

## 可用资源

1. `db-api:timetable/current/{evaNo}` - 当前时刻表
2. `db-api:timetable/changes/{evaNo}` - 最近变更
3. `db-api:timetable/planned/{evaNo}/{date}/{hour}` - 计划时刻表
4. `db-api:station/{pattern}` - 车站搜索

## 常见问题

### 问题 1: 服务器无法启动

**原因**: 缺少环境变量或 API 凭证

**解决**: 检查 `.env` 文件，确保所有必需的变量都已配置

### 问题 2: Cursor 无法连接到服务器

**原因**: 
- 服务器未运行
- URL 配置错误
- 端口被占用

**解决**:
1. 确保服务器正在运行
2. 检查 URL 是否正确
3. 检查端口是否被其他程序占用

### 问题 3: 工具调用失败

**原因**: API 凭证无效或网络问题

**解决**:
1. 验证 API 凭证是否正确
2. 检查网络连接
3. 查看服务器日志

## 调试

### 查看服务器日志

服务器会输出详细的日志信息，包括：
- 工具调用
- 资源加载
- 错误信息

### 使用测试脚本

运行 `tsx test-server.ts` 可以测试所有功能。

### 使用 REST API

服务器提供了 REST API 端点用于测试：
- `GET /health` - 健康检查
- `GET /tools` - 列出工具
- `GET /resources` - 列出资源
- `POST /tools/call` - 调用工具

## 支持

如有问题，请查看：
- 项目 README.md
- DB API 文档: https://developers.deutschebahn.com/

