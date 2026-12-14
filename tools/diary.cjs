#!/usr/bin/env node
// Owner-side client only. Never include this file or its key in dist/.
'use strict'
if (require.main === module && (process.env.HTTPS_PROXY || process.env.https_proxy)) require('node:http').setGlobalProxyFromEnv?.()
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const {createHash, randomBytes} = require('node:crypto')

const endpoint = 'https://ratioapp-lemon.vercel.app/api/diary'
const usage = `node tools/diary.cjs invite
node tools/diary.cjs read YYYY-MM-DD [YYYY-MM-DD]
node tools/diary.cjs add REQUEST_ID            < entries.json
node tools/diary.cjs edit ENTRY_ID VERSION     < patch.json
node tools/diary.cjs delete ENTRY_ID VERSION
node tools/diary.cjs disconnect

Add accepts an entry or a JSON array. Use a fresh request ID per batch and keep it for retries.
{"d":"2026-12-14","m":"Lunch","n":"Rice bowl","c":640,"p":28,"h":61,"f":30,"s":1}
Nutrition is per serving. Omit h or f for unknown values. Use explicit local diary dates.
Edit accepts only the changed fields. Read again before editing or deleting.
Disconnect revokes the phone and any pending invitation. It keeps the stored diary.`

class ClientError extends Error {}
function check(ok, message) {
  if (!ok) throw new ClientError(message)
}

function ownerKey() {
  let token = process.env.RATIO_OWNER_KEY
  if (!token) {
    const file = path.join(os.homedir(), '.config', 'ratio', 'owner-key')
    let fd
    try {
      fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK)
      const st = fs.fstatSync(fd)
      check(st.isFile() && st.uid === process.getuid() && (st.mode & 0o777) === 0o600 && st.size <= 128, 'Unsafe key file.')
      token = fs.readFileSync(fd, 'utf8').trim()
    } catch {
      throw new ClientError('Set RATIO_OWNER_KEY or provide an owner-only key file at ~/.config/ratio/owner-key with mode 0600.')
    } finally {
      if (fd !== undefined) fs.closeSync(fd)
    }
  }
  check(/^[a-f0-9]{64}$/.test(token), 'Invalid owner key format.')
  return token
}

async function request(method, data) {
  const token = ownerKey()
  const body = data === undefined ? undefined : JSON.stringify(data)
  check(!body || Buffer.byteLength(body) <= 4000000, 'Diary is too large for this request.')
  let res
  try {
    res = await fetch(endpoint, {
      method, body, redirect:'error', signal:AbortSignal.timeout(20000),
      headers:{authorization:'Bearer ' + token, 'content-type':'application/json', 'cache-control':'no-store'}
    })
  } catch {
    throw new ClientError('Network failure. Read the diary before retrying. For an add, reuse the same request ID.')
  }
  check(res.status !== 409, 'The diary changed. Read it again before retrying.')
  check(res.status !== 401 && res.status !== 403, 'Diary access denied.')
  check(res.ok, 'Diary request failed (HTTP ' + res.status + ').')
  return res.json()
}

function dateOK(d) {
  if (typeof d !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(d)) return false
  const ms = Date.parse(d)
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0,10) === d
}

const fields = ['n','d','m','c','p','h','f','s','src','u','estimated','edited','planned']
const macro = n => Number.isFinite(n) && n >= 0 && n <= 1000000
const textOK = (s,max) => typeof s === 'string' && s.length <= max && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s)
function validate(row) {
  check(dateOK(row.d), 'An explicit calendar date is required.')
  check(['Breakfast','Lunch','Dinner','Snacks'].includes(row.m), 'Invalid meal category.')
  check(textOK(row.n,2000) && row.n.trim(), 'Enter a food name.')
  check(macro(row.c) && macro(row.p) && [row.h,row.f].every(n => n === null || macro(n)), 'Invalid calories or macros.')
  check(Number.isFinite(row.s) && row.s > 0 && row.s <= 10000, 'Invalid servings.')
  for (const k of ['estimated','edited','planned']) check(!(k in row) || typeof row[k] === 'boolean','Flags must be boolean.')
  for (const k of ['u','src']) check(!(k in row) || textOK(row[k], k === 'u' ? 250 : 2048),'Invalid source or unit.')
  return row
}

