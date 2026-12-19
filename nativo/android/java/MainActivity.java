package com.pekeron.app;

import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private long avisoSalir = 0;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(TiketeraPlugin.class);
        super.onCreate(savedInstanceState);
        // Gesto o botón "atrás": primero le pregunta a Pekeron (cierra la ventana abierta, la pantalla interna,
        // vuelve a Inicio). Si ya no hay adónde volver, avisa; con un segundo "atrás" la app pasa a segundo plano
        // (no se cierra, así al volver sigue donde estaba).
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                final WebView w = getBridge() == null ? null : getBridge().getWebView();
                if (w == null) { moveTaskToBack(true); return; }
                w.evaluateJavascript("(function(){try{return window.pkAtras?window.pkAtras():null}catch(e){return null}})()", (r) -> {
                    if ("true".equals(r)) return;
                    if ("null".equals(r) && w.canGoBack()) { w.goBack(); return; }
                    long ahora = System.currentTimeMillis();
                    if (ahora - avisoSalir < 2500) { avisoSalir = 0; moveTaskToBack(true); return; }
                    avisoSalir = ahora;
                    w.evaluateJavascript("window.pkAvisoSalir&&window.pkAvisoSalir()", null);
                });
            }
        });
    }
}
