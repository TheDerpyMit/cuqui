//! Space management and aggressive idle tab sleeping for memory & speed optimization.

/// Default idle duration (5 minutes) before a background unpinned tab is put to sleep.
pub const DEFAULT_IDLE_SLEEP_MS: u64 = 5 * 60 * 1000;

/// Built-in browser workspace buckets matching the Cuqui sidebar Space switcher.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum SpaceId {
    Personal,
    Studio,
    Roam,
}

impl SpaceId {
    /// Returns the human-readable Space label.
    pub fn label(self) -> &'static str {
        match self {
            Self::Personal => "Personal",
            Self::Studio => "Studio",
            Self::Roam => "Roam",
        }
    }

    /// Returns the stable lowercase string identifier used across IPC and Gecko attributes.
    pub fn id_str(self) -> &'static str {
        match self {
            Self::Personal => "personal",
            Self::Studio => "studio",
            Self::Roam => "roam",
        }
    }

    /// Parses a lowercase or case-insensitive Space ID string.
    pub fn from_id_str(raw: &str) -> Option<Self> {
        match raw.trim().to_ascii_lowercase().as_str() {
            "personal" => Some(Self::Personal),
            "studio" => Some(Self::Studio),
            "roam" => Some(Self::Roam),
            _ => None,
        }
    }

    /// Returns the numeric index (`0..=2`) of this Space.
    pub fn as_u8(self) -> u8 {
        match self {
            Self::Personal => 0,
            Self::Studio => 1,
            Self::Roam => 2,
        }
    }

    /// Converts a numeric Space index back to `SpaceId`.
    pub fn from_u8(value: u8) -> Option<Self> {
        match value {
            0 => Some(Self::Personal),
            1 => Some(Self::Studio),
            2 => Some(Self::Roam),
            _ => None,
        }
    }
}

/// Represents a single browser tab tracked by Cuqui's Rust core.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Tab {
    pub id: u64,
    pub space: SpaceId,
    pub title: String,
    pub url: String,
    pub favicon: String,
    pub pinned: bool,
    pub last_active_ms: u64,
    pub sleeping: bool,
}

/// Manages open tabs across Spaces and suspends idle background tabs.
#[derive(Debug, Clone)]
pub struct SpaceManager {
    active_space: SpaceId,
    active_tab_id: u64,
    next_tab_id: u64,
    last_active_by_space: [Option<u64>; 3],
    tabs: Vec<Tab>,
}

impl SpaceManager {
    /// Creates a `SpaceManager` seeded with Cuqui's default built-in tabs.
    pub fn new_default(now_ms: u64) -> Self {
        let tabs = vec![
            Tab {
                id: 1,
                space: SpaceId::Personal,
                title: "Start Page".to_string(),
                url: "cuqui://start".to_string(),
                favicon: String::new(),
                pinned: false,
                last_active_ms: now_ms,
                sleeping: false,
            },
            Tab {
                id: 2,
                space: SpaceId::Personal,
                title: "Theme Studio".to_string(),
                url: "cuqui://theme".to_string(),
                favicon: String::new(),
                pinned: false,
                last_active_ms: now_ms,
                sleeping: false,
            },
            Tab {
                id: 3,
                space: SpaceId::Personal,
                title: "Designing a Quieter Browser".to_string(),
                url: "cuqui://reading".to_string(),
                favicon: String::new(),
                pinned: false,
                last_active_ms: now_ms,
                sleeping: false,
            },
        ];

        Self {
            active_space: SpaceId::Personal,
            active_tab_id: 1,
            next_tab_id: 4,
            last_active_by_space: [Some(1), None, None],
            tabs,
        }
    }

    /// Returns the currently active Space.
    pub fn active_space(&self) -> SpaceId {
        self.active_space
    }

    /// Returns the currently focused tab ID.
    pub fn active_tab_id(&self) -> u64 {
        self.active_tab_id
    }

    /// Returns all tracked tabs across all Spaces.
    pub fn tabs(&self) -> &[Tab] {
        &self.tabs
    }

    /// Switches the active Space and restores its last active (or first) tab if one exists.
    pub fn switch_space(&mut self, space: SpaceId, now_ms: u64) {
        self.active_space = space;
        let preferred_id = self.last_active_by_space[space.as_u8() as usize];
        let target_idx = preferred_id
            .and_then(|id| self.tabs.iter().position(|t| t.id == id && t.space == space))
            .or_else(|| self.tabs.iter().position(|t| t.space == space));

        if let Some(idx) = target_idx {
            let tab = &mut self.tabs[idx];
            tab.sleeping = false;
            tab.last_active_ms = now_ms;
            self.active_tab_id = tab.id;
            self.last_active_by_space[space.as_u8() as usize] = Some(tab.id);
        }
    }

