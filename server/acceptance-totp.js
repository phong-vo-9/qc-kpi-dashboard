// Zero-dependency RFC 6238 TOTP generator + Base32 / otpauth:// / Google Authenticator otpauth-migration:// parser
import { createHmac } from 'node:crypto'

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

export function base32Encode(buffer) {
  const bytes = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer)
  let bits = 0
  let value = 0
  let output = ''
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i]
    bits += 8
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31]
  }
  return output
}

export function base32Decode(str = '') {
  const cleaned = String(str || '')
    .toUpperCase()
    .replace(/[\s\-=]/g, '')
  if (!cleaned) {
    throw new Error('Mã TOTP Secret đang trống.')
  }
  if (!/^[A-Z2-7]+$/.test(cleaned)) {
    throw new Error('Mã TOTP Secret không đúng định dạng Base32 (chỉ gồm ký tự A-Z và số 2-7).')
  }

  let bits = 0
  let value = 0
  const out = []
  for (let i = 0; i < cleaned.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i])
    value = (value << 5) | idx
    bits += 5
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff)
      bits -= 8
    }
  }
  return Buffer.from(out)
}

// Minimal protobuf reader for Google Authenticator `otpauth-migration://offline?data=...`
function readVarint(buf, offset) {
  let result = 0
  let shift = 0
  let pos = offset
  while (pos < buf.length) {
    const byte = buf[pos++]
    result |= (byte & 0x7f) << shift
    if ((byte & 0x80) === 0) return { value: result >>> 0, nextOffset: pos }
    shift += 7
    if (shift > 35) throw new Error('Protobuf varint quá dài.')
  }
  throw new Error('Protobuf dữ liệu bị cắt ngang.')
}

function decodeOtpParametersMessage(buf) {
  let offset = 0
  let secretBytes = null
  let name = ''
  let issuer = ''
  let algorithm = 1 // 1 = SHA1
  let digits = 1 // 1 = 6 digits

  while (offset < buf.length) {
    const { value: tag, nextOffset } = readVarint(buf, offset)
    offset = nextOffset
    const fieldNumber = tag >>> 3
    const wireType = tag & 0x07

    if (wireType === 2) {
      const { value: len, nextOffset: dataStart } = readVarint(buf, offset)
      const slice = buf.subarray(dataStart, dataStart + len)
      offset = dataStart + len
      if (fieldNumber === 1) secretBytes = slice
      else if (fieldNumber === 2) name = slice.toString('utf8')
      else if (fieldNumber === 3) issuer = slice.toString('utf8')
    } else if (wireType === 0) {
      const { value: num, nextOffset: after } = readVarint(buf, offset)
      offset = after
      if (fieldNumber === 4) algorithm = num
      else if (fieldNumber === 5) digits = num
    } else if (wireType === 5) {
      offset += 4
    } else if (wireType === 1) {
      offset += 8
    } else {
      break
    }
  }

  if (!secretBytes || secretBytes.length === 0) return null
  const algoMap = { 1: 'sha1', 2: 'sha256', 3: 'sha512' }
  return {
    secret: base32Encode(secretBytes),
    name,
    issuer,
    algorithm: algoMap[algorithm] || 'sha1',
    digits: digits === 2 ? 8 : 6,
    period: 30,
  }
}

function decodeGoogleMigrationUri(uri) {
  const url = new URL(uri)
  const dataParam = url.searchParams.get('data')
  if (!dataParam) {
    throw new Error('Link otpauth-migration thiếu tham số data=.')
  }
  // Handle URL-encoded spaces becoming '+' or standard base64
  const buf = Buffer.from(dataParam.replace(/ /g, '+'), 'base64')
  const accounts = []
  let offset = 0

  while (offset < buf.length) {
    const { value: tag, nextOffset } = readVarint(buf, offset)
    offset = nextOffset
    const fieldNumber = tag >>> 3
    const wireType = tag & 0x07

    if (wireType === 2) {
      const { value: len, nextOffset: dataStart } = readVarint(buf, offset)
      const slice = buf.subarray(dataStart, dataStart + len)
      offset = dataStart + len
      if (fieldNumber === 1) {
        const parsed = decodeOtpParametersMessage(slice)
        if (parsed) accounts.push(parsed)
      }
    } else if (wireType === 0) {
      const { nextOffset: after } = readVarint(buf, offset)
      offset = after
    } else if (wireType === 5) {
      offset += 4
    } else if (wireType === 1) {
      offset += 8
    } else {
      break
    }
  }

  if (accounts.length === 0) {
    throw new Error('Không giải mã được tài khoản TOTP nào từ link otpauth-migration.')
  }
  return accounts
}

