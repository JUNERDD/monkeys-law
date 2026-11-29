"""Compare macOS Chromium presentation estimates with sampled game-window pixels."""

import argparse
from bisect import bisect_left, bisect_right
from collections import Counter
import csv
import json
import math
from pathlib import Path
from typing import NamedTuple, Optional

from viz_feedback import display_groups


class Window(NamedTuple):
    start: int
    end: int
    scene: str


class Sample(NamedTuple):
    time: int
    status: int
    pixels: Optional[int]
    continuous: bool


def stats(values, observed=False):
    values = sorted(values)
    return {"n": len(values), "p99Ms": values[math.ceil(.99 * len(values)) - 1] / 1000 if values else None,
            "maxMs": values[-1] / 1000 if values else None,
            "over100ms": sum(v > 100_000 for v in values) if values or observed else None}


def combat_windows(raw, existing):
    if existing is not None:
        return [Window(math.ceil(r["start"] * 1000), math.ceil(r["end"] * 1000), r["scene"]) for r in existing]
    indices = {name: i for i, name in enumerate(raw["fields"]["snaps"])}
    fields = ["arrival", "tick", "phase", "zone", "lifecycle", "aliveEnemies", "aliveBoss"]
    if any(name not in indices for name in fields):
        raise ValueError("Need activeRanges in the pace report or explicit live-target snapshot fields")
    previous = None
    windows = []
    notes = {name: t for t, name in raw.get("notes", [])}
    for row, following in zip(raw["snaps"], raw["snaps"][1:]):
        t, tick, phase, zone, life, enemies, boss = [row[indices[k]] for k in fields]
        end = math.ceil(min(following[indices["arrival"]], notes.get("end-round", math.inf)) * 1000)
        start = math.ceil(t * 1000)
        if phase != "ROUND_ACTIVE" or life != "ALIVE" or enemies <= 0 or t < notes.get("start-round", -math.inf):
            previous = None
            continue
        if end <= start:
            continue
        same = previous and previous[:2] == (zone, boss) and previous[2] <= tick <= previous[2] + 1
        scene = "boss" if boss else "wave"
        if same and windows[-1].end == start:
            windows[-1] = Window(windows[-1].start, end, scene)
        else:
            windows.append(Window(start, end, scene))
        previous = (zone, boss, tick)
    return windows


def read_screen(path, offset, max_step):
    samples = []
    with path.open(newline="") as f:
        for line_no, row in enumerate(csv.reader(f), 1):
            if not row:
                continue
            try:
                t, _arrival, status, crc, file_offset = map(int, row)
            except ValueError:
                return samples, f"Invalid screen CSV row {line_no}"
            t -= offset
            prev = samples[-1] if samples else None
            if prev and t < prev.time:
                return samples, f"Screen displayTime goes backwards on row {line_no}"
            continuous = bool(prev and 0 < t - prev.time <= max_step and prev.pixels is not None and status != 4)
            # Complete/started are pixel-bearing. A zero hash without saved pixels is
            # ambiguous in the exporter. Idle explicitly means no new display image.
            if status in (0, 4) and (crc != 0 or file_offset >= 0):
                pixels = crc
            elif status == 1 and continuous:
                pixels = prev.pixels
            else:
                pixels = None
            samples.append(Sample(t, status, pixels, continuous and pixels is not None))
    return samples, None


def window_evidence(samples, times, start, end):
    left = max(0, bisect_right(times, start) - 1)
    right = bisect_left(times, end) + 1
    if start == end:
        return [], [], []
    edges = []
    gaps = []
    cursor = start
    for a, b in zip(samples[left:right], samples[left + 1:right]):
        lo, hi = max(start, a.time), min(end, b.time)
        if hi <= lo or not b.continuous:
            continue
        if lo > cursor:
            gaps.append((cursor, lo))
        edges.append((a, b))
        cursor = hi
    if cursor < end:
        gaps.append((cursor, end))
    inside = samples[bisect_left(times, start):bisect_right(times, end)]
    return inside, edges, gaps


