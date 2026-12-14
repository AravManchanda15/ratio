// Backups leave this device only when the user moves the encrypted file.
const migration=(()=>{
 const seasonKey='ratio.franchise.v1'
 const bytes=n=>crypto.getRandomValues(new Uint8Array(n))
 const hex=a=>Array.from(a,b=>b.toString(16).padStart(2,'0')).join('')
 const keyFor=(key,op)=>crypto.subtle.importKey('raw',key,'AES-GCM',false,[op])
 async function encode(diary,season){
   const key=bytes(16),iv=bytes(12)
   const plain=new TextEncoder().encode(JSON.stringify({version:1,diary,season}))
   const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},await keyFor(key,'encrypt'),plain)
   return {code:hex(key),file:new Blob([iv,encrypted],{type:'application/octet-stream'})}
 }
 async function decode(file,code){
   const text=code.trim().toLowerCase()
   if(!/^[0-9a-f]{32}$/.test(text)||file.size>24000000)throw Error()
   const key=Uint8Array.from(text.match(/../g),n=>parseInt(n,16))
   const raw=new Uint8Array(await file.arrayBuffer())
   const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:raw.slice(0,12)},await keyFor(key,'decrypt'),raw.slice(12))
   const snapshot=JSON.parse(new TextDecoder().decode(plain))
   if(snapshot.version!==1||!Array.isArray(snapshot.diary?.log)||!Array.isArray(snapshot.diary.saved)||
     (snapshot.season!==null&&!Array.isArray(snapshot.season?.archive)))throw Error()
   return snapshot
 }
 function open(){
   sheet('Transfer Ratio','<p>Move your diary, saved foods, settings and Franchise progress to a new address or device. This is a one-time copy. Your original stays here.</p>'+
    '<h3>On the original site</h3><p>Keep the code and file private. Both are required and the code cannot be recovered.</p>'+
    '<div id="makeBackup"><button class="primary wide">Prepare backup</button></div>'+
    '<h3>On the new site</h3><p>Only restore a file you created yourself. Restore before logging any meals on the new site.</p>'+
    '<label>Backup file<input type="file" id="backupFile"></label><label>Transfer code<input type="password" id="backupCode" autocomplete="off" autocapitalize="off"></label>'+
    '<button class="wide" id="readBackup">Review backup</button><p id="backupResult" role="status"></p>')
   const result=$('#backupResult'),box=$('#makeBackup')
   box.firstElementChild.onclick=async e=>{
     e.currentTarget.disabled=true
     try{
       if(blocked||localStorage.getItem('ratio')!==lastRead)throw Error()
       const {code,file}=await encode(S,JSON.parse(localStorage.getItem(seasonKey)))
       const url=URL.createObjectURL(file)
       D.addEventListener('close',()=>URL.revokeObjectURL(url),{once:true})
       box.innerHTML='<label>Transfer code<input readonly value="'+code+'"></label><button class="wide">Copy code</button><a class="wide primary" style="display:block;border-radius:14px;padding:14px;text-align:center" download="Ratio-'+date()+'.ratio" href="'+url+'">Download backup · '+S.log.length+' entries</a>'
       box.querySelector('button').onclick=async e=>{
         const button=e.currentTarget
         try{await navigator.clipboard.writeText(code);button.textContent='Code copied'}
         catch{box.querySelector('input').select();button.textContent='Select and copy the code above'}
       }
     }catch{box.textContent='Backup unavailable. Reload in Safari and check browser storage.'}
   }
   const clear=()=>{result.textContent=''}
   $('#backupFile').onchange=clear
   $('#backupCode').oninput=clear
   $('#readBackup').onclick=async()=>{
     clear()
     try{
       const file=$('#backupFile').files[0],code=V('backupCode')
       if(!file||!code){result.textContent='Choose a backup and enter the transfer code.';return}
       const {diary,season}=await decode(file,code)
       if(!result.isConnected||file!==$('#backupFile').files[0]||code!==V('backupCode'))return
       result.textContent=diary.log.length+' entries · '+diary.saved.length+' saved items'+(season?' · Franchise included':'')+'. This replaces settings on this site.'
       const confirm=document.createElement('button')
       confirm.className='primary wide'
       confirm.textContent='Restore on this site'
       confirm.onclick=()=>{
         try{restore(diary,season);location.reload()}
         catch(e){result.textContent=e.message==='occupied'?'Restore stopped. Use a fresh site with no diary, saved items, or Franchise data.':'Unable to save. Check available storage and try again.'}
       }
       result.append(confirm);confirm.scrollIntoView?.({block:'nearest'})
     }catch{result.textContent='Unable to open the backup. Check the file and code.'}
   }
 }
 function restore(diary,season){
   if(blocked||S.log.length||S.saved.length||localStorage.getItem('ratio')!==lastRead||localStorage.getItem(seasonKey)!==null)throw Error('occupied')
   const next=JSON.stringify(diary)
   if(season)localStorage.setItem(seasonKey,JSON.stringify(season))
   try{localStorage.setItem('ratio',next)}
   catch(e){if(season)localStorage.removeItem(seasonKey);throw e}
 }
 return {open,encode,decode,restore}
})()
