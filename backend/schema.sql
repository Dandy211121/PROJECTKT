-- ============================================================================
-- Schema Database MySQL untuk Cocoa Ripeness CCTV AI Detection
-- ============================================================================

-- 1. Tabel Blok Kebun Kakao
CREATE TABLE IF NOT EXISTS garden_blocks (
    id VARCHAR(16) PRIMARY KEY,             -- Contoh: 'A', 'B', 'C', 'D'
    name VARCHAR(100) NOT NULL,             -- Contoh: 'Blok A'
    area_ha DECIMAL(8, 2) NOT NULL DEFAULT 1.00,
    monitored_trees INT NOT NULL DEFAULT 0,
    created_at BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Tabel Kamera CCTV & Perangkat Pemantau
CREATE TABLE IF NOT EXISTS cameras (
    id VARCHAR(64) PRIMARY KEY,             -- Contoh: 'Cam A-01', 'device'
    name VARCHAR(150) NOT NULL,
    block_id VARCHAR(16) NULL,
    location VARCHAR(150) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'online', -- 'online', 'offline', 'warning', 'ready'
    created_at BIGINT NOT NULL,
    updated_at BIGINT NOT NULL,
    CONSTRAINT fk_cameras_block
        FOREIGN KEY (block_id) REFERENCES garden_blocks(id)
        ON DELETE SET NULL
        ON UPDATE CASCADE,
    INDEX idx_cameras_block (block_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Tabel Sesi Analisis / Deteksi AI
CREATE TABLE IF NOT EXISTS analysis_sessions (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    camera_id VARCHAR(64) NULL,
    source_type VARCHAR(32) NOT NULL DEFAULT 'upload', -- 'upload', 'snapshot', 'cctv_stream', 'seeded'
    filename VARCHAR(255) NULL,
    image_width INT NOT NULL DEFAULT 640,
    image_height INT NOT NULL DEFAULT 360,
    raw_candidate_boxes INT NOT NULL DEFAULT 0,
    total_detected_regions INT NOT NULL DEFAULT 0,
    mature_count INT NOT NULL DEFAULT 0,
    immature_count INT NOT NULL DEFAULT 0,
    overmature_count INT NOT NULL DEFAULT 0,
    created_at BIGINT NOT NULL,
    CONSTRAINT fk_sessions_camera
        FOREIGN KEY (camera_id) REFERENCES cameras(id)
        ON DELETE SET NULL
        ON UPDATE CASCADE,
    INDEX idx_sessions_camera_created (camera_id, created_at),
    INDEX idx_sessions_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Tabel Detail Bounding Box Buah Kakao Terdeteksi
CREATE TABLE IF NOT EXISTS detections (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    session_id BIGINT NOT NULL,
    box_x INT NOT NULL,
    box_y INT NOT NULL,
    box_width INT NOT NULL,
    box_height INT NOT NULL,
    left_pct VARCHAR(16) NOT NULL,
    top_pct VARCHAR(16) NOT NULL,
    width_pct VARCHAR(16) NOT NULL,
    height_pct VARCHAR(16) NOT NULL,
    prediction VARCHAR(32) NOT NULL,        -- 'Mature', 'Immature', 'Overmature'
    type VARCHAR(32) NOT NULL,              -- 'ripe', 'unripe', 'overripe'
    confidence DECIMAL(5, 2) NOT NULL,
    prob_immature DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
    prob_mature DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
    prob_overmature DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
    created_at BIGINT NOT NULL,
    CONSTRAINT fk_detections_session
        FOREIGN KEY (session_id) REFERENCES analysis_sessions(id)
        ON DELETE CASCADE,
    INDEX idx_detections_session (session_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
