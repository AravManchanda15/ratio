// Remote MCP server for the Ratio diary (Streamable HTTP, OAuth 2.1 bearer tokens).
const {mcpEndpoint}=require('../lib/mcp')
const blob=require('@vercel/blob')
module.exports=mcpEndpoint(blob,process.env)
