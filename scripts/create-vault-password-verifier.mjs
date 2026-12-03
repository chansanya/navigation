import { pbkdf2Sync, randomBytes } from 'node:crypto'

if (process.argv.length !== 2 || process.stdin.isTTY) {
  console.error('请通过标准输入提供当前随身记录主密码，不要放在命令行参数中。')
  process.exit(1)
}

const chunks = []
let length = 0
for await (const chunk of process.stdin) {
  length += chunk.length
  if (length > 6144) {
    console.error('主密码过长。')
    process.exit(1)
  }
  chunks.push(chunk)
}
const password = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)).trim()
if (!password) {
  console.error('主密码不能为空。')
  process.exit(1)
}
const salt = randomBytes(16)
const digest = pbkdf2Sync(password, salt, 160000, 32, 'sha256')
console.log(`pbkdf2-sha256$160000$${salt.toString('base64')}$${digest.toString('base64')}`)
digest.fill(0)
