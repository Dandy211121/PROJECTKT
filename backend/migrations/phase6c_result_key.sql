-- Run explicitly after backup and isolated verification. Existing rows remain NULL.
ALTER TABLE analysis_sessions
    ADD COLUMN result_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
    ADD UNIQUE KEY uq_analysis_sessions_result_key (result_key);
