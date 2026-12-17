/** The timing of a piece, relative to the start of its part. Durations in milliseconds. */
export interface PieceTiming {
	/** When the piece starts, from the start of the part. */
	startMs?: number
	/** How long the piece plays. */
	durationMs?: number
	/** How long the piece needs to prepare before it starts. */
	prerollMs?: number
}
