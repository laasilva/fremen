#!/usr/bin/env bash
# Runs Fremen. See usage below, or the README.
set -u

usage() {
  cat <<'END'
./fremen.sh            install what is missing, build, start the hub and open its page, signed in
./fremen.sh --no-open  the same, without opening the page
./fremen.sh open       open the running hub's page in a browser, signed in
./fremen.sh forget     list the browsers signed in; forget NUMBER, or forget all, signs them out
./fremen.sh stop       stop the hub this script started
./fremen.sh demo       the hub on invented data, reading nothing of yours
./fremen.sh demo open  open the demo's page, signed in
./fremen.sh demo stop  stop the demo
  --port=4748          with demo, another port
END
}

die() {
  echo "$*" >&2
  exit 1
}

open_page=yes
action=start
demo=no
demo_port=4748
which=""
for argument in "$@"; do
  case $argument in
    stop) action=stop ;;
    open) action=open ;;
    forget) action=forget ;;
    all | [0-9] | [0-9][0-9]) [ "$action" = forget ] || { usage >&2; exit 2; }; which=$argument ;;
    demo) demo=yes ;;
    --port=*) demo_port=${argument#--port=} ;;
    --no-open) open_page=no ;;
    -h | --help)
      usage
      exit 0
      ;;
    *)
      usage >&2
      exit 2
      ;;
  esac
done

cd "$(dirname "$0")" || exit 1
record=local/hub.pid # ignored by git
stop_with="./fremen.sh stop"
if [ "$demo" = yes ]; then
  case $demo_port in '' | *[!0-9]*) die "--port needs a number, as in --port=4748." ;; esac
  record=local/demo.pid
  stop_with="./fremen.sh demo stop"
fi

# When a process started. A process id is reused, so the id alone doesn't say which process it is.
# Some versions of ps pad it with spaces.
started_at() { LC_ALL=C ps -o lstart= -p "$1" 2>/dev/null | tr -s ' ' | sed 's/^ //; s/ $//'; }

# The process id of the hub this script started, if it is still that process.
own_hub() {
  local pid start
  [ -f "$record" ] || return 1
  { read -r pid && read -r start; } <"$record" || return 1
  case $pid in '' | *[!0-9]*) return 1 ;; esac
  [ -n "$start" ] && [ "$(started_at "$pid")" = "$start" ] && echo "$pid"
}

if [ "$action" = stop ]; then
  if ! pid=$(own_hub); then
    rm -f "$record"
    echo "No hub started by this script is running."
    exit 0
  fi
  kill "$pid" 2>/dev/null
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    own_hub >/dev/null || break
    sleep 0.5
  done
  own_hub >/dev/null && die "The hub (process $pid) was asked to stop and is still running."
  rm -f "$record"
  echo "The hub is stopped."
  exit 0
fi

# A hub this script started is known by its record, whatever port the configuration names now.
if [ "$action" = start ]; then
  if pid=$(own_hub); then
    die "Fremen is already running at http://127.0.0.1:$(sed -n 3p "$record"), and $stop_with stops it."
  fi
  rm -f "$record"
fi

# 1. A Node for this system, new enough to run TypeScript by itself.
case $(uname -s) in
  Linux | Darwin) ;;
  *) die "Fremen runs on Linux, macOS or WSL, and this shell is none of them: on Windows, run it from a WSL terminal." ;;
esac

