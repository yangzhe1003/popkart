"""Publish only static files. The installed copy runs as the Jenkins OS user."""
import fcntl
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import sys
import tarfile
import tempfile
from urllib.request import ProxyHandler, build_opener

REQUIRED = {'index.html', 'app.js', 'style.css', 'vendor/three.min.js',
            'assets/models.js', 'assets/route.js', 'assets/audio/music/title_original.js'}


def is_site_file(path):
    if len(path.parts) == 1:
        return path.name == 'index.html' or path.suffix in {'.js', '.css'}
    return path.parts[0] in {'assets', 'vendor'}


def unpack(archive, stage, sha):
    with tarfile.open(archive, 'r:gz') as bundle:
        if bundle.pax_headers.get('comment') != sha:
            raise ValueError('Git archive does not match the requested commit.')
        for entry in bundle:
            path = PurePosixPath(entry.name)
            if entry.isdir():
                continue
            if path.is_absolute() or '..' in path.parts or not entry.isfile():
                raise ValueError('Unexpected archive entry: ' + entry.name)
            if not is_site_file(path):
                continue
            target = stage.joinpath(*path.parts)
            target.parent.mkdir(parents=True, exist_ok=True)
            with bundle.extractfile(entry) as source, target.open('xb') as dest:
                shutil.copyfileobj(source, dest)
    for name in REQUIRED:
        if not (stage / name).stat().st_size:
            raise ValueError('Missing site file: ' + name)
    (stage / 'revision.txt').write_text(sha + '\n')


def switch(releases, target):
    # Each caller holds the publish lock for the entire switch and health check.
    link = releases / '.next'
    link.unlink(missing_ok=True)
    link.symlink_to(target)
    link.replace(releases / 'current')


def publish(archive, sha, run_number, releases, url):
    if not re.fullmatch(r'[a-f0-9]{40}', sha) or run_number < 0:
        raise ValueError('Invalid release identifier.')
    name = f'{run_number}-{sha}'
    os.umask(0o022)
    with os.fdopen(os.open(releases / '.lock', os.O_CREAT | os.O_RDONLY, 0o644), 'rb') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        live = releases / 'current'
        previous = os.readlink(live) if live.is_symlink() else None
        if previous and int(previous.split('-', 1)[0]) > run_number:
            raise RuntimeError('A newer workflow run is already live.')
        dest = releases / name
        if not dest.exists():
            stage = Path(tempfile.mkdtemp(dir=releases))
            try:
                unpack(archive, stage, sha)
                stage.chmod(0o755)
                stage.rename(dest)
            finally:
                if stage.exists():
                    shutil.rmtree(stage)
        switch(releases, name)
        try:
            local = build_opener(ProxyHandler({}))
            with local.open(url + '/revision.txt', timeout=10) as response:
                if response.read().decode().strip() != sha:
                    raise RuntimeError('Served revision differs from the deployed commit.')
            with local.open(url + '/', timeout=10) as response:
                if '跑跑卡丁车' not in response.read().decode():
                    raise RuntimeError('The site did not return the expected home page.')
        except Exception:
            if previous:
                switch(releases, previous)
            else:
                live.unlink()
            raise
        # Retain the live release and two older revisions for rollback.
        history = sorted((p for p in releases.iterdir() if re.fullmatch(r'\d+-[0-9a-f]{40}', p.name)
                          and p != dest and p.is_dir() and not p.is_symlink()),
                         key=lambda p: int(p.name.split('-', 1)[0]), reverse=True)
        for old in history[2:]:
            shutil.rmtree(old)
        print('Published and verified ' + sha)


if __name__ == '__main__':
    archive, sha, run_number, directory, url = sys.argv[1:]
    publish(archive, sha, int(run_number), Path(directory), url.rstrip('/'))
