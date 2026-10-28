import React, { createContext, type PropsWithChildren, type ReactNode, useRef } from 'react'
import _ from 'underscore'
import type { DBRundownPlaylist } from '@sofie-automation/corelib/dist/dataModel/RundownPlaylist/RundownPlaylist'
import ClassNames from 'classnames'
import { Meteor } from 'meteor/meteor'
import queryString from 'query-string'
import { Route } from 'react-router-dom'
import { animate, type AnimationPlaybackControls } from 'motion'
import {
	type Translated,
	useGlobalDelayedTrackerUpdateState,
	useSubscription,
	useSubscriptionIfEnabled,
	useSubscriptions,
	useTracker,
} from '../../lib/ReactMeteorData/ReactMeteorData.js'

import type { PartInstanceId, PieceId, RundownPlaylistId, StudioId } from '@sofie-automation/corelib/dist/dataModel/Ids'
import type { Rundown } from '@sofie-automation/corelib/dist/dataModel/Rundown'
import { CorelibPubSub } from '@sofie-automation/corelib/dist/pubsub'
import { withTranslation } from 'react-i18next'
import { MeteorPubSub } from '@sofie-automation/meteor-lib/dist/api/pubsub'
import { RundownPlaylistCollectionUtil } from '../../collections/rundownPlaylistUtil.js'
import { firstIfArray } from '../../lib/lib.js'
import { protectString } from '@sofie-automation/corelib/dist/protectedString'
import { logger } from '../../lib/logging.js'
import { RundownPlaylists, Rundowns } from '../../collections/index.js'
import { documentTitle } from '../../lib/DocumentTitleProvider.js'
import { Spinner } from '../../lib/Spinner.js'
import { UIStudios } from '../Collections.js'
import { RundownTimingProvider } from '../RundownView/RundownTiming/RundownTimingProvider.js'
import { RundownPlaylistProvider } from '../RundownPlaylistContext.js'
import { StudioScreenSaver } from '../StudioScreenSaver/StudioScreenSaver.js'
import { PrompterControlManager } from './controller/manager.js'
import { RundownStatusBar } from '../ClockView/RundownStatusBar.js'
import { PrompterAPI, type PrompterData, type PrompterDataPart, type PrompterDataPiece } from './prompter.js'
import { doUserAction, UserAction } from '../../lib/clientUserAction.js'
import { MeteorCall } from '../../lib/meteorApi.js'
import { MdDisplay } from './Formatted/MdDisplay.js'
import type { UIStudio } from '@sofie-automation/corelib/src/dataModel/Studio.js'
import { OverUnderChip } from '../../lib/Components/OverUnderChip.js'
import { PrompterControlButtons } from './PrompterControlButtons/PrompterControlButtons.js'

const DEFAULT_UPDATE_THROTTLE = 250 //ms
const PIECE_MISSING_UPDATE_THROTTLE = 2000 //ms
const FROZEN_UPDATE_THROTTLE = 50 //ms

const PIECE_CONTINUATION_CLASS = 'continuation'

interface PrompterConfig {
	mirror?: boolean
	mirrorv?: boolean
	mode?: Array<PrompterConfigMode | string | undefined>
	controlMode?: string
	followTake?: boolean
	fontSize?: number
	margin?: number
	controlButtons?: 'bottom' | 'left' | 'right' | 'top'
	joycon_invertJoystick: boolean
	joycon_speedMap?: number[]
	joycon_reverseSpeedMap?: number[]
	joycon_rangeRevMin?: number
	joycon_rangeNeutralMin?: number
	joycon_rangeNeutralMax?: number
	joycon_rangeFwdMax?: number
	joycon_rightHandOffset?: number
	pedal_speedMap?: number[]
	pedal_reverseSpeedMap?: number[]
	pedal_rangeRevMin?: number
	pedal_rangeNeutralMin?: number
	pedal_rangeNeutralMax?: number
	pedal_rangeFwdMax?: number
	shuttle_speedMap?: number[]
	xbox_speedMap?: number[]
	xbox_reverseSpeedMap?: number[]
	xbox_triggerDeadZone?: number
	shuttleWebHid_buttonMap?: string[]
	marker?: 'center' | 'top' | 'bottom' | 'hide'
	showMarker: boolean
	showScroll: boolean
	debug: boolean
	showOverUnder: boolean
	showPlaylistName: boolean
	addBlankLine: boolean
}

export enum PrompterConfigMode {
	MOUSE = 'mouse',
	KEYBOARD = 'keyboard',
	SHUTTLEKEYBOARD = 'shuttlekeyboard',
	JOYCON = 'joycon',
	PEDAL = 'pedal',
	SHUTTLEWEBHID = 'shuttlewebhid',
	XBOX = 'xbox',
}

export interface IPrompterControllerState {
	source: PrompterConfigMode
	lastEvent: string
	lastSpeed: number
}

interface IProps {
	studioId: StudioId
}

interface ITrackedProps {
	rundownPlaylist?: DBRundownPlaylist
	studio?: UIStudio
	subsReady: boolean
}

export interface AccessRequestCallback {
	deviceName: string
	callback: () => void
}

interface IState {
	accessRequestCallbacks: AccessRequestCallback[]
}

function asArray<T>(value: T | Array<T | null> | null): T[] {
	if (Array.isArray(value)) {
		return value.filter((v): v is T => v !== null)
	} else if (value) {
		return [value]
	} else {
		return []
	}
}

interface PrompterStore {
	isFrozen: boolean
}

type PrompterStoreRef = React.MutableRefObject<PrompterStore>

const PrompterStoreContext = createContext<PrompterStoreRef | null>(null)

export function PrompterStoreProvider({ children }: { children: ReactNode }): JSX.Element {
	const storeRef = useRef<PrompterStore>({ isFrozen: false })

	return <PrompterStoreContext.Provider value={storeRef}>{children}</PrompterStoreContext.Provider>
}