seen=""
try_node() {
  local answer system major minor
  case $1 in /mnt/[a-z]/* | *.exe) seen=windows; return 1 ;; esac
  answer=$("$1" -p 'process.platform + " " + process.versions.node' 2>/dev/null) || return 1
  system=${answer%% *}
  major=${answer#* }
  minor=${major#*.}
  major=${major%%.*}
  minor=${minor%%.*}
  if [ "$system" = win32 ]; then
    seen=windows
    return 1
  fi
  if [ "$major" -lt 22 ] || { [ "$major" -eq 22 ] && [ "$minor" -lt 18 ]; }; then
    [ -n "$seen" ] || seen="old ${answer#* }"
    return 1
  fi
}

# On the PATH first, then where version managers and hand installs usually put it.
node=""
IFS=:
for folder in $PATH; do
  [ -e "$folder/node.exe" ] && seen=windows
  [ -x "$folder/node" ] && try_node "$folder/node" && node=$folder/node && break
done
unset IFS
if [ -z "$node" ]; then
  for found in "$HOME"/.nvm/versions/node/*/bin/node \
    "$HOME"/.local/share/fnm/node-versions/*/installation/bin/node \
    "$HOME"/.volta/tools/image/node/*/bin/node \
    "$HOME"/.asdf/installs/nodejs/*/bin/node \
    "$HOME"/.local/node*/bin/node; do
    [ -x "$found" ] && try_node "$found" && node=$found
  done
  [ -n "$node" ] && echo "Using the Node at $node, which isn't on your PATH."
fi
if [ -z "$node" ]; then
  how="install Node 22.18 or later for this system, from https://nodejs.org or with a version manager such as nvm, and run this again"
  case $seen in
    windows) die "The only Node this shell finds is the Windows one, which can't run Fremen from here: $how." ;;
    old*) die "Node ${seen#old } is too old for Fremen: $how." ;;
    *) die "Fremen needs Node, and this shell finds none: $how." ;;
  esac
fi
PATH=$(dirname "$node"):$PATH
export PATH

demo_flag=""
[ "$demo" = yes ] && demo_flag="--demo=$demo_port"

# Opens an address in this computer's browser. Fails when there is none to open from here.
# Opens an address in the browser of Windows, keeping all of it, the part after "#" too. Never through
# explorer.exe, which opens a folder for an address it can't read and says 1 either way.
open_on_windows() {
  # WSL puts Windows' own programs on the PATH. The address holds only a port and a code of letters,
  # digits, "-" and "_", so it can't end the quotes.
  if command -v powershell.exe >/dev/null &&
    powershell.exe -NoProfile -NonInteractive -Command "try { Start-Process '$1' -ErrorAction Stop } catch { exit 1 }"; then
    return 0
  fi
  command -v rundll32.exe >/dev/null && rundll32.exe url.dll,FileProtocolHandler "$1"
}

