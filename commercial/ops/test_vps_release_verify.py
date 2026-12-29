import importlib.util
import json
import pathlib
import sqlite3
import tempfile
import unittest

spec = importlib.util.spec_from_file_location("verifier", pathlib.Path(__file__).with_name("vps-release-verify.py"))
verifier = importlib.util.module_from_spec(spec)
spec.loader.exec_module(verifier)

class VerificationTest(unittest.TestCase):
    def test_existing_values_and_artifacts_preserved(self):
        with tempfile.TemporaryDirectory() as temp:
            root = pathlib.Path(temp)
            db = sqlite3.connect(root / "workspace.sqlite")
            db.executescript("""
                CREATE TABLE projects (id TEXT, data TEXT);
                CREATE TABLE runs (id TEXT, status TEXT, results TEXT);
                CREATE TABLE reports (id TEXT, pdf BLOB);
                CREATE TABLE defects (id TEXT);
                CREATE TABLE schedules (enabled INTEGER);
                INSERT INTO projects VALUES ('p','original');
                INSERT INTO reports VALUES ('r',x'1234');
                INSERT INTO runs VALUES ('run','Passed','[{"artifact":"test.png"}]');
                PRAGMA user_version=4;
            """)
            artifact = root / "artifacts" / "run"
            artifact.mkdir(parents=True)
            (artifact / "test.png").write_bytes(b"image")
            def capture(name):
                out = root / name
                out.write_text(json.dumps(verifier.inspect(root, require_quiesced=True)))
                return out
            before = capture("before.json")
            db.executescript("ALTER TABLE runs ADD COLUMN build_ref TEXT DEFAULT ''; CREATE TABLE reviewed_eval_datasets (id TEXT); PRAGMA user_version=7;")
            verifier.compare(before, capture("after.json"))
            db.execute("UPDATE reports SET pdf=x'5678'")
            db.commit()
            with self.assertRaisesRegex(ValueError,"content changed"):
                verifier.compare(before, capture("changed.json"))
            db.execute("UPDATE reports SET pdf=x'1234'")
            db.commit()
            (artifact / "test.png").write_bytes(b"changed")
            with self.assertRaisesRegex(ValueError,"artifact check differs"):
                verifier.compare(before, capture("artifact.json"))
            db.close()

if __name__ == "__main__":
    unittest.main()
