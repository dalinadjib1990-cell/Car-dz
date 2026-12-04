package dz.marketauto.cardz.obd;

import android.Manifest;
import android.annotation.SuppressLint;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothSocket;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.Build;
import android.os.SystemClock;
import android.util.Log;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.lang.reflect.Method;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(
    name = "ObdNative",
    permissions = {
        @Permission(
            alias = "bluetooth",
            strings = {
                Manifest.permission.BLUETOOTH_CONNECT,
                Manifest.permission.BLUETOOTH_SCAN
            }
        ),
        @Permission(
            alias = "bluetoothLegacy",
            strings = {
                Manifest.permission.BLUETOOTH,
                Manifest.permission.BLUETOOTH_ADMIN,
                Manifest.permission.ACCESS_FINE_LOCATION
            }
        ),
        @Permission(
            alias = "wifi",
            strings = {
                Manifest.permission.ACCESS_WIFI_STATE,
                Manifest.permission.ACCESS_NETWORK_STATE,
                Manifest.permission.CHANGE_NETWORK_STATE
            }
        )
    }
)
public class ObdNativePlugin extends Plugin {
    private static final String TAG = "ObdNativePlugin";
    private static final UUID SPP_UUID = UUID.fromString("00001101-0000-1000-8000-00805f9b34fb");

    private final ExecutorService ioExecutor = Executors.newSingleThreadExecutor();

    private BluetoothSocket btSocket;
    private Socket wifiSocket;
    private InputStream inputStream;
    private OutputStream outputStream;

    private volatile boolean connected = false;
    private volatile boolean autoReconnectEnabled = true;
    private volatile boolean userInitiatedDisconnect = false;

    private String transportType = "none"; // "bluetooth_spp" | "wifi_tcp" | "none"
    private String deviceName = "";
    private String lastBtAddress = "";
    private String lastWifiHost = "192.168.0.10";
    private int lastWifiPort = 35000;

    private long lastLatencyMs = 0;
    private long totalBytesRead = 0;
    private long totalReadDurationMs = 0;
    private int reconnectCount = 0;

    private BroadcastReceiver btReceiver;
    private boolean receiverRegistered = false;

    @Override
    public void load() {
        registerBluetoothStateReceivers();
    }

    @Override
    protected void handleOnDestroy() {
        unregisterBluetoothReceivers();
        closeTransportResources();
        ioExecutor.shutdownNow();
        super.handleOnDestroy();
    }

