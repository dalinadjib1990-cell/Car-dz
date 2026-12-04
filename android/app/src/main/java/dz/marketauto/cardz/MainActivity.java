package dz.marketauto.cardz;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import dz.marketauto.cardz.obd.ObdNativePlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ObdNativePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
