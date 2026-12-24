/*
 * AE Bridge Startup Worker (ES3 compatible)
 * Automatically starts the File IPC polling loop inside After Effects.
 */
(function (global) {
    if (typeof global.AE_BRIDGE === "undefined") {
        var coreFile = new File(new File($.fileName).parent.fsName + "/ae-bridge-core.jsx");
        if (coreFile.exists) {
            $.evalFile(coreFile);
        }
    }
    if (typeof global.AE_BRIDGE_POLL_TASK_ID === "undefined") {
        global.AE_BRIDGE_POLL_TASK_ID = app.scheduleTask(
            "if ($.global.AE_BRIDGE) $.global.AE_BRIDGE.pollIpcOnce();",
            350,
            true
        );
    }
})($.global);
