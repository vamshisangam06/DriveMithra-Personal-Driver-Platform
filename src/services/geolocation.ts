export interface DeviceGpsFix {
  latitude: number;
  longitude: number;
  accuracy: number;
  heading?: number;
  speed?: number;
  timestampMs: number;
}

export type GpsPermissionState = 'granted' | 'prompt' | 'denied' | 'unsupported';

export function isGeolocationSupported(): boolean {
  return typeof navigator !== 'undefined' && 'geolocation' in navigator;
}

export async function queryGeolocationPermission(): Promise<GpsPermissionState> {
  if (!isGeolocationSupported()) return 'unsupported';
  try {
    if ('permissions' in navigator && typeof navigator.permissions.query === 'function') {
      const status = await navigator.permissions.query({ name: 'geolocation' });
      return status.state;
    }
  } catch {
    // Safari / older WebViews may reject permissions.query('geolocation')
  }
  return 'prompt';
}

export function distanceMetersBetween(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export function shouldPublishLocationUpdate(
  prev: DeviceGpsFix | null,
  next: DeviceGpsFix,
  lastPublishedAtMs: number,
): boolean {
  if (!prev) return true;
  const movedMeters = distanceMetersBetween(
    prev.latitude,
    prev.longitude,
    next.latitude,
    next.longitude,
  );
  const elapsedMs = next.timestampMs - lastPublishedAtMs;
  if (movedMeters >= 25) return true;
  if (elapsedMs >= 8000) return true;
  return false;
}

export function mapGeolocationError(err: GeolocationPositionError): string {
  switch (err.code) {
    case err.PERMISSION_DENIED:
      return 'Location permission denied. Enable GPS access in your browser site settings to share live arrival updates.';
    case err.POSITION_UNAVAILABLE:
      return 'Device GPS signal is temporarily unavailable. Check your device location service or move near an open area.';
    case err.TIMEOUT:
      return 'Waiting for GPS fix timed out. Retrying location lock automatically.';
    default:
      return 'Unable to read device GPS coordinates.';
  }
}

export function startDriverGpsWatch(handlers: {
  onFix: (fix: DeviceGpsFix) => void;
  onError: (message: string, permissionDenied: boolean) => void;
}): () => void {
  if (!isGeolocationSupported()) {
    handlers.onError('Geolocation is not supported in this browser.', false);
    return () => {};
  }

  const watchId = navigator.geolocation.watchPosition(
    (pos) => {
      const fix: DeviceGpsFix = {
        latitude: Number(pos.coords.latitude.toFixed(6)),
        longitude: Number(pos.coords.longitude.toFixed(6)),
        accuracy: Math.max(1, Math.min(10000, Math.round(pos.coords.accuracy || 50))),
        ...(typeof pos.coords.heading === 'number' && !Number.isNaN(pos.coords.heading) && pos.coords.heading >= 0 && pos.coords.heading <= 360
          ? { heading: Math.round(pos.coords.heading) }
          : {}),
        ...(typeof pos.coords.speed === 'number' && !Number.isNaN(pos.coords.speed) && pos.coords.speed >= 0 && pos.coords.speed <= 200
          ? { speed: Math.round(pos.coords.speed * 10) / 10 }
          : {}),
        timestampMs: pos.timestamp || Date.now(),
      };
      handlers.onFix(fix);
    },
    (err) => {
      handlers.onError(mapGeolocationError(err), err.code === err.PERMISSION_DENIED);
    },
    {
      enableHighAccuracy: true,
      maximumAge: 5000,
      timeout: 15000,
    },
  );

  return () => {
    navigator.geolocation.clearWatch(watchId);
  };
}

export function getBrowserNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function showBrowserPushNotification(title: string, body: string): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    new Notification(title, {
      body,
      tag: title.slice(0, 40),
    });
  } catch {
    // Ignore browser contexts disallowing constructor Notification calls
  }
}

export async function captureSingleDeviceFix(timeoutMs = 5000): Promise<DeviceGpsFix | null> {
  if (!isGeolocationSupported()) return null;
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
          accuracy: Math.max(1, Math.min(10000, Math.round(pos.coords.accuracy || 50))),
          timestampMs: pos.timestamp || Date.now(),
        });
      },
      () => resolve(null),
      { enableHighAccuracy: true, maximumAge: 10000, timeout: timeoutMs },
    );
  });
}

export async function requestScreenWakeLock(): Promise<() => Promise<void>> {
  if (typeof navigator === 'undefined') return async () => {};
  const wakeLockApi = (
    navigator as Navigator & {
      wakeLock?: {
        request: (type: 'screen') => Promise<{ release: () => Promise<void> }>;
      };
    }
  ).wakeLock;

  if (!wakeLockApi || typeof wakeLockApi.request !== 'function') {
    return async () => {};
  }

  try {
    const sentinel = await wakeLockApi.request('screen');
    return async () => {
      try {
        await sentinel.release();
      } catch {
        // Ignore already-released wake lock sentinel
      }
    };
  } catch {
    return async () => {};
  }
}
