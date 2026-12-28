"""Package an already built Solo distribution, without including source or secrets."""

import argparse
import hashlib
import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

from serve import MARKER, RUNNER


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dist", type=Path, default=Path("dist"))
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    dist = args.dist.resolve(strict=True)
    if json.loads((dist / "solo-release.json").read_text(encoding="utf-8")) != MARKER:
        raise ValueError("Run npm run build:solo before packaging")
    for path in ("index.html", RUNNER):
        if not (dist / path).is_file():
            raise ValueError(f"Missing Solo build file: {path}")
    output = args.output.resolve()
    if output.is_relative_to(dist):
        raise ValueError("The package must be outside dist")
    output.parent.mkdir(parents=True, exist_ok=True)
    with ZipFile(output, "w", ZIP_DEFLATED, compresslevel=9) as archive:
        root = Path(__file__).resolve().parent
        for name in ("serve.py", "widget_ai.py", "Start-Solo.cmd", "README.md"):
            archive.write(root / name, name)
        for file in sorted(dist.rglob("*")):
            if file.is_symlink():
                raise ValueError(f"Symlink not permitted: {file}")
            if file.is_file():
                archive.write(file, (Path("dist") / file.relative_to(dist)).as_posix())
    with ZipFile(output) as archive:
        if archive.testzip() is not None:
            raise ValueError("Archive failed integrity verification")
    digest = hashlib.sha256(output.read_bytes()).hexdigest()
    output.with_suffix(output.suffix + ".sha256").write_text(
        f"{digest}  {output.name}\n", encoding="ascii"
    )
    print(f"{output.name}: {output.stat().st_size} bytes, SHA-256 {digest}")


if __name__ == "__main__":
    main()
