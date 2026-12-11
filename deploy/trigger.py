"""Submit an immutable source archive and follow its exact Jenkins build."""
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import time
from urllib.parse import urlsplit

JOB = 'popkart'
USER = JOB + '-actions'


def wait_for(curl, url, field):
    deadline = time.monotonic() + 11 * 60
    while time.monotonic() < deadline:
        response = subprocess.run([*curl, '--fail', url.rstrip('/') + '/api/json'],
                                  capture_output=True, text=True)
        if response.returncode == 0:
            data = json.loads(response.stdout)
            if data.get('cancelled'):
                raise RuntimeError('Jenkins cancelled the queued build')
            value = field(data)
            if value is not None:
                return value
        time.sleep(4)
    raise TimeoutError('Timed out waiting for ' + url)


def main():
    base = os.environ.get('JENKINS_URL', '').rstrip('/')
    server = urlsplit(base)
    token = os.environ.get('JENKINS_API_TOKEN')
    if server.scheme != 'https' or not server.hostname or server.username or server.query or server.fragment:
        raise SystemExit('Set the JENKINS_URL repository variable to the HTTPS controller URL.')
    if not token:
        raise SystemExit('Set the JENKINS_API_TOKEN repository secret for the project trigger account.')
    sha = os.environ['GITHUB_SHA']
    if subprocess.check_output(['git', 'rev-parse', 'HEAD'], text=True).strip() != sha:
        raise SystemExit('The checkout does not match the workflow SHA.')
    job_url = f'{base}/job/{JOB}'

    with tempfile.TemporaryDirectory() as tmp:
        directory = Path(tmp)
        netrc = directory / 'netrc'
        netrc.touch(mode=0o600)
        netrc.write_text(f'machine {server.hostname} login {USER} password {token}\n')
        curl = ['curl', '--silent', '--show-error', '--connect-timeout', '10',
                '--max-time', '240', '--netrc-file', str(netrc)]
        archive = directory / 'source.tar.gz'
        subprocess.run(['git', 'archive', '--format=tar.gz', '-o', str(archive), sha,
                        '--', 'index.html', '*.css', '*.js', 'assets', 'vendor'], check=True)
        headers = directory / 'headers'
        status = subprocess.check_output([
            *curl, '--dump-header', str(headers), '--output', '/dev/null', '--write-out', '%{http_code}',
            '--form-string', 'SOURCE_SHA=' + sha,
            '--form-string', 'RUN_NUMBER=' + os.environ['GITHUB_RUN_NUMBER'],
            '--form', 'source.tar.gz=@' + str(archive), job_url + '/buildWithParameters'
        ], text=True)
        locations = re.findall(r'(?im)^location:\s*([^\r\n]+)', headers.read_text())
        match = re.search(r'/queue/item/(\d+)/?$', urlsplit(locations[-1]).path) if locations else None
        if status != '201' or not match:
            raise SystemExit(f'Jenkins did not confirm a queue item (HTTP {status}).')
        queue_url = f'{base}/queue/item/{match.group(1)}'
        build = wait_for(curl, queue_url, lambda q: (q.get('executable') or {}).get('number'))
        build_url = f'{job_url}/{int(build)}'
        print('Following ' + build_url, flush=True)
        result = wait_for(curl, build_url, lambda b: b.get('result'))
        with open(os.environ['GITHUB_STEP_SUMMARY'], 'a') as summary:
            print(f'[Jenkins build {build}]({build_url}/) · `{sha}` · {result}', file=summary)
        if result != 'SUCCESS':
            raise SystemExit('Jenkins reported ' + str(result))


if __name__ == '__main__':
    main()
