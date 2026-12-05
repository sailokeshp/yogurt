package dev.tigernotes.app;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(
    name = "NoteRecorder",
    permissions = {
        @Permission(alias = "mic", strings = { Manifest.permission.RECORD_AUDIO }),
        @Permission(alias = "notifications", strings = { "android.permission.POST_NOTIFICATIONS" })
    }
)
public class NoteRecorderPlugin extends Plugin {

    @PluginMethod
    public void start(PluginCall call) {
        if (getPermissionState("mic") != PermissionState.GRANTED
            || (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") == PermissionState.PROMPT)) {
            requestPermissionForAliases(new String[] { "mic", "notifications" }, call, "permissionsResult");
            return;
        }
        launch(call);
    }

    @PermissionCallback
    private void permissionsResult(PluginCall call) {
        if (getPermissionState("mic") != PermissionState.GRANTED) {
            call.reject("Microphone permission was denied. Allow it in Settings > Apps > Tiger Note Taker.");
            return;
        }
        launch(call);
    }

    private void launch(PluginCall call) {
        String apiBase = call.getString("apiBase", "");
        String style = call.getString("style", "standard");
        Intent i = new Intent(getContext(), RecorderService.class)
            .setAction(RecorderService.ACTION_START)
            .putExtra("apiBase", apiBase)
            .putExtra("style", style)
            .putExtra("continueId", call.getString("continueId", ""))
            .putExtra("mode", call.getString("mode", ""))
            .putExtra("when", call.getString("when", ""));
        try {
            ContextCompat.startForegroundService(getContext(), i);
            call.resolve();
        } catch (RuntimeException e) {
            call.reject("Could not start recording: " + e.getMessage());
        }
    }

    private void send(String action, PluginCall call) {
        Intent i = new Intent(getContext(), RecorderService.class).setAction(action);
        try {
            getContext().startService(i);
            call.resolve();
        } catch (RuntimeException e) {
            call.reject(e.getMessage());
        }
    }

    @PluginMethod public void pause(PluginCall call) { send(RecorderService.ACTION_PAUSE, call); }
    @PluginMethod public void resume(PluginCall call) { send(RecorderService.ACTION_RESUME, call); }
    @PluginMethod public void stop(PluginCall call) { send(RecorderService.ACTION_STOP, call); }

    @PluginMethod
    public void getState(PluginCall call) {
        try {
            call.resolve(JSObject.fromJSONObject(RecorderService.snapshot()));
        } catch (org.json.JSONException e) {
            call.reject("Could not read the recorder state.");
        }
    }

    @PluginMethod
    public void reset(PluginCall call) {
        RecorderService.reset();
        call.resolve();
    }

    @PluginMethod
    public void batteryStatus(PluginCall call) {
        PowerManager pm = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
        JSObject o = new JSObject();
        o.put("unrestricted", pm.isIgnoringBatteryOptimizations(getContext().getPackageName()));
        o.put("manufacturer", Build.MANUFACTURER);
        call.resolve(o);
    }

    @PluginMethod
    public void openBatterySettings(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
        try {
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
        } catch (RuntimeException e) {
            Intent fallback = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.parse("package:" + getContext().getPackageName())).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(fallback);
        }
        call.resolve();
    }
}
