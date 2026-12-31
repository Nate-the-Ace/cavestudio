//! A tablet's pen, on the Mac: Wacom and others, and an iPad with Apple Pencil through Sidecar. The web view gives the
//! page only a mouse, so pressure, tilt, the eraser end and the side buttons are read here and passed on.

use objc2_app_kit::{NSEvent, NSEventMask, NSEventSubtype, NSEventType, NSPointingDeviceType};
use std::cell::Cell;
use tauri::{AppHandle, Emitter};

/// Pressure 0 to 1, lean to the right and down the page -1 to 1, whether the eraser end is down, and the side buttons
/// (2 the lower, 4 the upper).
type Pen = (f32, f64, f64, bool, usize);

/// What an event says of the pen, if it came from one. `eraser` is remembered from when the pen came near.
fn reading(e: &NSEvent, eraser: &Cell<bool>) -> Option<Pen> {
    let kind = e.r#type();
    let mouse = [
        NSEventType::MouseMoved,
        NSEventType::LeftMouseDown,
        NSEventType::LeftMouseUp,
        NSEventType::LeftMouseDragged,
        NSEventType::RightMouseDown,
        NSEventType::RightMouseUp,
        NSEventType::RightMouseDragged,
        NSEventType::OtherMouseDown,
        NSEventType::OtherMouseUp,
        NSEventType::OtherMouseDragged,
    ]
    .contains(&kind);
    // only a mouse event may be asked for its subtype
    let sub = mouse.then(|| e.subtype());
    if kind == NSEventType::TabletProximity || sub == Some(NSEventSubtype::TabletProximity) {
        eraser.set(e.isEnteringProximity() && e.pointingDeviceType() == NSPointingDeviceType::Eraser);
        return None;
    }
    if kind != NSEventType::TabletPoint && sub != Some(NSEventSubtype::TabletPoint) {
        return None;
    }
    let tilt = e.tilt();
    // up is positive for the tablet, down for the page
    Some((e.pressure(), tilt.x, -tilt.y, eraser.get(), e.buttonMask().0))
}

/// Passes on every move of a pen while the app is in front. Events go on to the web view unchanged.
pub fn start(app: AppHandle) {
    let mask = NSEventMask::TabletPoint
        | NSEventMask::TabletProximity
        | NSEventMask::MouseMoved
        | NSEventMask::LeftMouseDown
        | NSEventMask::LeftMouseUp
        | NSEventMask::LeftMouseDragged
        | NSEventMask::RightMouseDown
        | NSEventMask::RightMouseUp
        | NSEventMask::RightMouseDragged
        | NSEventMask::OtherMouseDown
        | NSEventMask::OtherMouseUp
        | NSEventMask::OtherMouseDragged;
    let eraser = Cell::new(false);
    let seen = block2::RcBlock::new(move |e: std::ptr::NonNull<NSEvent>| {
        // SAFETY: the system hands over an event that lives as long as this call
        if let Some(pen) = reading(unsafe { e.as_ref() }, &eraser) {
            let _ = app.emit("pen", pen);
        }
        e.as_ptr()
    });
    // SAFETY: the block gives back the event it was given; the monitor is kept for as long as the app runs
    std::mem::forget(unsafe { NSEvent::addLocalMonitorForEventsMatchingMask_handler(mask, &seen) });
}

#[cfg(test)]
mod tests {
    use super::*;
    use objc2_core_foundation::CGPoint;
    use objc2_core_graphics::{CGEvent, CGEventField, CGEventType, CGMouseButton};

    fn event(subtype: i64, set: impl Fn(&CGEvent)) -> objc2::rc::Retained<NSEvent> {
        let e =
            CGEvent::new_mouse_event(None, CGEventType::LeftMouseDragged, CGPoint::ZERO, CGMouseButton::Left).unwrap();
        CGEvent::set_integer_value_field(Some(&e), CGEventField::MouseEventSubtype, subtype);
        set(&e);
        NSEvent::eventWithCGEvent(&e).unwrap()
    }

    #[test]
    fn a_pen_gives_pressure_and_tilt_and_a_mouse_nothing() {
        let near = Cell::new(false);
        assert!(reading(&event(0, |_| ()), &near).is_none());
        let pen = event(1, |e| {
            CGEvent::set_double_value_field(Some(e), CGEventField::MouseEventPressure, 0.75);
            CGEvent::set_double_value_field(Some(e), CGEventField::TabletEventTiltX, 0.5);
            CGEvent::set_double_value_field(Some(e), CGEventField::TabletEventTiltY, 0.25);
        });
        let (p, x, y, eraser, _) = reading(&pen, &near).unwrap();
        assert!(
            (p - 0.75).abs() < 0.01 && (x - 0.5).abs() < 0.01 && (y + 0.25).abs() < 0.01 && !eraser,
            "{p} {x} {y}"
        );
    }

    #[test]
    fn the_eraser_end_is_remembered_from_when_it_came_near() {
        let near = Cell::new(false);
        let came = event(2, |e| {
            CGEvent::set_integer_value_field(Some(e), CGEventField::TabletProximityEventEnterProximity, 1);
            CGEvent::set_integer_value_field(Some(e), CGEventField::TabletProximityEventPointerType, 3);
        });
        assert!(reading(&came, &near).is_none() && near.get());
        assert!(reading(&event(1, |_| ()), &near).unwrap().3);
    }
}
