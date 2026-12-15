/**
 * Remark plugin that fails the build on relative links that don't point at a file.
 *
 * Docusaurus only resolves relative links to doc files when they include the `.md`/`.mdx` extension.
 * Without the extension (eg `./publications`) the link is emitted as-is and resolved by the browser
 * against the page url, which breaks when the page is viewed with a trailing slash.
 * The built-in broken-link checker resolves against the url without the slash, so it doesn't catch these.
 *
 * Links written as JSX (eg `<a href="../foo">`) are never resolved by Docusaurus, even with the extension,
 * so any relative url is rejected there in favour of using a markdown link.
 */

const URL_SCHEME = /^[a-z][a-z\d+.-]*:/i

/**
 * @param {string} url
 * @returns {boolean} whether the url is relative to the current page
 */
function isRelativeLink(url) {
	if (!url) return false
	if (URL_SCHEME.test(url)) return false // https:, mailto:, pathname:// etc
	return !/^[/#?]/.test(url)
}

/**
 * @param {string} url
 * @returns {boolean} whether the url is a relative link without a file extension
 */
function isExtensionlessRelativeLink(url) {
	if (!isRelativeLink(url)) return false

	const lastSegment = url.split(/[?#]/)[0].split('/').pop()
	// A trailing slash or a final segment without a dot means there is no file extension
	return !lastSegment.includes('.') || lastSegment === '.' || lastSegment === '..'
}

/**
 * @returns {string[]} the literal link urls of a JSX element
 */
function getJsxLinkUrls(node) {
	return node.attributes
		.filter((attr) => attr.type === 'mdxJsxAttribute' && (attr.name === 'href' || attr.name === 'to'))
		.map((attr) => attr.value)
		.filter((value) => typeof value === 'string')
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
			const location = `${file.path}:${node.position?.start.line ?? '?'}`

			if (node.type === 'link' || node.type === 'definition') {
				if (isExtensionlessRelativeLink(node.url)) {
					errors.push(`  ${location} "${node.url}" must include the file extension (eg ./publications.md)`)
				}
			} else if (node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') {
				for (const url of getJsxLinkUrls(node)) {
					if (isRelativeLink(url)) {
						errors.push(`  ${location} "${url}" must be a markdown link (eg [text](./publications.md)), not JSX`)
					}
				}
			}
		})

		if (errors.length) {
			throw new Error(`Found relative links that Docusaurus cannot resolve:\n${errors.join('\n')}`)
		}
	}
}

module.exports = requireMdLinks
module.exports.isExtensionlessRelativeLink = isExtensionlessRelativeLink
