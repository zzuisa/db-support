#!/usr/bin/env node

/**
 * DB Timetable MCP Server - 标准 MCP Server 实现
 * 提供 Deutsche Bahn Timetable API 的 MCP 接口
 * 支持 stdio 和 SSE HTTP 两种传输方式
 */

import express, { Request, Response } from "express";
import cors from "cors";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
	CallToolRequestSchema,
	ListToolsRequestSchema,
	ListResourcesRequestSchema,
	ReadResourceRequestSchema,
	Tool,
} from "@modelcontextprotocol/sdk/types.js";
import { zodToJsonSchema } from "zod-to-json-schema";
import { config } from "./config.js";
import { tools } from "./tools/index.js";
import { resources } from "./resources/index.js";
import { logger } from "./utils/logger.js";

// 创建 Express 应用（仅用于 SSE 模式）
const app = express();
const PORT = process.env.PORT || config.server.port;

// 中间件
app.use(cors());
app.use(express.json());

// 创建 MCP 服务器实例
const server = new Server(
	{
		name: config.server.name,
		version: config.server.version as `${number}.${number}.${number}`,
	},
	{
		capabilities: {
			tools: {},
			resources: {},
		},
	}
);

// 将 Zod schema 转换为 JSON Schema
function convertZodToJsonSchema(zodSchema: any): any {
	return zodToJsonSchema(zodSchema, {
		target: "openApi3",
		$refStrategy: "none",
	});
}

// 转换为标准 MCP Tool 格式
const mcpTools: Tool[] = tools.map((tool) => ({
	name: tool.name,
	description: tool.description,
	inputSchema: convertZodToJsonSchema(tool.parameters),
}));

// 处理列出工具请求
server.setRequestHandler(ListToolsRequestSchema, async () => {
	return {
		tools: mcpTools,
	};
});

// 处理调用工具请求
server.setRequestHandler(CallToolRequestSchema, async (request) => {
	const { name, arguments: args } = request.params;

	try {
		// 查找对应的工具
		const tool = tools.find((t) => t.name === name);
		if (!tool) {
			return {
				content: [
					{
						type: "text",
						text: `未知的工具: ${name}`,
					},
				],
				isError: true,
			};
		}

		// 执行工具
		const result = await tool.execute(args || {});
		
		// 如果结果是字符串，包装为文本内容
		if (typeof result === "string") {
			return {
				content: [
					{
						type: "text",
						text: result,
					},
				],
			};
		}

		// 如果结果已经是 MCP 格式，直接返回
		return result as any;
	} catch (error) {
		logger.error("执行工具时出错", { error, toolName: name });
		return {
			content: [
				{
					type: "text",
					text: `执行工具时出错: ${error instanceof Error ? error.message : String(error)}`,
				},
			],
			isError: true,
		};
	}
});

// 处理列出资源请求
server.setRequestHandler(ListResourcesRequestSchema, async () => {
	return {
		resources: resources.map((resource) => ({
			uri: resource.uriTemplate,
			name: resource.name,
			description: resource.description,
			mimeType: resource.mimeType,
		})),
	};
});

// 处理读取资源请求
server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
	const { uri } = request.params;

	try {
		// 查找对应的资源
		const resource = resources.find((r) => {
			// 简单的 URI 匹配（实际应该使用更复杂的模板匹配）
			const template = r.uriTemplate.replace(/\{[^}]+\}/g, "[^/]+");
			const regex = new RegExp(`^${template}$`);
			return regex.test(uri);
		});

		if (!resource) {
			return {
				contents: [
					{
						uri,
						mimeType: "text/plain",
						text: `未找到资源: ${uri}`,
					},
				],
				isError: true,
			};
		}

		// 从 URI 提取参数
		const uriParts = uri.split("/");
		const templateParts = resource.uriTemplate.split("/");
		const args: any = {};

		for (let i = 0; i < templateParts.length; i++) {
			const templatePart = templateParts[i];
			if (templatePart.startsWith("{") && templatePart.endsWith("}")) {
				const paramName = templatePart.slice(1, -1);
				args[paramName] = uriParts[i];
			}
		}

		// 加载资源
		const result = await resource.load(args);

		return {
			contents: [
				{
					uri,
					mimeType: resource.mimeType,
					text: result.text,
				},
			],
		};
	} catch (error) {
		logger.error("读取资源时出错", { error, uri });
		return {
			contents: [
				{
					uri,
					mimeType: "text/plain",
					text: `读取资源时出错: ${error instanceof Error ? error.message : String(error)}`,
				},
			],
			isError: true,
		};
	}
});

