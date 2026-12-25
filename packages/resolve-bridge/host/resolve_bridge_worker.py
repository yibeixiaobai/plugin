#!/usr/bin/env python3
"""
DaVinci Resolve bridge worker.
Supports:
  1. Direct one-shot CLI mode: `python3 resolve_bridge_worker.py --once` (reads JSON on stdin, writes JSON on stdout)
  2. File IPC daemon mode inside DaVinci Resolve (Workspace > Scripts > Utility > resolve_bridge_worker)
"""

import json
import os
import sys
import time
import tempfile


def _get_resolve():
    # When running inside DaVinci Resolve's embedded interpreter, `resolve` or `bmd` may already exist.
    if "resolve" in globals() and globals()["resolve"] is not None:
        return globals()["resolve"]
    try:
        import DaVinciResolveScript as dvr_script
        return dvr_script.scriptapp("Resolve")
    except Exception:
        return None


def _handle_command(resolve, command, params):
    params = params or {}
    if resolve is None:
        raise RuntimeError(
            "Could not connect to DaVinci Resolve. Ensure Resolve is running and "
            "(for Studio external scripting) Preferences > System > General > External scripting is set to Local."
        )

    pm = resolve.GetProjectManager()
    project = pm.GetCurrentProject() if pm else None
    media_pool = project.GetMediaPool() if project else None
    timeline = project.GetCurrentTimeline() if project else None

    if command == "ping":
        return {
            "pong": True,
            "product": resolve.GetProductName(),
            "version": resolve.GetVersionString(),
            "page": resolve.GetCurrentPage(),
            "project": project.GetName() if project else None,
        }

    if command == "get_project_info":
        if not project:
            raise RuntimeError("No active project")
        count = project.GetTimelineCount() or 0
        timelines = [project.GetTimelineByIndex(i).GetName() for i in range(1, count + 1)]
        return {
            "name": project.GetName(),
            "page": resolve.GetCurrentPage(),
            "timeline_count": count,
            "timelines": timelines,
            "current_timeline": timeline.GetName() if timeline else None,
            "fps": project.GetSetting("timelineFrameRate"),
            "resolution": f"{project.GetSetting('timelineResolutionWidth')}x{project.GetSetting('timelineResolutionHeight')}",
        }

    if command == "list_projects":
        return {"projects": pm.GetProjectListInCurrentFolder() or []}

    if command == "create_project":
        proj = pm.CreateProject(params["name"])
        if not proj:
            raise RuntimeError(f"Failed to create project: {params['name']}")
        return {"name": proj.GetName()}

    if command == "open_project":
        proj = pm.LoadProject(params["name"])
        if not proj:
            raise RuntimeError(f"Failed to open project: {params['name']}")
        return {"name": proj.GetName()}

    if command == "save_project":
        ok = pm.SaveProject()
        return {"saved": bool(ok)}

    if command == "import_media":
        if not media_pool:
            raise RuntimeError("No active media pool")
        clips = media_pool.ImportMedia(params.get("paths") or [])
        return {"imported": [c.GetName() for c in (clips or [])]}

    if command == "list_media_pool":
        if not media_pool:
            raise RuntimeError("No active media pool")
        folder = media_pool.GetCurrentFolder()
        return {
            "folder": folder.GetName(),
            "clips": [c.GetName() for c in (folder.GetClipList() or [])],
            "subfolders": [f.GetName() for f in (folder.GetSubFolderList() or [])],
        }

    if command == "create_timeline":
        if not media_pool:
            raise RuntimeError("No active media pool")
        tl = media_pool.CreateEmptyTimeline(params["name"])
        if not tl:
            raise RuntimeError(f"Failed to create timeline: {params['name']}")
        return {"name": tl.GetName()}

    if command == "get_timeline_info":
        if not timeline:
            raise RuntimeError("No active timeline")
        video_tracks = timeline.GetTrackCount("video") or 0
        audio_tracks = timeline.GetTrackCount("audio") or 0
        return {
            "name": timeline.GetName(),
            "start_frame": timeline.GetStartFrame(),
            "end_frame": timeline.GetEndFrame(),
            "video_tracks": video_tracks,
            "audio_tracks": audio_tracks,
            "markers": timeline.GetMarkers() or {},
        }

    if command == "append_to_timeline":
        if not media_pool:
            raise RuntimeError("No active media pool")
        folder = media_pool.GetCurrentFolder()
        wanted = set(params.get("clip_names") or [])
        clips = [c for c in (folder.GetClipList() or []) if c.GetName() in wanted]
        items = media_pool.AppendToTimeline(clips)
        return {"appended": len(items or [])}

    if command == "add_marker":
        if not timeline:
            raise RuntimeError("No active timeline")
        ok = timeline.AddMarker(
            int(params["frame_id"]),
            params.get("color", "Blue"),
            params.get("name", ""),
            params.get("note", ""),
            int(params.get("duration", 1)),
        )
        return {"added": bool(ok)}

    if command == "apply_lut":
        if not timeline:
            raise RuntimeError("No active timeline")
        item = timeline.GetCurrentVideoItem()
        if not item:
            raise RuntimeError("No current video item at playhead")
        node_idx = int(params.get("node_index", 1))
        ok = item.SetLUT(node_idx, params["lut_path"])
        return {"applied": bool(ok), "node_index": node_idx}

    if command == "export_still":
        if not project:
            raise RuntimeError("No active project")
        filepath = params.get("filepath") or os.path.join(tempfile.gettempdir(), "resolve_bridge_still.png")
        ok = project.ExportCurrentFrameAsStill(filepath)
        return {"exported": bool(ok), "filepath": filepath}

    if command == "add_render_job":
        if not project:
            raise RuntimeError("No active project")
        if params.get("preset_name"):
            project.LoadRenderPreset(params["preset_name"])
        settings = {"TargetDir": params["target_dir"]}
        if params.get("custom_name"):
            settings["CustomName"] = params["custom_name"]
        project.SetRenderSettings(settings)
        job_id = project.AddRenderJob()
        return {"job_id": job_id}

    if command == "start_rendering":
        if not project:
            raise RuntimeError("No active project")
        ok = project.StartRendering()
        return {"started": bool(ok)}

    if command == "execute_python":
        ns = {"resolve": resolve, "project": project, "media_pool": media_pool, "timeline": timeline}
        exec(params.get("code", ""), ns)
        return {"executed": True, "result": str(ns.get("result", ""))}

    raise ValueError(f"Unknown command: {command}")


