bl_info = {
    "name": "Blender Bridge (MCP)",
    "author": "Winkoo Plugin Market",
    "version": (1, 0, 0),
    "blender": (3, 6, 0),
    "location": "View3D > Sidebar > Blender Bridge",
    "description": "Local TCP Socket server compatible with mcp-for-blender and @winkoo-market/blender-bridge.",
    "category": "Interface",
}

import json
import os
import queue
import socket
import tempfile
import threading
import traceback

import bpy


DEFAULT_HOST = "127.0.0.1"
DEFAULT_PORT = 9876


def _vec3(value, default):
    if isinstance(value, (list, tuple)) and len(value) >= 3:
        return tuple(float(v) for v in value[:3])
    return default


def _handle_command(cmd_type, params):
    params = params or {}
    scene = bpy.context.scene

    if cmd_type == "ping":
        return {
            "pong": True,
            "blender_version": bpy.app.version_string,
            "scene": scene.name,
            "filepath": bpy.data.filepath,
        }

    if cmd_type == "get_scene_info":
        return {
            "name": scene.name,
            "filepath": bpy.data.filepath,
            "render_engine": scene.render.engine,
            "frame_current": scene.frame_current,
            "frame_start": scene.frame_start,
            "frame_end": scene.frame_end,
            "fps": scene.render.fps,
            "objects": [
                {
                    "name": obj.name,
                    "type": obj.type,
                    "location": list(obj.location),
                    "visible": obj.visible_get(),
                }
                for obj in list(scene.objects)[:200]
            ],
            "object_count": len(scene.objects),
        }

    if cmd_type == "get_object_info":
        name = params.get("name")
        obj = bpy.data.objects.get(name)
        if not obj:
            raise ValueError(f"Object not found: {name}")
        return {
            "name": obj.name,
            "type": obj.type,
            "location": list(obj.location),
            "rotation_euler": list(obj.rotation_euler),
            "scale": list(obj.scale),
            "visible": obj.visible_get(),
            "materials": [m.name for m in obj.data.materials if m] if hasattr(obj.data, "materials") else [],
            "modifiers": [{"name": mod.name, "type": mod.type} for mod in obj.modifiers],
        }

    if cmd_type == "create_object":
        bpy.ops.ed.undo_push(message="Blender Bridge: create_object")
        obj_type = str(params.get("type", "cube")).lower()
        location = _vec3(params.get("location"), (0.0, 0.0, 0.0))
        rotation = _vec3(params.get("rotation"), (0.0, 0.0, 0.0))
        scale = _vec3(params.get("scale"), (1.0, 1.0, 1.0))
        if obj_type == "cube":
            bpy.ops.mesh.primitive_cube_add(location=location, rotation=rotation, scale=scale)
        elif obj_type in ("sphere", "uv_sphere"):
            bpy.ops.mesh.primitive_uv_sphere_add(location=location, rotation=rotation, scale=scale)
        elif obj_type == "cylinder":
            bpy.ops.mesh.primitive_cylinder_add(location=location, rotation=rotation, scale=scale)
        elif obj_type == "plane":
            bpy.ops.mesh.primitive_plane_add(location=location, rotation=rotation, scale=scale)
        elif obj_type == "cone":
            bpy.ops.mesh.primitive_cone_add(location=location, rotation=rotation, scale=scale)
        elif obj_type == "torus":
            bpy.ops.mesh.primitive_torus_add(location=location, rotation=rotation)
        elif obj_type == "camera":
            bpy.ops.object.camera_add(location=location, rotation=rotation)
        elif obj_type == "light":
            bpy.ops.object.light_add(type="AREA", location=location, rotation=rotation)
        else:
            raise ValueError(f"Unsupported object type: {obj_type}")
        obj = bpy.context.active_object
        if params.get("name"):
            obj.name = str(params["name"])
        return {"name": obj.name, "type": obj.type, "location": list(obj.location)}

    if cmd_type == "modify_object":
        bpy.ops.ed.undo_push(message="Blender Bridge: modify_object")
        obj = bpy.data.objects.get(params.get("name"))
        if not obj:
            raise ValueError(f"Object not found: {params.get('name')}")
        if "new_name" in params:
            obj.name = str(params["new_name"])
        if "location" in params:
            obj.location = _vec3(params["location"], tuple(obj.location))
        if "rotation" in params:
            obj.rotation_euler = _vec3(params["rotation"], tuple(obj.rotation_euler))
        if "scale" in params:
            obj.scale = _vec3(params["scale"], tuple(obj.scale))
        if "visible" in params:
            obj.hide_viewport = not bool(params["visible"])
        return {"name": obj.name, "location": list(obj.location), "scale": list(obj.scale)}

    if cmd_type == "delete_object":
        bpy.ops.ed.undo_push(message="Blender Bridge: delete_object")
        obj = bpy.data.objects.get(params.get("name"))
        if not obj:
            raise ValueError(f"Object not found: {params.get('name')}")
        name = obj.name
        bpy.data.objects.remove(obj, do_unlink=True)
        return {"deleted": name}

    if cmd_type == "set_material":
        bpy.ops.ed.undo_push(message="Blender Bridge: set_material")
        obj = bpy.data.objects.get(params.get("object_name"))
        if not obj or not hasattr(obj.data, "materials"):
            raise ValueError(f"Mesh object not found: {params.get('object_name')}")
        mat_name = params.get("material_name") or f"{obj.name}_Mat"
        mat = bpy.data.materials.get(mat_name) or bpy.data.materials.new(name=mat_name)
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        if bsdf:
            if "color" in params and len(params["color"]) >= 3:
                c = [float(v) for v in params["color"]]
                if len(c) == 3:
                    c.append(1.0)
                bsdf.inputs["Base Color"].default_value = c
            if "metallic" in params:
                bsdf.inputs["Metallic"].default_value = float(params["metallic"])
            if "roughness" in params:
                bsdf.inputs["Roughness"].default_value = float(params["roughness"])
        if len(obj.data.materials) == 0:
            obj.data.materials.append(mat)
        else:
            obj.data.materials[0] = mat
        return {"object": obj.name, "material": mat.name}

    if cmd_type == "add_modifier":
        bpy.ops.ed.undo_push(message="Blender Bridge: add_modifier")
        obj = bpy.data.objects.get(params.get("object_name"))
        if not obj:
            raise ValueError(f"Object not found: {params.get('object_name')}")
        mod_type = str(params["modifier_type"]).upper()
        mod_name = params.get("modifier_name") or mod_type.title()
        mod = obj.modifiers.new(name=mod_name, type=mod_type)
        for k, v in (params.get("settings") or {}).items():
            if hasattr(mod, k):
                setattr(mod, k, v)
        return {"object": obj.name, "modifier": mod.name, "type": mod.type}

    if cmd_type == "set_keyframe":
        bpy.ops.ed.undo_push(message="Blender Bridge: set_keyframe")
        obj = bpy.data.objects.get(params.get("object_name"))
        if not obj:
            raise ValueError(f"Object not found: {params.get('object_name')}")
        data_path = params.get("data_path", "location")
        frame = int(params["frame"])
        if "value" in params:
            setattr(obj, data_path, _vec3(params["value"], tuple(getattr(obj, data_path))))
        obj.keyframe_insert(data_path=data_path, frame=frame)
        return {"object": obj.name, "data_path": data_path, "frame": frame}

    if cmd_type == "get_viewport_screenshot":
        filepath = params.get("filepath") or os.path.join(tempfile.gettempdir(), "blender_bridge_viewport.png")
        prev = scene.render.filepath
        try:
            scene.render.filepath = filepath
            bpy.ops.render.opengl(write_still=True)
        finally:
            scene.render.filepath = prev
        return {"filepath": filepath}

    if cmd_type == "render_image":
        filepath = params.get("filepath") or os.path.join(tempfile.gettempdir(), "blender_bridge_render.png")
        if "resolution_x" in params:
            scene.render.resolution_x = int(params["resolution_x"])
        if "resolution_y" in params:
            scene.render.resolution_y = int(params["resolution_y"])
        if "samples" in params and hasattr(scene, "cycles"):
            scene.cycles.samples = int(params["samples"])
        scene.render.filepath = filepath
        bpy.ops.render.render(write_still=True)
        return {"filepath": filepath}

    if cmd_type == "save_blend":
        filepath = params.get("filepath")
        if filepath:
            bpy.ops.wm.save_as_mainfile(filepath=filepath)
            return {"filepath": filepath}
        bpy.ops.wm.save_mainfile()
        return {"filepath": bpy.data.filepath}

    if cmd_type == "execute_code":
        bpy.ops.ed.undo_push(message="Blender Bridge: execute_code")
        code = params.get("code", "")
        namespace = {"bpy": bpy}
        exec(code, namespace)
        return {"executed": True, "result": str(namespace.get("result", ""))}

    raise ValueError(f"Unknown command: {cmd_type}")


