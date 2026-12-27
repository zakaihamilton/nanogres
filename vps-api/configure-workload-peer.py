#!/usr/bin/env python3
"""Configure narrowly scoped local peer authentication behind workload PgBouncer."""
import argparse
import hashlib
import os
import re
import shutil
import stat
import subprocess
import tempfile
from pathlib import Path


def run(*args):
    return subprocess.run(args, check=True, capture_output=True, text=True).stdout.strip()


def sql(statement):
    return run("runuser", "-u", "postgres", "--", "psql", "-X", "-At", "-d", "postgres", "-c", statement)


def replace_file(path, content):
    original = path.stat()
    fd, temp = tempfile.mkstemp(dir=path.parent)
    try:
        os.fchmod(fd, stat.S_IMODE(original.st_mode))
        os.fchown(fd, original.st_uid, original.st_gid)
        with os.fdopen(fd, "w") as output:
            output.write(content)
            output.flush()
            os.fsync(output.fileno())
        os.replace(temp, path)
    finally:
        if os.path.exists(temp):
            os.unlink(temp)


def add_block(text, marker, lines):
    start, end = f"# BEGIN {marker}\n", f"# END {marker}\n"
    block = start + "\n".join(lines) + "\n" + end
    if start in text or end in text:
        if text.count(start) != 1 or text.count(end) != 1:
            raise ValueError("Malformed managed block")
        return re.sub(re.escape(start) + r".*?" + re.escape(end), lambda _: block, text, flags=re.S)
    return block + text


def plan(org, database, roles, hba, ident, configs, users):
    if not re.fullmatch(r"[a-zA-Z0-9-]{1,128}", org):
        raise ValueError("Invalid organization")
    if not roles or len(roles) != len(set(roles)):
        raise ValueError("Provide distinct roles")
    for name in [database, *roles]:
        if not re.fullmatch(r"[a-z][a-z0-9_]{0,36}", name):
            raise ValueError(f"Invalid logical name: {name!r}")
    prefix = "n" + hashlib.sha256(org.lower().encode()).hexdigest()[:24] + "_"
    db, names = prefix + database, [prefix + role for role in roles]
    marker = "nanogres-workload-peer-" + hashlib.sha256(db.encode()).hexdigest()[:16]
    managed = all(f"# BEGIN {marker}\n" in path.read_text() for path in configs)
    result = {
        hba: add_block(hba.read_text(), marker, [f"local {db} {','.join(names)} peer map={marker}"]),
        ident: add_block(ident.read_text(), marker, [f"{marker} postgres {name}" for name in names]),
    }
    for path in configs:
        content = path.read_text()
        if not re.search(r"(?m)^auth_type\s*=\s*cert\s*$", content):
            raise ValueError("Workload pooler must require certificate authentication")
        if not re.search(r"(?m)^listen_addr\s*=\s*127\.0\.0\.1\s*$", content):
            raise ValueError("Workload pooler must listen on loopback")
        if f"auth_file = {users}" not in content:
            raise ValueError("Unexpected workload user list")
        if f"# BEGIN {marker}" in content:
            pattern = re.escape(f"# BEGIN {marker}\n") + r".*?" + re.escape(f"# END {marker}\n")
            content = re.sub(pattern, "", content, flags=re.S)
        if re.search(r"(?m)^" + re.escape(db) + r"\s*=", content):
            raise ValueError("Database mapping already exists")
        match = re.search(r"(?m)^\[databases\]\s*\n", content)
        if not match:
            raise ValueError("Missing databases section")
        block = f"# BEGIN {marker}\n{db} = host=/var/run/postgresql port=5432\n# END {marker}\n"
        result[path] = content[:match.end()] + block + content[match.end():]
    content = users.read_text()
    if f"# BEGIN {marker}" in content:
        content = re.sub(re.escape(f"# BEGIN {marker}\n") + r".*?" + re.escape(f"# END {marker}\n"), "", content, flags=re.S)
    for name in names:
        entry = f'"{name}" ""'
        if entry in content and managed:
            content = "\n".join(line for line in content.split("\n") if line.strip() != entry)
        if f'"{name}"' in content:
            raise ValueError("A role is already present outside the managed block")
    # PgBouncer user lists do not support comments on all versions.
    result[users] = content.rstrip() + "\n" + "".join(f'"{name}" ""\n' for name in names)
    return result, db, names


def logical_name(value):
    # Logical names cannot contain hyphens. Accept their CLI-friendly spelling.
    return value.replace("-", "_")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--organization-id", required=True)
    parser.add_argument("--database", required=True, type=logical_name, help="Logical name, with underscores or hyphens")
    parser.add_argument("--role", action="append", required=True, type=logical_name, help="Logical role name, with underscores or hyphens")
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    if os.geteuid() != 0:
        raise SystemExit("Run as root on the Nanogres VPS.")
    hba, ident = Path(sql("SHOW hba_file")), Path(sql("SHOW ident_file"))
    configs = [Path("/etc/nanogres/pgbouncer-identity-runtime.ini"), Path("/etc/nanogres/pgbouncer-identity-migrations.ini")]
    users = Path("/var/lib/nanogres/workload-pgbouncer-users.txt")
    services = ["nanogres-pgbouncer-identity-runtime", "nanogres-pgbouncer-identity-migrations"]
    for service in services:
        if run("systemctl", "show", service, "-p", "User", "--value") != "postgres":
            raise SystemExit("Pooler must run as the postgres OS account.")
    changes, db, roles = plan(args.organization_id, args.database, args.role, hba, ident, configs, users)
    role_list = ",".join("'" + role + "'" for role in roles)
    count = sql(f"SELECT count(*) FROM pg_roles WHERE rolname IN ({role_list}) AND rolcanlogin AND NOT rolsuper AND NOT rolbypassrls AND has_database_privilege(rolname, '{db}', 'CONNECT')")
    if count != str(len(roles)):
        raise SystemExit(f"Role or database privileges did not pass validation: database={db}, roles={roles}, matching={count}.")
    print(f"Scoped peer mapping for {db} and {len(roles)} roles; {len(changes)} files.")
    if not args.apply:
        print("Dry run. Use --apply to write and reload.")
        return
    backup = Path(tempfile.mkdtemp(prefix="nanogres-peer-backup-", dir="/root"))
    originals = {path: path.read_text() for path in changes}
    for path in changes:
        shutil.copy2(path, backup / path.name)
    try:
        for path, content in changes.items():
            replace_file(path, content)
        if sql("SELECT count(*) FROM pg_hba_file_rules WHERE error IS NOT NULL") != "0":
            raise RuntimeError("Invalid PostgreSQL host authentication configuration")
        if sql("SELECT count(*) FROM pg_ident_file_mappings WHERE error IS NOT NULL") != "0":
            raise RuntimeError("Invalid PostgreSQL peer mapping")
        if sql("SELECT pg_reload_conf()") != "t":
            raise RuntimeError("PostgreSQL reload failed")
        for service in services:
            run("systemctl", "reload", service)
    except BaseException:
        for path, content in originals.items():
            replace_file(path, content)
        sql("SELECT pg_reload_conf()")
        for service in services:
            subprocess.run(["systemctl", "reload", service], check=False)
        raise
    print(f"Configuration reloaded. Backup: {backup}")


if __name__ == "__main__":
    main()
