import readline from 'node:readline';

const doiRegex = /^10\.\d{4,9}\/[-._;()/:A-Z0-9]+$/i;

function formatBibtex(raw) {
  let str = raw.trim();
  if (!str.startsWith('@')) return str;

  str = str.replace(/(@[a-zA-Z]+\{[^,]+,)/, "$1\n");
  str = str.replace(/,([a-zA-Z0-9_-]+)=/g, ",\n  $1=");
  str = str.replace(/=([^{"])/g, " = $1").replace(/=\{/g, " = {").replace(/="/g, ' = "');
  str = str.replace(/\}( *)$/, "\n}");
  
  return str;
}

// 封装发送 JSON-RPC 成功响应的函数
function sendResponse(id, result) {
  console.log(JSON.stringify({ jsonrpc: "2.0", id, result }));
}

// 封装发送 JSON-RPC 错误响应的函数
function sendError(id, code, message) {
  console.log(JSON.stringify({ jsonrpc: "2.0", id, error: { code, message } }));
}

// 监听标准输入
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: false
});

// 逐行解析 MCP 客户端发来的消息
rl.on('line', async (line) => {
  if (!line.trim()) return;
  
  try {
    const msg = JSON.parse(line);
    
    // 忽略没有 id 的通知消息 (Notification)
    if (!msg.id) return; 

    // 路由不同的 MCP 请求
    switch (msg.method) {
      case 'initialize':
        // 1. 握手阶段：告诉客户端我们支持 tools
        sendResponse(msg.id, {
          protocolVersion: "2024-11-05",
          capabilities: { tools: {} },
          serverInfo: { name: "bibtex-mcp-zero-dep", version: "1.0.0" }
        });
        break;
        
      case 'tools/list':
        // 2. 工具列表：告诉客户端我们有哪些工具
        sendResponse(msg.id, {
          tools: [{
            name: "get_bibtex_by_doi",
            description: "Get formatted BibTeX by pure DOI string",
            inputSchema: {
              type: "object",
              properties: {
                doi: { 
                  type: "string", 
                  description: "The pure DOI string (e.g., 10.1103/PhysRevLett.120.103201)" 
                }
              },
              required: ["doi"]
            }
          }]
        });
        break;
        
      case 'tools/call':
        // 3. 工具执行阶段
        if (msg.params.name !== "get_bibtex_by_doi") {
          sendError(msg.id, -32601, `Unknown tool: ${msg.params.name}`);
          return;
        }

        const doi = msg.params.arguments?.doi;
        if (typeof doi !== "string") {
          sendResponse(msg.id, { content: [{ type: "text", text: "Error: DOI must be a string" }], isError: true });
          return;
        }

        const cleanDoi = doi.trim();
        if (!doiRegex.test(cleanDoi)) {
          sendResponse(msg.id, { content: [{ type: "text", text: `Error: Invalid DOI format: ${cleanDoi}` }], isError: true });
          return;
        }

        const targetUrl = `https://api.crossref.org/works/${encodeURIComponent(cleanDoi)}/transform/application/x-bibtex`;
        
        try {
          const response = await fetch(targetUrl, {
            method: "GET",
            headers: { "User-Agent": "BibTeX-MCP/1.0.0 (mailto:your-email@example.com)" }
          });

          if (!response.ok) {
            if (response.status === 404) {
               sendResponse(msg.id, { content: [{ type: "text", text: `Error: DOI not found in Crossref (${cleanDoi})` }], isError: true });
               return;
            }
            sendResponse(msg.id, { content: [{ type: "text", text: `Crossref API error: ${response.status} ${response.statusText}` }], isError: true });
            return;
          }

          const rawText = await response.text();
          const formattedBibtex = formatBibtex(rawText);
          
          sendResponse(msg.id, { content: [{ type: "text", text: formattedBibtex }] });

        } catch (error) {
          sendResponse(msg.id, { content: [{ type: "text", text: `Error fetching BibTeX: ${error.message}` }], isError: true });
        }
        break;
        
      default:
        // 如果客户端发来了其他不支持的 method，比如 ping 等，直接回复找不到方法
        sendError(msg.id, -32601, "Method not found");
    }
  } catch (err) {
     // 忽略非法的 JSON 输入，防止服务崩溃退出
  }
});