export class PrompterViewContent extends React.Component<Translated<IProps & ITrackedProps>, IState> {
	static contextType = PrompterStoreContext
	declare context: PrompterStoreRef

	autoScrollPreviousPartInstanceId: PartInstanceId | null = null

	configOptions: PrompterConfig

	// @ts-expect-error The manager inspects this instance
	private _controller: PrompterControlManager

	private _lastAnimation: AnimationPlaybackControls | null = null

	private checkWindowScroll: number | null = null
	private _onContextMenu = (e: Event) => {
		e.preventDefault()
	}

	constructor(props: Translated<IProps & ITrackedProps>) {
		super(props)
		this.state = {
			accessRequestCallbacks: [],
		}

		const queryParams = queryString.parse(location.search, {
			arrayFormat: 'comma',
		})

		this.configOptions = {
			mirror: firstIfArray(queryParams['mirror']) === '1',
			mirrorv: firstIfArray(queryParams['mirrorv']) === '1',
			mode: asArray(queryParams['mode']),
			controlMode: firstIfArray(queryParams['controlmode']) || undefined,
			followTake: queryParams['followtake'] === undefined ? true : queryParams['followtake'] === '1',
			fontSize: parseInt(firstIfArray(queryParams['fontsize']) as string, 10) || undefined,
			margin: parseInt(firstIfArray(queryParams['margin']) as string, 10) || undefined,
			controlButtons: queryParams['controlButtons'] as PrompterConfig['controlButtons'],

			joycon_invertJoystick:
				queryParams['joycon_invertJoystick'] === undefined ? true : queryParams['joycon_invertJoystick'] === '1',
			joycon_speedMap:
				queryParams['joycon_speedMap'] === undefined
					? undefined
					: asArray(queryParams['joycon_speedMap']).map((value) => parseInt(value, 10)),
			joycon_reverseSpeedMap:
				queryParams['joycon_reverseSpeedMap'] === undefined
					? undefined
					: asArray(queryParams['joycon_reverseSpeedMap']).map((value) => parseInt(value, 10)),
			joycon_rangeRevMin: parseInt(firstIfArray(queryParams['joycon_rangeRevMin']) as string, 10) || undefined,
			joycon_rangeNeutralMin: parseInt(firstIfArray(queryParams['joycon_rangeNeutralMin']) as string, 10) || undefined,
			joycon_rangeNeutralMax: parseInt(firstIfArray(queryParams['joycon_rangeNeutralMax']) as string, 10) || undefined,
			joycon_rangeFwdMax: parseInt(firstIfArray(queryParams['joycon_rangeFwdMax']) as string, 10) || undefined,
			joycon_rightHandOffset: parseInt(firstIfArray(queryParams['joycon_rightHandOffset']) as string, 10) || undefined,
			pedal_speedMap:
				queryParams['pedal_speedMap'] === undefined
					? undefined
					: asArray(queryParams['pedal_speedMap']).map((value) => parseInt(value, 10)),
			pedal_reverseSpeedMap:
				queryParams['pedal_reverseSpeedMap'] === undefined
					? undefined
					: asArray(queryParams['pedal_reverseSpeedMap']).map((value) => parseInt(value, 10)),
			pedal_rangeRevMin: parseInt(firstIfArray(queryParams['pedal_rangeRevMin']) as string, 10) || undefined,
			pedal_rangeNeutralMin: parseInt(firstIfArray(queryParams['pedal_rangeNeutralMin']) as string, 10) || undefined,
			pedal_rangeNeutralMax: parseInt(firstIfArray(queryParams['pedal_rangeNeutralMax']) as string, 10) || undefined,
			pedal_rangeFwdMax: parseInt(firstIfArray(queryParams['pedal_rangeFwdMax']) as string, 10) || undefined,
			xbox_speedMap:
				queryParams['xbox_speedMap'] === undefined
					? undefined
					: asArray(queryParams['xbox_speedMap']).map((value) => Number.parseInt(value, 10)),
			xbox_reverseSpeedMap:
				queryParams['xbox_reverseSpeedMap'] === undefined
					? undefined
					: asArray(queryParams['xbox_reverseSpeedMap']).map((value) => Number.parseInt(value, 10)),
			xbox_triggerDeadZone: (() => {
				const val = Number.parseFloat(firstIfArray(queryParams['xbox_triggerDeadZone']) as string)
				return Number.isNaN(val) ? undefined : val
			})(),
			shuttleWebHid_buttonMap: asArray(queryParams['shuttleWebHid_buttonMap']),
			marker: (firstIfArray(queryParams['marker']) as any) || undefined,
			showMarker: queryParams['showmarker'] === undefined ? true : queryParams['showmarker'] === '1',
			showScroll: queryParams['showscroll'] === undefined ? true : queryParams['showscroll'] === '1',
			debug: queryParams['debug'] === undefined ? false : queryParams['debug'] === '1',
			showOverUnder: queryParams['showoverunder'] === undefined ? true : queryParams['showoverunder'] === '1',
			showPlaylistName: queryParams['showplaylistname'] === '1',
			addBlankLine: queryParams['adblankline'] === undefined ? true : queryParams['adblankline'] === '1',
		}

		this._controller = new PrompterControlManager(this)
	}

	DEBUG_controllerSpeed(speed: number): void {
		const speedEl = document.getElementById('prompter-debug-speed')
		if (speedEl) {
			speedEl.textContent = speed + ''
		}
	}