    private void registerBluetoothStateReceivers() {
        if (receiverRegistered) return;
        IntentFilter filter = new IntentFilter();
        filter.addAction(BluetoothDevice.ACTION_FOUND);
        filter.addAction(BluetoothAdapter.ACTION_DISCOVERY_FINISHED);
        filter.addAction(BluetoothDevice.ACTION_ACL_DISCONNECTED);

        btReceiver = new BroadcastReceiver() {
            @SuppressLint("MissingPermission")
            @Override
            public void onReceive(Context context, Intent intent) {
                String action = intent.getAction();
                if (BluetoothDevice.ACTION_FOUND.equals(action)) {
                    BluetoothDevice device = intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE);
                    if (device != null && hasBtConnectPermission()) {
                        String name = device.getName() != null ? device.getName() : "Bluetooth Device";
                        String addr = device.getAddress();
                        JSObject evt = new JSObject();
                        evt.put("name", name);
                        evt.put("address", addr);
                        evt.put("isLikelyObd", isLikelyObdName(name));
                        notifyListeners("deviceFound", evt);
                    }
                } else if (BluetoothAdapter.ACTION_DISCOVERY_FINISHED.equals(action)) {
                    notifyListeners("discoveryFinished", new JSObject());
                } else if (BluetoothDevice.ACTION_ACL_DISCONNECTED.equals(action)) {
                    BluetoothDevice device = intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE);
                    if (connected && "bluetooth_spp".equals(transportType) && device != null
                        && lastBtAddress.equalsIgnoreCase(device.getAddress())) {
                        handleUnexpectedDisconnect("تم قطع اتصال البلوتوث من طرف جهاز ELM327 أو خرج عن النطاق.");
                    }
                }
            }
        };

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                getContext().registerReceiver(btReceiver, filter, Context.RECEIVER_EXPORTED);
            } else {
                getContext().registerReceiver(btReceiver, filter);
            }
            receiverRegistered = true;
        } catch (Exception e) {
            Log.w(TAG, "Failed to register Bluetooth receiver", e);
        }
    }

    private void unregisterBluetoothReceivers() {
        if (receiverRegistered && btReceiver != null) {
            try {
                getContext().unregisterReceiver(btReceiver);
            } catch (Exception ignored) {
            }
            receiverRegistered = false;
        }
    }

    private boolean isLikelyObdName(String name) {
        if (name == null) return false;
        String upper = name.toUpperCase();
        return upper.contains("OBD") || upper.contains("ELM") || upper.contains("VGATE")
            || upper.contains("VLINKER") || upper.contains("KONNWEI") || upper.contains("CAR")
            || upper.contains("SCAN") || upper.contains("IOS-VLINK");
    }

    private BluetoothAdapter getBluetoothAdapter() {
        BluetoothManager manager = (BluetoothManager) getContext().getSystemService(Context.BLUETOOTH_SERVICE);
        if (manager != null && manager.getAdapter() != null) {
            return manager.getAdapter();
        }
        return BluetoothAdapter.getDefaultAdapter();
    }

    private boolean hasBtConnectPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            return ContextCompat.checkSelfPermission(getContext(), Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED
                && ContextCompat.checkSelfPermission(getContext(), Manifest.permission.BLUETOOTH_SCAN) == PackageManager.PERMISSION_GRANTED;
        }
        return ContextCompat.checkSelfPermission(getContext(), Manifest.permission.BLUETOOTH) == PackageManager.PERMISSION_GRANTED
            && ContextCompat.checkSelfPermission(getContext(), Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    @PluginMethod
    public void requestObdPermissions(PluginCall call) {
        if (hasBtConnectPermission()) {
            JSObject res = new JSObject();
            res.put("granted", true);
            call.resolve(res);
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            requestPermissionForAlias("bluetooth", call, "bluetoothPermsCallback");
        } else {
            requestPermissionForAlias("bluetoothLegacy", call, "bluetoothPermsCallback");
        }
    }

    @PermissionCallback
    private void bluetoothPermsCallback(PluginCall call) {
        boolean granted = hasBtConnectPermission();
        if (!granted && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            granted = getPermissionState("bluetooth") == PermissionState.GRANTED;
        }
        JSObject res = new JSObject();
        res.put("granted", granted);
        if (!granted) {
            res.put("message", "يرجى منح صلاحية البلوتوث والموقع القريب في إعدادات Android للاتصال بجهاز ELM327.");
        }
        call.resolve(res);
    }

    @SuppressLint("MissingPermission")
    @PluginMethod
    public void listPairedBluetoothDevices(PluginCall call) {
        if (!hasBtConnectPermission()) {
            call.reject("صلاحيات البلوتوث غير ممنوحة. اضغط منح الصلاحيات أولاً.");
            return;
        }
        BluetoothAdapter adapter = getBluetoothAdapter();
        if (adapter == null) {
            call.reject("هذا الهاتف لا يحتوي على محول Bluetooth.");
            return;
        }
        if (!adapter.isEnabled()) {
            call.reject("البلوتوث مغلق على الهاتف. فعّل البلوتوث واقترن بجهاز OBDII أولاً.");
            return;
        }

        Set<BluetoothDevice> paired = adapter.getBondedDevices();
        JSArray devices = new JSArray();
        if (paired != null) {
            for (BluetoothDevice d : paired) {
                JSObject obj = new JSObject();
                String name = d.getName() != null ? d.getName() : "OBD Device";
                obj.put("name", name);
                obj.put("address", d.getAddress());
                obj.put("isLikelyObd", isLikelyObdName(name));
                devices.put(obj);
            }
        }

        JSObject ret = new JSObject();
        ret.put("devices", devices);
        call.resolve(ret);
    }

    @SuppressLint("MissingPermission")
    @PluginMethod
    public void startBluetoothDiscovery(PluginCall call) {
        if (!hasBtConnectPermission()) {
            call.reject("صلاحيات البلوتوث غير ممنوحة.");
            return;
        }
        BluetoothAdapter adapter = getBluetoothAdapter();
        if (adapter == null || !adapter.isEnabled()) {
            call.reject("البلوتوث غير مفعل.");
            return;
        }
        if (adapter.isDiscovering()) {
            adapter.cancelDiscovery();
        }
        boolean started = adapter.startDiscovery();
        JSObject ret = new JSObject();
        ret.put("started", started);
        call.resolve(ret);
    }

    @SuppressLint("MissingPermission")
    @PluginMethod
    public void stopBluetoothDiscovery(PluginCall call) {
        BluetoothAdapter adapter = getBluetoothAdapter();
        if (adapter != null && hasBtConnectPermission() && adapter.isDiscovering()) {
            adapter.cancelDiscovery();
        }
        call.resolve();
    }

    @PluginMethod
    public void connectBluetoothSpp(PluginCall call) {
        String address = call.getString("address");
        boolean autoReconn = call.getBoolean("autoReconnect", true);

        if (address == null || address.trim().isEmpty()) {
            call.reject("عنوان MAC الخاص بجهاز البلوتوث مطلوب.");
            return;
        }
        if (!hasBtConnectPermission()) {
            call.reject("صلاحيات البلوتوث غير ممنوحة على Android.");
            return;
        }

        autoReconnectEnabled = autoReconn;
        userInitiatedDisconnect = false;
        lastBtAddress = address.trim();

        ioExecutor.execute(() -> {
            try {
                closeTransportResources();
                emitConnectionState("connecting", "bluetooth_spp", "Bluetooth SPP", lastBtAddress, 0, null);

                long t0 = SystemClock.elapsedRealtime();
                openBluetoothSocketInternal(lastBtAddress);
                long latencyMs = SystemClock.elapsedRealtime() - t0;

                lastLatencyMs = latencyMs;
                connected = true;
                transportType = "bluetooth_spp";

                emitConnectionState("connected", transportType, deviceName, lastBtAddress, latencyMs, null);

                JSObject res = new JSObject();
                res.put("connected", true);
                res.put("transportType", transportType);
                res.put("deviceName", deviceName);
                res.put("address", lastBtAddress);
                res.put("latencyMs", latencyMs);
                call.resolve(res);
            } catch (Exception e) {
                connected = false;
                transportType = "none";
                String msg = "فشل اتصال Bluetooth Classic SPP (" + lastBtAddress + "): " + e.getMessage();
                emitConnectionState("error", "bluetooth_spp", "Bluetooth SPP", lastBtAddress, 0, msg);
                call.reject(msg);
            }
        });
    }

    @SuppressLint("MissingPermission")
    private void openBluetoothSocketInternal(String address) throws IOException {
        BluetoothAdapter adapter = getBluetoothAdapter();
        if (adapter == null) throw new IOException("لا يوجد محول Bluetooth.");
        if (!adapter.isEnabled()) throw new IOException("البلوتوث مغلق.");

        if (adapter.isDiscovering()) {
            adapter.cancelDiscovery();
        }

        BluetoothDevice device = adapter.getRemoteDevice(address);
        String name = device.getName() != null ? device.getName() : "ELM327 Bluetooth";
        deviceName = name;

        BluetoothSocket socket = null;
        try {
            socket = device.createRfcommSocketToServiceRecord(SPP_UUID);
            socket.connect();
        } catch (IOException primaryEx) {
            Log.w(TAG, "Primary RFCOMM connect failed, trying channel 1 fallback", primaryEx);
            try {
                if (socket != null) socket.close();
            } catch (IOException ignored) {}

            try {
                Method m = device.getClass().getMethod("createRfcommSocket", int.class);
                socket = (BluetoothSocket) m.invoke(device, 1);
                socket.connect();
            } catch (Exception fallbackEx) {
                try {
                    if (socket != null) socket.close();
                } catch (IOException ignored) {}
                throw new IOException("تعذر فتح قناة RFCOMM SPP: " + primaryEx.getMessage());
            }
        }

        btSocket = socket;
        inputStream = socket.getInputStream();
        outputStream = socket.getOutputStream();
    }

    @PluginMethod
    public void connectWifiTcp(PluginCall call) {
        String host = call.getString("host", "192.168.0.10");
        int port = call.getInt("port", 35000);
        int timeoutMs = call.getInt("timeoutMs", 5000);
        boolean autoReconn = call.getBoolean("autoReconnect", true);

        if (host == null || host.trim().isEmpty()) {
            call.reject("عنوان IP لجهاز Wi-Fi ELM327 مطلوب.");
            return;
        }

        autoReconnectEnabled = autoReconn;
        userInitiatedDisconnect = false;
        lastWifiHost = host.trim();
        lastWifiPort = port;

        ioExecutor.execute(() -> {
            try {
                closeTransportResources();
                emitConnectionState("connecting", "wifi_tcp", "Wi-Fi ELM327", lastWifiHost + ":" + lastWifiPort, 0, null);

                long t0 = SystemClock.elapsedRealtime();
                openWifiSocketInternal(lastWifiHost, lastWifiPort, timeoutMs);
                long latencyMs = SystemClock.elapsedRealtime() - t0;

                lastLatencyMs = latencyMs;
                connected = true;
                transportType = "wifi_tcp";
                deviceName = "Wi-Fi ELM327 (" + lastWifiHost + ":" + lastWifiPort + ")";

                emitConnectionState("connected", transportType, deviceName, lastWifiHost + ":" + lastWifiPort, latencyMs, null);

                JSObject res = new JSObject();
                res.put("connected", true);
                res.put("transportType", transportType);
                res.put("deviceName", deviceName);
                res.put("address", lastWifiHost + ":" + lastWifiPort);
                res.put("latencyMs", latencyMs);
                call.resolve(res);
            } catch (Exception e) {
                connected = false;
                transportType = "none";
                String msg = "فشل اتصال Wi-Fi TCP (" + lastWifiHost + ":" + lastWifiPort + "): " + e.getMessage()
                    + ". تأكد أن الهاتف متصل بشبكة Wi-Fi الخاصة بقطعة OBD2.";
                emitConnectionState("error", "wifi_tcp", "Wi-Fi ELM327", lastWifiHost + ":" + lastWifiPort, 0, msg);
                call.reject(msg);
            }
        });
    }

    private void openWifiSocketInternal(String host, int port, int timeoutMs) throws IOException {
        Socket socket = null;
        ConnectivityManager cm = (ConnectivityManager) getContext().getSystemService(Context.CONNECTIVITY_SERVICE);

        // Bind explicitly to active Wi-Fi network so Android does NOT route 192.168.0.10 over 4G cellular
        if (cm != null) {
            Network[] networks = cm.getAllNetworks();
            for (Network net : networks) {
                NetworkCapabilities caps = cm.getNetworkCapabilities(net);
                if (caps != null && caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) {
                    try {
                        socket = net.getSocketFactory().createSocket();
                        break;
                    } catch (Exception ignored) {
                        socket = null;
                    }
                }
            }
        }

        if (socket == null) {
            socket = new Socket();
        }

        socket.setTcpNoDelay(true);
        socket.setKeepAlive(true);
        socket.setSoTimeout(500);
        socket.connect(new InetSocketAddress(host, port), timeoutMs);

        wifiSocket = socket;
        inputStream = socket.getInputStream();
        outputStream = socket.getOutputStream();
    }

    @PluginMethod
    public void sendCommand(PluginCall call) {
        String command = call.getString("command");
        int timeoutMs = call.getInt("timeoutMs", 4500);

        if (command == null || command.trim().isEmpty()) {
            call.reject("الأمر فارغ.");
            return;
        }

        final String cleanCmd = command.trim();

        ioExecutor.execute(() -> {
            if (!connected || outputStream == null || inputStream == null) {
                if (autoReconnectEnabled && !userInitiatedDisconnect && !"none".equals(transportType)) {
                    if (!tryAutoReconnect()) {
                        call.reject("الجهاز غير متصل وفشلت إعادة الاتصال التلقائية.");
                        return;
                    }
                } else {
                    call.reject("لا يوجد اتصال نشط بجهاز ELM327.");
                    return;
                }
            }

            try {
                JSObject result = executeCommandInternal(cleanCmd, timeoutMs);
                call.resolve(result);
            } catch (IOException ioEx) {
                Log.w(TAG, "Command I/O failed for " + cleanCmd, ioEx);
                if (autoReconnectEnabled && !userInitiatedDisconnect) {
                    emitConnectionState("reconnecting", transportType, deviceName, getActiveAddress(), 0, "انقطع الاتصال، جاري إعادة المحاولة...");
                    if (tryAutoReconnect()) {
                        try {
                            JSObject retryResult = executeCommandInternal(cleanCmd, timeoutMs);
                            call.resolve(retryResult);
                            return;
                        } catch (IOException retryEx) {
                            handleUnexpectedDisconnect("انقطع الاتصال أثناء إرسال الأمر " + cleanCmd + ": " + retryEx.getMessage());
                            call.reject("فشل إرسال الأمر بعد إعادة الاتصال: " + retryEx.getMessage());
                            return;
                        }
                    }
                }
                handleUnexpectedDisconnect("انقطع الاتصال بجهاز ELM327: " + ioEx.getMessage());
                call.reject("انقطع الاتصال أثناء قراءة الرد: " + ioEx.getMessage());
            }
        });
    }

    private JSObject executeCommandInternal(String cmd, int timeoutMs) throws IOException {
        // Flush stale buffered bytes before sending a fresh ELM327 command
        int stale = inputStream.available();
        if (stale > 0) {
            byte[] drain = new byte[stale];
            //noinspection ResultOfMethodCallIgnored
            inputStream.read(drain);
        }

        long startMs = SystemClock.elapsedRealtime();
        byte[] outBytes = (cmd + "\r").getBytes(StandardCharsets.US_ASCII);
        outputStream.write(outBytes);
        outputStream.flush();

        StringBuilder sb = new StringBuilder();
        byte[] buf = new byte[512];
        boolean promptSeen = false;

        while (SystemClock.elapsedRealtime() - startMs < timeoutMs) {
            if (inputStream.available() > 0) {
                int read = inputStream.read(buf);
                if (read == -1) {
                    throw new IOException("تم إغلاق منفذ الاتصال من طرف قطعة ELM327.");
                }
                if (read > 0) {
                    String chunk = new String(buf, 0, read, StandardCharsets.US_ASCII);
                    sb.append(chunk);
                    int gtIndex = sb.indexOf(">");
                    if (gtIndex >= 0) {
                        sb.setLength(gtIndex);
                        promptSeen = true;
                        break;
                    }
                }
            } else {
                // Verify socket still open on Wi-Fi
                if (wifiSocket != null && (wifiSocket.isClosed() || !wifiSocket.isConnected())) {
                    throw new IOException("انقطع مقبس Wi-Fi TCP.");
                }
                if (btSocket != null && !btSocket.isConnected()) {
                    throw new IOException("انقطع مقبس Bluetooth RFCOMM.");
                }
                SystemClock.sleep(15);
            }
        }

        long elapsedMs = Math.max(1, SystemClock.elapsedRealtime() - startMs);
        String raw = sb.toString().trim();

        if (!promptSeen && raw.isEmpty()) {
            throw new IOException("انتهت مهلة انتظار رد قطعة ELM327 للأمر " + cmd);
        }

        int bytesRead = raw.getBytes(StandardCharsets.US_ASCII).length + outBytes.length;
        lastLatencyMs = elapsedMs;
        totalBytesRead += bytesRead;
        totalReadDurationMs += elapsedMs;

        double bytesPerSec = (bytesRead * 1000.0) / elapsedMs;

        JSObject res = new JSObject();
        res.put("raw", raw);
        res.put("latencyMs", elapsedMs);
        res.put("bytesRead", bytesRead);
        res.put("bytesPerSec", Math.round(bytesPerSec));
        res.put("transportType", transportType);
        return res;
    }

    private boolean tryAutoReconnect() {
        String targetType = transportType;
        try {
            closeTransportResources();
            if ("bluetooth_spp".equals(targetType) && !lastBtAddress.isEmpty()) {
                openBluetoothSocketInternal(lastBtAddress);
            } else if ("wifi_tcp".equals(targetType) && !lastWifiHost.isEmpty()) {
                openWifiSocketInternal(lastWifiHost, lastWifiPort, 4000);
            } else {
                return false;
            }
            connected = true;
            transportType = targetType;
            reconnectCount++;
            emitConnectionState("connected", transportType, deviceName, getActiveAddress(), lastLatencyMs, "تمت إعادة الاتصال تلقائياً");
            return true;
        } catch (Exception e) {
            connected = false;
            return false;
        }
    }

    @PluginMethod
    public void reconnect(PluginCall call) {
        if ("none".equals(transportType) && lastBtAddress.isEmpty() && lastWifiHost.isEmpty()) {
            call.reject("لا يوجد اتصال سابق لإعادة المحاولة.");
            return;
        }
        userInitiatedDisconnect = false;
        ioExecutor.execute(() -> {
            if ("none".equals(transportType)) {
                transportType = !lastBtAddress.isEmpty() ? "bluetooth_spp" : "wifi_tcp";
            }
            emitConnectionState("reconnecting", transportType, deviceName, getActiveAddress(), 0, null);
            boolean ok = tryAutoReconnect();
            if (ok) {
                JSObject res = new JSObject();
                res.put("connected", true);
                res.put("transportType", transportType);
                res.put("reconnectCount", reconnectCount);
                call.resolve(res);
            } else {
                call.reject("تعذر إعادة الاتصال بالجهاز.");
            }
        });
    }

    @PluginMethod
    public void disconnect(PluginCall call) {
        userInitiatedDisconnect = true;
        ioExecutor.execute(() -> {
            closeTransportResources();
            connected = false;
            String prevType = transportType;
            transportType = "none";
            deviceName = "";
            emitConnectionState("disconnected", prevType, "", "", 0, "تم قطع الاتصال يدوياً");
            call.resolve();
        });
    }

    @PluginMethod
    public void getConnectionStatus(PluginCall call) {
        JSObject res = new JSObject();
        double avgBps = totalReadDurationMs > 0 ? (totalBytesRead * 1000.0) / totalReadDurationMs : 0;
        res.put("connected", connected);
        res.put("transportType", transportType);
        res.put("deviceName", deviceName);
        res.put("address", getActiveAddress());
        res.put("lastLatencyMs", lastLatencyMs);
        res.put("avgBytesPerSec", Math.round(avgBps));
        res.put("reconnectCount", reconnectCount);
        call.resolve(res);
    }

    private String getActiveAddress() {
        if ("bluetooth_spp".equals(transportType)) return lastBtAddress;
        if ("wifi_tcp".equals(transportType)) return lastWifiHost + ":" + lastWifiPort;
        return "";
    }

    private void handleUnexpectedDisconnect(String reason) {
        connected = false;
        closeTransportResources();
        emitConnectionState("disconnected", transportType, deviceName, getActiveAddress(), 0, reason);
    }

    private void closeTransportResources() {
        try {
            if (inputStream != null) inputStream.close();
        } catch (IOException ignored) {}
        try {
            if (outputStream != null) outputStream.close();
        } catch (IOException ignored) {}
        try {
            if (btSocket != null) btSocket.close();
        } catch (IOException ignored) {}
        try {
            if (wifiSocket != null) wifiSocket.close();
        } catch (IOException ignored) {}
        inputStream = null;
        outputStream = null;
        btSocket = null;
        wifiSocket = null;
    }

    private void emitConnectionState(String state, String type, String name, String address, long latencyMs, String message) {
        JSObject evt = new JSObject();
        evt.put("state", state);
        evt.put("transportType", type);
        evt.put("deviceName", name);
        evt.put("address", address);
        evt.put("latencyMs", latencyMs);
        evt.put("reconnectCount", reconnectCount);
        if (message != null) evt.put("message", message);
        notifyListeners("connectionStateChanged", evt);
    }
}
