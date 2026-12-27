import importlib.util
import tempfile
import unittest
from pathlib import Path

SOURCE = Path(__file__).resolve().parents[1] / "vps-api" / "configure-workload-peer.py"
spec = importlib.util.spec_from_file_location("workload_peer", SOURCE)
peer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(peer)


class WorkloadPeerTests(unittest.TestCase):
    def test_scoped_and_repeatable(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            hba, ident = root / "hba", root / "ident"
            users = root / "users"
            configs = [root / "runtime", root / "migration"]
            hba.write_text("local all all peer\n")
            ident.write_text("# existing mappings\n")
            users.write_text('"existing" "opaque"\n')
            for config in configs:
                config.write_text(
                    "[databases]\n* = host=127.0.0.1 port=5432\n"
                    f"[pgbouncer]\nlisten_addr = 127.0.0.1\nauth_type = cert\nauth_file = {users}\n"
                )
            args = ("660601f6-c1c3-42b0-9118-c2285d7659a3", "sentry8_self_service",
                    ["sentry8_self_service_app", "sentry8_self_service_migrate"],
                    hba, ident, configs, users)
            changes, database, roles = peer.plan(*args)
            self.assertIn("local " + database + " " + ",".join(roles), changes[hba])
            self.assertEqual(changes[ident].count(" postgres "), 2)
            self.assertIn('"existing" "opaque"', changes[users])
            for config in configs:
                self.assertIn("* = host=127.0.0.1", changes[config])
                self.assertIn(database + " = host=/var/run/postgresql", changes[config])
            for path, content in changes.items():
                path.write_text(content)
            again, _, _ = peer.plan(*args)
            self.assertEqual(changes, again)

    def test_refuses_invalid_names(self):
        with self.assertRaises(ValueError):
            peer.plan("org", "bad;name", ["app"], None, None, [], None)


if __name__ == "__main__":
    unittest.main()