	DEBUG_controllerState(state: IPrompterControllerState): void {
		const debug = document.getElementById('prompter-debug')
		if (debug) {
			debug.textContent = ''

			const debugInfo = document.createElement('div')

			const source = document.createElement('h2')
			source.textContent = state.source

			const lastEvent = document.createElement('div')
			lastEvent.classList.add('lastEvent')
			lastEvent.textContent = state.lastEvent

			const lastSpeed = document.createElement('div')
			lastSpeed.id = 'prompter-debug-speed'
			lastSpeed.classList.add('lastSpeed')
			lastSpeed.textContent = state.lastSpeed + ''

			debugInfo.appendChild(source)
			debugInfo.appendChild(lastEvent)
			debugInfo.appendChild(lastSpeed)
			debug.appendChild(debugInfo)
		}
	}

	componentDidMount(): void {
		const themeColor = document.head.querySelector('meta[name="theme-color"]')
		if (themeColor) {
			themeColor.setAttribute('data-content', themeColor.getAttribute('content') || '')
			themeColor.setAttribute('content', '#000000')
		}

		document.body.classList.add(
			'dark',
			'xdark',
			'prompter-scrollbar',
			this.configOptions.showScroll ? 'vertical-overflow-only' : 'no-overflow'
		)
		document.body.setAttribute('data-bs-theme', 'dark')
		// Disable the context menu:
		document.addEventListener('contextmenu', this._onContextMenu)
		window.addEventListener('scroll', this.onWindowScroll)

		this.triggerCheckCurrentTakeMarkers()
		this.checkScrollToCurrent()

		this.setDocumentTitle()
	}

	componentWillUnmount(): void {
		documentTitle.set(null)

		this._lastAnimation?.stop()
		this.context.current.isFrozen = false

		const themeColor = document.head.querySelector('meta[name="theme-color"]')
		if (themeColor) {
			themeColor.setAttribute('content', themeColor.getAttribute('data-content') || '#ffffff')
		}

		document.body.classList.remove(
			'dark',
			'xdark',
			'prompter-scrollbar',
			this.configOptions.showScroll ? 'vertical-overflow-only' : 'no-overflow'
		)
		document.body.removeAttribute('data-bs-theme')
		document.removeEventListener('contextmenu', this._onContextMenu)
		window.removeEventListener('scroll', this.onWindowScroll)
	}

	componentDidUpdate(): void {
		this.triggerCheckCurrentTakeMarkers()
		this.checkScrollToCurrent()
	}

	private setDocumentTitle() {
		const { t } = this.props

		documentTitle.set(t('Prompter'))
	}

	private checkScrollToCurrent() {
		const playlistId: RundownPlaylistId =
			(this.props.rundownPlaylist && this.props.rundownPlaylist._id) || protectString<RundownPlaylistId>('')
		const playlist = RundownPlaylists.findOne(playlistId)

		if (!this.configOptions.followTake) return
		if (!playlist) return
		if (playlist.currentPartInfo?.partInstanceId === this.autoScrollPreviousPartInstanceId) return
		this.autoScrollPreviousPartInstanceId = playlist.currentPartInfo?.partInstanceId ?? null
		if (playlist.currentPartInfo === null) return

		// scrolls to a part instance, but only if it isn't showing a continuation of an infinite script piece
		// those should not be scrolled to, because they are handled by restoreScrollAnchor
		this.scrollToPartInstanceIfNotContinuation(playlist.currentPartInfo.partInstanceId)
	}
	private calculateScrollPosition() {
		let pixelMargin = this.calculateMarginPosition()
		switch (this.configOptions.marker) {
			case 'top':
			case 'hide':
				pixelMargin += 0
				break
			case 'center':
				pixelMargin = window.innerHeight / 2
				break
			case 'bottom':
				pixelMargin = window.innerHeight - pixelMargin
				break
		}
		return pixelMargin
	}
	private calculateMarginPosition() {
		// margin in pixels
		return ((this.configOptions.margin || 0) * window.innerHeight) / 100
	}

	public registerAccessRequestCallback(callback: AccessRequestCallback): void {
		this.setState((state) => ({
			accessRequestCallbacks: [...state.accessRequestCallbacks, callback],
		}))
	}

	public unregisterAccessRequestCallback(callback: AccessRequestCallback): void {
		this.setState((state) => ({
			accessRequestCallbacks: state.accessRequestCallbacks.filter((candidate) => candidate !== callback),
		}))
	}

