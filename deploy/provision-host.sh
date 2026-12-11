#!/usr/bin/env bash
# Invoked under enable-ci.py's project lock by the SSH account.
set -euo pipefail
root="$HOME/services/popkart"
controller=/var/lib/jenkins
hooks="$controller/init.groovy.d"
hook="$hooks/95-popkart-once.groovy"
source_file="$root/deploy/provision.groovy"
handoff="$root/setup/trigger-token"

check_idle() {
    python3 - "$controller" <<'PY'
from pathlib import Path
import sys
from xml.etree import ElementTree as ET

home = Path(sys.argv[1])
queue = home / 'queue.xml'
if queue.exists() and ET.parse(queue).findall('./items/*'):
    sys.exit('Jenkins 有排队任务，请等任务完成后再运行。')
for builds in (home / 'jobs').rglob('builds'):
    for run in builds.iterdir():
        if not run.name.isdigit() or not run.is_dir():
            continue
        record = run / 'build.xml'
        if record.exists():
            active = not ET.parse(record).findtext('result')
        else:
            active = (run / 'log').exists()
        if active:
            sys.exit('发现尚未结束的构建，请等构建完成后再运行。')
PY
}

test "$(id -un)" = yangzhe
test -r "$source_file"
test -r "$root/deploy/job.xml"
systemctl is-active --quiet jenkins
[[ -s "$handoff" || -e "$root/setup/configured" ]] && exit 0
test -f "$handoff"
test ! -L "$handoff"
check_idle
if [[ ${1:-} == --check ]]; then
    echo '初始化预检通过。'
    exit 0
fi

sudo -v
check_idle
if ! sudo -n test -d "$hooks"; then sudo -n install -d -o jenkins -g jenkins -m 0750 "$hooks"; fi
# Publish a complete hook without replacing another configuration at the same path.
scratch=$(sudo -n mktemp "$hooks/.popkart.XXXXXXXX")
owned=0
cleanup() {
    if (( owned )); then sudo -n rm -f -- "$hook"; fi
    sudo -n rm -f -- "$scratch"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM
sudo -n install -o root -g jenkins -m 0640 "$source_file" "$scratch"
if ! sudo -n ln -T -- "$scratch" "$hook"; then
    # A prior run may have been interrupted after installing the same hook.
    sudo -n cmp -s -- "$scratch" "$hook" || { echo '已有其他配置占用 Popkart 初始化路径。' >&2; exit 1; }
fi
owned=1
check_idle
sudo -n systemctl restart jenkins
for ((i=0; i<120; i++)); do
    if [[ -s "$handoff" ]]; then exit 0; fi
    sleep 1
done
echo 'Jenkins 未生成 Popkart 专用令牌，请检查本次 Jenkins 启动日志。' >&2
exit 1
