# 高德地图

通过高德开放平台官方 Streamable HTTP MCP 服务器进行地址解析、POI 搜索、天气查询与路线规划。

## 包含能力

- **1 个按需技能（`amap-skills`）**：`amap-route-poi`。
- **高德地图 MCP 服务器（`amap-mcp`）**：通过 Streamable HTTP 注册远程服务器（`https://mcp.amap.com/mcp?key=${credential:AMAP_MAPS_API_KEY}`）。请在 Winkoo 凭据/设置中配置 `AMAP_MAPS_API_KEY`。

## 参考

- 官方文档：https://lbs.amap.com/api/mcp-server/gettingstarted