async function stdin() {
  const chunks = []
  let length = 0
  for await (const chunk of process.stdin) {
    length += chunk.length
    check(length <= 4000000, 'Input is too large.')
    chunks.push(chunk)
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) }
  catch { throw new ClientError('Expected JSON input on stdin.') }
}

async function run(args, api = request, input = stdin) {
  const [cmd, id, revision] = args
  if (!cmd || cmd === '--help') return usage
  if (cmd === 'invite' && args.length === 1) {
    const code = randomBytes(16).toString('hex')
    const r = await api('POST', {action:'invite', code})
    check(r.ok && Number.isSafeInteger(r.expiresAt), 'Could not create invitation.')
    return {open:'https://ratioapp-lemon.vercel.app/#connect', code, expiresAt:new Date(r.expiresAt).toISOString(), note:'Private single-use pairing code. Expires in 15 minutes.'}
  }
  if (cmd === 'disconnect' && args.length === 1) {
    const r = await api('POST', {action:'disconnect'})
    check(r.ok, 'Could not disconnect.')
    return {disconnected:true}
  }
  const end = revision ?? id
  if (cmd === 'read') check(args.length <= 3 && dateOK(id) && dateOK(end) && id <= end,'Supply a date or inclusive date range.')
  else if (cmd === 'add') check(args.length === 2 && /^[A-Za-z0-9._:-]{1,128}$/.test(id), 'A stable request ID is required.')
  else check(['edit','delete'].includes(cmd) && args.length === 3 && /^e[A-Za-z0-9_-]{1,127}$/.test(id) && /^\d+$/.test(revision), usage)

  let entries
  if (cmd === 'add' || cmd === 'edit') {
    const value = await input()
    entries = cmd === 'add' && Array.isArray(value) ? value : [value]
    check(entries.length && entries.every(x => x && typeof x === 'object' && !Array.isArray(x) && Object.keys(x).length &&
      Object.keys(x).every(k => fields.includes(k))), 'Empty or unsupported diary fields.')
  }

  const {version,log} = await api('GET')
  check(Number.isSafeInteger(version) && Array.isArray(log), 'Invalid diary response.')
  if (cmd === 'read') return {version, log:log.filter(x => x.d >= id && x.d <= end)}
  let ids
  if (cmd === 'add') {
    const prefix = 'e' + createHash('sha256').update('ratio:add:' + id).digest('hex').slice(0,32) + '_'
    const t = Date.now()
    const batch = entries.map((row,i) => validate({s:1,h:null,f:null,...row,id:prefix + i,t}))
    ids = batch.map(x => x.id)
    const prior = new Map(log.filter(x => x.id.startsWith(prefix)).map(x => [x.id,x]))
    if (prior.size) {
      check(prior.size === batch.length && batch.every(x => prior.has(x.id) && fields.every(k => x[k] === prior.get(x.id)[k])),
        'Request ID already used with different data. Read the diary before proceeding.')
      return {version, ids, alreadyAdded:true}
    }
    log.push(...batch)
  } else {
    check(Number(revision) === version, 'Stale version. Read the diary again.')
    const i = log.findIndex(x => x.id === id)
    check(i >= 0, 'Entry not found.')
    ids = [id]
    if (cmd === 'delete') log.splice(i,1)
    else {
      const patch = entries[0]
      if (['c','p','h','f'].some(k => k in patch && patch[k] !== log[i][k])) patch.edited = true
      log[i] = validate({...log[i], ...patch})
    }
  }
  const result = await api('PUT',{version,log})
  check(Number.isSafeInteger(result.version) && result.version > version, 'Unexpected response. Read the diary to verify the result.')
  return {version:result.version, ids}
}

if (require.main === module) run(process.argv.slice(2)).then(value => {
  console.log(typeof value === 'string' ? value : JSON.stringify(value,null,2))
}).catch(err => {
  console.error(err instanceof ClientError ? err.message : 'Diary operation failed. Read the diary to verify the result.')
  process.exitCode = 1
})
module.exports = {run, request}