class _BridgeServer:
    def __init__(self):
        self.running = False
        self.sock = None
        self.thread = None
        self.queue = queue.Queue()
        self.host = DEFAULT_HOST
        self.port = DEFAULT_PORT

    def start(self, host=DEFAULT_HOST, port=DEFAULT_PORT):
        if self.running:
            return
        self.host = host
        self.port = port
        self.sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        self.sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        self.sock.bind((self.host, self.port))
        self.sock.listen(5)
        self.sock.settimeout(0.5)
        self.running = True
        self.thread = threading.Thread(target=self._accept_loop, daemon=True)
        self.thread.start()
        bpy.app.timers.register(self._drain_queue, first_interval=0.05)

    def stop(self):
        self.running = False
        if self.sock:
            try:
                self.sock.close()
            except OSError:
                pass
            self.sock = None

    def _accept_loop(self):
        while self.running:
            try:
                conn, _ = self.sock.accept()
            except socket.timeout:
                continue
            except OSError:
                break
            threading.Thread(target=self._handle_client, args=(conn,), daemon=True).start()

    def _handle_client(self, conn):
        try:
            chunks = []
            conn.settimeout(1.0)
            while True:
                try:
                    data = conn.recv(65536)
                    if not data:
                        break
                    chunks.append(data)
                    try:
                        json.loads(b"".join(chunks).decode("utf-8"))
                        break
                    except ValueError:
                        continue
                except socket.timeout:
                    break
            raw = b"".join(chunks).decode("utf-8").strip()
            if not raw:
                return
            req = json.loads(raw)
            done = threading.Event()
            box = {}
            self.queue.put((req, box, done))
            done.wait(timeout=120)
            resp = box.get("response", {"status": "error", "message": "Timed out executing command in Blender"})
            conn.sendall(json.dumps(resp).encode("utf-8"))
        except Exception as exc:
            try:
                conn.sendall(json.dumps({"status": "error", "message": str(exc)}).encode("utf-8"))
            except OSError:
                pass
        finally:
            conn.close()

    def _drain_queue(self):
        if not self.running:
            return None
        while not self.queue.empty():
            req, box, done = self.queue.get_nowait()
            try:
                result = _handle_command(req.get("type"), req.get("params"))
                box["response"] = {"status": "success", "result": result}
            except Exception as exc:
                box["response"] = {
                    "status": "error",
                    "message": str(exc),
                    "traceback": traceback.format_exc(limit=5),
                }
            finally:
                done.set()
        return 0.05


