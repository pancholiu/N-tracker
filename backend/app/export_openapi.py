"""Write the API's OpenAPI schema to a JSON file, for the frontend's type generator.

Usage, from backend/: `python -m app.export_openapi ../frontend/openapi.json`.
Builds the schema from the app object, so no server or database is needed.
"""

import json
import sys
from pathlib import Path

from app.main import app


def main() -> None:
    target = Path(sys.argv[1])
    target.write_text(json.dumps(app.openapi(), indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {target}")


if __name__ == "__main__":
    main()
