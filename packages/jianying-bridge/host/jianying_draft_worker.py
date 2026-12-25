#!/usr/bin/env python3
"""
Jianying / CapCut offline draft worker.
Uses `pyJianYingDraft` (domestic Jianying) or `pyCapCut` (international CapCut)
when installed.
"""

import json
import os
import sys


def _import_draft_lib():
    flavor = os.environ.get("JIANYING_FLAVOR", "jianying").lower()
    if flavor == "capcut":
        try:
            import pycapcut as lib
            return lib, "pyCapCut"
        except Exception:
            pass
    try:
        import pyJianYingDraft as lib
        return lib, "pyJianYingDraft"
    except Exception:
        pass
    try:
        import pycapcut as lib
        return lib, "pyCapCut"
    except Exception:
        return None, None


def _check_deps():
    has_jy = False
    has_cc = False
    try:
        import pyJianYingDraft  # noqa: F401
        has_jy = True
    except Exception:
        pass
    try:
        import pycapcut  # noqa: F401
        has_cc = True
    except Exception:
        pass
    return {
        "ok": has_jy or has_cc,
        "pyJianYingDraft": has_jy,
        "pyCapCut": has_cc,
        "python": sys.executable,
    }


def _create_draft(params):
    lib, lib_name = _import_draft_lib()
    if lib is None:
        return None, "Missing dependency: install `pyJianYingDraft` (or `pyCapCut`) via `jianying-cli setup deps`."

    drafts_dir = params["drafts_dir"]
    name = params["name"]
    width = int(params.get("width", 1080))
    height = int(params.get("height", 1920))
    fps = int(params.get("fps", 30))
    overwrite = bool(params.get("overwrite", False))

    os.makedirs(drafts_dir, exist_ok=True)
    folder = lib.DraftFolder(drafts_dir)
    script = folder.create_draft(name, width, height, fps=fps, allow_replace=overwrite)

    videos = params.get("videos") or []
    if videos:
        script.add_track(lib.TrackType.video)
        cursor_us = 0
        for item in videos:
            mat = lib.VideoMaterial(item["path"])
            dur_us = int(float(item["duration_sec"]) * 1_000_000) if "duration_sec" in item else mat.duration
            start_us = int(float(item["start_sec"]) * 1_000_000) if "start_sec" in item else cursor_us
            seg = lib.VideoSegment(mat, lib.Timerange(start_us, dur_us))
            script.add_segment(seg)
            cursor_us = start_us + dur_us

    audios = params.get("audios") or []
    if audios:
        script.add_track(lib.TrackType.audio)
        cursor_us = 0
        for item in audios:
            mat = lib.AudioMaterial(item["path"])
            dur_us = int(float(item["duration_sec"]) * 1_000_000) if "duration_sec" in item else mat.duration
            start_us = int(float(item["start_sec"]) * 1_000_000) if "start_sec" in item else cursor_us
            seg = lib.AudioSegment(mat, lib.Timerange(start_us, dur_us), volume=float(item.get("volume", 1.0)))
            script.add_segment(seg)
            cursor_us = start_us + dur_us

    texts = params.get("texts") or []
    if texts:
        script.add_track(lib.TrackType.text)
        for item in texts:
            start_us = int(float(item.get("start_sec", 0)) * 1_000_000)
            dur_us = int(float(item.get("duration_sec", 3)) * 1_000_000)
            seg = lib.TextSegment(str(item["text"]), lib.Timerange(start_us, dur_us))
            script.add_segment(seg)

    if params.get("srt_path"):
        script.import_srt(params["srt_path"], track_name="subtitle")

    script.save()
    return {
        "library": lib_name,
        "name": name,
        "draft_path": os.path.join(drafts_dir, name),
        "video_count": len(videos),
        "audio_count": len(audios),
        "text_count": len(texts),
        "srt_imported": bool(params.get("srt_path")),
    }, None


def _import_srt(params):
    lib, lib_name = _import_draft_lib()
    if lib is None:
        return None, "Missing dependency: install `pyJianYingDraft` (or `pyCapCut`) via `jianying-cli setup deps`."

    drafts_dir = params["drafts_dir"]
    name = params["name"]
    srt_path = params["srt_path"]
    folder = lib.DraftFolder(drafts_dir)
    script = folder.load_template(name)
    script.import_srt(srt_path, track_name="subtitle")
    script.save()
    return {"library": lib_name, "name": name, "srt_path": srt_path, "saved": True}, None


def main():
    raw = sys.stdin.read().strip()
    if not raw:
        print(json.dumps({"ok": False, "error": "Empty stdin"}))
        return
    req = json.loads(raw)
    cmd = req.get("command")
    params = req.get("params") or {}
    try:
        if cmd == "check_deps":
            print(json.dumps({"ok": True, "result": _check_deps()}))
        elif cmd == "create_draft":
            res, err = _create_draft(params)
            if err:
                print(json.dumps({"ok": False, "code": "MISSING_DEPENDENCY", "error": err}))
            else:
                print(json.dumps({"ok": True, "result": res}))
        elif cmd == "import_srt":
            res, err = _import_srt(params)
            if err:
                print(json.dumps({"ok": False, "code": "MISSING_DEPENDENCY", "error": err}))
            else:
                print(json.dumps({"ok": True, "result": res}))
        else:
            print(json.dumps({"ok": False, "error": f"Unknown command: {cmd}"}))
    except Exception as exc:
        print(json.dumps({"ok": False, "error": str(exc)}))


if __name__ == "__main__":
    main()
