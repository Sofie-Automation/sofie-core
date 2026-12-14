import Koa from 'koa'

const HTML_ESCAPE_MAP: Record<string, string> = {
	'&': '&amp;',
	'<': '&lt;',
	'>': '&gt;',
	'"': '&quot;',
	"'": '&#39;',
}

/**
 * Escapes HTML metacharacters so untrusted or exception-derived text
 * cannot be interpreted as HTML even if sniffed by a browser.
 */
export function escapeHtml(value: string): string {
	return value.replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch])
}

/**
 * Sends a plain-text Koa response with explicit `Content-Type: text/plain`
 * and `X-Content-Type-Options: nosniff` headers, escaping HTML metacharacters
 * to prevent reflected XSS and exception-text XSS.
 */
export function sendPlainTextResponse(ctx: Koa.ParameterizedContext, status: number, message: string): void {
	ctx.response.type = 'text/plain'
	ctx.set('X-Content-Type-Options', 'nosniff')
	ctx.response.status = status
	ctx.response.body = escapeHtml(message)
}
