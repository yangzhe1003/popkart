"""Configure Popkart with host sudo, then deploy and verify the GitHub revision."""
import argparse
import base64
import getpass
from http.cookiejar import CookieJar
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import time
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import (build_opener, HTTPCookieProcessor, HTTPRedirectHandler,
                            ProxyHandler, Request)

REPO = 'yangzhe1003/popkart'
ROOT = Path.home() / 'services/popkart'
JENKINS = 'http://127.0.0.1:18081'
PUBLIC_JENKINS = 'https://jenkins.kenshi.top'
GH = shutil.which('gh') or str(Path.home() / '.local/bin/gh')


def gh(*args, **kwargs):
    return subprocess.check_output([GH, *args, '--repo', REPO], text=True, **kwargs).strip()


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def provision():
    account = input('Jenkins 管理员账号：').strip()
    credential = getpass.getpass('Jenkins 管理员密码或 API Token（输入时不显示）：')
    authorization = base64.b64encode(f'{account}:{credential}'.encode()).decode()
    client = build_opener(ProxyHandler({}), NoRedirect(), HTTPCookieProcessor(CookieJar()))
    headers = {'Authorization': 'Basic ' + authorization}
    crumb = json.loads(client.open(Request(JENKINS + '/crumbIssuer/api/json',
                                           headers=headers), timeout=15).read())
    headers[crumb['crumbRequestField']] = crumb['crumb']
    script = (ROOT / 'deploy/provision.groovy').read_text()
    request = Request(JENKINS + '/scriptText', data=urlencode({'script': script}).encode(), headers=headers)
    with client.open(request, timeout=45) as response:
        result = response.read()
    if b'Created the project trigger credential.' not in result and b'Project trigger already prepared.' not in result:
        sys.exit('Jenkins 未确认项目任务创建成功，请查看管理员日志。')


def configure(use_jenkins_login):
    marker = ROOT / 'setup/configured'
    token = ROOT / 'setup/trigger-token'
    if marker.exists():
        return
    if not token.stat().st_size:
        if use_jenkins_login:
            try:
                provision()
            except HTTPError as error:
                sys.exit(f'Jenkins 认证或权限检查失败（HTTP {error.code}）。')
        else:
            print('首次设置将使用服务器 sudo 权限，在 Jenkins 空闲时重启一次以加载 Popkart 任务。', flush=True)
            subprocess.run(['bash', str(ROOT / 'deploy/provision-host.sh')], check=True)
    if not token.stat().st_size:
        sys.exit('Jenkins 尚未生成项目令牌。')
    gh('variable', 'set', 'JENKINS_URL', '--body', PUBLIC_JENKINS)
    with token.open('rb') as secret:
        gh('secret', 'set', 'JENKINS_API_TOKEN', stdin=secret)
    marker.touch(mode=0o600)
    token.unlink()
    print('已配置 Popkart 任务和 GitHub Actions 专用凭据。', flush=True)


def deploy():
    sha = subprocess.check_output([GH, 'api', 'repos/' + REPO + '/commits/main',
                                   '--jq', '.sha'], text=True).strip()
    # Reuse the push run for this exact SHA (including a first push before credentials existed).
    filters = ['run', 'list', '--workflow', 'deploy.yml', '--branch', 'main', '--commit', sha,
               '--limit', '1', '--json', 'databaseId,status,conclusion']
    runs = json.loads(gh(*filters))
    if not runs:
        gh('workflow', 'run', 'deploy.yml', '--ref', 'main')
        for _ in range(30):
            runs = json.loads(gh(*filters))
            if runs:
                break
            time.sleep(2)
    if not runs:
        sys.exit('GitHub 尚未返回本次运行记录，请重试。')
    run = runs[0]
    run_id = str(run['databaseId'])
    print(f'https://github.com/{REPO}/actions/runs/{run_id}', flush=True)
    watch = [GH, 'run', 'watch', run_id, '--repo', REPO, '--exit-status', '--compact']
    if run['status'] != 'completed':
        success = subprocess.run(watch).returncode == 0
    else:
        success = run['conclusion'] == 'success'
    if not success:
        attempt = gh('run', 'view', run_id, '--json', 'attempt', '--jq', '.attempt')
        gh('run', 'rerun', run_id)
        for _ in range(40):
            if gh('run', 'view', run_id, '--json', 'attempt', '--jq', '.attempt') != attempt:
                break
            time.sleep(2)
        subprocess.run(watch, check=True)
    url = (ROOT / 'site-url').read_text().strip()
    client = build_opener(ProxyHandler({}))
    if client.open(url + '/revision.txt', timeout=10).read().decode().strip() != sha:
        sys.exit('站点版本与 GitHub 提交不一致。')
    print(f'部署成功：{url}/  ({sha[:12]})')


if __name__ == '__main__':
    import fcntl
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--jenkins-login', action='store_true',
                        help='显式使用 Jenkins 管理员登录方式，在线创建部署任务')
    options = parser.parse_args()
    with (ROOT / 'setup/configure.lock').open('a') as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            sys.exit('已有初始化命令正在运行。如果旧终端停在登录提示，请先按 Ctrl+C。')
        configure(options.jenkins_login)
        deploy()
