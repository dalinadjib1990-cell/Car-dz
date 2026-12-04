import { Capacitor, registerPlugin } from '@capacitor/core';
import type { PluginListenerHandle } from '@capacitor/core';

export interface BluetoothClassicDevice {
  name: string;
  address: string;
  isLikelyObd: boolean;
}

export interface ObdCommandResult {
  raw: string;
  latencyMs: number;
  bytesRead: number;
  bytesPerSec: number;
  transportType: 'bluetooth_spp' | 'wifi_tcp' | 'none';
}

export interface ObdConnectionStatus {
  connected: boolean;
  transportType: 'bluetooth_spp' | 'wifi_tcp' | 'none';
  deviceName: string;
  address: string;
  lastLatencyMs: number;
  avgBytesPerSec: number;
  reconnectCount: number;
}

export interface ObdConnectionStateEvent {
  state: 'connecting' | 'connected' | 'disconnected' | 'reconnecting' | 'error';
  transportType: 'bluetooth_spp' | 'wifi_tcp' | 'none';
  deviceName: string;
  address: string;
  latencyMs: number;
  reconnectCount: number;
  message?: string;
}

export interface ObdNativePlugin {
  requestObdPermissions(): Promise<{ granted: boolean; message?: string }>;
  listPairedBluetoothDevices(): Promise<{ devices: BluetoothClassicDevice[] }>;
  startBluetoothDiscovery(): Promise<{ started: boolean }>;
  stopBluetoothDiscovery(): Promise<void>;
  connectBluetoothSpp(options: {
    address: string;
    autoReconnect?: boolean;
  }): Promise<{
    connected: boolean;
    transportType: 'bluetooth_spp';
    deviceName: string;
    address: string;
    latencyMs: number;
  }>;
  connectWifiTcp(options: {
    host: string;
    port: number;
    timeoutMs?: number;
    autoReconnect?: boolean;
  }): Promise<{
    connected: boolean;
    transportType: 'wifi_tcp';
    deviceName: string;
    address: string;
    latencyMs: number;
  }>;
  sendCommand(options: {
    command: string;
    timeoutMs?: number;
  }): Promise<ObdCommandResult>;
  reconnect(): Promise<{
    connected: boolean;
    transportType: 'bluetooth_spp' | 'wifi_tcp';
    reconnectCount: number;
  }>;
  disconnect(): Promise<void>;
  getConnectionStatus(): Promise<ObdConnectionStatus>;
  addListener(
    eventName: 'connectionStateChanged',
    listenerFunc: (event: ObdConnectionStateEvent) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'deviceFound',
    listenerFunc: (device: BluetoothClassicDevice) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'discoveryFinished',
    listenerFunc: () => void
  ): Promise<PluginListenerHandle>;
}

export const ObdNative = registerPlugin<ObdNativePlugin>('ObdNative');

export function isCapacitorNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export function getObdRuntimeCapabilities() {
  const nav = typeof navigator !== 'undefined' ? (navigator as any) : {};
  const isSecure = typeof window !== 'undefined' ? window.isSecureContext : false;
  const nativeAndroid = isCapacitorNativeAndroid();

  let isInIframe = false;
  try {
    isInIframe = typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    isInIframe = true;
  }

  return {
    isCapacitorNative: Capacitor.isNativePlatform(),
    isNativeAndroid: nativeAndroid,
    platform: Capacitor.getPlatform(),
    isSecureContext: isSecure,
    isInIframe,
    // Bluetooth Classic SPP RFCOMM & local Wi-Fi TCP 192.168.0.10:35000 ONLY work inside the Native Android APK
    bluetoothSppSupported: nativeAndroid,
    wifiTcpSupported: nativeAndroid,
    // USB Serial only on desktop Chromium
    serialSupported: !nativeAndroid && Boolean(nav.serial && typeof nav.serial.requestPort === 'function'),
    // Web Bluetooth NEVER supports Bluetooth Classic SPP
    bleSupported: false,
  };
}
