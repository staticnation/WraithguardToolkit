//! The game's rebound keys, from the Windows registry (cs-ghidra/archive/r50_ui.md 5): `saveKeybinds` (0x406430) keeps one DWORD
//! an action under `HKEY_LOCAL_MACHINE\Software\Bethesda Softworks\Morrowind`, with `Controls Version` 100. Morrowind.exe
//! is a 32-bit program, so on 64-bit Windows the key is in the 32-bit view; run without administrator rights, Windows
//! keeps such a program's writes under the user's VirtualStore, which the game then reads first. Both are read in that
//! order. Nothing is ever written. Elsewhere there is no registry and nothing to read.

/// The values' names, the 34 actions in index order (the table at 0x775768).
pub const ACTIONS: [&str; 34] = [
    "Forward", "Back", "SlideLeft", "SlideRight", "Use", "Activate", "Ready Item", "Ready Magic", "Crouch/Sneak", "Run",
    "Always Run", "Auto Run", "Jump", "Next Weapon", "Prev Weapon", "Next Spell", "Prev Spell", "Toggle POV", "Menu Mode",
    "Journal", "Rest", "Quick Menu", "Quick1", "Quick2", "Quick3", "Quick4", "Quick5", "Quick6", "Quick7", "Quick8",
    "Quick9", "Quick10", "QuickSave", "QuickLoad",
];

/// The `Controls Version` the game's loader takes; it skips the keys of any other.
#[cfg(any(windows, test))]
const VERSION: u32 = 100;

/// Each action's packed DWORD from one key's values (`value` looks a name up), or `None` when the key holds no key map of
/// the game's version.
#[cfg(any(windows, test))]
fn from_values(value: impl Fn(&str) -> Option<u32>) -> Option<Vec<(&'static str, u32)>> {
    if value("Controls Version") != Some(VERSION) {
        return None;
    }
    Some(ACTIONS.iter().filter_map(|&n| value(n).map(|v| (n, v))).collect())
}

/// The mouse settings the game keeps beside the keys (`writeRegistrySettings` 0x4293a0; cs-ghidra/archive/r52_misc.md 10): the
/// look's radians per mouse count, up and down (`Mouse Sensitivity`, the world controller's +0xe8) and across
/// (`Horizontal Sensitivity`, +0xec), and whether up and down are swapped (`Mouse Flip Y`).
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Mouse {
    pub vertical: f32,
    pub horizontal: f32,
    pub flip_y: bool,
}

/// What the game starts both rates at (the world controller's constructor 0x40dcbc), and puts back for a horizontal 0
/// from the registry (0x428e68).
pub const SENSITIVITY: f32 = 0.002;

/// The mouse settings from one key's raw values (`value` answers a value's bytes, whatever its registry type), or `None`
/// when the key has none of them. A rate is the value's four bytes as a little-endian float (the game writes them as a
/// REG_DWORD holding the float, 0x4293a0); one that is not a usable rate (not above 0, not finite, a radian or more a
/// count) is the game's 0.002.
#[cfg(any(windows, test))]
fn mouse_from_values(value: impl Fn(&str) -> Option<Vec<u8>>) -> Option<Mouse> {
    let (v, h, f) = (value("Mouse Sensitivity"), value("Horizontal Sensitivity"), value("Mouse Flip Y"));
    if v.is_none() && h.is_none() && f.is_none() {
        return None;
    }
    let rate = |b: Option<Vec<u8>>| {
        b.and_then(|b| b.get(..4).map(|x| f32::from_le_bytes([x[0], x[1], x[2], x[3]])))
            .filter(|r| r.is_finite() && *r > 0.0 && *r < 1.0)
            .unwrap_or(SENSITIVITY)
    };
    Some(Mouse { vertical: rate(v), horizontal: rate(h), flip_y: f.and_then(|b| b.first().copied()).is_some_and(|b| b != 0) })
}

/// The mouse settings as the game saved them, or `None` (the same keys as `read`, in the same order).
#[cfg(windows)]
#[must_use]
pub fn mouse() -> Option<Mouse> {
    use windows_sys::Win32::System::Registry::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, KEY_WOW64_32KEY};
    registry::mouse(HKEY_CURRENT_USER, r"Software\Classes\VirtualStore\MACHINE\SOFTWARE\WOW6432Node\Bethesda Softworks\Morrowind", 0)
        .or_else(|| registry::mouse(HKEY_LOCAL_MACHINE, r"Software\Bethesda Softworks\Morrowind", KEY_WOW64_32KEY))
}

/// The mouse settings as the game saved them, or `None` (only Windows has them).
#[cfg(not(windows))]
#[must_use]
pub fn mouse() -> Option<Mouse> {
    None
}