def _run_once():
    raw = sys.stdin.read().strip()
    if not raw:
        print(json.dumps({"ok": False, "error": "Empty stdin"}))
        return
    req = json.loads(raw)
    try:
        resolve = _get_resolve()
        result = _handle_command(resolve, req.get("command"), req.get("params"))
        print(json.dumps({"ok": True, "result": result}))
    except Exception as exc:
        print(json.dumps({"ok": False, "error": str(exc)}))


def _run_ipc_loop():
    home = os.environ.get("RESOLVE_BRIDGE_HOME") or os.path.join(os.path.expanduser("~"), ".resolve-bridge")
    req_dir = os.path.join(home, "queue", "requests")
    res_dir = os.path.join(home, "queue", "responses")
    hb_file = os.path.join(home, "heartbeat.json")
    os.makedirs(req_dir, exist_ok=True)
    os.makedirs(res_dir, exist_ok=True)

    resolve = _get_resolve()
    while True:
        try:
            with open(hb_file, "w", encoding="utf-8") as f:
                json.dump({"ts": int(time.time() * 1000), "pid": os.getpid()}, f)
            for name in sorted(os.listdir(req_dir)):
                if not name.endswith(".json") or name.startswith("."):
                    continue
                req_path = os.path.join(req_dir, name)
                with open(req_path, "r", encoding="utf-8") as f:
                    req = json.load(f)
                os.remove(req_path)
                try:
                    result = _handle_command(resolve, req.get("command"), req.get("params"))
                    payload = {"ok": True, "result": result}
                except Exception as exc:
                    payload = {"ok": False, "error": str(exc)}
                res_path = os.path.join(res_dir, f"{req.get('id', name[:-5])}.json")
                with open(res_path, "w", encoding="utf-8") as f:
                    json.dump(payload, f)
        except Exception:
            pass
        time.sleep(0.15)


if __name__ == "__main__":
    if "--once" in sys.argv:
        _run_once()
    else:
        _run_ipc_loop()
