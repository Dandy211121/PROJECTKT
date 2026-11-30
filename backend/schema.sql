-- ============================================================================
-- Schema Database SQLite untuk Cocoa Ripeness CCTV AI Detection
-- ============================================================================

PRAGMA foreign_keys = ON;

-- 1. Tabel Blok Kebun Kakao
CREATE TABLE IF NOT EXISTS garden_blocks (
    id TEXT PRIMARY KEY,                    -- Contoh: 'A', 'B', 'C', 'D'
    name TEXT NOT NULL,                     -- Contoh: 'Blok A'
    area_ha REAL NOT NULL DEFAULT 1.0,
    monitored_trees INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
);

-- 2. Tabel Kamera CCTV & Perangkat Pemantau
CREATE TABLE IF NOT EXISTS cameras (
    id TEXT PRIMARY KEY,                    -- Contoh: 'Cam A-01', 'device'
    name TEXT NOT NULL,
    block_id TEXT,
    location TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'online',  -- 'online', 'offline', 'warning', 'ready'
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (block_id) REFERENCES garden_blocks(id) ON DELETE SET NULL
);

-- 3. Tabel Sesi Analisis / Deteksi AI
CREATE TABLE IF NOT EXISTS analysis_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    camera_id TEXT,
    source_type TEXT NOT NULL DEFAULT 'upload', -- 'upload', 'snapshot', 'cctv_stream', 'seeded'
    filename TEXT,
    image_width INTEGER NOT NULL DEFAULT 640,
    image_height INTEGER NOT NULL DEFAULT 360,
    raw_candidate_boxes INTEGER NOT NULL DEFAULT 0,
    total_detected_regions INTEGER NOT NULL DEFAULT 0,
    mature_count INTEGER NOT NULL DEFAULT 0,
    immature_count INTEGER NOT NULL DEFAULT 0,
    overmature_count INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (camera_id) REFERENCES cameras(id) ON DELETE SET NULL
);

-- 4. Tabel Detail Bounding Box Buah Kakao Terdeteksi
CREATE TABLE IF NOT EXISTS detections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id INTEGER NOT NULL,
    box_x INTEGER NOT NULL,
    box_y INTEGER NOT NULL,
    box_width INTEGER NOT NULL,
    box_height INTEGER NOT NULL,
    left_pct TEXT NOT NULL,
    top_pct TEXT NOT NULL,
    width_pct TEXT NOT NULL,
    height_pct TEXT NOT NULL,
    prediction TEXT NOT NULL,               -- 'Mature', 'Immature', 'Overmature'
    type TEXT NOT NULL,                     -- 'ripe', 'unripe', 'overripe'
    confidence REAL NOT NULL,
    prob_immature REAL NOT NULL DEFAULT 0.0,
    prob_mature REAL NOT NULL DEFAULT 0.0,
    prob_overmature REAL NOT NULL DEFAULT 0.0,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (session_id) REFERENCES analysis_sessions(id) ON DELETE CASCADE
);

-- Indeks untuk mempercepat query dashboard & telemetri kamera
CREATE INDEX IF NOT EXISTS idx_cameras_block ON cameras(block_id);
CREATE INDEX IF NOT EXISTS idx_sessions_camera_created ON analysis_sessions(camera_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_created ON analysis_sessions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_detections_session ON detections(session_id);
