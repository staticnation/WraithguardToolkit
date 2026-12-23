//! The game's rebound keys, from the Windows registry (cs-ghidra/r50_ui.md 5): `saveKeybinds` (0x406430) keeps one DWORD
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
}
