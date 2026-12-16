#!/bin/bash
# Run IntelliJ IDEA's code inspections headless with the committed project profile.
# Usage: scripts/inspect.sh [out-dir]   (IntelliJ IDEA must not be open on this project)
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=${1:-inspect-results}
IDEA=${IDEA_HOME:-"/Applications/IntelliJ IDEA.app"}
mkdir -p "$OUT"
"$IDEA/Contents/bin/inspect.sh" "$PWD" "$PWD/.idea/inspectionProfiles/Project_Default.xml" "$PWD/$OUT" -v1 -format json
echo "Inspection results in $OUT"
