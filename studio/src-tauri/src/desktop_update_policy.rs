// SPDX-License-Identifier: AGPL-3.0-only

//! This build is maintained from source. The renderer can ask about updates
//! without the shell fetching remote manifests or accepting installer payloads.

use serde_json::{json, Value};

#[tauri::command]
pub(crate) fn desktop_update_policy() -> Value {
    // The renderer's existing manual mode also suppresses in-app downloads.
    json!({
        "mode": "manual_linux_package",
        "releasePageBaseUrl": "https://github.com/CarlZhou/llmOnHand/releases/tag/",
        "releaseTagPrefix": "v"
    })
}

#[tauri::command]
pub(crate) fn check_desktop_manual_update() -> Option<Value> {
    None
}

#[tauri::command]
pub(crate) fn check_desktop_update() -> Option<Value> {
    None
}

#[tauri::command]
pub(crate) fn desktop_update_bundle_status() -> Value {
    json!({ "version": null, "downloading": false, "downloaded": false })
}

#[tauri::command]
pub(crate) fn desktop_update_cleanup_armed() -> bool {
    #[cfg(windows)]
    {
        crate::windows_job::kill_on_close_armed().unwrap_or(false)
    }
    #[cfg(not(windows))]
    {
        true
    }
}

#[tauri::command]
pub(crate) fn resume_desktop_update_cleanup() -> Result<(), String> {
    #[cfg(windows)]
    {
        crate::windows_job::resume_after_update_installer().map_err(|error| error.to_string())?;
        crate::reset_termination_cleanup();
    }
    Ok(())
}

#[tauri::command]
pub(crate) fn download_desktop_update() -> Result<(), String> {
    Err("Update the source checkout and rebuild llmOnHand.".into())
}

#[tauri::command]
pub(crate) fn install_desktop_update() -> Result<(), String> {
    Err("Update the source checkout and rebuild llmOnHand.".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn no_download_or_install_in_source_builds() {
        assert!(check_desktop_manual_update().is_none());
        assert!(check_desktop_update().is_none());
        assert!(desktop_update_cleanup_armed());
        assert_eq!(desktop_update_bundle_status()["downloaded"], false);
        assert!(download_desktop_update().is_err());
        assert!(install_desktop_update().is_err());
    }
}
