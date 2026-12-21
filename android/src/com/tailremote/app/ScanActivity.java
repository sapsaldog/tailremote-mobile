package com.tailremote.app;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.ImageFormat;
import android.graphics.Rect;
import android.hardware.Camera;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.Looper;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.Surface;
import android.view.SurfaceHolder;
import android.view.SurfaceView;
import android.view.View;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.Toast;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.BinaryBitmap;
import com.google.zxing.DecodeHintType;
import com.google.zxing.MultiFormatReader;
import com.google.zxing.PlanarYUVLuminanceSource;
import com.google.zxing.Result;
import com.google.zxing.common.HybridBinarizer;

import java.util.Collections;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Сканер QR-кодов: превью камеры + декодирование ZXing.
 * Результат возвращается через extra {@link #EXTRA_QR}.
 *
 * Ориентация: setDisplayOrientation по CameraInfo.orientation и повороту экрана.
 * Пропорции: размер превью подбирается под соотношение сторон области,
 * а SurfaceView вписывается в неё без растяжения (письмоbox).
 *
 * Фокус:
 *  - continuous-picture / continuous-video: камера фокусируется непрерывно.
 *    По документации Camera1 после вызова autoFocus() позиция фокуса
 *    фиксируется, и чтобы вернуть непрерывную фокусировку, обязательно нужно
 *    вызвать cancelAutoFocus(). Поэтому в onAutoFocus() (и в watchdog при
 *    зависании) всегда вызывается cancelAutoFocus(), а периодический
 *    autoFocus() в непрерывном режиме не используется.
 *  - AUTO (если непрерывный режим не поддерживается): периодический autoFocus()
 *    с паузой и защитой от «зависшего» вызова.
 *  - касание по превью: cancelAutoFocus -> область фокуса -> autoFocus ->
 *    cancelAutoFocus в колбэке (возврат к непрерывной фокусировке).
 *
 * Декодирование выполняется в отдельном фоновом потоке; в UI-потоке только
 * копирование яркостной плоскости каждого 3-го кадра, поэтому обработчики
 * фокуса и касаний не блокируются.
 */
public class ScanActivity extends Activity implements SurfaceHolder.Callback, Camera.PreviewCallback {

    static final String EXTRA_QR = "qr";
    private static final int REQ_CAMERA_PERMISSION = 301;
    private static final long AF_STUCK_MS = 2500;
    private static final long AF_WATCH_MS = 600;

    private Camera camera;
    private int cameraId = -1;
    private int previewW, previewH;
    private boolean surfaceReady;
    private boolean previewing;
    private SurfaceView surface;
    private FrameLayout surfaceBox;
    private Button torchBtn;
    private Button switchBtn;
    private SurfaceHolder pendingHolder;
    private int frameCount;
    private boolean torchOn;

    // Состояние фокусировки (всё — в UI-потоке).
    private String focusMode;
    private boolean continuousMode;
    private boolean afInProgress;
    private long afStartedAt;
    private long nextAfAt;
    private boolean kickDone;

    private final Handler focusHandler = new Handler(Looper.getMainLooper());
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final MultiFormatReader reader = new MultiFormatReader();
    private final AtomicBoolean done = new AtomicBoolean(false);

    // Декодирование в фоновом потоке.
    private HandlerThread decodeThread;
    private Handler decodeHandler;
    private final AtomicBoolean decodeBusy = new AtomicBoolean(false);
    private byte[] decodeBuf;

    private final Camera.AutoFocusCallback afCallback = new Camera.AutoFocusCallback() {
        @Override public void onAutoFocus(boolean success, Camera cam) {
            if (cam == null || cam != camera) return;
            afInProgress = false;
            long now = SystemClock.elapsedRealtime();
            if (continuousMode) {
                // Фокус зафиксирован после autoFocus() — сбрасываем фиксацию,
                // чтобы камера продолжила фокусироваться непрерывно.
                try { cam.cancelAutoFocus(); } catch (Exception ignored) { }
                nextAfAt = now + 1200;
            } else {
                nextAfAt = now + (success ? 1800 : 900);
            }
        }
    };

    /**
     * Сторож фокусировки: следит за зависшими вызовами autoFocus() и
     * перезапускает фокусировку в режиме AUTO. В непрерывном режиме
     * периодический autoFocus() не делается — иначе камера «залипает».
     */
    private final Runnable focusWatch = new Runnable() {
        @Override public void run() {
            if (camera == null || !previewing || focusMode == null) return;
            long now = SystemClock.elapsedRealtime();
            if (afInProgress && now - afStartedAt > AF_STUCK_MS) {
                // Колбэк так и не пришёл — сбрасываем зависшую фокусировку.
                afInProgress = false;
                try { camera.cancelAutoFocus(); } catch (Exception ignored) { }
                kickDone = false;
                nextAfAt = now + 400;
            }
            if (!afInProgress && now >= nextAfAt) {
                if (!continuousMode || !kickDone) {
                    if (continuousMode) kickDone = true;
                    triggerAutoFocus(-1, -1);
                }
            }
            focusHandler.postDelayed(this, AF_WATCH_MS);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_scan);

        decodeThread = new HandlerThread("tailremote-qr-decode");
        decodeThread.start();
        decodeHandler = new Handler(decodeThread.getLooper());
        Map<DecodeHintType, Object> hints = new HashMap<>();
        hints.put(DecodeHintType.POSSIBLE_FORMATS, EnumSet.of(BarcodeFormat.QR_CODE));
        reader.setHints(hints);

        surfaceBox = (FrameLayout) findViewById(R.id.surfaceBox);
        surface = (SurfaceView) findViewById(R.id.scanSurface);
        torchBtn = (Button) findViewById(R.id.scanTorch);
        switchBtn = (Button) findViewById(R.id.scanSwitch);

        findViewById(R.id.scanCancel).setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { finish(); }
        });
        torchBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { toggleTorch(); }
        });
        switchBtn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { switchCamera(); }
        });
        if (cameraCount() <= 1) switchBtn.setVisibility(View.GONE);

        // Касание превью — навести фокус в эту точку.
        surfaceBox.setOnTouchListener(new View.OnTouchListener() {
            @Override public boolean onTouch(View v, MotionEvent e) {
                if (e.getAction() == MotionEvent.ACTION_DOWN) {
                    float x = e.getX() - (surface != null ? surface.getLeft() : 0);
                    float y = e.getY() - (surface != null ? surface.getTop() : 0);
                    tapFocus(x, y);
                }
                return true;
            }
        });

        surface.getHolder().addCallback(this);

        if (hasCameraPermission()) openCamera(-1);
        else requestPermissions(new String[]{android.Manifest.permission.CAMERA}, REQ_CAMERA_PERMISSION);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (camera == null && hasCameraPermission()) openCamera(cameraId);
    }

    @Override
    protected void onPause() {
        releaseCamera();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        done.set(true);
        focusHandler.removeCallbacks(focusWatch);
        if (decodeThread != null) {
            decodeThread.quitSafely();
            decodeThread = null;
            decodeHandler = null;
        }
        super.onDestroy();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_CAMERA_PERMISSION) {
            if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                openCamera(cameraId);
            } else {
                toast(getString(R.string.scan_fail));
                finish();
            }
        }
    }

    private boolean hasCameraPermission() {
        return checkSelfPermission(android.Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;
    }

    private static int cameraCount() {
        try { return Camera.getNumberOfCameras(); } catch (Exception e) { return 0; }
    }

    /**
     * Выбор камеры: id 0 — почти всегда основной тыловой модуль.
     * Если он фронтальный или недоступен — берём первую тыловую камеру.
     */
    private static int pickCameraId(int preferred, int exclude) {
        try {
            int n = Camera.getNumberOfCameras();
            if (n <= 0) return 0;
            if (preferred >= 0 && preferred < n && preferred != exclude) return preferred;
            Camera.CameraInfo info = new Camera.CameraInfo();
            Camera.getCameraInfo(0, info);
            if (info.facing == Camera.CameraInfo.CAMERA_FACING_BACK && 0 != exclude) return 0;
            for (int i = 0; i < n; i++) {
                if (i == exclude) continue;
                Camera.getCameraInfo(i, info);
                if (info.facing == Camera.CameraInfo.CAMERA_FACING_BACK) return i;
            }
            for (int i = 0; i < n; i++) if (i != exclude) return i;
            return 0;
        } catch (Exception e) {
            return 0;
        }
    }

    private void openCamera(int preferred) {
        releaseCamera();
        try {
            cameraId = pickCameraId(preferred, -1);
            camera = Camera.open(cameraId);
            Camera.Parameters p = camera.getParameters();
            p.setPreviewFormat(ImageFormat.NV21);
            camera.setParameters(p);
            addPreviewBuffers(camera, p);
            camera.setPreviewCallbackWithBuffer(this);
        } catch (Exception e) {
            camera = null;
            try {
                camera = Camera.open();
                cameraId = 0;
                Camera.Parameters p = camera.getParameters();
                p.setPreviewFormat(ImageFormat.NV21);
                camera.setParameters(p);
                addPreviewBuffers(camera, p);
                camera.setPreviewCallbackWithBuffer(this);
            } catch (Exception e2) {
                camera = null;
                toast(getString(R.string.scan_fail));
                finish();
                return;
            }
        }
        startPreviewIfReady();
    }

    private void releaseCamera() {
        focusHandler.removeCallbacks(focusWatch);
        previewing = false;
        torchOn = false;
        focusMode = null;
        continuousMode = false;
        afInProgress = false;
        kickDone = false;
        if (camera != null) {
            try { camera.setPreviewCallbackWithBuffer(null); } catch (Exception ignored) { }
            try { camera.cancelAutoFocus(); } catch (Exception ignored) { }
            try { camera.stopPreview(); } catch (Exception ignored) { }
            try { camera.release(); } catch (Exception ignored) { }
            camera = null;
        }
    }

    private void switchCamera() {
        int n = cameraCount();
        if (n <= 1) return;
        releaseCamera();
        openCamera((cameraId + 1) % n);
    }

    // ---------------------------------------------------------------- превью

    /** Угол поворота превью, чтобы картинка на экране была не перевёрнута. */
    private int displayOrientationFor(int id) {
        try {
            Camera.CameraInfo info = new Camera.CameraInfo();
            Camera.getCameraInfo(id, info);
            int rotation = getWindowManager().getDefaultDisplay().getRotation();
            int degrees = 0;
            if (rotation == Surface.ROTATION_90) degrees = 90;
            else if (rotation == Surface.ROTATION_180) degrees = 180;
            else if (rotation == Surface.ROTATION_270) degrees = 270;
            if (info.facing == Camera.CameraInfo.CAMERA_FACING_FRONT) {
                int r = (info.orientation + degrees) % 360;
                return (360 - r) % 360;
            }
            return (info.orientation - degrees + 360) % 360;
        } catch (Exception e) {
            return 90;
        }
    }

    private void startPreviewIfReady() {
        if (camera == null || !surfaceReady || pendingHolder == null || previewing) return;
        try {
            int displayOrientation = displayOrientationFor(cameraId);
            camera.setDisplayOrientation(displayOrientation);

            Camera.Parameters p = camera.getParameters();
            Camera.Size best = pickPreviewSize(p.getSupportedPreviewSizes(), targetAspect(displayOrientation));
            if (best != null) p.setPreviewSize(best.width, best.height);
            p.setPreviewFormat(ImageFormat.NV21);
            focusMode = chooseFocusMode(p);
            try {
                if (focusMode != null) p.setFocusMode(focusMode);
                camera.setParameters(p);
            } catch (Exception focusError) {
                // Камера не приняла выбранный режим фокуса — стартуем превью без него,
                // чтобы сканер вообще не остался с чёрным экраном.
                focusMode = null;
                Camera.Parameters p2 = camera.getParameters();
                if (best != null) p2.setPreviewSize(best.width, best.height);
                p2.setPreviewFormat(ImageFormat.NV21);
                camera.setParameters(p2);
            }

            Camera.Size actual = camera.getParameters().getPreviewSize();
            previewW = actual.width;
            previewH = actual.height;

            camera.setPreviewDisplay(pendingHolder);
            camera.startPreview();
            previewing = true;
            applySurfaceLayout(displayOrientation);
            updateTorchButton();
            startFocusLoop();
        } catch (Exception ignored) {
        }
    }

    /** Непрерывный автофокус, если камера его поддерживает; иначе — обычный AUTO. */
    private static String chooseFocusMode(Camera.Parameters p) {
        try {
            List<String> modes = p.getSupportedFocusModes();
            if (modes == null) return null;
            if (modes.contains(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE)) {
                return Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE;
            }
            if (modes.contains(Camera.Parameters.FOCUS_MODE_CONTINUOUS_VIDEO)) {
                return Camera.Parameters.FOCUS_MODE_CONTINUOUS_VIDEO;
            }
            if (modes.contains(Camera.Parameters.FOCUS_MODE_AUTO)) {
                return Camera.Parameters.FOCUS_MODE_AUTO;
            }
        } catch (Exception ignored) { }
        return null;
    }

    private static boolean isContinuousMode(String mode) {
        return Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE.equals(mode)
                || Camera.Parameters.FOCUS_MODE_CONTINUOUS_VIDEO.equals(mode);
    }

    private void startFocusLoop() {
        focusHandler.removeCallbacks(focusWatch);
        afInProgress = false;
        kickDone = false;
        continuousMode = isContinuousMode(focusMode);
        nextAfAt = SystemClock.elapsedRealtime() + 300;
        if (focusMode == null) return;
        // Один стартовый запуск фокусировки (в непрерывном режиме колбэк
        // вернёт камеру в continuous-режим через cancelAutoFocus).
        focusHandler.postDelayed(focusWatch, 200);
    }

    /**
     * Разовая фокусировка. При x,y >= 0 — по точке касания.
     * В непрерывном режиме после завершения снова включается continuous
     * (см. afCallback). В режиме AUTO вызывается периодически из focusWatch.
     */
    private void triggerAutoFocus(float x, float y) {
        if (camera == null || !previewing || focusMode == null) return;
        long now = SystemClock.elapsedRealtime();
        boolean tap = x >= 0 && y >= 0;
        if (afInProgress || (tap && continuousMode)) {
            // Предыдущая фокусировка ещё идёт или камера в continuous-режиме:
            // сбрасываем её, чтобы новый autoFocus() реально запустил скан.
            try { camera.cancelAutoFocus(); } catch (Exception ignored) { }
            afInProgress = false;
        }
        if (tap) {
            try { applyFocusPoint(x, y); } catch (Exception ignored) { }
        }
        try {
            afInProgress = true;
            afStartedAt = now;
            camera.autoFocus(afCallback);
        } catch (Exception e) {
            afInProgress = false;
            kickDone = false;
            nextAfAt = now + 500;
        }
    }

    /** Касание по превью: сброс фиксации, точка фокуса, запуск фокусировки. */
    private void tapFocus(float x, float y) {
        if (camera == null || !previewing || focusMode == null) return;
        triggerAutoFocus(x, y);
    }

    /** Перевести точку касания превью в область фокуса камеры (-1000..1000). */
    private void applyFocusPoint(float x, float y) {
        if (camera == null || surface == null) return;
        int sw = surface.getWidth(), sh = surface.getHeight();
        if (sw <= 0 || sh <= 0) return;
        Camera.Parameters p = camera.getParameters();
        if (p.getMaxNumFocusAreas() <= 0) return;
        float nx = Math.max(-1f, Math.min(1f, (x / sw) * 2f - 1f));
        float ny = Math.max(-1f, Math.min(1f, (y / sh) * 2f - 1f));
        int disp = displayOrientationFor(cameraId);
        float fx, fy;
        if (disp == 90) { fx = ny; fy = -nx; }
        else if (disp == 270) { fx = -ny; fy = nx; }
        else if (disp == 180) { fx = -nx; fy = -ny; }
        else { fx = nx; fy = ny; }
        int cx = Math.round(fx * 1000f), cy = Math.round(fy * 1000f);
        final int half = 350;
        int left = Math.max(-1000, cx - half), top = Math.max(-1000, cy - half);
        int right = Math.min(1000, cx + half), bottom = Math.min(1000, cy + half);
        p.setFocusAreas(Collections.singletonList(new Camera.Area(new Rect(left, top, right, bottom), 1000)));
        camera.setParameters(p);
    }

    private void updateTorchButton() {
        if (torchBtn == null) return;
        boolean can = false;
        try {
            if (camera != null) {
                List<String> fm = camera.getParameters().getSupportedFlashModes();
                can = fm != null && fm.contains(Camera.Parameters.FLASH_MODE_TORCH);
            }
        } catch (Exception ignored) { }
        torchBtn.setEnabled(can);
        torchBtn.setAlpha(can ? 1f : 0.45f);
    }

    /** Целевое соотношение сторон буфера (ширина/высота) для данного поворота превью. */
    private double targetAspect(int displayOrientation) {
        int boxW = surfaceBox.getWidth() > 0 ? surfaceBox.getWidth() : getResources().getDisplayMetrics().widthPixels;
        int boxH = surfaceBox.getHeight() > 0 ? surfaceBox.getHeight() : getResources().getDisplayMetrics().heightPixels;
        if (boxW <= 0 || boxH <= 0) return 4.0 / 3.0;
        boolean rotated = displayOrientation % 180 == 90;
        // отображаемое w/h = (rotated ? ph/pw : pw/ph) должно совпадать с boxW/boxH
        return rotated ? (double) boxH / boxW : (double) boxW / boxH;
    }

    /** Размер превью с наиболее близким соотношением сторон; среди равных — около 960px по ширине. */
    private static Camera.Size pickPreviewSize(List<Camera.Size> sizes, double targetAspect) {
        if (sizes == null || sizes.isEmpty()) return null;
        Camera.Size best = null;
        double bestScore = Double.MAX_VALUE;
        for (Camera.Size s : sizes) {
            if (s.width < 320 || s.height < 240) continue;
            double aspect = (double) s.width / s.height;
            double score = Math.abs(aspect - targetAspect) * 1000.0
                    + Math.abs(s.width - 960) / 1000.0;
            if (score < bestScore) {
                bestScore = score;
                best = s;
            }
        }
        return best != null ? best : sizes.get(0);
    }

    /** Вписывает SurfaceView в контейнер с сохранением пропорций кадра — без растяжения. */
    private void applySurfaceLayout(int displayOrientation) {
        int boxW = surfaceBox.getWidth(), boxH = surfaceBox.getHeight();
        if (boxW <= 0 || boxH <= 0 || previewW <= 0 || previewH <= 0) return;
        boolean rotated = displayOrientation % 180 == 90;
        double aspect = rotated ? (double) previewH / previewW : (double) previewW / previewH;
        int w = boxW;
        int h = (int) Math.round(boxW / aspect);
        if (h > boxH) {
            h = boxH;
            w = (int) Math.round(boxH * aspect);
        }
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(Math.max(1, w), Math.max(1, h));
        lp.gravity = Gravity.CENTER;
        surface.setLayoutParams(lp);
    }

    private void toggleTorch() {
        if (camera == null || !previewing) return;
        try {
            Camera.Parameters p = camera.getParameters();
            List<String> modes = p.getSupportedFlashModes();
            if (modes == null || !modes.contains(Camera.Parameters.FLASH_MODE_TORCH)) {
                updateTorchButton();
                return;
            }
            torchOn = !torchOn;
            p.setFlashMode(torchOn ? Camera.Parameters.FLASH_MODE_TORCH : Camera.Parameters.FLASH_MODE_OFF);
            camera.setParameters(p);
        } catch (Exception ignored) {
        }
    }

    // ---------------------------------------------------------------- SurfaceHolder.Callback

    @Override
    public void surfaceCreated(SurfaceHolder holder) {
        surfaceReady = true;
        pendingHolder = holder;
        startPreviewIfReady();
    }

    @Override
    public void surfaceChanged(SurfaceHolder holder, int format, int width, int height) {
        pendingHolder = holder;
        if (camera != null && previewing) {
            previewing = false;
            focusHandler.removeCallbacks(focusWatch);
            afInProgress = false;
            try { camera.cancelAutoFocus(); } catch (Exception ignored) { }
            try { camera.stopPreview(); } catch (Exception ignored) { }
        }
        startPreviewIfReady();
    }

    @Override
    public void surfaceDestroyed(SurfaceHolder holder) {
        surfaceReady = false;
        pendingHolder = null;
        if (camera != null && previewing) {
            previewing = false;
            focusHandler.removeCallbacks(focusWatch);
            afInProgress = false;
            try { camera.cancelAutoFocus(); } catch (Exception ignored) { }
            try { camera.stopPreview(); } catch (Exception ignored) { }
        }
    }

    // ---------------------------------------------------------------- декодирование

    /** Выдаёт два переиспользуемых NV21-буфера под колбэк превью (без аллокаций на кадр). */
    private void addPreviewBuffers(Camera cam, Camera.Parameters p) {
        Camera.Size ps = p.getPreviewSize();
        int bufSize = ps.width * ps.height * 3 / 2; // NV21: Y + чередующиеся UV
        for (int i = 0; i < 2; i++) {
            try { cam.addCallbackBuffer(new byte[bufSize]); } catch (Exception ignored) { }
        }
    }

    private void recycle(Camera cam, byte[] data) {
        try { cam.addCallbackBuffer(data); } catch (Exception ignored) { }
    }

    @Override
    public void onPreviewFrame(byte[] data, Camera cam) {
        if (done.get() || data == null || cam != camera) {
            if (data != null) recycle(cam, data);
            return;
        }
        if ((frameCount++ % 3) != 0) { // декодируем каждый 3-й кадр
            recycle(cam, data);
            return;
        }
        int w = previewW, h = previewH;
        if (w <= 0 || h <= 0 || data.length < w * h) {
            recycle(cam, data);
            return;
        }
        // Если предыдущий кадр ещё декодируется — пропускаем этот, не копим очередь.
        if (!decodeBusy.compareAndSet(false, true)) {
            recycle(cam, data);
            return;
        }
        byte[] buf = decodeBuf;
        if (buf == null || buf.length < w * h) {
            buf = new byte[w * h];
            decodeBuf = buf;
        }
        System.arraycopy(data, 0, buf, 0, w * h);
        recycle(cam, data); // кадр скопирован — буфер можно вернуть камере
        final byte[] frame = buf;
        final int fw = w, fh = h;
        Handler hd = decodeHandler;
        boolean posted = hd != null && hd.post(new Runnable() {
            @Override public void run() { decodeFrame(frame, fw, fh); }
        });
        if (!posted) decodeBusy.set(false);
    }

    /** Выполняется в фоновом потоке; UI-поток не блокирует. */
    private void decodeFrame(byte[] frame, int w, int h) {
        try {
            if (done.get()) return;
            PlanarYUVLuminanceSource source =
                    new PlanarYUVLuminanceSource(frame, w, h, 0, 0, w, h, false);
            BinaryBitmap bitmap = new BinaryBitmap(new HybridBinarizer(source));
            reader.reset();
            Result result = reader.decodeWithState(bitmap);
            if (result != null && done.compareAndSet(false, true)) {
                final String text = result.getText();
                mainHandler.post(new Runnable() {
                    @Override public void run() {
                        if (isFinishing() || isDestroyed()) return;
                        Intent out = new Intent();
                        out.putExtra(EXTRA_QR, text);
                        setResult(RESULT_OK, out);
                        finish();
                    }
                });
            }
        } catch (Exception ignored) {
            // пока не QR-код — продолжаем сканирование
        } finally {
            decodeBusy.set(false);
        }
    }

    private void toast(String msg) {
        Toast.makeText(this, msg, Toast.LENGTH_SHORT).show();
    }
}
