import React from 'react'
import useBaseUrl from '@docusaurus/useBaseUrl'

/**
 * Screenshots with an optional highlighted area.
 * `highlight` is { left, top, width, height } in percent of the image, so it scales with the image.
 * Everything outside the highlight is dimmed.
 */

const captionStyle = { fontSize: '0.85em', color: 'var(--ifm-color-emphasis-700)', marginTop: '0.3em' }

export function Screenshot({ src, alt, caption, highlight }) {
	const url = useBaseUrl(src)
	return (
		<figure style={{ margin: 0 }} className="margin-bottom--md">
			<a
				href={url}
				target="_blank"
				rel="noopener noreferrer"
				style={{
					position: 'relative',
					display: 'block',
					overflow: 'hidden',
					border: '1px solid var(--ifm-color-emphasis-300)',
					borderRadius: 4,
				}}
			>
				<img src={url} alt={alt ?? caption} style={{ display: 'block', width: '100%' }} />
				{highlight && (
					<span
						style={{
							position: 'absolute',
							left: `${highlight.left}%`,
							top: `${highlight.top}%`,
							width: `${highlight.width}%`,
							height: `${highlight.height}%`,
							outline: '2px solid var(--ifm-color-primary)',
							outlineOffset: -2,
							borderRadius: 3,
							boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.6)',
						}}
					/>
				)}
			</a>
			{caption && <figcaption style={captionStyle}>{caption}</figcaption>}
		</figure>
	)
}

/**
 * A row of screenshot thumbnails, each linking to the full-size image.
 */
export function ScreenshotRow({ images }) {
	return (
		<div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
			{images.map((image) => (
				<Screenshot key={image.src} {...image} />
			))}
		</div>
	)
}
