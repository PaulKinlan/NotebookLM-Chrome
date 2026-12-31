import { describe, expect, it } from 'vitest'
import { renderMarkdown } from './markdown-renderer'

describe('renderMarkdown', () => {
  it('removes scripts and event handlers from embedded HTML', () => {
    const html = renderMarkdown('<script>alert(1)</script>\n\n<span onerror="alert(2)">safe</span>')
    expect(html).toContain('<span>safe</span>')
    expect(html).not.toMatch(/script|onerror|alert/i)
  })

  it('strips JavaScript URLs but preserves HTTPS links', () => {
    const html = renderMarkdown('[unsafe](javascript:alert(1)) [safe](https://example.org/)')
    expect(html).toContain('<a>unsafe</a>')
    expect(html).toContain('<a href="https://example.org/">safe</a>')
  })

  it('preserves GitHub-flavored Markdown tables', () => {
    const html = renderMarkdown('| Item |\n| --- |\n| Book |')
    expect(html).toContain('<table>')
    expect(html).toContain('<th>Item</th>')
    expect(html).toContain('<td>Book</td>')
  })
})
