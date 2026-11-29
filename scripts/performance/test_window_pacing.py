import gzip
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from window_pacing import Window, analyze, combat_windows, compare_interval, read_screen, screen_scene, stats
from viz_feedback import display_groups


class PacingTest(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.csv = self.root / "screen.csv"

    def screen(self, entries):
        self.csv.write_text("".join(f"{t},{t + 10},{status},{crc},-1\n" for t, status, crc in entries))
        samples, issue = read_screen(self.csv, 0, 25000)
        self.assertIsNone(issue)
        return samples, [r.time for r in samples]

    def test_prediction_with_two_distinct_swaps_at_one_stamp(self):
        trace = self.root / "trace.json.gz"
        ids = [2**62 + 1, 2**62 + 1, 2**62 + 2]
        events = []
        for i, display_id in enumerate(ids):
            info = {"layer_tree_host_id": 2, "state": "STATE_PRESENTED_PARTIAL" if i == 1 else "STATE_PRESENTED_ALL",
                    "display_trace_id": display_id}
            event = {"name": "PipelineReporter", "pid": 12, "id2": {"local": str(i)}}
            events.extend([dict(event, ts=i, ph="b", args={"frame_reporter": info}),
                           dict(event, ts=33333, ph="e", args={})])
        # CDP appends its metadata envelope to the final event.
        with gzip.open(trace, "wt") as f:
            f.write('{"traceEvents":[\n' + ",\n".join(map(json.dumps, events)) + '],"metadata":\n{}}')
        raw = {"label": "sample", "traces": [{"fname": trace.name}]}
        summary = {"all": {"n": 1, "max": 33.333, "p99": 33.333, "gt100": 0}}
        pipeline = {"scopes": {"boss": summary, "wave": summary}, "coverage": {"reportedTraceDataLoss": False},
                    "twoRefreshIntervals": [{"start": 0, "end": 33.333, "ms": 33.333, "scene": "boss"}],
                    "activeRanges": [{"start": 0, "end": 50, "scene": "boss"}]}
        pace = {"label": "sample", "file": trace.name, "layer": 2, "pipeline": pipeline,
                "pipelinePairing": {"unmatchedBegins": 0, "unmatchedEnds": 0, "replacedBegins": 0},
                "clock": {"renderer": 12, "offsetUs": 0}}
        self.screen([(0, 4, 2), (16667, 0, 3), (33333, 0, 4), (50000, 0, 5)])
        gap = analyze(raw, pace, trace, self.csv, 60)["predictedGapComparisons"][0]
        self.assertEqual(gap["immediateZeroIntervals"], 1)
        self.assertEqual(gap["displayIdsAtEnd"], [str(ids[0]), str(ids[2])])
        self.assertEqual(gap["window"]["observation"], "playfield-changed-before-end")
        for document in (json.dumps({"traceEvents": events}), json.dumps(events, indent=2)):
            trace.write_bytes(gzip.compress(document.encode()))
            self.assertEqual(display_groups(trace, 12, 2)[33333], gap["displayIdsAtEnd"])
        samples, times = self.screen([(0, 4, 2), (16667, 1, 0), (33333, 0, 3)])
        self.assertEqual(compare_interval(samples, times, 0, 33333)["observation"], "change-at-end-only")
        pipeline["coverage"]["reportedTraceDataLoss"] = True
        self.assertIsNone(analyze(raw, pace, trace, self.csv, 60)["predictedGapComparisons"][0]["immediateZeroIntervals"])
        trace.write_bytes(gzip.compress(b'{"traceEvents":[\n'))
        self.assertIn("incomplete trace", analyze(raw, pace, trace, self.csv, 60)["chromiumFeedbackDetail"])
        trace.unlink()
        self.csv.unlink()
        result = analyze(raw, pace, trace, self.csv, 60)
        self.assertIsNone(result["predictedGapComparisons"][0]["immediateZeroIntervals"])
        self.assertEqual(result["scenes"]["boss"]["windowServer"]["coverage"], "unavailable")
        self.assertIsNone(result["scenes"]["boss"]["windowServer"]["repeatedPixelSpans"]["over100ms"])

    def test_sampling_gap_splits_unchanged_pixels_and_counts_tail_as_unknown(self):
        samples, times = self.screen([(0, 0, 3), (16667, 1, 0), (133333, 0, 3),
                                      (150000, 0, 4), (166667, 3, 0), (183333, 4, 7)])
        result = screen_scene([Window(0, 210000, "boss")], samples, times)
        self.assertEqual(result["coverage"], "partial")
        self.assertEqual(result["sampleIntervals"]["over100ms"], 1)
        self.assertEqual(result["repeatedPixelSpans"]["maxMs"], 16.667)
        self.assertEqual(result["playfieldChangeIntervals"]["over100ms"], 0)
        self.assertEqual(compare_interval(samples, times, 10000, 140000)["observation"], "incomplete")
        self.assertEqual(compare_interval(samples, times, 200000, 220000)["observation"], "unavailable")

    def test_terminal_unchanged_run_and_strict_threshold(self):
        for length, expected in [(100000, 0), (110000, 1)]:
            samples, times = self.screen([(0, 4, 123)] + [(t, 1, 0) for t in range(10000, length + 1, 10000)])
            result = screen_scene([Window(0, length + 1, "wave")], samples, times)
            self.assertEqual(result["repeatedPixelSpans"]["over100ms"], expected)
        self.assertEqual(stats([100000, 100001])["over100ms"], 1)

    def test_scene_transitions_and_lost_simulation_ticks_split_segments(self):
        row = lambda time, tick, zone, life, count, boss: [time, tick, "ROUND_ACTIVE", zone, life, count, boss]
        rows = [row(0, 1, 1, "ALIVE", 1, ""), row(10, 2, 1, "ALIVE", 1, ""),
                row(20, 6, 1, "ALIVE", 1, ""), row(30, 7, 1, "FALLING", 1, ""),
                row(40, 8, 2, "ALIVE", 0, ""), row(50, 9, 2, "ALIVE", 1, "warden"),
                row(60, 10, 2, "ALIVE", 0, "")]
        raw = {"snaps": rows, "fields": {"snaps": ["arrival", "tick", "phase", "zone", "lifecycle",
                                                   "aliveEnemies", "aliveBoss"]}}
        self.assertEqual(combat_windows(raw, None), [Window(0, 20000, "wave"), Window(20000, 30000, "wave"),
                                                     Window(50000, 60000, "boss")])

    def test_malformed_tail_keeps_only_valid_prefix(self):
        self.csv.write_text("0,0,4,9,-1\n16667,18000,0,12,-1\n33333,")
        samples, issue = read_screen(self.csv, 0, 25000)
        self.assertEqual(len(samples), 2)
        self.assertIn("row 3", issue)


if __name__ == "__main__":
    unittest.main()
