#!/bin/bash
#$0 - The name of the Bash script.
#$1 - $9 - The first 9 arguments to the Bash script. (As mentioned above.)
#$# - How many arguments were passed to the Bash script.
#$@ - All the arguments supplied to the Bash script.
#$? - The exit status of the most recently run process.
#$$ - The process ID of the current script.
#$USER - The username of the user running the script.
#$HOSTNAME - The hostname of the machine the script is running on.
#$SECONDS - The number of seconds since the script was started.
#$RANDOM - Returns a different random number each time is it referred to.
#$LINENO - Returns the current line number in the Bash script.
# Builds the static bundle for one client app into build/<config>/<env>/ from
# config/env/<config>/.env.<env>. Every REACT_APP_* value in that file is
# compiled into public JavaScript, so it must never hold a secret.
# Run it with `yarn exec bin/build.sh <config> <env>`, or directly: the
# project's own binaries (env-cmd, babel-node) are put on PATH either way.
set -o pipefail
REACTORY_CONFIG_ID=${1:-reactory}
REACTORY_ENV_ID=${2:-local}

WORKING_FOLDER=$(pwd)
BUILD_VERSION=$(node -p "require('./package.json').version")

export REACTORY_CONFIG_ID
export REACTORY_ENV_ID

if [ -d "./node_modules/.bin" ]; then
  export PATH="$(pwd)/node_modules/.bin:$PATH"
fi

ENV_FILE="./config/env/$REACTORY_CONFIG_ID/.env.$REACTORY_ENV_ID"
if [ ! -f "$ENV_FILE" ]; then
  echo "❌ Error: $ENV_FILE not found. Write the app's build values there first." >&2
  exit 1
fi

echo "Building Reactory Web Client key: [$REACTORY_CONFIG_ID] target: $REACTORY_ENV_ID"
bash ./bin/generate.sh "$REACTORY_CONFIG_ID" "$REACTORY_ENV_ID" || { echo "❌ Error: generate.sh failed" >&2; exit 1; }

# The webpack heap limit in MB. A bounded heap makes V8 collect garbage instead of growing
# until the machine (or a CI runner's memory limit) runs out. Raise it for a larger app with
# REACTORY_BUILD_MAX_OLD_SPACE_MB.
BUILD_MAX_OLD_SPACE_MB=${REACTORY_BUILD_MAX_OLD_SPACE_MB:-4096}
case "$BUILD_MAX_OLD_SPACE_MB" in
  ''|*[!0-9]*) echo "❌ Error: REACTORY_BUILD_MAX_OLD_SPACE_MB must be a whole number of MB" >&2; exit 1 ;;
esac

NODE_PATH=./src env-cmd -f "$ENV_FILE" npx babel-node scripts/build.ts --presets @babel/env --extensions ".js,.ts" --max_old_space_size="$BUILD_MAX_OLD_SPACE_MB" || { echo "❌ Error: the client build failed" >&2; exit 1; }

BUILD_DIR="./build/$REACTORY_CONFIG_ID/$REACTORY_ENV_ID"
if [ ! -f "$BUILD_DIR/index.html" ]; then
  echo "❌ Error: the build produced no $BUILD_DIR/index.html" >&2
  exit 1
fi
echo "✅ Built $BUILD_DIR"