	scrollToPartInstanceIfNotContinuation(partInstanceId: PartInstanceId): void {
		const scrollMargin = this.calculateScrollPosition()
		const target = document.querySelector<HTMLElement>(
			`[data-part-instance-id="${partInstanceId}"]:not(:has(+ div.${PIECE_CONTINUATION_CLASS}))`
		)

		if (!target) return

		const targetOffsetTop = target.getBoundingClientRect().top + window.scrollY
		this.animateScrollTo(targetOffsetTop - scrollMargin)
	}
	scrollToLive(): void {
		const scrollMargin = this.calculateScrollPosition()
		const current =
			document.querySelector<HTMLElement>('.prompter .live') || document.querySelector<HTMLElement>('.prompter .next')

		if (!current) return

		const targetOffsetTop = current.getBoundingClientRect().top + window.scrollY
		this.animateScrollTo(targetOffsetTop - scrollMargin)
	}
	scrollToNext(): void {
		const scrollMargin = this.calculateScrollPosition()
		const next = document.querySelector<HTMLElement>('.prompter .next')

		if (!next) return

		const targetOffsetTop = next.getBoundingClientRect().top + window.scrollY
		this.animateScrollTo(targetOffsetTop - scrollMargin)
	}
	scrollToPrevious(): void {
		const scrollMargin = this.calculateScrollPosition()
		const anchors = this.listAnchorPositions(-1, 10 + scrollMargin)

		const target = anchors[anchors.length - 2] || anchors[0]
		if (!target) return

		const targetOffsetTop = target[0] + window.scrollY
		this.animateScrollTo(targetOffsetTop - scrollMargin)
	}
	scrollToFollowing(): void {
		const scrollMargin = this.calculateScrollPosition()
		const anchors = this.listAnchorPositions(40 + scrollMargin, -1)

		const target = anchors[0]
		if (!target) return

		const targetOffsetTop = target[0] + window.scrollY
		this.animateScrollTo(targetOffsetTop - scrollMargin)
	}
	private animateScrollTo(scrollToPosition: number) {
		this._lastAnimation?.stop()
		this.context.current.isFrozen = true
		this._lastAnimation = animate(window.scrollY, scrollToPosition, {
			duration: 0.4,
			ease: 'easeOut',
			onUpdate: (latest) => window.scrollTo({ top: latest, behavior: 'instant' }),
			onComplete: () => {
				this.context.current.isFrozen = false
			},
		})
	}
	listAnchorPositions(startY: number, endY: number, sortDirection = 1): [number, Element][] {
		let foundPositions: [number, Element][] = []
		// const anchors = document.querySelectorAll('.prompter .scroll-anchor')

		Array.from(document.querySelectorAll('.prompter .scroll-anchor')).forEach((anchor) => {
			const { top } = anchor.getBoundingClientRect()
			if ((startY === -1 || top > startY) && (endY === -1 || top <= endY)) {
				foundPositions.push([top, anchor])
			}
		})

		foundPositions = _.sortBy(foundPositions, (v) => sortDirection * v[0])

		return foundPositions
	}
	findAnchorPosition(startY: number, endY: number, sortDirection = 1): number | null {
		return (this.listAnchorPositions(startY, endY, sortDirection)[0] || [])[0] || null
	}
	take(e: Event | string): void {
		const { t } = this.props
		if (!this.props.rundownPlaylist) {
			logger.error('No active Rundown Playlist to perform a Take in')
			return
		}
		const playlist = this.props.rundownPlaylist
		doUserAction(t, e, UserAction.TAKE, (e, ts) =>
			MeteorCall.userAction.take(e, ts, playlist._id, playlist.currentPartInfo?.partInstanceId ?? null)
		)
	}

	executeAction(e: Event | string, actionId: string, triggerMode?: string): void {
		const { t } = this.props
		if (!this.props.rundownPlaylist) {
			logger.error('No active Rundown Playlist to execute the action in')
			return
		}
		const playlist = this.props.rundownPlaylist
		doUserAction(t, e, UserAction.START_GLOBAL_ADLIB, (e, ts) =>
			MeteorCall.userAction.executeAction(e, ts, playlist._id, null, actionId, null, triggerMode)
		)
	}

	private onWindowScroll = () => {
		this.triggerCheckCurrentTakeMarkers()
	}
	private triggerCheckCurrentTakeMarkers = () => {
		// Rate limit:
		if (!this.checkWindowScroll) {
			this.checkWindowScroll = Meteor.setTimeout(() => {
				this.checkWindowScroll = null

				this.checkCurrentTakeMarkers()
			}, 500)
		}
	}
	private checkCurrentTakeMarkers = () => {
		const playlist = this.props.rundownPlaylist

		if (playlist === undefined) return
		const positionTop = window.scrollY
		const positionBottom = positionTop + window.innerHeight

		let currentPartElement: Element | null = null
		let currentPartElementAfter: Element | null = null
		let nextPartElementAfter: Element | null = null

		const anchors: Array<Element> = Array.from(document.querySelectorAll('.scroll-anchor'))

		for (let index = 0; index < anchors.length; index++) {
			const current = anchors[index]
			const next = index + 1 < anchors.length ? anchors[index + 1] : null

			if (playlist.currentPartInfo && current.classList.contains(`live`)) {
				currentPartElement = current
				currentPartElementAfter = next
			}
			if (playlist.nextPartInfo && current.classList.contains(`next`)) {
				nextPartElementAfter = next
			}
		}

		const currentPositionStart = currentPartElement
			? currentPartElement.getBoundingClientRect().top + positionTop
			: null
		const currentPositionEnd = currentPartElementAfter
			? currentPartElementAfter.getBoundingClientRect().top + positionTop
			: null

		const nextPositionEnd = nextPartElementAfter ? nextPartElementAfter.getBoundingClientRect().top + positionTop : null

		const takeIndicator = document.querySelector('.take-indicator')
		if (takeIndicator) {
			if (currentPositionEnd && currentPositionEnd < positionTop) {
				// Display take "^" indicator
				takeIndicator.classList.remove('hidden')
				takeIndicator.classList.add('top')
			} else if (currentPositionStart && currentPositionStart > positionBottom) {
				// Display take "v" indicator
				takeIndicator.classList.remove('hidden', 'top')
			} else {
				takeIndicator.classList.add('hidden')
			}
		}

		const nextIndicator = document.querySelector('.next-indicator')
		if (nextIndicator) {
			if (nextPositionEnd && nextPositionEnd < positionTop) {
				// Display next "^" indicator
				nextIndicator.classList.remove('hidden')
				nextIndicator.classList.add('top')
			} else {
				nextIndicator.classList.add('hidden')
			}
		}
	}

	private renderMessage(message: string) {
		const { t } = this.props

		return (
			<div className="rundown-view rundown-view--unpublished">
				<div className="rundown-view__label">
					<p className="summary">{message}</p>
					<p>
						<Route
							render={({ history }) => (
								<button
									className="btn btn-primary"
									onClick={() => {
										history.push('/rundowns')
									}}
								>
									{t('Return to list')}
								</button>
							)}
						/>
					</p>
				</div>
			</div>
		)
	}