open_browser() {
  if [ -n "${WSL_DISTRO_NAME:-}" ] || grep -qi microsoft /proc/version 2>/dev/null; then
    # Windows needs a moment before it forwards a new port to WSL.
    sleep 1
    open_on_windows "$1"
  elif [ "$(uname -s)" = Darwin ]; then
    open "$1"
  elif [ -n "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ]; then
    xdg-open "$1"
  else
    return 1
  fi
}

# The running hub's page, signed in: a one-time code from the hub's socket, after the "#" of the address,
# so it is never sent in a request. It goes only to the browser's opener: never to this terminal.
open_signed_in() {
  local code="" said="" _
  # The hub answers on its socket a moment after its port.
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    code=$("$node" server/signin/cli.ts $demo_flag open 2>/dev/null) && break
    code=""
    sleep 0.3
  done
  if [ -z "$code" ]; then
    said=$("$node" server/signin/cli.ts $demo_flag open 2>&1 >/dev/null)
    echo "${said:-The hub gave no code to open its page with.}" >&2
    return 1
  fi
  # What an opener says may hold the address, so none of it reaches the terminal.
  if ! open_browser "http://127.0.0.1:$1/#open=$code" >/dev/null 2>&1; then
    echo "No browser can be opened from here: run ./fremen.sh open from a terminal of the desktop, or see \"When no page opens\" in the README." >&2
    return 1
  fi
  # An opener can't say whether a page opened, so the next step is said either way.
  echo "If no Fremen page opened, run ./fremen.sh open again, or see \"When no page opens\" in the README."
}

# Opening and forgetting need the Node found above, and nothing that follows.
if [ "$action" = open ]; then
  own_hub >/dev/null || die "Fremen isn't running here: ./fremen.sh starts it and opens the page."
  open_signed_in "$(sed -n 3p "$record")" || exit 1
  exit 0
fi
if [ "$action" = forget ]; then
  # shellcheck disable=SC2086 # no flag, or one word
  exec "$node" server/signin/cli.ts $demo_flag forget $which
fi
npm=$(command -v npm)
case $npm in
  '') die "The Node at $node has no npm beside it: install npm for this system and run this again." ;;
  /mnt/[a-z]/*) die "The only npm this shell finds is the Windows one, which can't install Fremen's packages for this system: install npm for this system and run this again." ;;
esac

# 2. The configuration. The demo has its own, so it leaves yours alone.
if [ "$demo" = no ] && [ ! -f fremen.config.json ]; then
  cp fremen.config.example.json fremen.config.json || exit 1
  echo "Created fremen.config.json from the example, so the page opens now."
  echo "Change its workspaceFolders, repositories and roster to yours, then start Fremen again."
fi

# 3. The port. This comes before the install, so a second start changes nothing.
if [ "$demo" = yes ]; then
  port=$demo_port
  elsewhere="choose another with --port="
else
  port=$("$node" -p 'JSON.parse(require("fs").readFileSync("fremen.config.json", "utf8")).port' 2>/dev/null)
  elsewhere="choose another port in fremen.config.json"
fi
case $port in
  '' | *[!0-9]*) port="" ;; # the hub itself says what is wrong with its configuration
  *)
    if ! "$node" -e '
      const server = require("net").createServer()
      server.once("error", () => process.exit(1))
      server.listen(Number(process.argv[1]), "127.0.0.1", () => server.close())
    ' "$port"; then
      holder="a program this shell can't name"
      found=""
      if command -v lsof >/dev/null; then
        found=$(lsof -nP -iTCP:"$port" -sTCP:LISTEN -Fpc 2>/dev/null | tr '\n' ' ' | sed -n 's/^p\([0-9]*\) c\([^ ]*\).*/process \1, \2/p')
      elif command -v ss >/dev/null; then
        found=$(ss -ltnpH "sport = :$port" 2>/dev/null | sed -n 's/.*(("\([^"]*\)",pid=\([0-9]*\).*/process \2, \1/p' | head -n 1)
      fi
      [ -n "$found" ] && holder=$found
      die "Port $port is taken by $holder: stop it yourself, or $elsewhere."
    fi
    ;;
esac

# 4. The packages: missing, installed for another system, or not the ones the lock file names.
stamp=node_modules/.fremen-installed
wanted="$(uname -sm) $(cksum <package-lock.json)"
if [ "$(cat "$stamp" 2>/dev/null)" != "$wanted" ]; then
  echo "Installing the packages..."
  npm ci --no-audit --no-fund --loglevel=error || die "The packages could not be installed: npm says why above."
  echo "$wanted" >"$stamp"
fi

# 5. Build, start, and open the page.
npm run --silent build || die "The page could not be built: the reason is above."

if [ "$demo" = yes ]; then
  "$node" server/main.ts --demo="$port" &
else
  "$node" server/main.ts &
fi
hub=$!
mkdir -p local
# Another start can have recorded its hub since this one looked, so the file is made only if new.
if ! (
  set -C
  {
    echo "$hub"
    started_at "$hub"
    echo "$port"
  } >"$record"
) 2>/dev/null; then
  kill "$hub" 2>/dev/null
  wait "$hub" 2>/dev/null
  die "Another start of Fremen got there first, so this one stopped its own hub."
fi
# The record is this start's only while it still names this start's hub.
forget() { [ "$(sed -n 1p "$record" 2>/dev/null)" = "$hub" ] && rm -f "$record"; }
finish() {
  trap - INT TERM HUP
  kill "$hub" 2>/dev/null
  wait "$hub" 2>/dev/null
  forget
}
trap 'finish; exit 0' INT TERM HUP


if [ "$open_page" = yes ] && [ -n "$port" ]; then
  if "$node" -e '
    const url = process.argv[1]
    const tryAgain = (left) =>
      fetch(url).then(
        () => process.exit(0),
        () => (left > 0 ? setTimeout(tryAgain, 100, left - 1) : process.exit(1)),
      )
    tryAgain(50)
  ' "http://127.0.0.1:$port/"; then
    open_signed_in "$port"
  fi
fi

wait "$hub"
result=$?
forget
exit "$result"
