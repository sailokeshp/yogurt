package dev.tigernotes.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.MediaRecorder;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;

import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Records the meeting in a foreground service so it keeps running with the screen off.
 * Audio is cut into 90 second segments. Each segment is uploaded for transcription while
 * recording continues, and the notes are requested when the user stops.
 */
public class RecorderService extends Service {
    static final String ACTION_START = "dev.tigernotes.app.START";
    static final String ACTION_PAUSE = "dev.tigernotes.app.PAUSE";
    static final String ACTION_RESUME = "dev.tigernotes.app.RESUME";
    static final String ACTION_STOP = "dev.tigernotes.app.STOP";

    private static final String CHANNEL_ID = "recording";
    private static final String DONE_CHANNEL_ID = "done";
    private static final int NOTIFICATION_ID = 4201;
    private static final int DONE_NOTIFICATION_ID = 4202;
    private static final long SEGMENT_MS = 90_000;
    private static final long MIN_SEGMENT_BYTES = 2_000;

    // State shared with the plugin (read from the WebView thread, written here).
    static volatile String status = "idle"; // idle | recording | paused | processing | done | error
    static volatile double level = 0;
    static volatile String text = "";
    static volatile String meetingId = null;
    static volatile String error = null;
    static volatile int failedSegments = 0;
    private static volatile long runStart = 0;
    private static volatile long elapsedBefore = 0;

    static JSONObject snapshot() {
        JSONObject o = new JSONObject();
        try {
            long elapsed = elapsedBefore + ("recording".equals(status) ? System.currentTimeMillis() - runStart : 0);
            o.put("api", 2); // 2 = can continue an existing meeting
            o.put("status", status);
            o.put("elapsedMs", elapsed);
            o.put("level", level);
            o.put("text", text);
            o.put("meetingId", meetingId == null ? JSONObject.NULL : meetingId);
            o.put("error", error == null ? JSONObject.NULL : error);
            o.put("failedSegments", failedSegments);
        } catch (Exception ignored) { }
        return o;
    }

    static void reset() {
        if ("recording".equals(status) || "paused".equals(status) || "processing".equals(status)) return;
        status = "idle"; level = 0; text = ""; meetingId = null; error = null;
        failedSegments = 0; elapsedBefore = 0; runStart = 0;
    }

    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService uploader = Executors.newSingleThreadExecutor();
    private final List<String> parts = new CopyOnWriteArrayList<>();
    private MediaRecorder recorder;
    private File segmentFile;
    private PowerManager.WakeLock wakeLock;
    private String apiBase = "";
    private String style = "standard";
    private String continueId = "";
    private String continueMode = "append";
    private String when = "";

    private final Runnable rotate = () -> {
        if (!"recording".equals(status)) return;
        stopSegment();
        startSegment();
    };

    private final Runnable meter = new Runnable() {
        @Override public void run() {
            if ("recording".equals(status) && recorder != null) {
                try {
                    double amp = recorder.getMaxAmplitude() / 9000.0;
                    level += (Math.min(amp, 1.0) - level) * 0.35;
                } catch (RuntimeException ignored) { }
            } else {
                level = 0;
            }
            if ("recording".equals(status) || "paused".equals(status)) main.postDelayed(this, 80);
        }
    };