	private renderAccessRequestButtons() {
		const { t } = this.props
		return this.state.accessRequestCallbacks.length > 0 ? (
			<div id="prompter-device-access">
				{this.state.accessRequestCallbacks.map((accessRequest, i) => (
					<button
						className="btn btn-secondary"
						key={i}
						onClick={() => {
							accessRequest.callback()
						}}
					>
						{t('Connect to {{deviceName}}', { deviceName: accessRequest.deviceName })}
					</button>
				))}
			</div>
		) : null
	}

	render(): JSX.Element {
		const { t } = this.props

		return (
			<React.Fragment>
				{!this.props.subsReady ? (
					<div className="rundown-view rundown-view--loading">
						<Spinner />
					</div>
				) : this.props.rundownPlaylist ? (
					<>
						<RundownPlaylistProvider playlistId={this.props.rundownPlaylist._id}>
							<RundownTimingProvider playlist={this.props.rundownPlaylist}>
								<Prompter
									rundownPlaylistId={this.props.rundownPlaylist._id}
									config={this.configOptions}
									allowTestingAdlibsToPersist={this.props.studio?.settings.allowTestingAdlibsToPersist ?? false}
								>
									{this.configOptions.showOverUnder && (
										<OverUnderChip
											className="screen-timing-clock over-under-chip--overlay"
											rundownPlaylist={this.props.rundownPlaylist}
										/>
									)}
								</Prompter>
								<RundownStatusBar
									playlist={this.props.rundownPlaylist}
									className="prompter-rundown-status-bar"
									showPlaylistName={this.configOptions.showPlaylistName}
								/>
							</RundownTimingProvider>
						</RundownPlaylistProvider>
						{this.configOptions.debug ? (
							<div
								id="prompter-debug"
								style={{
									marginTop: this.configOptions.margin ? this.configOptions.margin + 'vh' : undefined,
									marginBottom: this.configOptions.margin ? this.configOptions.margin + 'vh' : undefined,
									marginLeft: this.configOptions.margin ? this.configOptions.margin + 'vw' : undefined,
									marginRight: this.configOptions.margin ? this.configOptions.margin + 'vw' : undefined,
								}}
							></div>
						) : null}
						{this.renderAccessRequestButtons()}
					</>
				) : this.props.studio ? (
					<StudioScreenSaver studioId={this.props.studio._id} screenName={t('Prompter Screen')} />
				) : this.props.studioId ? (
					this.renderMessage(t("This studio doesn't exist."))
				) : (
					this.renderMessage(t('There are no active rundowns.'))
				)}
			</React.Fragment>
		)
	}
}

const PrompterViewContentWithTranslation = withTranslation()(PrompterViewContent)

export function PrompterView(props: Readonly<IProps>): JSX.Element {
	const subsReady: boolean[] = []
	subsReady.push(useSubscription(MeteorPubSub.uiStudio, props.studioId))
	subsReady.push(useSubscription(MeteorPubSub.rundownPlaylistForStudio, props.studioId, true))

	const playlist = useTracker(
		() =>
			RundownPlaylists.findOne(
				{
					studioId: props.studioId,
					activationId: { $exists: true },
				},
				{
					fields: {
						_id: 1,
					},
				}
			) as Pick<DBRundownPlaylist, '_id'> | undefined,
		[props.studioId]
	)
	subsReady.push(useSubscription(CorelibPubSub.rundownsInPlaylists, playlist ? [playlist._id] : []))

	const allSubsReady = subsReady.findIndex((ready) => !ready) === -1

	const studio = useTracker(() => UIStudios.findOne(props.studioId), [props.studioId])

	const rundownPlaylist = useTracker(
		() =>
			RundownPlaylists.findOne(
				{
					activationId: { $exists: true },
					studioId: props.studioId,
				},
				{
					projection: {
						trackedAbSessions: 0,
						lastIncorrectPartPlaybackReported: 0,
					},
				}
			) as Omit<DBRundownPlaylist, 'trackedAbSessions'> | undefined,
		[props.studioId]
	)

	return (
		<PrompterStoreProvider>
			<PrompterViewContentWithTranslation
				{...props}
				studio={studio}
				rundownPlaylist={rundownPlaylist}
				subsReady={allSubsReady}
			/>
		</PrompterStoreProvider>
	)
}

interface IPrompterProps {
	rundownPlaylistId: RundownPlaylistId
	config: PrompterConfig
	allowTestingAdlibsToPersist: boolean
}
interface IPrompterTrackedProps {
	prompterData: PrompterData | null
}

interface ScrollAnchor {
	/** offset to use to scroll the anchor. null means "just scroll the anchor into view, best effort" */
	offset: number | null
	anchorId: string
	continuationOfId?: string
}
type PrompterSnapshot = ScrollAnchor[] | null

/** Exported for tests only */
export function Prompter(props: Readonly<PropsWithChildren<IPrompterProps>>): JSX.Element {
	useSubscription(CorelibPubSub.rundownsInPlaylists, [props.rundownPlaylistId])

	const playlist = useTracker(
		() =>
			RundownPlaylists.findOne(props.rundownPlaylistId, {
				fields: {
					_id: 1,
					activationId: 1,
				},
			}) as Pick<DBRundownPlaylist, '_id' | 'activationId'> | undefined,
		[props.rundownPlaylistId]
	)
	const rundownIDs = playlist ? RundownPlaylistCollectionUtil.getRundownUnorderedIDs(playlist) : []
	useSubscriptionIfEnabled(CorelibPubSub.segments, rundownIDs.length > 0, rundownIDs, {})
	useSubscription(CorelibPubSub.uiParts, props.rundownPlaylistId)
	useSubscriptionIfEnabled(CorelibPubSub.uiPartInstances, !!playlist?.activationId, playlist?.activationId ?? null)
	useSubscriptionIfEnabled(CorelibPubSub.uiPieces, rundownIDs.length > 0, rundownIDs, null)
	useSubscriptionIfEnabled(
		CorelibPubSub.uiPieceInstances,
		rundownIDs.length > 0,
		rundownIDs,
		null,
		playlist?.activationId ?? null,
		{ omitTimings: true }
	)
	// the Over/Under chip reads its value from the published timing
	useSubscriptionIfEnabled(CorelibPubSub.playlistTimingState, props.config.showOverUnder, props.rundownPlaylistId)

	const rundowns = useTracker(
		() =>
			Rundowns.find(
				{ playlistId: props.rundownPlaylistId },
				{
					fields: {
						_id: 1,
						showStyleBaseId: 1,
					},
				}
			).fetch() as Pick<Rundown, '_id' | 'showStyleBaseId'>[],
		[props.rundownPlaylistId],
		[]
	)
	useSubscriptions(
		MeteorPubSub.uiShowStyleBase,
		rundowns.map((rundown) => [rundown.showStyleBaseId])
	)

	const nextTrackedProps = useTracker(
		() => PrompterAPI.getPrompterData(props.rundownPlaylistId, props.allowTestingAdlibsToPersist),
		[props.rundownPlaylistId],
		null
	)

	const delayedTrackedProps = useGlobalDelayedTrackerUpdateState(nextTrackedProps)

	return <PrompterContent {...props} prompterData={delayedTrackedProps} />
}

