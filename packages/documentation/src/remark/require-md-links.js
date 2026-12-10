/**
 * Remark plugin that fails the build on relative links that don't point at a file.
 *
 * Docusaurus only resolves relative links to doc files when they include the `.md`/`.mdx` extension.
 * Without the extension (eg `./publications`) the link is emitted as-is and resolved by the browser
 * against the page url, which breaks when the page is viewed with a trailing slash.
 * The built-in broken-link checker resolves against the url without the slash, so it doesn't catch these.
 */

const URL_SCHEME = /^[a-z][a-z\d+.-]*:/i

/**
 * @param {string} url
 * @returns {boolean} whether the url is a relative link without a file extension
 */
function isExtensionlessRelativeLink(url) {
	if (!url) return false
	if (URL_SCHEME.test(url)) return false // https:, mailto:, pathname:// etc
	if (url.startsWith('/') || url.startsWith('#')) return false

	const pathname = url.split(/[?#]/)[0]
	if (!pathname) return false

	const lastSegment = pathname.split('/').pop()
	// A trailing slash or a final segment without a dot means there is no file extension
	return !lastSegment || !lastSegment.includes('.') || lastSegment === '.' || lastSegment === '..'
}

function walk(node, fn) {
	fn(node)
	if (node.children) {
		for (const child of node.children) walk(child, fn)
	}
}

function requireMdLinks() {
	return (tree, file) => {
		const errors = []
		walk(tree, (node) => {
			if (node.type !== 'link' && node.type !== 'definition') return
			if (!isExtensionlessRelativeLink(node.url)) return

			const line = node.position?.start.line ?? '?'
			errors.push(`  ${file.path}:${line} "${node.url}"`)
		})

		if (errors.length) {
			throw new Error(
				`Relative links must include the file extension (eg ./publications.md), so that Docusaurus can resolve them:\n${errors.join('\n')}`
			)
		}
	}
}

module.exports = requireMdLinks
module.exports.isExtensionlessRelativeLink = isExtensionlessRelativeLink