/**
 * Parse Base32 secret, `otpauth://totp/...`, or Google Authenticator `otpauth-migration://offline?data=...`.
 * Returns normalized { secret, digits, period, algorithm, label, totalAccountsInQr }.
 */
export function parseTotpInput(rawInput = '') {
  const text = String(rawInput || '').trim()
  if (!text) return null

  if (/^otpauth-migration:\/\//i.test(text)) {
    const accounts = decodeGoogleMigrationUri(text)
    const first = accounts[0]
    return {
      secret: first.secret,
      digits: first.digits || 6,
      period: first.period || 30,
      algorithm: first.algorithm || 'sha1',
      label: [first.issuer, first.name].filter(Boolean).join(' - '),
      totalAccountsInQr: accounts.length,
    }
  }

  if (/^otpauth:\/\//i.test(text)) {
    const url = new URL(text)
    const secret = String(url.searchParams.get('secret') || '').toUpperCase().replace(/[\s\-=]/g, '')
    if (!secret) throw new Error('Link otpauth:// thiếu tham số secret=.')
    base32Decode(secret) // validate
    const digits = Number(url.searchParams.get('digits')) === 8 ? 8 : 6
    const period = Number(url.searchParams.get('period')) || 30
    const rawAlgo = String(url.searchParams.get('algorithm') || 'SHA1').toLowerCase()
    const algorithm = ['sha1', 'sha256', 'sha512'].includes(rawAlgo) ? rawAlgo : 'sha1'
    const label = decodeURIComponent(url.pathname.replace(/^\/+/, ''))
    return { secret, digits, period, algorithm, label, totalAccountsInQr: 1 }
  }

  // Raw Base32 Secret Key (strip spaces, hyphens, padding)
  const cleaned = text.toUpperCase().replace(/[\s\-=]/g, '')
  base32Decode(cleaned) // throws friendly error if invalid
  return {
    secret: cleaned,
    digits: 6,
    period: 30,
    algorithm: 'sha1',
    label: '',
    totalAccountsInQr: 1,
  }
}

/**
 * Generate RFC 6238 TOTP code (6 digits, 30s period, HMAC-SHA1 default).
 */
export function generateTotpCode(secretInput, options = {}) {
  const parsed = typeof secretInput === 'string' ? parseTotpInput(secretInput) : secretInput
  if (!parsed?.secret) {
    throw new Error('Thiếu mã TOTP Secret để tạo mã 6 số.')
  }

  const digits = options.digits || parsed.digits || 6
  const period = options.period || parsed.period || 30
  const algorithm = options.algorithm || parsed.algorithm || 'sha1'
  const nowMs = options.nowMs !== undefined ? options.nowMs : Date.now()

  const epochSec = Math.floor(nowMs / 1000)
  const counter = Math.floor(epochSec / period)
  const remainingSeconds = period - (epochSec % period)

  const keyBuf = base32Decode(parsed.secret)
  const counterBuf = Buffer.alloc(8)
  counterBuf.writeBigUInt64BE(BigInt(counter), 0)

  const hmac = createHmac(algorithm, keyBuf).update(counterBuf).digest()
  const offset = hmac[hmac.length - 1] & 0x0f
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff)

  const mod = 10 ** digits
  const code = String(binary % mod).padStart(digits, '0')

  return {
    code,
    digits,
    period,
    remainingSeconds,
    label: parsed.label || '',
    totalAccountsInQr: parsed.totalAccountsInQr || 1,
  }
}