def screen_scene(windows, samples, times):
    acquired, changes, holds, missing = [], [], [], []
    count = Counter()
    edge_count = covered = 0
    for w in windows:
        inside, edges, gaps = window_evidence(samples, times, w.start, w.end)
        inside = [r for r in inside if r.time < w.end]
        acquired.extend(b.time - a.time for a, b in zip(inside, inside[1:]) if b.time > a.time)
        count.update(r.status for r in inside)
        missing.extend(gaps)
        last = anchor = None
        for a, b in edges:
            covered += min(w.end, b.time) - max(w.start, a.time)
            if a.time < w.start or b.time >= w.end:
                continue
            edge_count += 1
            if last != a:
                if last and last.time > anchor.time:
                    holds.append(last.time - anchor.time)
                anchor = a
            if a.pixels != b.pixels:
                changes.append(b.time - anchor.time)
                if a.time > anchor.time:
                    holds.append(a.time - anchor.time)
                anchor = b
            last = b
        if last and last.time > anchor.time:
            holds.append(last.time - anchor.time)
    eligible = sum(w.end - w.start for w in windows)
    quality = "no-live-combat" if not eligible else "unavailable" if not covered else "partial" if missing else "complete"
    def reason(a, b):
        if not times:
            return "no-samples"
        if b <= times[0]:
            return "before-screen-capture"
        if a >= times[-1]:
            return "after-screen-capture"
        rows = samples[bisect_left(times, a):bisect_right(times, b)]
        if any(s.pixels is None or s.status == 4 for s in rows):
            return "missing-pixels-or-stream-interruption"
        return "missing-display-samples"

    return {"coverage": quality, "eligibleMs": eligible / 1000, "observedMs": covered / 1000,
            "unobserved": [{"startMs": a / 1000, "endMs": b / 1000, "reason": reason(a, b)} for a, b in missing],
            "statusCounts": dict(count), "sampleIntervals": stats(acquired),
            "observedPixelIntervals": edge_count, "playfieldChangeIntervals": stats(changes, edge_count > 0),
            "repeatedPixelSpans": stats(holds, edge_count > 0)}


def compare_interval(samples, times, start, end):
    inside, _, gaps = window_evidence(samples, times, start, end)
    pixels = [(r.time, r.pixels) for r in inside if r.pixels is not None]
    observed = end - start - sum(b - a for a, b in gaps)
    if not observed:
        state = "unavailable"
    elif gaps:
        state = "incomplete"
    elif len({t for t, crc in pixels}) < 2:
        state = "too-few-pixel-samples"
    elif len({crc for t, crc in pixels if t < end}) > 1:
        state = "playfield-changed-before-end"
    elif len({crc for t, crc in pixels}) > 1:
        state = "change-at-end-only"
    else:
        state = "same-sampled-playfield"
    return {"observation": state, "observedMs": observed / 1000, "sampleCount": len(pixels),
            "distinctPlayfieldHashes": len({crc for t, crc in pixels})}


