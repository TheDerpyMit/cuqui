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
}

/// Represents a single browser tab tracked by Cuqui's Rust core.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Tab {
    pub id: u64,
    pub space: SpaceId,
    pub title: String,
    pub url: String,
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
                pinned: false,
                last_active_ms: now_ms,
                sleeping: false,
            },
            Tab {
                id: 2,
                space: SpaceId::Personal,
                title: "Theme Studio".to_string(),
                url: "cuqui://theme".to_string(),
                pinned: false,
                last_active_ms: now_ms,
                sleeping: false,
            },
            Tab {
                id: 3,
                space: SpaceId::Personal,
                title: "Designing a Quieter Browser".to_string(),
                url: "cuqui://reading".to_string(),
                pinned: false,
                last_active_ms: now_ms,
                sleeping: false,
            },
        ];

        Self {
            active_space: SpaceId::Personal,
            active_tab_id: 1,
            next_tab_id: 4,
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

    /// Switches the active Space and wakes the first tab in that Space if one exists.
    pub fn switch_space(&mut self, space: SpaceId, now_ms: u64) {
        self.active_space = space;
        if let Some(tab) = self.tabs.iter_mut().find(|t| t.space == space) {
            tab.sleeping = false;
            tab.last_active_ms = now_ms;
            self.active_tab_id = tab.id;
        }
    }

    /// Opens a new tab in the active Space, marks it active, and returns its ID.
    pub fn open_tab(&mut self, title: impl Into<String>, url: impl Into<String>, now_ms: u64) -> u64 {
        let id = self.next_tab_id;
        self.next_tab_id += 1;
        self.tabs.push(Tab {
            id,
            space: self.active_space,
            title: title.into(),
            url: url.into(),
            pinned: false,
            last_active_ms: now_ms,
            sleeping: false,
        });
        self.active_tab_id = id;
        id
    }

    /// Marks inactive, unpinned tabs older than `threshold_ms` as sleeping and returns the count newly slept.
    pub fn sleep_idle_tabs(&mut self, now_ms: u64, threshold_ms: u64) -> usize {
        let mut newly_slept = 0;
        for tab in &mut self.tabs {
            if tab.id == self.active_tab_id || tab.pinned || tab.sleeping {
                continue;
            }
            if now_ms.saturating_sub(tab.last_active_ms) >= threshold_ms {
                tab.sleeping = true;
                newly_slept += 1;
            }
        }
        newly_slept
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
}
