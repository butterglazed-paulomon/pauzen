set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
NODE_BIN="$(readlink -f "$(command -v node)")"

exec sudo "$NODE_BIN" "$SCRIPT_DIR/tools/host.js" "$@"
