type PermissionedOrientationEvent = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> }

/** iOS asks once, and only from a tap; elsewhere (Android, desktop) there is no prompt. Resolves to whether tilt may be used. */
export async function requestTiltPermission(): Promise<boolean> {
  if (typeof DeviceOrientationEvent === 'undefined') return false
  const { requestPermission } = DeviceOrientationEvent as PermissionedOrientationEvent
  if (!requestPermission) return true
  try {
    return (await requestPermission.call(DeviceOrientationEvent)) === 'granted'
  } catch {
    return false
  }
}
