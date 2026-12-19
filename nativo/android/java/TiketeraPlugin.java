package com.pekeron.app;

import android.Manifest;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothSocket;
import android.content.Context;
import android.os.Build;
import android.util.Base64;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.OutputStream;
import java.lang.reflect.Method;
import java.util.UUID;

// Tiketera por Bluetooth clásico (SPP), el que usan casi todas las tiketeras térmicas de 58 y 80 mm.
// listar(): impresoras emparejadas. imprimir({ mac, datos }): manda los bytes ESC/POS (en base64) que arma la web.
@CapacitorPlugin(name = "Tiketera", permissions = { @Permission(alias = "bt", strings = { Manifest.permission.BLUETOOTH_CONNECT }) })
public class TiketeraPlugin extends Plugin {
    private static final UUID SPP = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");

    private boolean sinPermiso() {
        return Build.VERSION.SDK_INT >= 31 && getPermissionState("bt") != PermissionState.GRANTED;
    }

    private BluetoothAdapter adaptador(PluginCall call) {
        BluetoothManager m = (BluetoothManager) getContext().getSystemService(Context.BLUETOOTH_SERVICE);
        BluetoothAdapter a = m == null ? null : m.getAdapter();
        if (a == null) { call.reject("Este equipo no tiene Bluetooth"); return null; }
        if (!a.isEnabled()) { call.reject("El Bluetooth está apagado: prendelo y probá de nuevo"); return null; }
        return a;
    }

    @PluginMethod
    public void listar(PluginCall call) {
        if (sinPermiso()) { requestPermissionForAlias("bt", call, "permListar"); return; }
        hacerListar(call);
    }

    @PermissionCallback
    private void permListar(PluginCall call) {
        if (sinPermiso()) { call.reject("Hace falta el permiso de Bluetooth (Dispositivos cercanos) para usar la tiketera"); return; }
        hacerListar(call);
    }

    @SuppressWarnings("MissingPermission")
    private void hacerListar(PluginCall call) {
        BluetoothAdapter a = adaptador(call); if (a == null) return;
        JSArray lista = new JSArray();
        for (BluetoothDevice d : a.getBondedDevices()) {
            JSObject o = new JSObject();
            o.put("nombre", d.getName());
            o.put("mac", d.getAddress());
            lista.put(o);
        }
        JSObject r = new JSObject();
        r.put("lista", lista);
        call.resolve(r);
    }

    @PluginMethod
    public void imprimir(PluginCall call) {
        if (sinPermiso()) { requestPermissionForAlias("bt", call, "permImprimir"); return; }
        hacerImprimir(call);
    }

    @PermissionCallback
    private void permImprimir(PluginCall call) {
        if (sinPermiso()) { call.reject("Hace falta el permiso de Bluetooth (Dispositivos cercanos) para usar la tiketera"); return; }
        hacerImprimir(call);
    }

    @SuppressWarnings("MissingPermission")
    private void hacerImprimir(PluginCall call) {
        final String mac = call.getString("mac"), datos = call.getString("datos");
        if (mac == null || datos == null) { call.reject("Falta la tiketera o el ticket"); return; }
        final BluetoothAdapter a = adaptador(call); if (a == null) return;
        new Thread(() -> {
            BluetoothSocket s = null;
            try {
                byte[] b = Base64.decode(datos, Base64.DEFAULT);
                BluetoothDevice d = a.getRemoteDevice(mac);
                a.cancelDiscovery();
                s = conectar(d);
                OutputStream out = s.getOutputStream();
                // De a pedazos: algunas tiketeras baratas pierden datos si les llega todo junto.
                for (int i = 0; i < b.length; i += 512) {
                    out.write(b, i, Math.min(512, b.length - i));
                    out.flush();
                    Thread.sleep(20);
                }
                Thread.sleep(400);
                call.resolve();
            } catch (Exception e) {
                call.reject("No se pudo conectar con la tiketera (" + e.getMessage() + ")");
            } finally {
                try { if (s != null) s.close(); } catch (Exception ignored) { }
            }
        }).start();
    }

    // Prueba las tres formas de conectar que usan las tiketeras, de la más común a la más vieja.
    @SuppressWarnings("MissingPermission")
    private BluetoothSocket conectar(BluetoothDevice d) throws Exception {
        Exception ultimo = null;
        for (int modo = 0; modo < 3; modo++) {
            BluetoothSocket s = null;
            try {
                if (modo == 0) s = d.createRfcommSocketToServiceRecord(SPP);
                else if (modo == 1) s = d.createInsecureRfcommSocketToServiceRecord(SPP);
                else { Method m = d.getClass().getMethod("createRfcommSocket", int.class); s = (BluetoothSocket) m.invoke(d, 1); }
                s.connect();
                return s;
            } catch (Exception e) {
                ultimo = e;
                try { if (s != null) s.close(); } catch (Exception ignored) { }
            }
        }
        throw ultimo;
    }
}
