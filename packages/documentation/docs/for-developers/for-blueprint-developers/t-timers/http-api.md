---
title: HTTP API
sidebar_position: 5
---

# HTTP API

External systems can control T-timers through the Sofie [REST API](../../../user-guide/features/api.md), at `/api/v1.0`.
The endpoints call the same methods as blueprints do, described in [Starting Timers](./starting-timers.md), [Modes and State](./modes-and-state.mdx) and [Projections](./projections.mdx).
The full specification is the generated [OpenAPI schema](https://github.com/Sofie-Automation/sofie-core/blob/main/packages/openapi/src/generated/openapi.yaml) in the Sofie repository.

To read timers, use the [Live Status Gateway](./starting-timers.md#in-the-live-status-gateway).

## Endpoints

All endpoints are `POST` requests to `/api/v1.0/playlists/{playlistId}/t-timers/{timerIndex}/`, followed by:

| Path                    | Blueprint method           | Body                                               |
| ----------------------- | -------------------------- | -------------------------------------------------- |
| `countdown`             | `startCountdown()`         | `duration` (required), `stopAtZero`, `startPaused` |
| `free-run`              | `startFreeRun()`           | `startPaused`                                      |
| `pause`                 | `pause()`                  | None                                               |
| `resume`                | `resume()`                 | None                                               |
| `restart`               | `restart()`                | None                                               |
| `projected/clear`       | `clearProjected()`         | None                                               |
| `projected/anchor-part` | `setProjectedAnchorPart()` | `partId` or `externalId`                           |
| `projected/time`        | `setProjectedTime()`       | `time` (required), `paused`                        |
| `projected/duration`    | `setProjectedDuration()`   | `duration` (required), `paused`                    |

`timerIndex` is `1`, `2` or `3`.

```sh
curl -X POST http://localhost:3000/api/v1.0/playlists/<playlistId>/t-timers/1/countdown \
	-H 'Content-Type: application/json' \
	-d '{ "duration": 300, "stopAtZero": true }'
```

## Differences from the blueprint methods

| Value                           | HTTP API        | Blueprint method |
| ------------------------------- | --------------- | ---------------- |
| `countdown` `duration`          | Seconds         | Milliseconds     |
| `countdown` `stopAtZero`        | Default `false` | Default `true`   |
| `projected/time` `time`         | Milliseconds    | Milliseconds     |
| `projected/duration` `duration` | Milliseconds    | Milliseconds     |

The HTTP API can't:

- start a time-of-day timer;
- set a timer's label;
- change a countdown with `setDuration()`;
- clear a timer.

### Anchor part

`projected/anchor-part` takes either `partId` or `externalId`.
If both are given, `externalId` is tried first.
A `partId` that doesn't match a part ID is also tried as an `externalId`.
If no part matches, the request succeeds and nothing changes.

## Responses

| Status | When                                                                                                 |
| ------ | ---------------------------------------------------------------------------------------------------- |
| `200`  | The request was carried out                                                                          |
| `400`  | `timerIndex` isn't `1`, `2` or `3`, or `projected/anchor-part` has neither `partId` nor `externalId` |
| `404`  | The playlist doesn't exist                                                                           |
| `500`  | The method threw, for example for a countdown `duration` of zero or less                             |

An error response has a JSON body with `status` and `message`.

`pause`, `resume` and `restart` don't report whether anything changed.
They return `200` even when the blueprint method would return `false`, for example for an unset timer or a time-of-day timer.
