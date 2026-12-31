// The one phone / computer mockup (app tour of the parent app, admin "ทดลองกรอกฟอร์ม"): look = `.device*` in globals.css.
// The caller sets --device-scale on itself or any parent; sizes below are the frame at scale 1.

import { forwardRef } from 'react'
import { BatteryFull, Signal, Wifi } from 'lucide-react'

export type DeviceKind = 'phone' | 'computer'
export const DEVICE_SIZE: Record<DeviceKind, { w: number; h: number }> = {
  phone: { w: 418, h: 876 },
  computer: { w: 1052, h: 796 },
}

export const DeviceFrame = forwardRef<HTMLDivElement, { kind: DeviceKind; children: React.ReactNode }>(
  function DeviceFrame({ kind, children }, ref) {
    return (
      <div ref={ref} className="device-slot" data-device={kind}>
        {kind === 'phone' ? (
          <div className="device device-phone">
            <div className="device-screen">
              {children}
              <div className="device-phone-status" aria-hidden>
                <span>9:41</span>
                <span><Signal /><Wifi /><BatteryFull /></span>
              </div>
              <div className="device-phone-island" aria-hidden />
            </div>
          </div>
        ) : (
          <div className="device">
            <div className="device-computer-panel"><div className="device-screen">{children}</div></div>
            <div className="device-computer-neck" aria-hidden />
            <div className="device-computer-foot" aria-hidden />
          </div>
        )}
      </div>
    )
  },
)
