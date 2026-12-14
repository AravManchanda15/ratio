// Reads a private blob for a compare-and-set write.
// The ETag returned by get() comes from the download response and does not
// match the one put({ifMatch}) checks, so every conditional save failed with
// "ETag mismatch". head() reports the storage ETag. Reading it before the
// content is safe: a write in between changes the ETag and the save retries.
async function readForWrite(blob,path){
  let meta
  try{meta=await blob.head(path)}
  catch(e){
    if((blob.BlobNotFoundError&&e instanceof blob.BlobNotFoundError)||/not found|does not exist/i.test(e?.message||''))return null
    throw e
  }
  if(!meta)return null
  const record=await blob.get(path,{access:'private',useCache:false})
  if(!record)return null
  record.blob={...record.blob,etag:meta.etag}
  return record
}
module.exports={readForWrite}