    /// Opens a new tab in the active Space, marks it active, and returns its ID.
    pub fn open_tab(&mut self, title: impl Into<String>, url: impl Into<String>, now_ms: u64) -> u64 {
        self.open_tab_in_space(self.active_space, title, url, now_ms, true)
    }

    fn open_tab_in_space(
        &mut self,
        space: SpaceId,
        title: impl Into<String>,
        url: impl Into<String>,
        now_ms: u64,
        make_active: bool,
    ) -> u64 {
        let id = self.next_tab_id;
        self.next_tab_id += 1;
        self.tabs.push(Tab {
            id,
            space,
            title: title.into(),
            url: url.into(),
            favicon: String::new(),
            pinned: false,
            last_active_ms: now_ms,
            sleeping: false,
        });
        if make_active {
            self.active_space = space;
            self.active_tab_id = id;
            self.last_active_by_space[space.as_u8() as usize] = Some(id);
        }
        id
    }

    /// Focuses `tab_id`, wakes it if sleeping, switches to its Space, and returns `true` if found.
    pub fn activate_tab(&mut self, tab_id: u64, now_ms: u64) -> bool {
        let Some(tab) = self.tabs.iter_mut().find(|t| t.id == tab_id) else {
            return false;
        };
        tab.sleeping = false;
        tab.last_active_ms = now_ms;
        let space = tab.space;
        self.active_space = space;
        self.active_tab_id = tab_id;
        self.last_active_by_space[space.as_u8() as usize] = Some(tab_id);
        true
    }

    /// Closes `tab_id`, activating an adjacent tab or seeding a Start Page if that Space empties.
    /// Returns the currently active tab ID after the close.
    pub fn close_tab(&mut self, tab_id: u64, now_ms: u64) -> u64 {
        let Some(pos) = self.tabs.iter().position(|t| t.id == tab_id) else {
            return self.active_tab_id;
        };

        let removed = self.tabs.remove(pos);
        let space = removed.space;
        let space_idx = space.as_u8() as usize;
        let was_active = self.active_tab_id == tab_id;

        if self.last_active_by_space[space_idx] == Some(tab_id) {
            self.last_active_by_space[space_idx] = None;
        }

        // Single pass instead of collecting every index, to avoid an allocation per close.
        let mut next_at_or_after: Option<usize> = None;
        let mut last_in_space: Option<usize> = None;
        for (idx, tab) in self.tabs.iter().enumerate() {
            if tab.space != space {
                continue;
            }
            last_in_space = Some(idx);
            if next_at_or_after.is_none() && idx >= pos {
                next_at_or_after = Some(idx);
            }
        }

        if last_in_space.is_none() {
            let new_id = self.open_tab_in_space(
                space,
                "Start Page",
                "cuqui://start",
                now_ms,
                was_active || self.active_space == space,
            );
            if !was_active && self.active_space != space {
                self.last_active_by_space[space_idx] = Some(new_id);
            }
            return self.active_tab_id;
        }

        if was_active || self.last_active_by_space[space_idx].is_none() {
            let next_global_idx = next_at_or_after.or(last_in_space).unwrap();
            let next_id = self.tabs[next_global_idx].id;
            self.last_active_by_space[space_idx] = Some(next_id);

            if was_active {
                self.tabs[next_global_idx].sleeping = false;
                self.tabs[next_global_idx].last_active_ms = now_ms;
                self.active_space = space;
                self.active_tab_id = next_id;
            }
        }

        self.active_tab_id
    }

    /// Updates optional metadata fields on `tab_id`. Returns `true` if the tab exists.
    pub fn update_tab(
        &mut self,
        tab_id: u64,
        title: Option<&str>,
        url: Option<&str>,
        favicon: Option<&str>,
        now_ms: u64,
    ) -> bool {
        let is_active = self.active_tab_id == tab_id;
        let Some(tab) = self.tabs.iter_mut().find(|t| t.id == tab_id) else {
            return false;
        };
        if let Some(t) = title {
            tab.title = t.to_string();
        }
        if let Some(u) = url {
            tab.url = u.to_string();
        }
        if let Some(f) = favicon {
            tab.favicon = f.to_string();
        }
        if is_active {
            tab.last_active_ms = now_ms;
        }
        true
    }

    /// Toggles the `pinned` flag on `tab_id` (and wakes it if pinned). Returns the new `pinned` state.
    pub fn toggle_pin_tab(&mut self, tab_id: u64) -> bool {
        let Some(tab) = self.tabs.iter_mut().find(|t| t.id == tab_id) else {
            return false;
        };
        tab.pinned = !tab.pinned;
        if tab.pinned {
            tab.sleeping = false;
        }
        tab.pinned
    }