_SERVER = _BridgeServer()


class BLENDERBRIDGE_OT_Start(bpy.types.Operator):
    bl_idname = "blender_bridge.start"
    bl_label = "Start Server"

    def execute(self, context):
        _SERVER.start(DEFAULT_HOST, DEFAULT_PORT)
        self.report({"INFO"}, f"Blender Bridge listening on {DEFAULT_HOST}:{DEFAULT_PORT}")
        return {"FINISHED"}


class BLENDERBRIDGE_OT_Stop(bpy.types.Operator):
    bl_idname = "blender_bridge.stop"
    bl_label = "Stop Server"

    def execute(self, context):
        _SERVER.stop()
        self.report({"INFO"}, "Blender Bridge stopped")
        return {"FINISHED"}


class BLENDERBRIDGE_PT_Panel(bpy.types.Panel):
    bl_label = "Blender Bridge"
    bl_idname = "BLENDERBRIDGE_PT_Panel"
    bl_space_type = "VIEW_3D"
    bl_region_type = "UI"
    bl_category = "Blender Bridge"

    def draw(self, context):
        layout = self.layout
        if _SERVER.running:
            layout.label(text=f"Running: {_SERVER.host}:{_SERVER.port}", icon="CHECKMARK")
            layout.operator("blender_bridge.stop", icon="PAUSE")
        else:
            layout.label(text="Stopped", icon="X")
            layout.operator("blender_bridge.start", icon="PLAY")


CLASSES = (BLENDERBRIDGE_OT_Start, BLENDERBRIDGE_OT_Stop, BLENDERBRIDGE_PT_Panel)


def register():
    for cls in CLASSES:
        bpy.utils.register_class(cls)


def unregister():
    _SERVER.stop()
    for cls in reversed(CLASSES):
        bpy.utils.unregister_class(cls)


if __name__ == "__main__":
    register()
