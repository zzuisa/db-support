import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

// Lade Umgebungsvariablen
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// 查找项目根目录下的 .env 文件（db-timetable-mcp/.env）
// 如果从 dist 目录运行，需要向上一级；如果从 src 目录运行，需要向上两级
const envPath = path.resolve(__dirname, "../.env");
const envPathAlt = path.resolve(__dirname, "../../.env");

// 尝试多个可能的路径
const loaded = dotenv.config({ path: envPath });
if (loaded.error && !process.env.DB_TIMETABLE_CLIENT_ID) {
	// 如果第一个路径失败，尝试备用路径
	dotenv.config({ path: envPathAlt });
}
// 也尝试从当前工作目录加载（兼容性）
if (!process.env.DB_TIMETABLE_CLIENT_ID) {
	dotenv.config();
}

// Konfigurationswerte
export const config = {
	server: {
		name: "DB Timetables MCP Server",
		version: "1.0.0",
		transportType: process.env.TRANSPORT_TYPE || "stdio", // 'stdio' oder 'sse'
		port: Number.parseInt(process.env.PORT || "3000", 10),
		endpoint: process.env.SSE_ENDPOINT || "/sse",
	},
	api: {
		baseUrl:
			"https://apis.deutschebahn.com/db-api-marketplace/apis/timetables/v1",
		clientId: process.env.DB_TIMETABLE_CLIENT_ID || "",
		clientSecret: process.env.DB_TIMETABLE_CLIENT_SECRET || "",
	},
	logging: {
		level: process.env.LOG_LEVEL || "info",
	},
};

if (!config.api.clientId || !config.api.clientSecret) {
	console.error(
		"❌ API-Zugangsdaten fehlen!",
	);
	console.error(
		"请确保在 .env 文件中设置了以下环境变量:",
	);
	console.error("  - DB_TIMETABLE_CLIENT_ID");
	console.error("  - DB_TIMETABLE_CLIENT_SECRET");
	console.error("");
	console.error("尝试加载的 .env 文件路径:");
	console.error(`  - ${envPath}`);
	console.error(`  - ${envPathAlt}`);
	console.error(`  - ${process.cwd()}/.env (当前工作目录)`);
	console.error("");
	console.error("当前环境变量状态:");
	console.error(`  - DB_TIMETABLE_CLIENT_ID: ${config.api.clientId ? "已设置" : "未设置"}`);
	console.error(`  - DB_TIMETABLE_CLIENT_SECRET: ${config.api.clientSecret ? "已设置" : "未设置"}`);
	process.exit(1);
}

export default config;
