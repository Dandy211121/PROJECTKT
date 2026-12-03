"""Run on the Laragon host. SELECT and metadata reads in a read-only transaction."""
from contextlib import contextmanager
import json
from pathlib import Path
import re
import socket
import sys
from unittest.mock import patch
from urllib.request import urlopen

import pymysql

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(ROOT))

from backend import database as db

TABLES = ("garden_blocks", "cameras", "analysis_sessions", "detections")


def type_signature(value):
    return re.sub(r"^(bigint|int)\(\d+\)$", r"\1", value.lower())


def expected_schema():
    sql = (ROOT / "backend" / "schema.sql").read_text(encoding="utf-8")
    sql = re.sub(r"--[^\n]*", "", sql)
    tables = {}
    for table, body in re.findall(r"CREATE TABLE IF NOT EXISTS (\w+)\s*\((.*?)\) ENGINE=", sql, re.S):
        cols, indexes, fk = {}, {}, {}
        declarations = []
        for line in filter(None, (line.strip().rstrip(",") for line in body.splitlines())):
            if line.startswith(("FOREIGN KEY ", "ON DELETE ", "ON UPDATE ")):
                declarations[-1] += " " + line
            else:
                declarations.append(line)
        for line in declarations:
            words = line.split()
            if words[0] == "CONSTRAINT":
                field, target, reference = re.search(r"FOREIGN KEY \((\w+)\) REFERENCES (\w+)\((\w+)\)", line).groups()
                rules = dict(re.findall(r"ON (DELETE|UPDATE) (CASCADE|SET NULL|RESTRICT|NO ACTION)", line))
                fk[words[1]] = {"column": field, "referenced_table": target, "referenced_column": reference,
                                "delete_rule": rules.get("DELETE", "RESTRICT"),
                                "update_rule": rules.get("UPDATE", "RESTRICT")}
                continue
            if words[0] == "INDEX":
                indexes[words[1]] = {"columns": re.search(r"\(([^)]+)\)", line).group(1).split(", "),
                                     "unique": False}
                continue
            primary = "PRIMARY KEY" in line
            default = re.search(r"\bDEFAULT\s+('[^']*'|[^\s,]+)", line)
            cols[words[0]] = {"type": type_signature(words[1]), "nullable": not primary and "NOT NULL" not in line,
                              "default": default.group(1).strip("'") if default else None,
                              "auto_increment": "AUTO_INCREMENT" in line}
            if primary:
                indexes["PRIMARY"] = {"columns": [words[0]], "unique": True}
        tables[table] = {"columns": cols, "indexes": indexes, "foreign_keys": fk}
    return tables