    /// Marks inactive, unpinned tabs older than `threshold_ms` as sleeping and returns their IDs.
    /// If `threshold_ms == 0`, sleeping is disabled and an empty `Vec` is returned.
    pub fn sleep_idle_tabs_returning_ids(&mut self, now_ms: u64, threshold_ms: u64) -> Vec<u64> {
        if threshold_ms == 0 {
            return Vec::new();
        }
        let mut slept_ids = Vec::new();
        for tab in &mut self.tabs {
            if tab.id == self.active_tab_id || tab.pinned || tab.sleeping {
                continue;
            }
            if now_ms.saturating_sub(tab.last_active_ms) >= threshold_ms {
                tab.sleeping = true;
                slept_ids.push(tab.id);
            }
        }
        slept_ids
    }

    /// Marks inactive, unpinned tabs older than `threshold_ms` as sleeping and returns the count newly slept.
    pub fn sleep_idle_tabs(&mut self, now_ms: u64, threshold_ms: u64) -> usize {
        self.sleep_idle_tabs_returning_ids(now_ms, threshold_ms).len()
    }

    /// Immediately puts all inactive, unpinned tabs to sleep and returns their IDs.
    pub fn sleep_background_tabs_now(&mut self) -> Vec<u64> {
        let mut slept_ids = Vec::new();
        for tab in &mut self.tabs {
            if tab.id == self.active_tab_id || tab.pinned || tab.sleeping {
                continue;
            }
            tab.sleeping = true;
            slept_ids.push(tab.id);
        }
        slept_ids
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_spaces_and_tab_opening() {
        let mut mgr = SpaceManager::new_default(1_000);
        assert_eq!(mgr.active_space(), SpaceId::Personal);
        assert_eq!(mgr.tabs().len(), 3);

        mgr.switch_space(SpaceId::Studio, 2_000);
        assert_eq!(mgr.active_space(), SpaceId::Studio);

        let id = mgr.open_tab("Paper Studio", "https://paper.design", 3_000);
        assert_eq!(mgr.active_tab_id(), id);
        assert_eq!(mgr.tabs().len(), 4);
    }

    #[test]
    fn idle_tabs_sleep_while_active_tab_stays_awake() {
        let mut mgr = SpaceManager::new_default(1_000);
        let slept = mgr.sleep_idle_tabs(1_000 + DEFAULT_IDLE_SLEEP_MS, DEFAULT_IDLE_SLEEP_MS);
        // Tabs 2 and 3 should sleep; tab 1 is active so it stays awake.
        assert_eq!(slept, 2);
        assert!(!mgr.tabs()[0].sleeping);
        assert!(mgr.tabs()[1].sleeping);
        assert!(mgr.tabs()[2].sleeping);
    }

    #[test]
    fn space_remembers_last_tab_and_pin_wakes_and_protects() {
        let mut mgr = SpaceManager::new_default(1_000);
        assert!(mgr.activate_tab(2, 2_000));
        assert!(mgr.toggle_pin_tab(2));

        mgr.switch_space(SpaceId::Studio, 3_000);
        let studio_tab = mgr.open_tab("Studio Board", "https://example.org", 3_500);
        assert_eq!(mgr.active_tab_id(), studio_tab);

        // Switching back to Personal restores tab 2.
        mgr.switch_space(SpaceId::Personal, 4_000);
        assert_eq!(mgr.active_tab_id(), 2);

        // Sleep background now sleeps tab 1 & 3 & studio_tab, while active tab 2 stays awake.
        // Now activate tab 1 so pinned tab 2 becomes background, and verify pin protects tab 2!
        assert!(mgr.activate_tab(1, 4_500));
        let slept_ids = mgr.sleep_background_tabs_now();
        assert!(!slept_ids.contains(&1));
        assert!(!slept_ids.contains(&2));
        assert!(slept_ids.contains(&3));
        assert!(slept_ids.contains(&studio_tab));

        // Zero threshold disables idle sleeping.
        assert!(mgr.sleep_idle_tabs_returning_ids(999_999, 0).is_empty());
    }

    #[test]
    fn closing_last_tab_in_space_seeds_start_page() {
        let mut mgr = SpaceManager::new_default(1_000);
        mgr.switch_space(SpaceId::Roam, 2_000);
        let roam_tab = mgr.open_tab("Map", "https://maps.example", 2_500);
        let next_active = mgr.close_tab(roam_tab, 3_000);
        assert_ne!(next_active, roam_tab);
        let seeded = mgr.tabs().iter().find(|t| t.id == next_active).unwrap();
        assert_eq!(seeded.space, SpaceId::Roam);
        assert_eq!(seeded.url, "cuqui://start");
    }
}