// REST API 端点（用于测试和调试）

// 健康检查
app.get("/health", (req: Request, res: Response) => {
	res.json({
		status: "ok",
		service: config.server.name,
		version: config.server.version,
	});
});

// 列出所有工具
app.get("/tools", async (req: Request, res: Response) => {
	try {
		res.json({ tools: mcpTools });
	} catch (error) {
		res.status(500).json({
			error: error instanceof Error ? error.message : String(error),
		});
	}
});

// 列出所有资源
app.get("/resources", async (req: Request, res: Response) => {
	try {
		res.json({
			resources: resources.map((resource) => ({
				uri: resource.uriTemplate,
				name: resource.name,
				description: resource.description,
				mimeType: resource.mimeType,
			})),
		});
	} catch (error) {
		res.status(500).json({
			error: error instanceof Error ? error.message : String(error),
		});
	}
});

// 调用工具 - REST API
app.post("/tools/call", async (req: Request, res: Response) => {
	try {
		const { name, arguments: args } = req.body;
		if (!name) {
			return res.status(400).json({ error: "工具名称 (name) 是必需的" });
		}

		const tool = tools.find((t) => t.name === name);
		if (!tool) {
			return res.status(404).json({ error: `未找到工具: ${name}` });
		}

		const result = await tool.execute(args || {});
		res.json(result);
	} catch (error) {
		res.status(500).json({
			error: error instanceof Error ? error.message : String(error),
		});
	}
});

// SSE endpoint - MCP 协议
app.get("/sse", (req: Request, res: Response) => {
	// 设置 SSE 响应头
	res.setHeader("Content-Type", "text/event-stream");
	res.setHeader("Cache-Control", "no-cache");
	res.setHeader("Connection", "keep-alive");
	res.setHeader("Access-Control-Allow-Origin", "*");
	res.setHeader("Access-Control-Allow-Headers", "Cache-Control");

	// 保持连接活跃
	const keepAlive = setInterval(() => {
		res.write(`: keepalive\n\n`);
	}, 30000);

	req.on("close", () => {
		clearInterval(keepAlive);
		res.end();
	});
});

