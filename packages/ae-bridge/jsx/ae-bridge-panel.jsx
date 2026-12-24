/*
 * AE Bridge Optional ScriptUI Status Panel (ES3 compatible)
 */
(function (thisObj) {
    function buildUI(obj) {
        var win = (obj instanceof Panel) ? obj : new Window("palette", "AE Bridge", undefined, { resizeable: true });
        win.orientation = "column";
        win.alignChildren = ["fill", "top"];
        win.spacing = 8;
        win.margins = 12;

        var statusText = win.add("statictext", undefined, "AE Bridge File IPC: Active");
        var btnRow = win.add("group");
        btnRow.orientation = "row";
        var pingBtn = btnRow.add("button", undefined, "Ping");
        var openBtn = btnRow.add("button", undefined, "Open IPC Folder");

        pingBtn.onClick = function () {
            if ($.global.AE_BRIDGE) {
                $.global.AE_BRIDGE.writeHeartbeat();
                statusText.text = "Heartbeat updated at " + new Date().toLocaleTimeString();
            } else {
                statusText.text = "AE Bridge core not loaded.";
            }
        };

        openBtn.onClick = function () {
            var dir = new Folder(Folder("~").fsName + "/.ae-bridge/ipc");
            if (!dir.exists) dir.create();
            dir.execute();
        };

        win.layout.layout(true);
        return win;
    }

    var ui = buildUI(thisObj);
    if (ui instanceof Window) {
        ui.center();
        ui.show();
    }
})(this);
