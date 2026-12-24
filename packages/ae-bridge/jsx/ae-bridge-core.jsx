/*
 * AE Bridge Core — ExtendScript (ES3 compatible)
 * Cross-platform macOS / Windows execution engine for @winkoo-market/ae-bridge.
 */
(function (global) {
    if (typeof global.AE_BRIDGE_CORE_LOADED !== "undefined") {
        return;
    }
    global.AE_BRIDGE_CORE_LOADED = true;

    // Minimal ES3-safe JSON helpers
    function escapeStr(s) {
        return String(s)
            .replace(/\\/g, "\\\\")
            .replace(/"/g, '\\"')
            .replace(/\r/g, "\\r")
            .replace(/\n/g, "\\n")
            .replace(/\t/g, "\\t");
    }

    function jsonStringify(val) {
        if (val === null || val === undefined) return "null";
        var t = typeof val;
        if (t === "boolean") return val ? "true" : "false";
        if (t === "number") return isFinite(val) ? String(val) : "null";
        if (t === "string") return '"' + escapeStr(val) + '"';
        if (val instanceof Array) {
            var arrParts = [];
            for (var i = 0; i < val.length; i++) {
                arrParts.push(jsonStringify(val[i]));
            }
            return "[" + arrParts.join(",") + "]";
        }
        if (t === "object") {
            var objParts = [];
            for (var k in val) {
                if (val.hasOwnProperty(k)) {
                    var v = val[k];
                    if (v !== undefined && typeof v !== "function") {
                        objParts.push('"' + escapeStr(k) + '":' + jsonStringify(v));
                    }
                }
            }
            return "{" + objParts.join(",") + "}";
        }
        return "null";
    }

    function jsonParse(text) {
        if (typeof global.JSON !== "undefined" && typeof global.JSON.parse === "function") {
            return global.JSON.parse(text);
        }
        return eval("(" + text + ")");
    }

    // Paths & File IPC helpers
    function getBridgeHome() {
        return Folder("~").fsName + "/.ae-bridge";
    }

    function ensureFolder(folderPath) {
        var f = new Folder(folderPath);
        if (!f.exists) f.create();
        return f;
    }

    function readTextFile(file) {
        file.encoding = "UTF-8";
        if (!file.open("r")) {
            throw new Error("Cannot open file for reading: " + file.fsName);
        }
        var content = file.read();
        file.close();
        return content;
    }

    function writeTextFileAtomic(targetPath, content) {
        var tmpFile = new File(targetPath + ".tmp");
        tmpFile.encoding = "UTF-8";
        if (!tmpFile.open("w")) {
            throw new Error("Cannot open file for writing: " + tmpFile.fsName);
        }
        tmpFile.write(content);
        tmpFile.close();
        var dst = new File(targetPath);
        if (dst.exists) dst.remove();
        tmpFile.rename(dst.name);
    }

    // Project / Comp / Layer lookup helpers
    function getComp(params) {
        var proj = app.project;
        if (!proj) throw new Error("No active project.");
        if (params && params.compId) {
            var byId = proj.itemByID(params.compId);
            if (byId && byId instanceof CompItem) return byId;
            throw new Error("Composition ID not found: " + params.compId);
        }
        if (params && params.comp) {
            for (var i = 1; i <= proj.numItems; i++) {
                var item = proj.item(i);
                if (item instanceof CompItem && item.name === params.comp) {
                    return item;
                }
            }
            throw new Error("Composition not found: " + params.comp);
        }
        var active = proj.activeItem;
        if (active && active instanceof CompItem) return active;
        throw new Error("No active composition. Specify 'comp' name or open a composition.");
    }

    function getLayer(comp, params) {
        if (params && params.layerIndex) {
            if (params.layerIndex < 1 || params.layerIndex > comp.numLayers) {
                throw new Error("Layer index out of range: " + params.layerIndex);
            }
            return comp.layer(params.layerIndex);
        }
        if (params && params.layer) {
            var l = comp.layer(params.layer);
            if (l) return l;
            throw new Error("Layer not found: " + params.layer);
        }
        if (params && params.targetLayerIndex) {
            return comp.layer(params.targetLayerIndex);
        }
        if (params && params.targetLayer) {
            var tl = comp.layer(params.targetLayer);
            if (tl) return tl;
            throw new Error("Target layer not found: " + params.targetLayer);
        }
        if (comp.selectedLayers && comp.selectedLayers.length > 0) {
            return comp.selectedLayers[0];
        }
        throw new Error("Layer not specified and no layer is selected.");
    }

    function resolveProperty(layer, propPath) {
        var parts = String(propPath).split(".");
        var cur = layer;
        for (var i = 0; i < parts.length; i++) {
            var key = parts[i];
            if (!cur) throw new Error("Property segment missing before: " + key);
            var next = null;
            if (/^\d+$/.test(key)) {
                next = cur.property(parseInt(key, 10));
            } else {
                next = cur.property(key);
                if (!next && key === "Transform") next = cur.property("ADBE Transform Group");
                if (!next && key === "Position") next = cur.property("ADBE Position");
                if (!next && key === "Scale") next = cur.property("ADBE Scale");
                if (!next && key === "Rotation") next = cur.property("ADBE Rotate Z");
                if (!next && key === "Opacity") next = cur.property("ADBE Opacity");
                if (!next && key === "Anchor Point") next = cur.property("ADBE Anchor Point");
                if (!next && key === "Effects") next = cur.property("ADBE Effect Parade");
                if (!next && key === "Masks") next = cur.property("ADBE Mask Parade");
            }
            if (!next) throw new Error("Property not found: " + key + " in path " + propPath);
            cur = next;
        }
        return cur;
    }

    function summarizeLayer(layer) {
        return {
            index: layer.index,
            name: layer.name,
            enabled: layer.enabled,
            solo: layer.solo,
            locked: layer.locked,
            threeDLayer: Boolean(layer.threeDLayer),
            inPoint: layer.inPoint,
            outPoint: layer.outPoint,
            startTime: layer.startTime,
            parent: layer.parent ? layer.parent.name : null,
            hasAudio: Boolean(layer.hasAudio),
            isText: layer instanceof TextLayer,
            isShape: layer instanceof ShapeLayer,
            isCamera: layer instanceof CameraLayer,
            isLight: layer instanceof LightLayer
        };
    }

    function summarizeComp(comp) {
        return {
            id: comp.id,
            name: comp.name,
            width: comp.width,
            height: comp.height,
            duration: comp.duration,
            frameRate: comp.frameRate,
            numLayers: comp.numLayers,
            bgColor: comp.bgColor
        };
    }

    function findItemByNameOrId(name, id) {
        var proj = app.project;
        if (id) {
            var it = proj.itemByID(id);
            if (it) return it;
        }
        for (var i = 1; i <= proj.numItems; i++) {
            var item = proj.item(i);
            if (item.name === name) return item;
        }
        return null;
    }

    function applyBlendMode(layer, modeName) {
        var map = {
            normal: BlendingMode.NORMAL,
            multiply: BlendingMode.MULTIPLY,
            screen: BlendingMode.SCREEN,
            overlay: BlendingMode.OVERLAY,
            add: BlendingMode.ADD,
            darken: BlendingMode.DARKEN,
            lighten: BlendingMode.LIGHTEN,
            softLight: BlendingMode.SOFT_LIGHT,
            hardLight: BlendingMode.HARD_LIGHT
        };
        if (map[modeName] !== undefined) layer.blendingMode = map[modeName];
    }

    function applyEasePreset(prop, preset, customInfluence) {
        if (!prop.numKeys || prop.numKeys === 0) return;
        var inf = customInfluence || (preset === "snappy" ? 80 : preset === "smooth" ? 65 : 33.33);
        var easeIn = new KeyframeEase(0, inf);
        var easeOut = new KeyframeEase(0, inf);
        var dims = 1;
        if (prop.propertyValueType === PropertyValueType.TwoD_SPATIAL || prop.propertyValueType === PropertyValueType.TwoD) dims = 2;
        if (prop.propertyValueType === PropertyValueType.ThreeD_SPATIAL || prop.propertyValueType === PropertyValueType.ThreeD) dims = 3;
        var inArr = [];
        var outArr = [];
        for (var d = 0; d < dims; d++) {
            inArr.push(easeIn);
            outArr.push(easeOut);
        }
        for (var k = 1; k <= prop.numKeys; k++) {
            if (preset === "linear") {
                prop.setInterpolationTypeAtKey(k, KeyframeInterpolationType.LINEAR, KeyframeInterpolationType.LINEAR);
            } else {
                var inType = (preset === "easeOut") ? KeyframeInterpolationType.LINEAR : KeyframeInterpolationType.BEZIER;
                var outType = (preset === "easeIn") ? KeyframeInterpolationType.LINEAR : KeyframeInterpolationType.BEZIER;
                prop.setInterpolationTypeAtKey(k, inType, outType);
                try {
                    prop.setTemporalEaseAtKey(k, inArr, outArr);
                } catch (e) {
                    // Spatial or special props may reject custom ease arrays
                }
            }
        }
    }

    // Action handlers
    var HANDLERS = {
        // 1. System
        ping_ae: function () {
            return {
                pong: true,
                appName: app.appName,
                version: app.version,
                buildName: app.buildName,
                os: $.os,
                projectName: app.project && app.project.file ? app.project.file.name : "Untitled"
            };
        },
        get_ae_status: function () {
            var active = app.project ? app.project.activeItem : null;
            return {
                version: app.version,
                memoryInUse: app.memoryInUse,
                numItems: app.project ? app.project.numItems : 0,
                renderQueueCount: app.project ? app.project.renderQueue.numItems : 0,
                activeComp: (active && active instanceof CompItem) ? summarizeComp(active) : null,
                projectFile: (app.project && app.project.file) ? app.project.file.fsName : null
            };
        },
        get_project_info: function (p) {
            var proj = app.project;
            var comps = [];
            var items = [];
            var includeItems = p.includeItems !== false;
            for (var i = 1; i <= proj.numItems; i++) {
                var it = proj.item(i);
                if (it instanceof CompItem) comps.push(summarizeComp(it));
                if (includeItems) {
                    items.push({ id: it.id, name: it.name, typeName: it.typeName });
                }
            }
            return {
                file: proj.file ? proj.file.fsName : null,
                bitsPerChannel: proj.bitsPerChannel,
                numItems: proj.numItems,
                comps: comps,
                items: items
            };
        },
        new_project: function (p) {
            if (p.saveCurrent && app.project && app.project.file) {
                app.project.save();
            }
            app.newProject();
            return { created: true };
        },
        open_project: function (p) {
            var f = new File(p.path);
            if (!f.exists) throw new Error("Project file does not exist: " + p.path);
            app.open(f);
            return { opened: f.fsName };
        },
        save_project: function (p) {
            if (p.path) {
                var f = new File(p.path);
                app.project.save(f);
                return { saved: f.fsName };
            }
            if (!app.project.file) throw new Error("Project has never been saved. Provide 'path'.");
            app.project.save();
            return { saved: app.project.file.fsName };
        },
        backup_project: function (p) {
            var target = p.path;
            if (!target) {
                var backupsDir = ensureFolder(getBridgeHome() + "/backups");
                target = backupsDir.fsName + "/backup_" + (new Date().getTime()) + ".aep";
            }
            var dst = new File(target);
            app.project.save(dst);
            return { backup: dst.fsName };
        },

        // 2. Comp
        list_comps: function () {
            var result = [];
            for (var i = 1; i <= app.project.numItems; i++) {
                var it = app.project.item(i);
                if (it instanceof CompItem) result.push(summarizeComp(it));
            }
            return result;
        },
        get_comp_info: function (p) {
            var comp = getComp(p);
            var info = summarizeComp(comp);
            if (p.includeLayers !== false) {
                info.layers = [];
                for (var i = 1; i <= comp.numLayers; i++) {
                    info.layers.push(summarizeLayer(comp.layer(i)));
                }
            }
            return info;
        },
        create_comp: function (p) {
            var comp = app.project.items.addComp(
                p.name,
                p.width || 1920,
                p.height || 1080,
                p.pixelAspect || 1,
                p.duration || 10,
                p.fps || 30
            );
            if (p.bgColor && p.bgColor.length === 3) comp.bgColor = p.bgColor;
            if (p.openInViewer !== false) comp.openInViewer();
            return summarizeComp(comp);
        },
        update_comp: function (p) {
            var comp = getComp(p);
            if (p.name !== undefined) comp.name = p.name;
            if (p.width !== undefined) comp.width = p.width;
            if (p.height !== undefined) comp.height = p.height;
            if (p.duration !== undefined) comp.duration = p.duration;
            if (p.fps !== undefined) comp.frameRate = p.fps;
            if (p.bgColor && p.bgColor.length === 3) comp.bgColor = p.bgColor;
            if (p.workAreaStart !== undefined) comp.workAreaStart = p.workAreaStart;
            if (p.workAreaDuration !== undefined) comp.workAreaDuration = p.workAreaDuration;
            return summarizeComp(comp);
        },
        duplicate_comp: function (p) {
            var comp = getComp(p);
            var copy = comp.duplicate();
            if (p.newName) copy.name = p.newName;
            return summarizeComp(copy);
        },
        delete_comp: function (p) {
            var comp = getComp(p);
            var name = comp.name;
            comp.remove();
            return { deleted: name };
        },

        // 3. Layer
        list_layers: function (p) {
            var comp = getComp(p);
            var out = [];
            for (var i = 1; i <= comp.numLayers; i++) {
                out.push(summarizeLayer(comp.layer(i)));
            }
            return out;
        },
        get_layer_info: function (p) {
            var comp = getComp(p);
            var layer = getLayer(comp, p);
            var info = summarizeLayer(layer);
            var tr = layer.property("ADBE Transform Group");
            if (tr) {
                info.transform = {
                    position: tr.property("ADBE Position") ? tr.property("ADBE Position").value : null,
                    scale: tr.property("ADBE Scale") ? tr.property("ADBE Scale").value : null,
                    opacity: tr.property("ADBE Opacity") ? tr.property("ADBE Opacity").value : null
                };
            }
            if (layer instanceof TextLayer) {
                info.text = layer.property("Source Text").value.text;
            }
            return info;
        },
        add_solid_layer: function (p) {
            var comp = getComp(p);
            var color = (p.color && p.color.length === 3) ? p.color : [0.2, 0.4, 0.9];
            var layer = comp.layers.addSolid(color, p.name || "Solid", p.width || comp.width, p.height || comp.height, 1, p.duration || comp.duration);
            return summarizeLayer(layer);
        },
        add_text_layer: function (p) {
            var comp = getComp(p);
            var layer = comp.layers.addText(p.text || "");
            if (p.name) layer.name = p.name;
            var textProp = layer.property("Source Text");
            var doc = textProp.value;
            if (p.font) doc.font = p.font;
            if (p.fontSize) doc.fontSize = p.fontSize;
            if (p.fillColor && p.fillColor.length === 3) doc.fillColor = p.fillColor;
            if (p.justification === "left") doc.justification = ParagraphJustification.LEFT_JUSTIFY;
            else if (p.justification === "right") doc.justification = ParagraphJustification.RIGHT_JUSTIFY;
            else if (p.justification === "center") doc.justification = ParagraphJustification.CENTER_JUSTIFY;
            textProp.setValue(doc);
            if (p.position) layer.property("ADBE Transform Group").property("ADBE Position").setValue(p.position);
            if (p.startTime !== undefined) layer.startTime = p.startTime;
            if (p.inPoint !== undefined) layer.inPoint = p.inPoint;
            if (p.outPoint !== undefined) layer.outPoint = p.outPoint;
            return summarizeLayer(layer);
        },
        add_shape_layer: function (p) {
            var comp = getComp(p);
            var layer = comp.layers.addShape();
            if (p.name) layer.name = p.name;
            var contents = layer.property("ADBE Root Vectors Group");
            var group = contents.addProperty("ADBE Vector Group");
            var vectors = group.property("ADBE Vectors Group");
            var st = p.shapeType || "rect";
            var shape = null;
            if (st === "ellipse") shape = vectors.addProperty("ADBE Vector Shape - Ellipse");
            else if (st === "star" || st === "polygon") shape = vectors.addProperty("ADBE Vector Shape - Star");
            else shape = vectors.addProperty("ADBE Vector Shape - Rect");
            if (p.size && shape.property("ADBE Vector Rect Size")) shape.property("ADBE Vector Rect Size").setValue(p.size);
            if (p.size && shape.property("ADBE Vector Ellipse Size")) shape.property("ADBE Vector Ellipse Size").setValue(p.size);
            if (p.roundness !== undefined && shape.property("ADBE Vector Rect Roundness")) shape.property("ADBE Vector Rect Roundness").setValue(p.roundness);
            if (p.fillColor && p.fillColor.length === 3) {
                var fill = vectors.addProperty("ADBE Vector Graphic - Fill");
                fill.property("ADBE Vector Fill Color").setValue(p.fillColor);
            }
            if (p.strokeColor && p.strokeColor.length === 3) {
                var stroke = vectors.addProperty("ADBE Vector Graphic - Stroke");
                stroke.property("ADBE Vector Stroke Color").setValue(p.strokeColor);
                if (p.strokeWidth !== undefined) stroke.property("ADBE Vector Stroke Width").setValue(p.strokeWidth);
            }
            if (p.position) layer.property("ADBE Transform Group").property("ADBE Position").setValue(p.position);
            return summarizeLayer(layer);
        },
        add_null_or_adjustment: function (p) {
            var comp = getComp(p);
            var layer = null;
            if (p.kind === "adjustment") {
                layer = comp.layers.addSolid([1, 1, 1], p.name || "Adjustment Layer", comp.width, comp.height, 1, p.duration || comp.duration);
                layer.adjustmentLayer = true;
            } else {
                layer = comp.layers.addNull(p.duration || comp.duration);
                if (p.name) layer.name = p.name;
            }
            return summarizeLayer(layer);
        },
        update_layer: function (p) {
            var comp = getComp(p);
            var layer = getLayer(comp, p);
            if (p.name !== undefined) layer.name = p.name;
            if (p.enabled !== undefined) layer.enabled = p.enabled;
            if (p.solo !== undefined) layer.solo = p.solo;
            if (p.locked !== undefined) layer.locked = p.locked;
            if (p.shy !== undefined) layer.shy = p.shy;
            if (p.label !== undefined) layer.label = p.label;
            if (p.inPoint !== undefined) layer.inPoint = p.inPoint;
            if (p.outPoint !== undefined) layer.outPoint = p.outPoint;
            if (p.startTime !== undefined) layer.startTime = p.startTime;
            if (p.blendMode) applyBlendMode(layer, p.blendMode);
            if (p.opacity !== undefined) layer.property("ADBE Transform Group").property("ADBE Opacity").setValue(p.opacity);
            if (p.parent !== undefined) {
                layer.parent = p.parent === "" ? null : comp.layer(p.parent);
            }
            if (p.text !== undefined && layer instanceof TextLayer) {
                var tp = layer.property("Source Text");
                var doc = tp.value;
                doc.text = p.text;
                tp.setValue(doc);
            }
            return summarizeLayer(layer);
        },
        delete_layer: function (p) {
            var comp = getComp(p);
            var layer = getLayer(comp, p);
            var name = layer.name;
            layer.remove();
            return { deleted: name };
        },

        // 4. Footage
        import_footage: function (p) {
            var f = new File(p.path);
            if (!f.exists) throw new Error("Footage file not found: " + p.path);
            var opts = new ImportOptions(f);
            if (p.importAs === "comp") opts.importAs = ImportAsType.COMP;
            else if (p.importAs === "compCropped") opts.importAs = ImportAsType.COMP_CROPPED_LAYERS;
            if (p.sequence) opts.sequence = true;
            var item = app.project.importFile(opts);
            return { id: item.id, name: item.name, width: item.width, height: item.height, duration: item.duration };
        },
        list_footage: function () {
            var out = [];
            for (var i = 1; i <= app.project.numItems; i++) {
                var it = app.project.item(i);
                if (it instanceof FootageItem) {
                    out.push({
                        id: it.id,
                        name: it.name,
                        width: it.width,
                        height: it.height,
                        duration: it.duration,
                        footageMissing: it.footageMissing,
                        file: it.file ? it.file.fsName : null
                    });
                }
            }
            return out;
        },
        add_footage_to_comp: function (p) {
            var comp = getComp(p);
            var item = findItemByNameOrId(p.item, p.itemId);
            if (!item) throw new Error("Item not found: " + (p.item || p.itemId));
            var layer = comp.layers.add(item);
            if (p.startTime !== undefined) layer.startTime = p.startTime;
            if (p.fitToComp && item.width > 0 && item.height > 0) {
                var sx = (comp.width / item.width) * 100;
                var sy = (comp.height / item.height) * 100;
                var s = Math.min(sx, sy);
                layer.property("ADBE Transform Group").property("ADBE Scale").setValue([s, s]);
            }
            return summarizeLayer(layer);
        },
        replace_footage: function (p) {
            var item = findItemByNameOrId(p.item, null);
            if (!item || !(item instanceof FootageItem)) throw new Error("Footage item not found: " + p.item);
            var f = new File(p.path);
            if (!f.exists) throw new Error("Replacement file not found: " + p.path);
            item.replace(f);
            return { replaced: item.name, file: f.fsName };
        },

        // 5. Animation
        get_property: function (p) {
            var comp = getComp(p);
            var layer = getLayer(comp, p);
            var prop = resolveProperty(layer, p.property);
            var val = (p.time !== undefined && prop.canVaryOverTime) ? prop.valueAtTime(p.time, false) : prop.value;
            var keys = [];
            for (var k = 1; k <= prop.numKeys; k++) {
                keys.push({ time: prop.keyTime(k), value: prop.keyValue(k) });
            }
            return {
                name: prop.name,
                matchName: prop.matchName,
                value: val,
                numKeys: prop.numKeys,
                keyframes: keys,
                expression: prop.canSetExpression ? prop.expression : ""
            };
        },
        set_property: function (p) {
            var comp = getComp(p);
            var layer = getLayer(comp, p);
            var prop = resolveProperty(layer, p.property);
            if (p.time !== undefined) prop.setValueAtTime(p.time, p.value);
            else prop.setValue(p.value);
            return { property: prop.name, value: p.value, time: p.time };
        },
        set_keyframes: function (p) {
            var comp = getComp(p);
            var layer = getLayer(comp, p);
            var prop = resolveProperty(layer, p.property);
            var kfs = p.keyframes || [];
            for (var i = 0; i < kfs.length; i++) {
                prop.setValueAtTime(kfs[i].time, kfs[i].value);
            }
            for (var j = 0; j < kfs.length; j++) {
                if (kfs[j].easing && kfs[j].easing !== "linear") {
                    applyEasePreset(prop, kfs[j].easing, null);
                    break;
                }
            }
            return { property: prop.name, numKeys: prop.numKeys };
        },
        clear_keyframes: function (p) {
            var comp = getComp(p);
            var layer = getLayer(comp, p);
            var prop = resolveProperty(layer, p.property);
            while (prop.numKeys > 0) prop.removeKey(1);
            return { cleared: prop.name };
        },
        apply_easing: function (p) {
            var comp = getComp(p);
            var layer = getLayer(comp, p);
            var prop = resolveProperty(layer, p.property);
            applyEasePreset(prop, p.preset || "easyEase", p.influence);
            return { property: prop.name, preset: p.preset || "easyEase", numKeys: prop.numKeys };
        },
        link_properties: function (p) {
            var comp = getComp(p);
            var layer = getLayer(comp, p);
            var prop = resolveProperty(layer, p.targetProperty);
            var suffix = p.offset ? (" " + p.offset) : "";
            var expr = 'thisComp.layer("' + escapeStr(p.sourceLayer) + '").' + p.sourceProperty + suffix;
            prop.expression = expr;
            return { linked: true, expression: expr };
        },

        // 6. Expressions
        get_expression: function (p) {
            var comp = getComp(p);
            var layer = getLayer(comp, p);
            var prop = resolveProperty(layer, p.property);
            return {
                property: prop.name,
                expression: prop.expression,
                enabled: prop.expressionEnabled,
                error: prop.expressionError
            };
        },
        set_expression: function (p) {
            var comp = getComp(p);
            var layer = getLayer(comp, p);
            var prop = resolveProperty(layer, p.property);
            prop.expression = p.expression;
            if (p.enabled !== undefined) prop.expressionEnabled = p.enabled;
            return {
                property: prop.name,
                expression: prop.expression,
                enabled: prop.expressionEnabled,
                error: prop.expressionError
            };
        },
        validate_expression: function (p) {
            var comp = getComp(p);
            var layer = getLayer(comp, p);
            var prop = resolveProperty(layer, p.property);
            return {
                valid: !prop.expressionError,
                error: prop.expressionError || null
            };
        },

        // 7. Masks
        list_masks: function (p) {
            var comp = getComp(p);
            var layer = getLayer(comp, p);
            var parade = layer.property("ADBE Mask Parade");
            var out = [];
            if (!parade) return out;
            for (var i = 1; i <= parade.numProperties; i++) {
                var m = parade.property(i);
                out.push({
                    index: i,
                    name: m.name,
                    inverted: m.inverted,
                    feather: m.property("ADBE Mask Feather").value,
                    opacity: m.property("ADBE Mask Opacity").value,
                    expansion: m.property("ADBE Mask Offset").value
                });
            }
            return out;
        },
        add_mask: function (p) {
            var comp = getComp(p);
            var layer = getLayer(comp, p);
            var mask = layer.Masks.addProperty("ADBE Mask Atom");
            if (p.name) mask.name = p.name;
            var shape = new Shape();
            if (p.vertices && p.vertices.length > 0) {
                shape.vertices = p.vertices;
                shape.closed = true;
            } else {
                var r = p.rect || [0, 0, comp.width * 0.5, comp.height * 0.5];
                shape.vertices = [[r[0], r[1]], [r[0] + r[2], r[1]], [r[0] + r[2], r[1] + r[3]], [r[0], r[1] + r[3]]];
                shape.closed = true;
            }
            mask.property("ADBE Mask Shape").setValue(shape);
            if (p.inverted !== undefined) mask.inverted = p.inverted;
            if (p.feather) mask.property("ADBE Mask Feather").setValue(p.feather);
            return { name: mask.name, index: mask.propertyIndex };
        },
        update_mask: function (p) {
            var comp = getComp(p);
            var layer = getLayer(comp, p);
            var parade = layer.property("ADBE Mask Parade");
            var mask = p.maskIndex ? parade.property(p.maskIndex) : parade.property(p.mask);
            if (!mask) throw new Error("Mask not found.");
            if (p.name !== undefined) mask.name = p.name;
            if (p.inverted !== undefined) mask.inverted = p.inverted;
            if (p.feather) mask.property("ADBE Mask Feather").setValue(p.feather);
            if (p.opacity !== undefined) mask.property("ADBE Mask Opacity").setValue(p.opacity);
            if (p.expansion !== undefined) mask.property("ADBE Mask Offset").setValue(p.expansion);
            return { name: mask.name, index: mask.propertyIndex };
        },
        delete_mask: function (p) {
            var comp = getComp(p);
            var layer = getLayer(comp, p);
            var parade = layer.property("ADBE Mask Parade");
            var mask = p.maskIndex ? parade.property(p.maskIndex) : parade.property(p.mask);
            if (!mask) throw new Error("Mask not found.");
            var name = mask.name;
            mask.remove();
            return { deleted: name };
        },

        // 8. 3D
        enable_3d_layer: function (p) {
            var comp = getComp(p);
            var layer = getLayer(comp, p);
            layer.threeDLayer = p.enabled !== false;
            return summarizeLayer(layer);
        },
        add_camera: function (p) {
            var comp = getComp(p);
            var center = p.centerPoint || [comp.width / 2, comp.height / 2];
            var cam = comp.layers.addCamera(p.name || "Camera 1", center);
            if (p.focalLength) cam.property("ADBE Camera Options Group").property("ADBE Camera Zoom").setValue(p.focalLength);
            if (p.position) cam.property("ADBE Transform Group").property("ADBE Position").setValue(p.position);
            return summarizeLayer(cam);
        },
        add_light: function (p) {
            var comp = getComp(p);
            var map = {
                point: LightType.POINT,
                spot: LightType.SPOT,
                parallel: LightType.PARALLEL,
                ambient: LightType.AMBIENT
            };
            var lType = map[p.lightType] || LightType.POINT;
            var light = comp.layers.addLight(p.name || "Light 1", [comp.width / 2, comp.height / 2]);
            light.lightType = lType;
            if (p.color) light.property("ADBE Light Options Group").property("ADBE Light Color").setValue(p.color);
            if (p.intensity !== undefined) light.property("ADBE Light Options Group").property("ADBE Light Intensity").setValue(p.intensity);
            if (p.position) light.property("ADBE Transform Group").property("ADBE Position").setValue(p.position);
            return summarizeLayer(light);
        },
        set_camera_or_light: function (p) {
            var comp = getComp(p);
            var layer = getLayer(comp, p);
            if (p.position) layer.property("ADBE Transform Group").property("ADBE Position").setValue(p.position);
            if (p.pointOfInterest) layer.property("ADBE Transform Group").property("ADBE Anchor Point").setValue(p.pointOfInterest);
            if (layer instanceof CameraLayer) {
                var co = layer.property("ADBE Camera Options Group");
                if (p.zoom !== undefined) co.property("ADBE Camera Zoom").setValue(p.zoom);
                if (p.depthOfField !== undefined) co.property("ADBE Camera Depth of Field").setValue(p.depthOfField ? 1 : 0);
            }
            if (layer instanceof LightLayer) {
                var lo = layer.property("ADBE Light Options Group");
                if (p.intensity !== undefined) lo.property("ADBE Light Intensity").setValue(p.intensity);
                if (p.color) lo.property("ADBE Light Color").setValue(p.color);
                if (p.coneAngle !== undefined) lo.property("ADBE Light Cone Angle").setValue(p.coneAngle);
            }
            return summarizeLayer(layer);
        },

        // 9. Effects
        list_effects: function (p) {
            var comp = getComp(p);
            var layer = getLayer(comp, p);
            var parade = layer.property("ADBE Effect Parade");
            var out = [];
            if (!parade) return out;
            for (var i = 1; i <= parade.numProperties; i++) {
                var fx = parade.property(i);
                out.push({ index: i, name: fx.name, matchName: fx.matchName, enabled: fx.enabled });
            }
            return out;
        },
        add_effect: function (p) {
            var comp = getComp(p);
            var layer = getLayer(comp, p);
            var fx = layer.property("ADBE Effect Parade").addProperty(p.effect);
            if (p.name) fx.name = p.name;
            return { name: fx.name, matchName: fx.matchName, index: fx.propertyIndex };
        },
        set_effect_param: function (p) {
            var comp = getComp(p);
            var layer = getLayer(comp, p);
            var fx = layer.property("ADBE Effect Parade").property(p.effect);
            if (!fx) throw new Error("Effect not found: " + p.effect);
            var param = /^\d+$/.test(String(p.param)) ? fx.property(parseInt(p.param, 10)) : fx.property(p.param);
            if (!param) throw new Error("Effect param not found: " + p.param);
            if (p.time !== undefined) param.setValueAtTime(p.time, p.value);
            else param.setValue(p.value);
            return { effect: fx.name, param: param.name, value: p.value };
        },
        remove_effect: function (p) {
            var comp = getComp(p);
            var layer = getLayer(comp, p);
            var fx = layer.property("ADBE Effect Parade").property(p.effect);
            if (!fx) throw new Error("Effect not found: " + p.effect);
            var name = fx.name;
            fx.remove();
            return { removed: name };
        },
        apply_ffx_preset: function (p) {
            var comp = getComp(p);
            var layer = getLayer(comp, p);
            var f = new File(p.presetPath);
            if (!f.exists) throw new Error("Preset file not found: " + p.presetPath);
            layer.applyPreset(f);
            return { applied: f.fsName, layer: layer.name };
        },

        // 10. Macros, audio, markers, capture, JSX escape hatch
        create_lower_third: function (p) {
            var comp = getComp(p);
            var st = p.startTime || 0;
            var dur = p.duration || 5;
            var accent = p.accentColor || [0.22, 0.55, 0.98];
            var bar = comp.layers.addSolid(accent, "LT_Bar", Math.round(comp.width * 0.42), 110, 1, dur);
            bar.startTime = st;
            var barPos = bar.property("ADBE Transform Group").property("ADBE Position");
            barPos.setValueAtTime(st, [-300, comp.height - 150]);
            barPos.setValueAtTime(st + 0.5, [Math.round(comp.width * 0.25), comp.height - 150]);
            barPos.setValueAtTime(st + dur - 0.5, [Math.round(comp.width * 0.25), comp.height - 150]);
            barPos.setValueAtTime(st + dur, [-300, comp.height - 150]);
            applyEasePreset(barPos, "snappy", 75);

            var title = comp.layers.addText(p.title || "");
            title.name = "LT_Title";
            title.startTime = st;
            var tDoc = title.property("Source Text").value;
            tDoc.fontSize = 42;
            tDoc.fillColor = [1, 1, 1];
            title.property("Source Text").setValue(tDoc);
            title.parent = bar;
            title.property("ADBE Transform Group").property("ADBE Position").setValue([-150, -10]);
            return { bar: bar.name, title: title.name };
        },
        create_title_card: function (p) {
            var comp = getComp(p);
            var st = p.startTime || 0;
            var dur = p.duration || 4;
            var bg = null;
            if (p.bgColor) {
                bg = comp.layers.addSolid(p.bgColor, "TitleCard_BG", comp.width, comp.height, 1, dur);
                bg.startTime = st;
            }
            var title = comp.layers.addText(p.title || "");
            title.name = "TitleCard_Main";
            title.startTime = st;
            var doc = title.property("Source Text").value;
            doc.fontSize = 84;
            doc.fillColor = p.textColor || [1, 1, 1];
            doc.justification = ParagraphJustification.CENTER_JUSTIFY;
            title.property("Source Text").setValue(doc);
            title.property("ADBE Transform Group").property("ADBE Position").setValue([comp.width / 2, comp.height / 2]);
            var op = title.property("ADBE Transform Group").property("ADBE Opacity");
            op.setValueAtTime(st, 0);
            op.setValueAtTime(st + 0.6, 100);
            op.setValueAtTime(st + dur - 0.5, 100);
            op.setValueAtTime(st + dur, 0);
            applyEasePreset(op, "smooth", 65);
            return { title: title.name, bg: bg ? bg.name : null };
        },
        apply_transition_macro: function (p) {
            var comp = getComp(p);
            var layer = getLayer(comp, p);
            var inD = p.inDuration || 0.5;
            var outD = p.outDuration || 0.4;
            var st = layer.inPoint;
            var en = layer.outPoint;
            var tr = layer.property("ADBE Transform Group");
            var preset = p.preset || "fade";
            if (preset === "fade" || preset === "blurReveal") {
                var op = tr.property("ADBE Opacity");
                op.setValueAtTime(st, 0);
                op.setValueAtTime(st + inD, 100);
                op.setValueAtTime(en - outD, 100);
                op.setValueAtTime(en, 0);
                applyEasePreset(op, "smooth", 65);
            }
            if (preset === "slideUp" || preset === "slideLeft") {
                var pos = tr.property("ADBE Position");
                var cur = pos.value;
                var off = preset === "slideUp" ? [cur[0], cur[1] + 120] : [cur[0] + 180, cur[1]];
                pos.setValueAtTime(st, off);
                pos.setValueAtTime(st + inD, cur);
                applyEasePreset(pos, "snappy", 75);
            }
            if (preset === "popScale") {
                var sc = tr.property("ADBE Scale");
                var base = sc.value;
                sc.setValueAtTime(st, [0, 0]);
                sc.setValueAtTime(st + inD, [base[0] * 1.08, base[1] * 1.08]);
                sc.setValueAtTime(st + inD + 0.15, base);
                applyEasePreset(sc, "snappy", 70);
            }
            return { layer: layer.name, preset: preset };
        },
        add_marker: function (p) {
            var comp = getComp(p);
            var mv = new MarkerValue(p.comment || "");
            if (p.duration !== undefined) mv.duration = p.duration;
            if (p.label !== undefined) mv.label = p.label;
            if (p.layer || p.layerIndex) {
                var layer = getLayer(comp, p);
                layer.property("ADBE Marker").setValueAtTime(p.time, mv);
                return { target: layer.name, time: p.time, comment: p.comment };
            }
            comp.markerProperty.setValueAtTime(p.time, mv);
            return { target: comp.name, time: p.time, comment: p.comment };
        },
        analyze_audio_keyframes: function (p) {
            var comp = getComp(p);
            comp.openInViewer();
            var cmdId = app.findMenuCommandId("Convert Audio to Keyframes");
            if (!cmdId) throw new Error("Menu command 'Convert Audio to Keyframes' not found.");
            app.executeCommand(cmdId);
            return { executed: true, comp: comp.name };
        },
        capture_frame: function (p) {
            var comp = getComp(p);
            var t = (p.time !== undefined) ? p.time : comp.time;
            var outPath = p.outputPath || (Folder.temp.fsName + "/ae_frame_" + (new Date().getTime()) + ".png");
            var f = new File(outPath);
            comp.saveFrameToPng(t, f);
            return { outputPath: f.fsName, time: t, comp: comp.name };
        },
        execute_jsx: function (p) {
            var fn = new Function(p.code);
            var result = fn();
            return result === undefined ? null : result;
        },

        // 11. Render
        add_to_render_queue: function (p) {
            var comp = getComp(p);
            var rqItem = app.project.renderQueue.items.add(comp);
            if (p.renderTemplate) rqItem.applyTemplate(p.renderTemplate);
            var om = rqItem.outputModule(1);
            if (p.outputModuleTemplate) om.applyTemplate(p.outputModuleTemplate);
            if (p.outputPath) om.file = new File(p.outputPath);
            return {
                index: app.project.renderQueue.numItems,
                comp: comp.name,
                outputPath: om.file ? om.file.fsName : null
            };
        },
        list_render_queue: function () {
            var rq = app.project.renderQueue;
            var out = [];
            for (var i = 1; i <= rq.numItems; i++) {
                var item = rq.item(i);
                var om = item.outputModule(1);
                out.push({
                    index: i,
                    comp: item.comp ? item.comp.name : null,
                    status: String(item.status),
                    outputPath: om.file ? om.file.fsName : null
                });
            }
            return out;
        },
        start_render: function () {
            app.project.renderQueue.render();
            return { rendered: true };
        },
        export_project_json: function (p) {
            var snapshot = HANDLERS.get_project_info({ includeItems: true });
            snapshot.compsDetailed = [];
            for (var i = 1; i <= app.project.numItems; i++) {
                var it = app.project.item(i);
                if (it instanceof CompItem) {
                    var c = summarizeComp(it);
                    c.layers = [];
                    for (var j = 1; j <= it.numLayers; j++) {
                        c.layers.push(summarizeLayer(it.layer(j)));
                    }
                    snapshot.compsDetailed.push(c);
                }
            }
            if (p.outputPath) {
                writeTextFileAtomic(p.outputPath, jsonStringify(snapshot));
                return { outputPath: p.outputPath, comps: snapshot.compsDetailed.length };
            }
            return snapshot;
        }
    };

    function runRequestObject(req) {
        var action = req.action;
        var handler = HANDLERS[action];
        if (!handler) {
            return {
                ok: false,
                id: req.id,
                error: { code: "UNKNOWN_ACTION", message: "Unknown action: " + action }
            };
        }
        var useUndo = Boolean(req.undoLabel && req.undoLabel !== "");
        if (useUndo) app.beginUndoGroup("[ae-bridge] " + req.undoLabel);
        try {
            var data = handler(req.params || {});
            return { ok: true, id: req.id, data: data };
        } catch (e) {
            return {
                ok: false,
                id: req.id,
                error: {
                    code: "JSX_ERROR",
                    message: e.toString(),
                    line: e.line || null
                }
            };
        } finally {
            if (useUndo) app.endUndoGroup();
        }
    }

    function executeJsonString(jsonText) {
        try {
            var req = jsonParse(jsonText);
            return jsonStringify(runRequestObject(req));
        } catch (e) {
            return jsonStringify({
                ok: false,
                error: { code: "JSX_ERROR", message: "Failed to parse request: " + e.toString() }
            });
        }
    }

    function writeHeartbeat() {
        try {
            var ipcDir = ensureFolder(getBridgeHome() + "/ipc");
            var hbPath = ipcDir.fsName + "/heartbeat.json";
            var payload = jsonStringify({
                ts: new Date().getTime(),
                appName: app.appName,
                version: app.version
            });
            writeTextFileAtomic(hbPath, payload);
        } catch (e) {
            // Silently ignore if write permission is not enabled yet
        }
    }

    function pollIpcOnce() {
        try {
            var home = getBridgeHome();
            var reqDir = ensureFolder(home + "/ipc/requests");
            var resDir = ensureFolder(home + "/ipc/responses");
            writeHeartbeat();

            var files = reqDir.getFiles("req_*.json");
            if (!files || files.length === 0) return;

            for (var i = 0; i < files.length; i++) {
                var f = files[i];
                if (!(f instanceof File)) continue;
                var raw = readTextFile(f);
                f.remove();
                var req = jsonParse(raw);
                var res = runRequestObject(req);
                var resPath = resDir.fsName + "/res_" + req.id + ".json";
                writeTextFileAtomic(resPath, jsonStringify(res));
            }
        } catch (e) {
            // Keep polling alive
        }
    }

    global.AE_BRIDGE = {
        executeJsonString: executeJsonString,
        runRequestObject: runRequestObject,
        pollIpcOnce: pollIpcOnce,
        writeHeartbeat: writeHeartbeat
    };
})($.global);
