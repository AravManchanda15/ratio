// Personal, single-owner sync. No anonymous account creation or public reads.
const {diaryEndpoint}=require('../lib/cloud-diary')
const blob=require('@vercel/blob')

module.exports=diaryEndpoint(blob,process.env)
