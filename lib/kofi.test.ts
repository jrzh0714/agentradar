import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { koFiPage } from './kofi'

describe('Ko-fi tip links', () => {
  it('normalizes a public profile without changing its handle', () => {
    assert.equal(koFiPage(' https://www.ko-fi.com/Example_123/ '), 'https://ko-fi.com/Example_123')
    assert.equal(koFiPage('https://ko-fi.com/my-page'), 'https://ko-fi.com/my-page')
  })

  it('hides links when unconfigured or given a non-profile URL', () => {
    for (const value of [
      '', '  ', 'username', 'javascript:alert(1)', 'http://ko-fi.com/test',
      'https://ko-fi.com/', 'https://ko-fi.com.example.com/test', 'https://ko-fi.com@other.org/test',
      'https://ko-fi.com/test/shop', 'https://ko-fi.com/test?ref=abc', 'https://ko-fi.com/test#tip',
      'https://ko-fi.com/../abc', 'https://ko-fi.com/%2fexample',
    ]) assert.equal(koFiPage(value), null, value)
  })
})
