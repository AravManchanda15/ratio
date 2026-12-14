// OAuth 2.1 discovery, registration, authorize, token and revocation for the MCP connector.
const {oauthEndpoint}=require('../lib/oauth')
const blob=require('@vercel/blob')
module.exports=oauthEndpoint(blob,process.env)
