---
sidebar_position: 13
---

# User Notes

Blueprints can show notes to users about problems or information in the rundown. A note has a `localId`, a severity, a message, and optionally a list of places to display it.

```typescript
import { NoteDisplayTarget, NoteSeverity } from '@sofie-automation/blueprints-integration'

context.notifyUserNote({
	localId: 'missing-graphic',
	severity: NoteSeverity.WARNING,
	message: { key: 'The graphic for {{name}} is missing', args: { name: 'Headline' } },
	display: [NoteDisplayTarget.NotificationCenter, NoteDisplayTarget.SegmentHeader],
})
```

`notifyUserError`, `notifyUserWarning` and `notifyUserInfo` are deprecated. They create a note with a `null` `localId`, shown in the notification center.

## Choosing a `localId`

A note is always regenerated with whatever produced it. For example, notes from `getSegment` are replaced on the next ingest of the Segment, with or without a `localId`. The `localId` decides whether other note sources, such as playout, can reference this note.

A `localId` is scoped to the Segment, not to a Part or PartInstance. A note with the same `localId` from any Part or PartInstance in the Segment replaces it.

Give a note a `localId` when:

- a note from playout should replace or hide it, for example once an operator has fixed the problem
- a note from playout should last for its PartInstance, rather than until the next call of the same method

Use `null` when the note only reports on the call that adds it. Sofie then generates an id from the message, so the same message on the same Part is shown once.

|                              | With a `localId`                                             | With `localId: null`                                                                |
| ---------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| From `getSegment`            | Replaced on the next ingest of the Segment                   | Replaced on the next ingest of the Segment                                          |
| From playout                 | Lasts for its PartInstance, until removed or reset           | Replaced by the next call of the same method. From adlib actions, lasts until reset |
| Replaced by                  | A note or suppression with the same `localId` in the Segment | A note with the same message on the same Part                                       |
| Can be suppressed or removed | Yes                                                          | No                                                                                  |

## Display targets

`display` lists where the note is shown:

- `NoteDisplayTarget.NotificationCenter`: the notification center, and the warning and error counts in the segment header. This is the default when `display` is not set.
- `NoteDisplayTarget.SegmentHeader`: as text in the segment header, under the segment name.

An empty array shows the note nowhere in the UI. It is still published to the Live Status Gateway.

## Where notes come from

Notes about a Segment or its Parts can come from two places, and they last for different times.

**Ingest.** Notes added in `getSegment` belong to the Segment, or to a Part when `partExternalId` matches one of the returned Parts. They stay until the Segment is regenerated.

**Playout.** Notes with a `localId` added during `onTake`, `onSetAsNext`, adlib actions or `syncIngestUpdateToPartInstance` belong to a PartInstance, which decides how long they last: until they are removed, or until the PartInstance is reset or removed. Taking another Part does not remove them.

They still apply to the whole Segment. A newer note or suppression with the same `localId` from another PartInstance in the Segment replaces them. If that one is removed or reset, they are shown again.

| Context                          | PartInstance used by default                  |
| -------------------------------- | --------------------------------------------- |
| Adlib actions                    | The current PartInstance, or the next if none |
| `onTake`                         | The PartInstance being taken                  |
| `onSetAsNext`                    | The next PartInstance                         |
| `syncIngestUpdateToPartInstance` | The PartInstance being updated                |

In adlib actions, `onTake` and `onSetAsNext`, the `part: 'current' | 'next'` parameter selects a different PartInstance. If there is no such PartInstance, the call throws.

## Replacing notes

Notes with the same `localId` in the same Segment replace each other, so only one is shown. When there are several:

1. A note from playout replaces a note from ingest.
2. Between notes from playout, the most recently set wins. If notes on different PartInstances are set at the same time, the one on the later PartInstance wins.
3. Between notes from ingest, the last one added wins. Sofie logs a warning and keeps only that note.

This applies across the Segment: a note from one Part or PartInstance replaces one with the same `localId` on another. Choose ids which describe what the note is about, such as `missing-graphic`, rather than where it came from.

Notes with `localId: null` are given one from their message. They only replace a note with the same message on the same Part. At ingest, Sofie also logs a warning for these duplicates. `localId`s starting with `auto:` are reserved for this.

`notifyUserNote` throws if the `localId` is empty or starts with `auto:`. In `getSegment`, if the blueprint does not catch this, the Segment fails to generate, and shows an error in place of its Parts. This is the same as any other error in `getSegment`. It means a mistake in a `localId` is noticed, instead of quietly changing which notes replace each other.

Notes generated by Sofie itself, such as a Part being invalid or a Segment being deleted in the NRCS, are never replaced.

### Hiding and restoring notes

During playout, blueprints can also:

- `suppressUserNote(localId)`: hide the note with this `localId` in the Segment, including one from ingest. The suppression follows the same rules as a note, so it lasts for its PartInstance and the most recently set note or suppression wins.
- `removeUserNote(localId)`: remove the note or suppression this PartInstance set with this `localId`. Any note from ingest, or from another PartInstance, becomes visible again.

```typescript
// In an adlib action: the operator has fixed the graphic
context.suppressUserNote('missing-graphic')

// Later: show the note from ingest again
context.removeUserNote('missing-graphic')
```

## Live Status Gateway

The `notifications` topic publishes the notes after replacement, with the same result as the UI. Notes for a Segment have a `segment` target, and notes for a Part have a `part` target. Notes from playout also include the `partInstanceId`. Each note includes its `display` targets.
