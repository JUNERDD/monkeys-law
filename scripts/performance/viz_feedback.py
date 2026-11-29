"""Read game-layer presentation feedback from a Chrome DevTools JSON trace."""

import gzip
import io
import json
import re
from collections import defaultdict


def _compact_events(stream):
    decoder = json.JSONDecoder()
    with io.TextIOWrapper(stream, encoding="utf-8") as text:
        buffer = ""
        while True:
            chunk = text.read(65536)
            if not chunk:
                raise ValueError("Missing traceEvents array")
            buffer += chunk
            match = re.search(r'^\s*\[|"traceEvents"\s*:\s*\[', buffer)
            if match:
                at = match.end()
                break
        while True:
            while at < len(buffer) and (buffer[at].isspace() or buffer[at] == ","):
                at += 1
            if at < len(buffer) and buffer[at] == "]":
                while text.read(65536):
                    pass
                return
            try:
                item, end = decoder.raw_decode(buffer, at)
            except json.JSONDecodeError:
                chunk = text.read(65536)
                if not chunk:
                    raise ValueError("Unfinished trace event array") from None
                buffer = buffer[at:] + chunk
                at = 0
                continue
            if item.get("name") == "PipelineReporter":
                yield item
            at = end


def _reports(trace):
    # CDP's streaming JSON export puts one trace event on each line. Skip unrelated
    # payloads without decoding them. Also accept compact JSON and pretty-printed fixtures.
    opener = gzip.open if trace.suffix == ".gz" else open
    with opener(trace, "rb") as stream:
        if stream.readline(128).strip() == b'{"traceEvents":[':
            for line in stream:
                line = line.strip()
                if line.startswith(b"]"):
                    break
                if line.startswith(b"{") and line.endswith(b"},"):
                    if b'"PipelineReporter"' in line:
                        yield json.loads(line[:-1])
                elif line:
                    # The final event can share its line with the trace envelope.
                    text = line.decode()
                    e, stop = json.JSONDecoder().raw_decode(text)
                    if e.get("name") == "PipelineReporter":
                        yield e
                    suffix = text[stop:].strip()
                    if suffix.startswith("]"):
                        break
                    if suffix:
                        raise ValueError("Unsupported CDP event layout")
            else:
                raise ValueError("Unfinished CDP event stream")
            # Consume the trailer so gzip verifies its checksum.
            while stream.read(65536):
                pass
            return
        stream.seek(0)
        yield from _compact_events(stream)


def display_groups(trace, renderer, layer):
    """One distinct display ID is one submission. Full/forked reports can share that ID."""
    pairs = []
    for e in _reports(trace):
        if e.get("pid") != renderer or e.get("name") != "PipelineReporter" or e.get("ph") not in ("b", "e"):
            continue
        ids = e.get("id2", {})
        if not ids and e.get("id") is None:
            continue
        slot = tuple(ids.items()) if ids else ("id", e.get("id"))
        payload = e.get("args", {})
        pairs.append((e["ts"], slot, e["ph"], payload.get("frame_reporter") or payload.get("chrome_frame_reporter")))
    active = {}
    groups = defaultdict(set)
    unknown = set()
    for ts, slot, phase, info in sorted(pairs, key=lambda p: p[0]):
        if phase == "b":
            active[slot] = info
        else:
            info = active.pop(slot, None)
            if not info or info.get("layer_tree_host_id") != layer:
                continue
            if info.get("state") not in {"STATE_PRESENTED_ALL", "STATE_PRESENTED_PARTIAL"}:
                continue
            group = groups[ts]
            if info.get("display_trace_id") is None:
                unknown.add(ts)
            else:
                group.add(info["display_trace_id"])
    return {t: None if t in unknown else sorted(str(i) for i in ids) for t, ids in sorted(groups.items())}