def analyze(raw, pace, trace, screen, hz):
    if not math.isfinite(hz) or hz <= 0:
        raise ValueError("Refresh rate must be positive and finite")
    if raw["label"] != pace["label"] or not any(t["fname"] == pace["file"] for t in raw["traces"]):
        raise ValueError("Round and pace report describe different recordings")
    clock, pipeline = pace["clock"], pace["pipeline"]
    offset = round(clock["offsetUs"])
    limit = 1_500_000 / hz
    windows = combat_windows(raw, pipeline.get("activeRanges"))
    if any(w.scene not in ("wave", "boss") or w.end <= w.start for w in windows) or any(
            b.start < a.end for a, b in zip(windows, windows[1:])):
        raise ValueError("Active combat ranges must be ordered, nonoverlapping wave/boss intervals")
    screen_state = "missing"
    screen_issue = None
    window_identity = None
    samples = []
    if screen and screen.is_file():
        samples, screen_issue = read_screen(screen, offset, limit)
        screen_state = "truncated" if screen_issue else "recorded" if samples else "empty"
        metadata = screen.with_suffix(".json")
        if metadata.is_file():
            try:
                info = json.loads(metadata.read_bytes())
                window_identity = {k: info[k] for k in ("pid", "window", "display", "width", "height") if k in info}
            except (ValueError, TypeError):
                window_identity = {"error": "Invalid screen capture metadata"}
    times = [s.time for s in samples]
    source = "pace-summary-only"
    groups = {}
    if trace and trace.is_file():
        if trace.name != pace["file"]:
            raise ValueError("Trace filename does not match the selected clip")
        try:
            groups = display_groups(trace, clock["renderer"], pace["layer"])
        except (EOFError, OSError, ValueError, KeyError) as err:
            source = f"incomplete trace: {err}"
        else:
            source = "raw-game-display-ids" if groups else "no-game-display-feedback"
    page_groups = {t - offset: ids for t, ids in groups.items()}
    details = []
    scene_reports = {}
    # Use the original report's scoped stats and exclusions. Enriched reports carry
    # all >=24.5 ms intervals; older reports only preserve >=49.9 ms and the worst three.
    reported = pipeline.get("twoRefreshIntervals")
    if reported is None:
        reported = pipeline.get("slowIntervals", []) + [
            i for scene in ("wave", "boss") for i in pipeline["scopes"][scene]["slowest"]]
    candidates = {(round(i["start"] * 1000), round(i["end"] * 1000)): i["scene"] for i in reported
                  if i["ms"] >= 24.5}
    for scene in ("wave", "boss"):
        eligible = [w for w in windows if w.scene == scene]
        old = pipeline["scopes"][scene]["all"]
        scene_reports[scene] = {
            "chromiumPredicted": {"n": old["n"], "maxMs": old["max"], "p99Ms": old["p99"],
                                  "over100ms": old["gt100"] if old["n"] else None},
            "windowServer": screen_scene(eligible, samples, times),
        }
    pairing = pace.get("pipelinePairing", {})
    intact = (pipeline["coverage"].get("reportedTraceDataLoss") is False
              and all(pairing.get(k) == 0 for k in ("unmatchedBegins", "unmatchedEnds", "replacedBegins")))
    for (start, end), scene in sorted(candidates.items()):
        ids = page_groups.get(end)
        details.append({"scene": scene, "startMs": start / 1000, "endMs": end / 1000,
                        "predictedGapMs": (end - start) / 1000,
                        "immediateZeroIntervals": len(ids) - 1 if ids and intact else None,
                        "displayIdsAtEnd": ids, "window": compare_interval(samples, times, start, end)})
    return {"label": raw["label"], "seed": raw.get("seed"), "refreshHz": hz,
            "chromiumFeedbackDetail": source, "chromiumCoverage": pipeline["coverage"],
            "chromiumReporterPairing": pace.get("pipelinePairing"),
            "gapListCoverage": ("all predicted intervals >=24.5 ms" if "twoRefreshIntervals" in pipeline
                                else "legacy report: intervals >=49.9 ms and up to three slowest per scene"),
            "screenCapture": screen_state, "screenCaptureIssue": screen_issue,
            "screenFile": screen.name if screen else None,
            "screenWindow": window_identity,
            "firstScreenPageMs": times[0] / 1000 if times else None,
            "lastScreenPageMs": times[-1] / 1000 if times else None,
            "scenes": scene_reports, "predictedGapComparisons": details}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("round", type=Path, help="JSON with game snapshots and trace manifest")
    parser.add_argument("pace", type=Path, help="matching pace JSON with page-clock alignment")
    parser.add_argument("--trace", type=Path, help="defaults to the named trace beside the round")
    parser.add_argument("--screen", type=Path, help="defaults to screen-<label>.csv beside the round")
    parser.add_argument("--hz", type=float, default=60, help="nominal sample rate for detecting unobserved refreshes")
    args = parser.parse_args()
    raw = json.loads(args.round.read_bytes())
    pace = json.loads(args.pace.read_bytes())
    result = analyze(raw, pace, args.trace or args.round.parent / pace["file"],
                     args.screen or args.round.parent / f"screen-{raw['label']}.csv", args.hz)
    print(json.dumps(result, indent=2, allow_nan=False))
