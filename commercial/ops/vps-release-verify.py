"""Read-only SQLite and evidence verification for QA.AI VPS release operations."""
import argparse
import hashlib
import json
import pathlib
import re
import sqlite3

TABLES = ("projects", "runs", "reports", "defects")
ID = re.compile(r"^[A-Za-z0-9_-]+$")
ARTIFACT = re.compile(r"^[\w-]+\.(?:png|zip)$")

def inspect(directory, expected=None, require_quiesced=False):
    root = pathlib.Path(directory).resolve(strict=True)
    database = root / "workspace.sqlite"
    if database.is_symlink() or not database.is_file():
        raise ValueError("Database is not a regular file")
    with sqlite3.connect(database.as_uri() + "?mode=ro", uri=True, timeout=10) as db:
        db.execute("PRAGMA query_only=ON")
        db.execute("BEGIN")
        if db.execute("PRAGMA integrity_check").fetchone() != ("ok",):
            raise ValueError("SQLite integrity check failed")
        if db.execute("PRAGMA foreign_key_check").fetchone() is not None:
            raise ValueError("SQLite foreign key check failed")
        schema = db.execute("PRAGMA user_version").fetchone()[0]
        if expected is not None and schema != expected:
            raise ValueError("Unexpected schema version")
        active = db.execute("SELECT COUNT(*) FROM runs WHERE status IN ('Queued','Running')").fetchone()[0]
        schedules = db.execute("SELECT COUNT(*) FROM schedules WHERE enabled=1").fetchone()[0]
        if require_quiesced and (active or schedules):
            raise ValueError("Active runs or enabled schedules; drain them before release")
        counts = {table: db.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0] for table in TABLES}
        digest = hashlib.sha256()
        refs = 0
        for run_id, raw in db.execute("SELECT id,results FROM runs ORDER BY id"):
            if not isinstance(run_id, str) or not ID.fullmatch(run_id):
                raise ValueError("Invalid run ID")
            results = json.loads(raw)
            if not isinstance(results, list):
                raise ValueError("Malformed results")
            for item in results:
                for field in ("artifact", "trace"):
                    name = item.get(field)
                    if name is None:
                        continue
                    if not isinstance(name, str) or not ARTIFACT.fullmatch(name):
                        raise ValueError("Invalid artifact reference")
                    folder = root / "artifacts" / run_id
                    file = folder / name
                    if any(p.is_symlink() for p in (root / "artifacts", folder, file)) or not file.is_file():
                        raise ValueError("Missing or unsafe artifact")
                    h = hashlib.sha256()
                    with file.open("rb") as stream:
                        for chunk in iter(lambda: stream.read(65536), b""):
                            h.update(chunk)
                    if file.stat().st_size == 0:
                        raise ValueError("Empty referenced artifact")
                    digest.update(json.dumps([run_id, name, h.hexdigest()]).encode())
                    refs += 1
    return {"schema": schema, "counts": counts, "active": active, "enabledSchedules": schedules,
            "referencedArtifacts": refs, "artifactDigest": digest.hexdigest(), "integrity": "ok"}

def compare(before, after):
    a, b = json.loads(pathlib.Path(before).read_text()), json.loads(pathlib.Path(after).read_text())
    for key in ("counts", "referencedArtifacts", "artifactDigest"):
        if a[key] != b[key]:
            raise ValueError("Preserved history or artifact check differs: " + key)

if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("directory", nargs="?")
    p.add_argument("--schema", type=int)
    p.add_argument("--quiesced", action="store_true")
    p.add_argument("--compare", nargs=2)
    args = p.parse_args()
    try:
        if args.compare:
            compare(*args.compare)
            print("Preserved history and referenced artifacts: PASS")
        else:
            print(json.dumps(inspect(args.directory, args.schema, args.quiesced)))
    except (ValueError, OSError, sqlite3.Error, TypeError, KeyError, AttributeError):
        raise SystemExit("Verification failed; investigate before cutover.")
