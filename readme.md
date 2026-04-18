## 描述
一个将 DOI 转换为 BibTeX 的 MCP 服务。

安全限制与特性:
1. 锁定目标域名，仅限访问 `https://api.crossref.org`
2. 严格校验输入，仅允许合法 DOI 格式发起请求
3. 自动将单行 BibTeX 格式化为多行换行缩进排版

## 安装

Raycast 配置
{
  "mcpServers": {
    "crossref-doi2bibtex": {
      "command": "node",
      "args": [
        "/绝对路径/index.mjs"
      ]
    }
  }
}
