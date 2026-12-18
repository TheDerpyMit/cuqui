//! Zero-dependency JSON serializer for Cuqui's FFI runtime snapshot & tab-ID lists.

use std::fmt::Write;

use crate::spaces::SpaceManager;
use crate::theme::AppearanceState;

/// Escapes `input` as a quoted JSON string literal (including surrounding quotes).
pub fn escape_json_str(input: &str) -> String {
    let mut out = String::with_capacity(input.len() + 2);
    out.push('"');
    for ch in input.chars() {
        match ch {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\u{08}' => out.push_str("\\b"),
            '\u{0c}' => out.push_str("\\f"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c if (c as u32) < 0x20 => {
                let _ = write!(out, "\\u{:04x}", c as u32);
            }
            c => out.push(c),
        }
    }
    out.push('"');
    out
}

/// Serializes a slice of strings as a JSON array (e.g. `["a","b"]`).
pub fn serialize_string_list(items: &[String]) -> String {
    let mut out = String::with_capacity(2 + items.iter().map(|s| s.len() + 3).sum::<usize>());
    out.push('[');
    for (idx, item) in items.iter().enumerate() {
        if idx > 0 {
            out.push(',');
        }
        out.push_str(&escape_json_str(item));
    }
    out.push(']');
    out
}

/// Serializes a slice of `u64` IDs as a JSON array string (e.g. `[2,3]`).
pub fn serialize_u64_list(ids: &[u64]) -> String {
    let mut out = String::from("[");
    for (idx, id) in ids.iter().enumerate() {
        if idx > 0 {
            out.push(',');
        }
        let _ = write!(out, "{id}");
    }
    out.push(']');
    out
}

/// Serializes the full Cuqui runtime snapshot as JSON for Gecko / native FFI consumers.
pub fn serialize_runtime_snapshot(
    spaces: &SpaceManager,
    appearance: &AppearanceState,
    adblock_enabled: bool,
    blocked_count: u64,
    allowed_sites: &[String],
) -> String {
    let mut out = String::with_capacity(1024);
    out.push('{');
    let _ = write!(
        out,
        "\"activeSpace\":{},\"activeTabId\":{},\"tabs\":[",
        escape_json_str(spaces.active_space().id_str()),
        spaces.active_tab_id()
    );

    for (idx, tab) in spaces.tabs().iter().enumerate() {
        if idx > 0 {
            out.push(',');
        }
        let _ = write!(
            out,
            "{{\"id\":{},\"space\":{},\"title\":{},\"url\":{},\"favicon\":{},\"pinned\":{},\"sleeping\":{}}}",
            tab.id,
            escape_json_str(tab.space.id_str()),
            escape_json_str(&tab.title),
            escape_json_str(&tab.url),
            escape_json_str(&tab.favicon),
            tab.pinned,
            tab.sleeping
        );
    }

    let _ = write!(
        out,
        "],\"appearance\":{{\"theme\":{},\"glass\":{},\"shader\":{},\"layout\":{},\"shaderPaused\":{},\"onboardingCompleted\":{}}},\"adblock\":{{\"enabled\":{},\"blockedCount\":{},\"allowedSites\":[",
        escape_json_str(appearance.theme.data_attr()),
        escape_json_str(appearance.glass.data_attr()),
        escape_json_str(appearance.shader.data_attr()),
        escape_json_str(appearance.layout.data_attr()),
        appearance.shader_paused,
        appearance.onboarding_completed,
        adblock_enabled,
        blocked_count
    );

    for (idx, site) in allowed_sites.iter().enumerate() {
        if idx > 0 {
            out.push(',');
        }
        out.push_str(&escape_json_str(site));
    }

    out.push_str("]}}");
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn escapes_control_characters_and_quotes() {
        let escaped = escape_json_str("a\"b\\c\n\t\x01");
        assert_eq!(escaped, "\"a\\\"b\\\\c\\n\\t\\u0001\"");
    }

    #[test]
    fn serializes_u64_list_and_snapshot() {
        assert_eq!(serialize_u64_list(&[]), "[]");
        assert_eq!(serialize_u64_list(&[2, 5, 9]), "[2,5,9]");
        assert_eq!(serialize_string_list(&[]), "[]");
        assert_eq!(
            serialize_string_list(&["a\"b".to_string(), "c".to_string()]),
            "[\"a\\\"b\",\"c\"]"
        );

        let mgr = SpaceManager::new_default(1_000);
        let appearance = AppearanceState::default();
        let allowed = vec!["example.com".to_string()];
        let json = serialize_runtime_snapshot(&mgr, &appearance, true, 42, &allowed);

        assert!(json.contains("\"activeSpace\":\"personal\""));
        assert!(json.contains("\"activeTabId\":1"));
        assert!(json.contains("\"theme\":\"midnight-atlas\""));
        assert!(json.contains("\"blockedCount\":42"));
        assert!(json.contains("\"allowedSites\":[\"example.com\"]"));
    }
}