const PrompterContent = withTranslation()(
	class PrompterContent extends React.Component<
		Translated<PropsWithChildren<IPrompterProps> & IPrompterTrackedProps>,
		{}
	> {
		static contextType = PrompterStoreContext
		declare context: PrompterStoreRef

		private _debounceUpdate: NodeJS.Timeout | undefined

		constructor(props: Translated<PropsWithChildren<IPrompterProps> & IPrompterTrackedProps>) {
			super(props)
			this.state = {
				subsReady: false,
			}
		}

		private getReadPosition(): number {
			let readPosition = ((this.props.config.margin || 0) / 100) * window.innerHeight
			switch (this.props.config.marker) {
				case 'top':
				case 'hide':
					break
				case 'center':
					readPosition = window.innerHeight / 2
					break
				case 'bottom':
					readPosition = window.innerHeight - readPosition
					break
			}
			return readPosition
		}

		getScrollAnchors = (): ScrollAnchor[] => {
			const readPosition = this.getReadPosition()

			const useableTextAnchors: (ScrollAnchor & {
				offset: number
			})[] = []
			/** Maps anchorId -> offset */
			const foundScrollAnchors: (ScrollAnchor & {
				/** Positive number. How "good" the anchor is. The anchor with the lowest number will preferred later. */
				distanceToReadPosition: number
			})[] = []

			/*
				In this method, we find anchors in the DOM, so that we (when the content changes)
				can scroll to the same position, keeping the content unchanged, visually.


				We consider the textAnchors to be the best to use (if they are in view), since they
				represent the prompter text - and we want to try to keep that as unchanged as possible.
				If none are to be useable (like if they have been removed during the content change),
				we resort to using the scrollAnchors (Segment and Part names).
			*/

			const windowInnerHeight = window.innerHeight

			// Gather anchors from any text blocks in view:

			for (const textAnchor of document.querySelectorAll<HTMLElement>('.prompter .prompter-line:not(.empty)')) {
				const { top, bottom } = textAnchor.getBoundingClientRect()

				// Is the text block in view?
				if (top <= readPosition && bottom > readPosition) {
					useableTextAnchors.push({
						anchorId: textAnchor.id,
						offset: top,
						continuationOfId: textAnchor.dataset.liveContinuationOf,
					})
				}
			}

			// Also use scroll-anchors (Segment and Part names)

			for (const scrollAnchor of document.querySelectorAll<HTMLElement>('.prompter .scroll-anchor')) {
				const { top, bottom } = scrollAnchor.getBoundingClientRect()

				const distanceToReadPosition = Math.abs(top - readPosition)

				if (top <= windowInnerHeight && bottom > 0) {
					// If the anchor is in view, use the offset to keep it's position unchanged, relative to the viewport
					foundScrollAnchors.push({
						anchorId: scrollAnchor.id,
						distanceToReadPosition,
						offset: top,
						continuationOfId: scrollAnchor.dataset.liveContinuationOf,
					})
				} else {
					// If the anchor is not in view, set the offset to null, this will cause the view to
					// jump so that the anchor will be in view.
					foundScrollAnchors.push({
						anchorId: scrollAnchor.id,
						distanceToReadPosition,
						offset: null,
						continuationOfId: scrollAnchor.dataset.liveContinuationOf,
					})
				}
			}

			// Sort text anchors, topmost first:
			const sortedTextAnchors = useableTextAnchors.sort((a, b) => {
				return a.offset - b.offset
			})

			// Sort, smallest distanceToReadPosition first:
			const sortedScrollAnchors = foundScrollAnchors.sort((a, b) => {
				return a.distanceToReadPosition - b.distanceToReadPosition
			})

			// Prioritize the text anchors, then the scroll anchors:
			return [...sortedTextAnchors, ...sortedScrollAnchors]
		}

		private restoreScrollAnchor = (scrollAnchors: ScrollAnchor[] | null) => {
			if (scrollAnchors === null) return
			if (!scrollAnchors.length) return

			const readPosition = this.getReadPosition()

			// Go through the anchors and use the first one that we find:
			for (const scrollAnchor of scrollAnchors) {
				// if there is a live continuation of this anchor (or anchor that this anchor continues), it should be prioritized over the actual anchor, which now likely is empty
				let anchor = document.querySelector(
					`[data-live-continuation-of="${scrollAnchor.continuationOfId || scrollAnchor.anchorId}"]`
				)
				// in case the anchor is already a continuation, but the script returned to its original part:
				if (!anchor && scrollAnchor.continuationOfId) {
					anchor = document.getElementById(scrollAnchor.continuationOfId)
				}
				// in case of a regular anchor:
				if (!anchor && !scrollAnchor.continuationOfId) {
					anchor = document.getElementById(scrollAnchor.anchorId)
				}

				if (!anchor) continue

				const { top } = anchor.getBoundingClientRect()

				if (scrollAnchor.offset !== null) {
					if (this.props.config.debug)
						logger.debug(
							`Selected anchor ${scrollAnchor.anchorId} as anchor element in view, restoring position ${scrollAnchor.offset}`
						)

					window.scrollBy({
						top: top - scrollAnchor.offset,
						behavior: 'instant',
					})
					// We've scrolled, exit the function!
					return
				} else {
					if (this.props.config.debug)
						logger.debug(`Selected anchor ${scrollAnchor.anchorId} as anchor element outside of view, jumping to it`)

					// Note: config.margin does not have to be taken into account here,
					// the css margins magically does it for us.
					window.scrollBy({
						top: top - readPosition,
						behavior: 'instant',
					})
					// We've scrolled, exit the function!
					return
				}
			}
			// None of the anchors where found at this point.

			logger.error(
				`Read anchor could not be found after update: ${scrollAnchors
					.slice(0, 10)
					.map((sa) => `"${sa.anchorId}" (offset: ${sa.offset}, continuationOfId: ${sa.continuationOfId})`)
					.join(', ')}`
			)

			// TODO: In the past 4 months this has been here, this hasn't logged a single line, should we keep it?
			// Below is for troubleshooting, see if the anchor is in prompterData:
			if (!this.props.prompterData) {
				logger.error(`Read anchor troubleshooting: no prompterData`)
				return
			}

			// TODO: In The 4 months this has been here (2024/09/19), not a single log line was recorded
			// - does this still make sense?
			for (const scrollAnchor of scrollAnchors) {
				for (const rundown of this.props.prompterData.rundowns) {
					for (const segment of rundown.segments) {
						if (scrollAnchor.anchorId === `segment_${segment.id}`) {
							logger.error(`Read anchor troubleshooting: segment "${segment.id}" was found in prompterData!`)
							return
						}

						for (const part of segment.parts) {
							if (scrollAnchor.anchorId === `partInstance_${part.id}`) {
								logger.error(`Read anchor troubleshooting: part "${part.id}" was found in prompterData!`)
								return
							}

							for (const piece of part.pieces) {
								if (scrollAnchor.anchorId === `line_${piece.id}`) {
									logger.error(`Read anchor troubleshooting: piece "${piece.id}" was found in prompterData!`)
									return
								}
							}
						}
					}
				}
			}
		}

		shouldComponentUpdate(nextProps: Translated<IPrompterProps & IPrompterTrackedProps>): boolean {
			const { prompterData } = this.props
			const { prompterData: nextPrompterData } = nextProps

			const hasPrompterText = (piece: PrompterDataPiece) => {
				const prompterText = piece.formattedText ?? piece.text
				return prompterText !== undefined && prompterText !== ''
			}

			const getPrompterPieceIds = (data: PrompterData | null): PieceId[] => {
				if (!data) return []

				return _.compact(
					data.rundowns.flatMap((rundown) =>
						rundown.segments.flatMap((segment) =>
							segment.parts.flatMap((part) =>
								// collect all the PieceId's of all the non-empty pieces of script
								part.pieces.map((dataPiece) => (hasPrompterText(dataPiece) ? dataPiece.id : null))
							)
						)
					)
				)
			}

			const currentPrompterPieces = getPrompterPieceIds(prompterData)
			const nextPrompterPieces = getPrompterPieceIds(nextPrompterData)

			// Flag for marking that a Piece is going missing during the update (was present in prompterData
			// no longer present in nextPrompterData)
			let missingPiece = false
			for (const pieceId of currentPrompterPieces) {
				if (!nextPrompterPieces.includes(pieceId)) {
					missingPiece = true
					break
				}
			}

			// Default delay for updating the prompter (for providing stability/batching the updates)
			let delay = DEFAULT_UPDATE_THROTTLE
			// If a Piece has gone missing, delay the update by up to 2 seconds, so that it has a chance to stream in.
			// When the Piece streams in, shouldComponentUpdate will run again, and then, if the piece is available
			// we will use the shorter value and update sooner
			if (missingPiece) delay = PIECE_MISSING_UPDATE_THROTTLE
			clearTimeout(this._debounceUpdate)
			this._debounceUpdate = setTimeout(() => this.forceUpdate(), delay)
			return false
		}

		forceUpdate(callback?: () => void): void {
			if (this.context.current.isFrozen) {
				clearTimeout(this._debounceUpdate)
				this._debounceUpdate = setTimeout(() => this.forceUpdate(), FROZEN_UPDATE_THROTTLE)
				return
			}
			super.forceUpdate(callback)
		}

		getSnapshotBeforeUpdate(): PrompterSnapshot {
			return this.getScrollAnchors()
		}

		componentDidUpdate(
			_prevProps: Readonly<Translated<PropsWithChildren<IPrompterProps> & IPrompterTrackedProps>>,
			_prevState: Readonly<{}>,
			snapshot: PrompterSnapshot
		) {
			this.restoreScrollAnchor(snapshot)
		}

		private getPartStatus(prompterData: PrompterData, part: PrompterDataPart) {
			if (prompterData.currentPartInstanceId === part.partInstanceId) {
				return 'live'
			} else if (prompterData.nextPartInstanceId === part.partInstanceId) {
				return 'next'
			} else {
				return null
			}
		}

		private renderPrompterData(prompterData: PrompterData) {
			const { t } = this.props

			const lines: React.ReactNode[] = []
			let hasInsertedScript = false

			for (const rundown of prompterData.rundowns) {
				if (prompterData.rundowns.length > 1) {
					lines.push(
						<div
							id={`rundown_${rundown.id}`}
							data-obj-id={rundown.id}
							key={'rundown_' + rundown.id}
							className={ClassNames('prompter-rundown')}
						>
							{rundown.title || 'N/A'}
						</div>
					)
				}

				for (const segment of rundown.segments) {
					if (segment.parts.length === 0) {
						return
					}

					let pieceIdToHideScript: PieceId | undefined
					const partStatuses = segment.parts.map((part) => this.getPartStatus(prompterData, part))

					lines.push(
						<div
							id={`segment_${segment.id}`}
							data-obj-id={segment.id}
							key={'segment_' + segment.id}
							className={ClassNames('prompter-segment', 'scroll-anchor', partStatuses[0])}
						>
							{segment.title || 'N/A'}
						</div>
					)

					hasInsertedScript = true

					for (let i = 0; i < segment.parts.length; i++) {
						const part = segment.parts[i]

						const firstPiece = part.pieces[0]
						if (
							firstPiece &&
							firstPiece.continuationOf &&
							partStatuses[i] === 'live' &&
							firstPiece.startPartId &&
							segment.parts.find((part) => part.id === firstPiece.startPartId)
						) {
							// the i-th part is live and has taken over the infinite script from the start part,
							// therefore we need to hide the script from the start part
							pieceIdToHideScript = firstPiece.continuationOf
							break
						}
					}

					for (const part of segment.parts) {
						const partStatus = this.getPartStatus(prompterData, part)
						const firstPiece = part.pieces[0]
						const continuesFromPart = firstPiece?.continuationOf && firstPiece.startPartId
						lines.push(
							<div
								id={`part_${part.id}`}
								data-obj-id={segment.id + '_' + part.id}
								data-part-instance-id={part.partInstanceId}
								data-live-continuation-of={
									partStatus === 'live' && continuesFromPart ? `part_${continuesFromPart}` : undefined
								}
								key={'part_' + part.id}
								className={ClassNames('prompter-part', 'scroll-anchor', partStatus)}
							>
								{part.title || 'N/A'}
							</div>
						)

						for (const line of part.pieces) {
							const isFormatted = line.formattedText !== undefined
							let text = (isFormatted ? line.formattedText : line.text) || ''
							if (line.id === pieceIdToHideScript) {
								text = ''
							}
							if (line.continuationOf && partStatus !== 'live') {
								// if a continuation is not in a live part, it should not display its text
								text = ''
							}

							lines.push(
								<div
									id={`line_${line.id}`}
									data-obj-id={segment.id + '_' + part.id + '_' + line.id}
									key={'line_' + part.id + '_' + segment.id + '_' + line.id}
									data-live-continuation-of={
										partStatus === 'live' && line.continuationOf ? `line_${line.continuationOf}` : undefined
									}
									className={ClassNames('prompter-line', {
										'add-blank': this.props.config.addBlankLine,
										empty: !text,
										[PIECE_CONTINUATION_CLASS]: line.continuationOf,
										'script-text-formatted': isFormatted,
									})}
								>
									{isFormatted ? <MdDisplay source={text} /> : text}
								</div>
							)
						}
					}
				}
			}

			if (hasInsertedScript) {
				lines.push(
					<div key="end-of-script" className="prompter-break end">
						—{t('End of script')}—
					</div>
				)
			}

			return lines
		}
		render(): JSX.Element {
			if (!this.props.prompterData) {
				return (
					<div className="prompter prompter--loading">
						<Spinner />
					</div>
				)
			}

			return (
				<div
					className={ClassNames(
						'prompter',
						this.props.config.mirror ? 'mirror' : undefined,
						this.props.config.mirrorv ? 'mirrorv' : undefined,
						this.props.config.controlButtons ? 'show-cursor' : undefined
					)}
					style={{
						fontSize: this.props.config.fontSize ? this.props.config.fontSize + 'vh' : undefined,
					}}
				>
					{this.props.children}

					<div className="overlay-fix">
						<div
							className={'read-marker ' + (!this.props.config.showMarker ? 'hide' : this.props.config.marker || 'hide')}
						></div>

						<div
							className="indicators"
							style={{
								marginTop: this.props.config.margin ? `${this.props.config.margin}vh` : undefined,
								marginLeft: this.props.config.margin ? `${this.props.config.margin}vw` : undefined,
								marginRight: this.props.config.margin ? `${this.props.config.margin}vw` : undefined,
								fontSize: (this.props.config.fontSize ?? 0) > 12 ? `12vmin` : undefined,
							}}
						>
							<div className="take-indicator hidden"></div>
							<div className="next-indicator hidden"></div>
						</div>
					</div>
					{this.props.config.controlButtons && (
						<PrompterControlButtons
							playlistId={this.props.rundownPlaylistId}
							t={this.props.t}
							controlButtons={this.props.config.controlButtons}
						/>
					)}
					<div
						className="prompter-display"
						style={{
							paddingLeft: this.props.config.margin ? this.props.config.margin + 'vw' : undefined,
							paddingRight: this.props.config.margin ? this.props.config.margin + 'vw' : undefined,
							paddingTop:
								this.props.config.marker === 'center'
									? '50vh'
									: this.props.config.marker === 'bottom'
										? '100vh'
										: this.props.config.margin
											? this.props.config.margin + 'vh'
											: undefined,
							paddingBottom:
								this.props.config.marker === 'center'
									? '50vh'
									: this.props.config.marker === 'top'
										? '100vh'
										: this.props.config.margin
											? this.props.config.margin + 'vh'
											: undefined,
						}}
					>
						<div className="prompter-break begin">{this.props.prompterData.title}</div>

						{this.renderPrompterData(this.props.prompterData)}
					</div>
				</div>
			)
		}
	}
)
