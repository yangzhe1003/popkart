#!/bin/sh
set -eu
root="$HOME/services/popkart"
address=${1:?Supply the LAN address}
port=${2:-8736}
python3 -c 'import ipaddress, sys; ipaddress.IPv4Address(sys.argv[1]); assert 1024 <= int(sys.argv[2]) <= 65535' "$address" "$port"
mkdir -p "$root/releases" "$root/setup" "$HOME/.config/systemd/user"
chmod 700 "$root/setup"
for dir in "$HOME" "$HOME/services" "$root"; do
  if ! getfacl -cp "$dir" | grep -q '^user:jenkins:..x'; then setfacl -m u:jenkins:--x "$dir"; fi
done
setfacl -m u:jenkins:rwx "$root/releases"
setfacl -m u:jenkins:--x "$root/setup"
if [ ! -e "$root/setup/configured" ]; then
  touch "$root/setup/trigger-token"
  chmod 600 "$root/setup/trigger-token"
  setfacl -m u:jenkins:rw- "$root/setup/trigger-token"
fi
cat > "$HOME/.config/systemd/user/popkart.service" <<UNIT
[Unit]
Description=Popkart LAN game
After=network.target

[Service]
ExecStart=/usr/bin/python3 -m http.server $port --bind $address --directory "$root/releases/current"
Restart=on-failure
RestartSec=3
NoNewPrivileges=yes

[Install]
WantedBy=default.target
UNIT
printf 'http://%s:%s\n' "$address" "$port" > "$root/site-url"
systemctl --user daemon-reload
systemctl --user enable --now popkart.service
