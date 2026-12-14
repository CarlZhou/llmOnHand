// SPDX-License-Identifier: AGPL-3.0-only
// Copyright 2026-present the Unsloth AI Inc. team. All rights reserved. See /studio/LICENSE.AGPL-3.0 Modified for llmOnHand on 2026-12-14.

//! The desktop uses `~/.llmonhand/studio` by default. A previously chosen location
//! is passed to child processes in LLMONHAND_STUDIO_HOME.

use std::fs;
use std::path::{Path, PathBuf};

const POINTER_FILE: &str = "desktop_studio_home";

pub(crate) const STUDIO_HOME_ENV: &str = "LLMONHAND_STUDIO_HOME";

pub(crate) fn default_root_for_home(home: &Path) -> PathBuf {
    home.join(".llmonhand").join("studio")
}

fn pointer_path(home: &Path) -> PathBuf {
    home.join(".llmonhand").join(POINTER_FILE)
}

/// A missing, empty or relative pointer falls back to the default root.
pub(crate) fn chosen_root_for_home(home: &Path) -> Option<PathBuf> {
    let text = fs::read_to_string(pointer_path(home)).ok()?;
    let root = PathBuf::from(text.trim());
    if root.as_os_str().is_empty() || !root.is_absolute() {
        return None;
    }
    if same_path(&root, &default_root_for_home(home)) {
        return None;
    }
    Some(root)
}

pub(crate) fn studio_root_for_home(home: &Path) -> PathBuf {
    chosen_root_for_home(home).unwrap_or_else(|| default_root_for_home(home))
}

pub(crate) fn studio_root() -> Option<PathBuf> {
    dirs::home_dir().map(|home| studio_root_for_home(&home))
}

pub(crate) fn chosen_root() -> Option<PathBuf> {
    dirs::home_dir().and_then(|home| chosen_root_for_home(&home))
}

fn same_path(left: &Path, right: &Path) -> bool {
    let normalize = |path: &Path| {
        let text = path.to_string_lossy().replace('/', "\\");
        let text = text.trim_end_matches('\\').to_string();
        if cfg!(windows) {
            text.to_lowercase()
        } else {
            text
        }
    };
    normalize(left) == normalize(right)
}

#[derive(Clone, Debug, serde::Serialize)]
pub struct StudioInstallLocation {
    pub path: String,
    pub is_default: bool,
    pub can_change: bool,
}

fn location_for_home(home: &Path) -> StudioInstallLocation {
    let chosen = chosen_root_for_home(home);
    StudioInstallLocation {
        is_default: chosen.is_none(),
        path: chosen
            .unwrap_or_else(|| default_root_for_home(home))
            .to_string_lossy()
            .into_owned(),
        can_change: false,
    }
}

fn home_dir() -> Result<PathBuf, String> {
    dirs::home_dir().ok_or_else(|| "Could not determine home directory".to_string())
}

#[tauri::command]
pub fn studio_install_location() -> Result<StudioInstallLocation, String> {
    Ok(location_for_home(&home_dir()?))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_home(name: &str) -> PathBuf {
        let home = std::env::temp_dir().join(format!(
            "llmonhand-studio-home-{name}-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir_all(&home).unwrap();
        home
    }

    #[test]
    fn no_pointer_keeps_the_default_root() {
        let home = temp_home("default");
        assert_eq!(
            studio_root_for_home(&home),
            home.join(".llmonhand").join("studio")
        );
        assert_eq!(chosen_root_for_home(&home), None);
        let location = location_for_home(&home);
        assert!(location.is_default);
        fs::remove_dir_all(&home).unwrap();
    }

    #[test]
    fn the_shell_can_read_a_configured_root_but_cannot_move_an_install() {
        let home = temp_home("choice");
        let custom = home.join("other-drive").join("llmOnHand").join("studio");
        fs::create_dir_all(home.join(".llmonhand")).unwrap();
        fs::write(pointer_path(&home), custom.to_string_lossy().as_bytes()).unwrap();
        assert_eq!(studio_root_for_home(&home), custom);
        let location = location_for_home(&home);
        assert!(!location.is_default);
        assert!(!location.can_change);
        fs::remove_dir_all(&home).unwrap();
    }

    #[test]
    fn damaged_pointers_fall_back_to_the_default_root() {
        let home = temp_home("damaged");
        fs::create_dir_all(home.join(".llmonhand")).unwrap();
        for text in ["", "   \n", "relative\\studio"] {
            fs::write(pointer_path(&home), text).unwrap();
            assert_eq!(chosen_root_for_home(&home), None, "{text:?}");
            assert_eq!(studio_root_for_home(&home), default_root_for_home(&home));
        }
        let default_text = default_root_for_home(&home).to_string_lossy().into_owned();
        fs::write(pointer_path(&home), format!("{default_text}\n")).unwrap();
        assert_eq!(chosen_root_for_home(&home), None);
        fs::remove_dir_all(&home).unwrap();
    }
}