// POST endpoint for MCP messages via SSE (JSON-RPC 2.0 格式)
app.post("/sse", async (req: Request, res: Response) => {
	res.setHeader("Content-Type", "text/event-stream");
	res.setHeader("Cache-Control", "no-cache");
	res.setHeader("Connection", "keep-alive");
	res.setHeader("Access-Control-Allow-Origin", "*");

	try {
		// 解析 JSON-RPC 2.0 请求
		const jsonrpcRequest = req.body;
		const { jsonrpc, id, method, params } = jsonrpcRequest;

		// 验证 JSON-RPC 版本
		if (jsonrpc !== "2.0") {
			const errorResponse = {
				jsonrpc: "2.0",
				id: id !== undefined ? id : null,
				error: {
					code: -32600,
					message: "Invalid Request",
					data: "jsonrpc version must be 2.0",
				},
			};
			res.write(`data: ${JSON.stringify(errorResponse)}\n\n`);
			res.end();
			return;
		}

		// 验证 id 字段
		if (id === undefined || id === null) {
			const errorResponse = {
				jsonrpc: "2.0",
				id: null,
				error: {
					code: -32600,
					message: "Invalid Request",
					data: "Request id is required",
				},
			};
			res.write(`data: ${JSON.stringify(errorResponse)}\n\n`);
			res.end();
			return;
		}

		// 处理不同的方法
		let result: any;

		if (method === "initialize") {
			result = {
				protocolVersion: "2024-11-05",
				capabilities: {
					tools: {},
					resources: {},
				},
				serverInfo: {
					name: config.server.name,
					version: config.server.version,
				},
			};
		} else if (method === "tools/list") {
			result = { tools: mcpTools };
		} else if (method === "tools/call") {
			const { name, arguments: args } = params || {};
			const tool = tools.find((t) => t.name === name);
			if (!tool) {
				throw new Error(`未找到工具: ${name}`);
			}
			result = await tool.execute(args || {});
		} else if (method === "resources/list") {
			result = {
				resources: resources.map((resource) => ({
					uri: resource.uriTemplate,
					name: resource.name,
					description: resource.description,
					mimeType: resource.mimeType,
				})),
			};
		} else if (method === "resources/read") {
			const { uri } = params || {};
			const resource = resources.find((r) => {
				const template = r.uriTemplate.replace(/\{[^}]+\}/g, "[^/]+");
				const regex = new RegExp(`^${template}$`);
				return regex.test(uri);
			});

			if (!resource) {
				throw new Error(`未找到资源: ${uri}`);
			}

			const uriParts = uri.split("/");
			const templateParts = resource.uriTemplate.split("/");
			const args: any = {};

			for (let i = 0; i < templateParts.length; i++) {
				const templatePart = templateParts[i];
				if (templatePart.startsWith("{") && templatePart.endsWith("}")) {
					const paramName = templatePart.slice(1, -1);
					args[paramName] = uriParts[i];
				}
			}

			const loadResult = await resource.load(args);
			result = {
				contents: [
					{
						uri,
						mimeType: resource.mimeType,
						text: loadResult.text,
					},
				],
			};
		} else {
			const errorResponse = {
				jsonrpc: "2.0",
				id: id,
				error: {
					code: -32601,
					message: "Method not found",
					data: `未知的方法: ${method}`,
				},
			};
			res.write(`data: ${JSON.stringify(errorResponse)}\n\n`);
			res.end();
			return;
		}

		const response = {
			jsonrpc: "2.0",
			id: id,
			result: result,
		};
		res.write(`data: ${JSON.stringify(response)}\n\n`);
		res.end();
	} catch (error) {
		const errorResponse = {
			jsonrpc: "2.0",
			id: req.body?.id || null,
			error: {
				code: -32603,
				message: "Internal error",
				data: error instanceof Error ? error.message : String(error),
			},
		};
		res.write(`data: ${JSON.stringify(errorResponse)}\n\n`);
		res.end();
	}
});

// 启动服务器
async function main() {
	if (config.server.transportType === "sse") {
		// SSE HTTP 模式
		logger.info(`启动 ${config.server.name} v${config.server.version} (SSE 模式)`);
		logger.info(`HTTP 服务运行在: http://localhost:${PORT}`);

		app.listen(PORT, () => {
			console.log(`🚀 ${config.server.name} 已启动`);
			console.log(`📡 HTTP 服务运行在: http://localhost:${PORT}`);
			console.log(`🔧 工具列表: http://localhost:${PORT}/tools`);
			console.log(`📚 资源列表: http://localhost:${PORT}/resources`);
			console.log(`📊 健康检查: http://localhost:${PORT}/health`);
			console.log(`📡 SSE 端点: http://localhost:${PORT}/sse`);
		});
	} else {
		// stdio 模式
		logger.info(`启动 ${config.server.name} v${config.server.version} (stdio 模式)`);
		
		// 使用标准输入输出传输
		const transport = new StdioServerTransport();
		await server.connect(transport);
		logger.info("MCP Server 已连接 (stdio)");
	}
}

main().catch((error) => {
	logger.error("服务器启动失败", { error });
	process.exit(1);
});

// 优雅关闭
process.on("SIGINT", () => {
	logger.info("服务器正在关闭 (SIGINT)");
	process.exit(0);
});

process.on("SIGTERM", () => {
	logger.info("服务器正在关闭 (SIGTERM)");
	process.exit(0);
});

process.on("uncaughtException", (error) => {
	logger.error("未捕获的异常", { error });
	process.exit(1);
});

process.on("unhandledRejection", (reason) => {
	logger.error("未处理的 Promise 拒绝", { reason });
});

export default server;