/// The player's key map as the game saved it, or `None`.
#[cfg(windows)]
#[must_use]
pub fn read() -> Option<Vec<(&'static str, u32)>> {
    use windows_sys::Win32::System::Registry::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, KEY_WOW64_32KEY};
    registry::keys(HKEY_CURRENT_USER, r"Software\Classes\VirtualStore\MACHINE\SOFTWARE\WOW6432Node\Bethesda Softworks\Morrowind", 0)
        .or_else(|| registry::keys(HKEY_LOCAL_MACHINE, r"Software\Bethesda Softworks\Morrowind", KEY_WOW64_32KEY))
}

/// The player's key map as the game saved it, or `None` (only Windows has one).
#[cfg(not(windows))]
#[must_use]
pub fn read() -> Option<Vec<(&'static str, u32)>> {
    None
}

#[cfg(windows)]
mod registry {
    use windows_sys::Win32::Foundation::ERROR_SUCCESS;
    use windows_sys::Win32::System::Registry::{RegCloseKey, RegOpenKeyExW, RegQueryValueExW, HKEY, KEY_READ, REG_DWORD, REG_SAM_FLAGS};

    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    /// One DWORD value of an open key.
    fn dword(key: HKEY, name: &str) -> Option<u32> {
        let name = wide(name);
        let (mut kind, mut data, mut size) = (0u32, 0u32, 4u32);
        // SAFETY: the name is NUL terminated, and `data` holds the `size` bytes the call may write.
        let got = unsafe { RegQueryValueExW(key, name.as_ptr(), std::ptr::null(), &raw mut kind, (&raw mut data).cast::<u8>(), &raw mut size) };
        (got == ERROR_SUCCESS && kind == REG_DWORD && size == 4).then_some(data)
    }

    /// One value's bytes, whatever its type (at most 16).
    fn raw(key: HKEY, name: &str) -> Option<Vec<u8>> {
        let name = wide(name);
        let (mut kind, mut data, mut size) = (0u32, [0u8; 16], 16u32);
        // SAFETY: the name is NUL terminated, and `data` holds the `size` bytes the call may write.
        let got = unsafe { RegQueryValueExW(key, name.as_ptr(), std::ptr::null(), &raw mut kind, data.as_mut_ptr(), &raw mut size) };
        (got == ERROR_SUCCESS && size > 0).then(|| data[..(size as usize).min(16)].to_vec())
    }

    pub fn mouse(root: HKEY, path: &str, view: REG_SAM_FLAGS) -> Option<super::Mouse> {
        let path = wide(path);
        let mut key: HKEY = std::ptr::null_mut();
        // SAFETY: the path is NUL terminated and `key` receives the handle, closed below.
        if unsafe { RegOpenKeyExW(root, path.as_ptr(), 0, KEY_READ | view, &raw mut key) } != ERROR_SUCCESS {
            return None;
        }
        let out = super::mouse_from_values(|n| raw(key, n));
        // SAFETY: opened above, not used after.
        unsafe { RegCloseKey(key) };
        out
    }

    pub fn keys(root: HKEY, path: &str, view: REG_SAM_FLAGS) -> Option<Vec<(&'static str, u32)>> {
        let path = wide(path);
        let mut key: HKEY = std::ptr::null_mut();
        // SAFETY: the path is NUL terminated and `key` receives the handle, closed below.
        if unsafe { RegOpenKeyExW(root, path.as_ptr(), 0, KEY_READ | view, &raw mut key) } != ERROR_SUCCESS {
            return None;
        }
        let out = super::from_values(|n| dword(key, n));
        // SAFETY: opened above, not used after.
        unsafe { RegCloseKey(key) };
        out
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn a_key_map_needs_the_games_version() {
        let values = |v: u32| move |n: &str| match n {
            "Controls Version" => Some(v),
            "Forward" => Some(0x0112_0000),
            "Jump" => Some(0x0113_0000),
            _ => None,
        };
        assert_eq!(super::from_values(values(100)), Some(vec![("Forward", 0x0112_0000), ("Jump", 0x0113_0000)]));
        assert_eq!(super::from_values(values(99)), None);
        assert_eq!(super::from_values(|_| None), None);
    }

    #[test]
    fn the_mouse_rates_are_the_games_where_unusable() {
        let f = |r: f32| r.to_le_bytes().to_vec();
        let m = super::mouse_from_values(|n| match n {
            "Mouse Sensitivity" => Some(f(0.004)),
            "Horizontal Sensitivity" => Some(f(0.0)),
            "Mouse Flip Y" => Some(vec![1]),
            _ => None,
        })
        .unwrap();
        assert!((m.vertical - 0.004).abs() < 1e-9 && (m.horizontal - super::SENSITIVITY).abs() < 1e-9 && m.flip_y);
        let m = super::mouse_from_values(|n| (n == "Mouse Sensitivity").then(|| f(f32::NAN))).unwrap();
        assert!((m.vertical - super::SENSITIVITY).abs() < 1e-9 && (m.horizontal - super::SENSITIVITY).abs() < 1e-9 && !m.flip_y);
        assert_eq!(super::mouse_from_values(|_| None), None);
    }
}
