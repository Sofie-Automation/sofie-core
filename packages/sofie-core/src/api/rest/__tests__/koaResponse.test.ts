import { describe, test, expect } from 'vitest'
import { createMockContext } from '../../../__mocks__/koa-util'
import { escapeHtml, sendPlainTextResponse } from '../koaResponse'

describe('koaResponse', () => {
	test('escapeHtml leaves normal plain-text error messages unchanged', () => {
		const msg = 'Restore Blueprint: Invalid request body [400]'
		expect(escapeHtml(msg)).toBe(msg)
	})

	test('escapeHtml escapes HTML metacharacters', () => {
		expect(escapeHtml('<script>alert("xss" & \'1\')</script>')).toBe(
			'&lt;script&gt;alert(&quot;xss&quot; &amp; &#39;1&#39;)&lt;/script&gt;'
		)
	})

	test('sendPlainTextResponse sets text/plain, nosniff, status, and escaped body', () => {
		const ctx = createMockContext()
		sendPlainTextResponse(ctx, 404, 'Not found: <img src=x onerror=alert(1)>')

		expect(ctx.response.type).toBe('text/plain')
		expect(ctx.response.get('X-Content-Type-Options')).toBe('nosniff')
		expect(ctx.response.status).toBe(404)
		expect(ctx.body).toBe('Not found: &lt;img src=x onerror=alert(1)&gt;')
	})
})