def inspect(connection, schema):
    def select(query, args=()):
        with connection.cursor() as cursor:
            cursor.execute(query, args)
            return cursor.fetchall()

    expected = expected_schema()
    actual = {table: {"columns": {}, "indexes": {}, "foreign_keys": {}} for table in TABLES}
    inventory = select("""SELECT table_name AS name, engine AS storage_engine, table_collation AS collation
                         FROM information_schema.tables WHERE table_schema=%s ORDER BY table_name""", (schema,))
    for row in select("""SELECT table_name AS tbl, column_name AS col, column_type AS typ,
                         is_nullable AS nullable, column_default AS default_value, extra AS extra_info
                         FROM information_schema.columns WHERE table_schema=%s
                         ORDER BY table_name, ordinal_position""", (schema,)):
        if row["tbl"] in actual:
            actual[row["tbl"]]["columns"][row["col"]] = {
                "type": type_signature(row["typ"]), "nullable": row["nullable"] == "YES",
                "default": row["default_value"], "auto_increment": "auto_increment" in row["extra_info"],
            }
    for row in select("""SELECT table_name AS tbl, index_name AS idx, column_name AS col, non_unique AS not_unique
                         FROM information_schema.statistics WHERE table_schema=%s
                         ORDER BY table_name, index_name, seq_in_index""", (schema,)):
        if row["tbl"] in actual:
            index = actual[row["tbl"]]["indexes"].setdefault(row["idx"], {"columns": [], "unique": not row["not_unique"]})
            index["columns"].append(row["col"])
    for row in select("""SELECT k.table_name AS tbl, k.constraint_name AS fk, k.column_name AS col,
                        k.referenced_table_name AS ref_table, k.referenced_column_name AS ref_col,
                        r.delete_rule AS on_delete, r.update_rule AS on_update FROM information_schema.key_column_usage k
                        JOIN information_schema.referential_constraints r
                        ON r.constraint_schema=k.constraint_schema AND r.table_name=k.table_name
                        AND r.constraint_name=k.constraint_name
                        WHERE k.table_schema=%s AND k.referenced_table_name IS NOT NULL""", (schema,)):
        if row["tbl"] in actual:
            actual[row["tbl"]]["foreign_keys"][row["fk"]] = {
                "column": row["col"], "referenced_table": row["ref_table"], "referenced_column": row["ref_col"],
                "delete_rule": row["on_delete"], "update_rule": row["on_update"],
            }
    differences = {}
    for table in TABLES:
        differences[table] = {}
        for section, refs in expected[table].items():
            live = actual[table][section]
            differences[table][section] = {
                entry: {"expected": refs.get(entry), "actual": live.get(entry)}
                for entry in sorted(set(refs) | set(live)) if refs.get(entry) != live.get(entry)
            }
    out = {"tables": inventory, "expected": expected, "actual": actual, "differences": differences,
           "table_properties_differences": [
               row for row in inventory if row["name"] in TABLES
               and (row["storage_engine"] != "InnoDB" or row["collation"] != "utf8mb4_unicode_ci")
           ]}
    if not all(any(row["name"] == table for row in inventory) for table in TABLES):
        return out
    out["table_counts"] = {table: select(f"SELECT COUNT(*) AS count FROM `{table}`")[0]["count"] for table in TABLES}
    out["sessions"] = select("""SELECT s.id, s.source_type, s.camera_id, s.created_at,
                          s.image_width, s.image_height, s.raw_candidate_boxes, s.total_detected_regions,
                          s.mature_count, s.immature_count, s.overmature_count, COUNT(d.id) AS detail_count,
                          COALESCE(SUM(d.prediction='Mature'),0) AS mature_details,
                          COALESCE(SUM(d.prediction='Immature'),0) AS immature_details,
                          COALESCE(SUM(d.prediction='Overmature'),0) AS overmature_details,
                          s.filename IS NOT NULL AS has_filename
                          FROM analysis_sessions s LEFT JOIN detections d ON d.session_id=s.id
                          GROUP BY s.id, s.source_type, s.camera_id, s.created_at, s.image_width, s.image_height,
                          s.raw_candidate_boxes, s.total_detected_regions, s.mature_count, s.immature_count,
                          s.overmature_count, s.filename ORDER BY s.id""")
    out["orphan_details"] = select("""SELECT COUNT(*) AS count FROM detections d
                                     LEFT JOIN analysis_sessions s ON s.id=d.session_id
                                     WHERE s.id IS NULL""")[0]["count"]
    out["session_provenance"] = select("""SELECT source_type, COUNT(*) AS sessions,
                                       SUM(total_detected_regions) AS candidates
                                       FROM analysis_sessions GROUP BY source_type ORDER BY source_type""")
    out["blocks"] = select("SELECT id, name, monitored_trees, area_ha FROM garden_blocks ORDER BY id")
    out["camera_text"] = select("""SELECT id, name, location, status, HEX(name) AS name_hex,
                                   HEX(location) AS location_hex FROM cameras ORDER BY id""")

    @contextmanager
    def read_only_db():
        yield connection

    routines = {"summary": db.get_analytics_summary_from_db, "history": db.get_recent_analysis_sessions,
                "camera_inventory": db.get_all_cameras}
    with patch.object(db, "get_db", read_only_db):
        for name, query in routines.items():
            try:
                result = query()
                if name == "history":
                    result = [{key: value for key, value in row.items() if key != "filename"} for row in result]
                out[name] = {"status": "PASS", "result": result}
            except pymysql.MySQLError as error:
                out[name] = {"status": "FAIL", "mysql_error_code": error.args[0]}
    return out


def audit():
    config = db.get_db_config()
    result = {"host": config["host"], "port": config["port"], "schema": config["database"],
              "driver": "PyMySQL", "tcp": "NOT_RUN", "authentication": "NOT_RUN"}
    try:
        with socket.create_connection((config["host"], config["port"]), timeout=3):
            result["tcp"] = "PASS"
        server = {k: v for k, v in config.items() if k != "database"}
        with pymysql.connect(**server, connect_timeout=3, read_timeout=5, write_timeout=5,
                             cursorclass=pymysql.cursors.DictCursor) as conn:
            result["authentication"] = "PASS"
            with conn.cursor() as cur:
                cur.execute("SELECT COUNT(*) AS found FROM information_schema.schemata WHERE schema_name=%s",
                            (config["database"],))
                result["schema_visible"] = bool(cur.fetchone()["found"])
                if result["schema_visible"]:
                    conn.select_db(config["database"])
                    cur.execute("START TRANSACTION READ ONLY")
                    result["database_audit"] = inspect(conn, config["database"])
                    conn.rollback()
    except OSError as error:
        result.update(tcp="BLOCKED", socket_error={"errno": error.errno, "winerror": getattr(error, "winerror", None)})
    except pymysql.MySQLError as error:
        result.update(failed_stage="authentication" if result["authentication"] != "PASS" else "schema/query",
                      mysql_error_code=error.args[0])
    try:
        with urlopen("http://127.0.0.1:8000/api/v1/models/status", timeout=3) as response:
            status = json.load(response)
        result["backend_http"] = {key: status.get(key) for key in ("api", "database", "ready_for_inference", "sliding_window_ready")}
    except OSError as error:
        result["backend_http"] = {"status": "BLOCKED", "error_type": type(error).__name__}
    return result


if __name__ == "__main__":
    report = audit()
    print(json.dumps(report, ensure_ascii=True, indent=2, default=str))