    @Override public IBinder onBind(Intent intent) { return null; }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || intent.getAction() == null) { stopSelf(); return START_NOT_STICKY; }
        switch (intent.getAction()) {
            case ACTION_START: onStart(intent); break;
            case ACTION_PAUSE: onPause(); break;
            case ACTION_RESUME: onResume(); break;
            case ACTION_STOP: onStop(); break;
            default: break;
        }
        return START_NOT_STICKY;
    }

    private void onStart(Intent intent) {
        if ("recording".equals(status) || "paused".equals(status) || "processing".equals(status)) return;
        apiBase = intent.getStringExtra("apiBase") == null ? "" : intent.getStringExtra("apiBase");
        style = intent.getStringExtra("style") == null ? "standard" : intent.getStringExtra("style");
        continueId = intent.getStringExtra("continueId") == null ? "" : intent.getStringExtra("continueId");
        String m = intent.getStringExtra("mode");
        continueMode = "rewrite".equals(m) ? "rewrite" : "append";
        when = intent.getStringExtra("when") == null ? "" : intent.getStringExtra("when");
        parts.clear();
        status = "idle"; level = 0; text = ""; meetingId = null; error = null;
        failedSegments = 0; elapsedBefore = 0;

        createChannels();
        try {
            ServiceCompat.startForeground(this, NOTIFICATION_ID, buildNotification(),
                    Build.VERSION.SDK_INT >= 29 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE : 0);
        } catch (RuntimeException e) {
            fail("Android would not let the app record in the background.");
            return;
        }
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "tigernotes:recording");
        wakeLock.acquire(6 * 60 * 60 * 1000L);

        runStart = System.currentTimeMillis();
        status = "recording";
        if (!startSegment()) return;
        main.post(meter);
        refreshNotification();
    }

    private void onPause() {
        if (!"recording".equals(status)) return;
        elapsedBefore += System.currentTimeMillis() - runStart;
        status = "paused";
        stopSegment(); // flushes this stretch of audio to transcription
        refreshNotification();
    }

    private void onResume() {
        if (!"paused".equals(status)) return;
        runStart = System.currentTimeMillis();
        status = "recording";
        if (!startSegment()) return;
        main.post(meter);
        refreshNotification();
    }

    private void onStop() {
        if (!"recording".equals(status) && !"paused".equals(status)) return;
        if ("recording".equals(status)) elapsedBefore += System.currentTimeMillis() - runStart;
        status = "processing";
        stopSegment();
        refreshNotification();
        uploader.execute(this::finalizeMeeting);
    }

    // ---------- recording ----------

    private boolean startSegment() {
        try {
            segmentFile = File.createTempFile("seg", ".m4a", getCacheDir());
            MediaRecorder r = new MediaRecorder();
            r.setAudioSource(MediaRecorder.AudioSource.MIC);
            r.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
            r.setAudioEncoder(MediaRecorder.AudioEncoder.AAC);
            r.setAudioChannels(1);
            r.setAudioSamplingRate(16000);
            r.setAudioEncodingBitRate(48000);
            r.setOutputFile(segmentFile.getAbsolutePath());
            r.prepare();
            r.start();
            recorder = r;
            main.postDelayed(rotate, SEGMENT_MS);
            return true;
        } catch (Exception e) {
            recorder = null;
            fail("Could not start the microphone. Is another app using it?");
            return false;
        }
    }

    private void stopSegment() {
        main.removeCallbacks(rotate);
        File file = segmentFile;
        segmentFile = null;
        MediaRecorder r = recorder;
        recorder = null;
        boolean ok = true;
        if (r != null) {
            try { r.stop(); } catch (RuntimeException e) { ok = false; }
            try { r.release(); } catch (RuntimeException ignored) { }
        }
        if (file == null) return;
        if (ok && file.length() > MIN_SEGMENT_BYTES) enqueueUpload(file);
        else //noinspection ResultOfMethodCallIgnored
            file.delete();
    }

    // ---------- uploading ----------

    private void enqueueUpload(File file) {
        uploader.execute(() -> {
            String result = transcribeWithRetry(file);
            //noinspection ResultOfMethodCallIgnored
            file.delete();
            if (result == null) { failedSegments++; return; }
            if (!result.isEmpty()) {
                parts.add(result);
                text = String.join(" ", parts);
            }
        });
    }

    private String transcribeWithRetry(File file) {
        byte[] audio;
        try { audio = readAll(file); } catch (IOException e) { return null; }
        long[] waits = {0, 2000, 6000};
        for (long wait : waits) {
            if (wait > 0) { try { Thread.sleep(wait); } catch (InterruptedException ignored) { } }
            try {
                String body = post("/api/transcribe", "audio/mp4", audio);
                return new JSONObject(body).optString("text", "").trim();
            } catch (HttpFailure e) {
                if (e.code >= 400 && e.code < 500) { error = e.getMessage(); return null; }
            } catch (Exception ignored) { }
        }
        return null;
    }

    private void finalizeMeeting() {
        String transcript = String.join(" ", parts).trim();
        if (transcript.isEmpty()) {
            finishWithError(failedSegments > 0
                    ? (error != null ? error : "Transcription failed. Check your internet connection and try again.")
                    : "No speech was detected.");
            return;
        }
        try {
            JSONObject payload = new JSONObject();
            payload.put("transcript", transcript);
            payload.put("style", style);
            if (!continueId.isEmpty()) {
                // Add this recording to an existing meeting instead of creating a new one.
                payload.put("mode", continueMode);
                payload.put("when", when);
                String body = post("/api/meetings/" + continueId + "/continue", "application/json",
                        payload.toString().getBytes(StandardCharsets.UTF_8));
                meetingId = new JSONObject(body).optString("id", continueId);
            } else {
                String body = post("/api/meetings", "application/json", payload.toString().getBytes(StandardCharsets.UTF_8));
                meetingId = new JSONObject(body).getString("id");
            }
            status = "done";
            main.post(() -> { notifyDone(); shutDown(); });
        } catch (Exception e) {
            finishWithError("Your transcript is safe, but the notes could not be saved: " + e.getMessage());
        }
    }

    private void finishWithError(String message) {
        error = message;
        status = "error";
        main.post(() -> { notifyDone(); shutDown(); });
    }

    private static class HttpFailure extends IOException {
        final int code;
        HttpFailure(int code, String message) { super(message); this.code = code; }
    }

    private String post(String path, String contentType, byte[] body) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(apiBase + path).openConnection();
        try {
            c.setRequestMethod("POST");
            c.setConnectTimeout(20_000);
            c.setReadTimeout(180_000);
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", contentType);
            c.setFixedLengthStreamingMode(body.length);
            try (OutputStream out = c.getOutputStream()) { out.write(body); }
            int code = c.getResponseCode();
            InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
            String response = in == null ? "" : new String(readAll(in), StandardCharsets.UTF_8);
            if (code >= 400) {
                String message = "HTTP " + code;
                try { message = new JSONObject(response).optString("error", message); } catch (Exception ignored) { }
                throw new HttpFailure(code, message);
            }
            return response;
        } finally {
            c.disconnect();
        }
    }

    private static byte[] readAll(File file) throws IOException {
        try (FileInputStream in = new FileInputStream(file)) { return readAll(in); }
    }

    private static byte[] readAll(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[16 * 1024];
        int n;
        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        return out.toByteArray();
    }

    // ---------- lifecycle and notifications ----------

    private void fail(String message) {
        error = message;
        status = "error";
        main.removeCallbacks(rotate);
        if (recorder != null) {
            try { recorder.release(); } catch (RuntimeException ignored) { }
            recorder = null;
        }
        shutDown();
    }

    private void shutDown() {
        main.removeCallbacks(rotate);
        main.removeCallbacks(meter);
        level = 0;
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        wakeLock = null;
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    @Override public void onDestroy() {
        main.removeCallbacksAndMessages(null);
        if (recorder != null) {
            try { recorder.release(); } catch (RuntimeException ignored) { }
            recorder = null;
        }
        uploader.shutdown();
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        super.onDestroy();
    }

    private void createChannels() {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = getSystemService(NotificationManager.class);
        NotificationChannel rec = new NotificationChannel(CHANNEL_ID, "Recording", NotificationManager.IMPORTANCE_LOW);
        rec.setDescription("Shown while a meeting is being recorded");
        nm.createNotificationChannel(rec);
        NotificationChannel done = new NotificationChannel(DONE_CHANNEL_ID, "Notes ready", NotificationManager.IMPORTANCE_DEFAULT);
        nm.createNotificationChannel(done);
    }

    private PendingIntent action(String action, int code) {
        Intent i = new Intent(this, RecorderService.class).setAction(action);
        return PendingIntent.getService(this, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private PendingIntent openApp() {
        Intent i = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(this, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private Notification buildNotification() {
        boolean isPaused = "paused".equals(status);
        boolean isProcessing = "processing".equals(status);
        NotificationCompat.Builder b = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.ic_btn_speak_now)
                .setContentTitle(isProcessing ? "Writing your notes…" : isPaused ? "Recording paused" : "Recording meeting")
                .setContentIntent(openApp())
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setCategory(NotificationCompat.CATEGORY_SERVICE)
                .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE);
        if ("recording".equals(status)) {
            b.setUsesChronometer(true).setWhen(System.currentTimeMillis() - elapsedBefore - (System.currentTimeMillis() - runStart));
            b.addAction(0, "Pause", action(ACTION_PAUSE, 1));
            b.addAction(0, "Stop", action(ACTION_STOP, 2));
        } else if (isPaused) {
            long s = elapsedBefore / 1000;
            b.setContentText(String.format("%d:%02d recorded", s / 60, s % 60));
            b.addAction(0, "Resume", action(ACTION_RESUME, 3));
            b.addAction(0, "Stop", action(ACTION_STOP, 2));
        }
        return b.build();
    }

    private void refreshNotification() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        try { nm.notify(NOTIFICATION_ID, buildNotification()); } catch (SecurityException ignored) { }
    }

    private void notifyDone() {
        boolean ok = "done".equals(status);
        Notification n = new NotificationCompat.Builder(this, DONE_CHANNEL_ID)
                .setSmallIcon(android.R.drawable.ic_btn_speak_now)
                .setContentTitle(ok ? "Meeting notes are ready" : "Recording needs attention")
                .setContentText(ok ? "Tap to open them." : (error == null ? "Open the app for details." : error))
                .setContentIntent(openApp())
                .setAutoCancel(true)
                .build();
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        try { nm.notify(DONE_NOTIFICATION_ID, n); } catch (SecurityException ignored) { }
    }
}
