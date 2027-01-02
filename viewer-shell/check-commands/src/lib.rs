//! Compile-checks the cell viewer's command bodies without Tauri (see build.rs).
#![allow(clippy::all)]

include!(concat!(env!("OUT_DIR"), "/checked.rs"));

/* Play's hold on the pointer (`cursor_park`'s `grab`, Static 2027-01-01: "its possible for the mouse to leave the app
   and limit mouselook"): held after the pointer is hidden and in the middle, let go before it moves home and shows,
   and left alone by the calls that only move it. Nothing on macOS, where the park alone holds it. */
#[cfg(test)]
mod cursor_grab_order {
    use super::*;

    fn run(show: Option<bool>, at: Option<(f64, f64)>, grab: Option<bool>) -> Vec<&'static str> {
        let w = tauri::Window::default();
        cursor_park(show, at.map(|a| a.0), at.map(|a| a.1), grab, w.clone()).unwrap();
        let log = w.log.lock().unwrap().clone();
        log
    }

    #[test]
    fn look_begins_hidden_moved_then_held() {
        let want: &[&str] = if cfg!(target_os = "macos") { &["hide", "move"] } else { &["hide", "move", "grab"] };
        assert_eq!(run(Some(false), Some((400.0, 300.0)), Some(true)), want);
    }

    #[test]
    fn look_ends_let_go_before_moving_home_and_showing() {
        let want: &[&str] = if cfg!(target_os = "macos") { &["move", "show"] } else { &["free", "move", "show"] };
        assert_eq!(run(Some(true), Some((10.0, 20.0)), Some(false)), want);
    }

    #[test]
    fn a_park_alone_leaves_the_hold_as_it_is() {
        assert_eq!(run(None, Some((400.0, 300.0)), None), ["move"]);
    }
}
