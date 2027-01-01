"""Materialize just the local practice UI and pilot files in an empty directory.

No archive, launcher, installer, executable or user data is produced here. The
packager adds its platform-specific components after verifying the returned map.
"""
import argparse
import base64
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import subprocess


HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]


def _port(raw):
    if not raw.isascii() or not raw.isdecimal() or not 4 <= len(raw) <= 5:
        raise argparse.ArgumentTypeError('expected a local port number')
    return int(raw)


def site_args(parser, port_type=_port):
    # The tester flag is a fixed build target, never a URL supplied at runtime.
    choice = parser.add_mutually_exclusive_group(required=True)
    choice.add_argument('--site-port', type=port_type)
    choice.add_argument('--tester-site', dest='site_port', action='store_const', const='tester',
                        help='target the private test course on cyberobarg.ru')


def stage(destination, site_port, *, web_port=58618, agent_port=58715):
    ports = (web_port, agent_port) if site_port == 'tester' else (site_port, web_port, agent_port)
    if any(type(p) is not int or not 1024 <= p <= 65535 for p in ports) or len(set(ports)) != len(ports):
        raise ValueError('the practice UI, agent and any local site need distinct local ports')
    dest = Path(destination)
    if dest.is_symlink() or (dest.exists() and (not dest.is_dir() or any(dest.iterdir()))):
        raise ValueError('empty practice destination required')
    # The generator has no sockets, shell calls or imports of executable Lab modules.
    # Only the two public course dictionaries are inputs outside the explicit assets and pilot.
    command = ['node', '--permission']
    for path in [HERE, ROOT/'lab/pilot', ROOT/'assets/ascent', ROOT/'assets/trail',
                 ROOT/'school/path.mjs', ROOT/'school/lesson-titles.mjs', ROOT/'school/ascent/icons.svg']:
        command.append('--allow-fs-read=' + str(path))
    command.extend([str(HERE/'generate.mjs'), str(site_port), str(web_port), str(agent_port)])
    env = {'PATH': os.environ['PATH']}
    if os.name == 'nt':
        env['SystemRoot'] = os.environ['SystemRoot']
    result = subprocess.run(command, env=env, check=True, stdout=subprocess.PIPE, cwd=HERE)
    contents = json.loads(result.stdout)
    files = {}
    for name, encoded in contents.items():
        relative = PurePosixPath(name)
        if (not name.startswith(('lab/pilot/', 'web/', 'school/ascent/', 'assets/ascent/', 'assets/trail/'))
                or relative.as_posix() != name or '\\' in name or '..' in relative.parts):
            raise ValueError('invalid practice file name')
        files[name] = base64.b64decode(encoded, validate=True)
    if not files or any(not content for content in files.values()):
        raise ValueError('missing practice payload')
    dest.mkdir(parents=True, exist_ok=True)
    for name, content in sorted(files.items()):
        path = dest/name
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open('xb') as f:
            f.write(content)
        path.chmod(0o644)
    return {name: hashlib.sha256(data).hexdigest() for name, data in sorted(files.items())}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument('destination', type=Path)
    site_args(parser)
    parser.add_argument('--web-port', default=58618, type=_port)
    parser.add_argument('--agent-port', default=58715, type=_port)
    args = parser.parse_args()
    print(json.dumps(stage(args.destination, args.site_port, web_port=args.web_port, agent_port=args.agent_port)))
