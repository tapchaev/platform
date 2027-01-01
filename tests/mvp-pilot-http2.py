"""Offline. Render real Ansible templates and predicates, never run playbook tasks."""

from hashlib import sha256
from pathlib import Path
import unittest

from ansible.parsing.dataloader import DataLoader
from ansible.parsing.splitter import parse_kv
from ansible.playbook.block import Block
from ansible.plugins.loader import init_plugin_loader
from ansible.template import Templar, trust_as_template


DEPLOY = Path(__file__).resolve().parents[1] / 'deploy'
init_plugin_loader()
LOADER = DataLoader()
LOADER.set_basedir(str(DEPLOY))
SITE = LOADER.load((DEPLOY / 'site.yml').read_text())[0]
DOMAIN_PLAY = LOADER.load(trust_as_template((DEPLOY / 'domain.yml').read_text()))[0]
CHECK = LOADER.load((DEPLOY / 'pilot/check.yml').read_text())
ACTIVATE = LOADER.load((DEPLOY / 'pilot/activate.yml').read_text())
RELEASE = next(t for t in SITE['tasks'] if 'rescue' in t)
SUPPORT = next(t for t in CHECK if t.get('when') == 'pilot_http2 or pilot_previous_http2')
DOMAIN = 'cyberobarg.ru'
CONTEXT = dict(course_domain=DOMAIN, secure=True, accounts_port=8090, pilot_release=True,
               ansible_search_path=[str(DEPLOY)])
# SHA-256 of c14dbad0a872d6960ec1d0c7be01a96090560a4a rendered with the values above.
OLD_PILOT = '7676fa504426a78937de1ad96d3af5b67a93bafca7f18c9e6fa2d2a8d8c0a8ad'
OLD_STATIC = 'db423f34faa854e8fd23afeef77d0cff9bd1674fa25b4db96d5f6167da76ceb8'


def render(template, **context):
    variables = {**CONTEXT, **context}
    return Templar(loader=LOADER, variables=variables).template(trust_as_template(template))


def condition(expr, **context):
    return render('{{ ' + expr + ' }}', **context)


def scoped(task, **context):
    for key, value in task.get('vars', {}).items():
        context[key] = render(value, **context)
    return context


def passes(task, **context):
    context = scoped(task, **context)
    return all(condition(expr, **context) is True for expr in task['ansible.builtin.assert']['that'])


def facts(task, **context):
    context = scoped(task, **context)
    return {key: render(expr, **context) for key, expr in task['ansible.builtin.set_fact'].items()}


def edge(**context):
    return render("{{ lookup('ansible.builtin.template', 'domain/edge.conf.j2') }}", **context)


class DomainGuard(unittest.TestCase):
    tasks = DOMAIN_PLAY['tasks']
    read = next(t for t in tasks if t.get('register') == 'domain_listeners')
    guard = next(t for t in tasks if t.get('loop') == '{{ domain_listeners.results }}')
    cert = next(t for t in tasks if t.get('register') == 'pilot_tls_file')
    write = next(t for t in tasks if t.get('register') == 'listeners')

    def permits(self, saved, active, pilot=True, **options):
        pair = [dict(stat=s) for s in (saved, active)]
        context = dict(**DOMAIN_PLAY['vars'], course_domain=DOMAIN, ansible_search_path=[str(DEPLOY)],
                       pilot_credentials=dict(stat=dict(exists=pilot)), domain_listeners=dict(results=pair))
        if pilot:
            context.update(pilot_release=True, accounts_port=8090)

        def accepted(task, **loop):
            templar = Templar(loader=LOADER, variables={**context, **task.get('vars', {}), **loop, **options})
            return all(templar.evaluate_conditional(expr) for expr in task['ansible.builtin.assert']['that'])

        return accepted(self.tasks[1]) and all(accepted(self.guard, item=i) for i in pair)

    def test_domain_keeps_both_protocols_and_refuses_switches(self):
        self.assertNotIn('pilot_http2', DOMAIN_PLAY['vars'])
        for enabled in (False, True):
            config = dict(isreg=True, checksum=sha256(edge(pilot_http2=enabled).encode()).hexdigest())
            self.assertTrue(self.permits(config, config))
            self.assertTrue(self.permits(config, config, pilot_http2=enabled))
            for flag in (not enabled, 'true', 'false', 0, 1, None):
                self.assertFalse(self.permits(config, config, pilot_http2=flag))
        for pilot in (False, True):
            credentials = dict(stat=dict(exists=pilot))
            written = [item for item in self.write['loop']
                       if condition(self.write['when'], item=item, pilot_credentials=credentials)]
            self.assertEqual(written, ['http'] if pilot else ['http', 'https'])

    def test_domain_rejects_missing_mixed_or_unrecognized_pilot_files(self):
        h1 = dict(isreg=True, checksum=OLD_PILOT)
        h2 = dict(isreg=True, checksum=sha256(edge(pilot_http2=True).encode()).hexdigest())
        for bad in (dict(exists=False), dict(isreg=False, checksum=h2['checksum']),
                    dict(isreg=True, checksum='f' * 64), dict(isreg=True, checksum=OLD_STATIC)):
            self.assertFalse(self.permits(h2, bad))
            self.assertFalse(self.permits(bad, h2))
            self.assertFalse(self.permits(bad, bad))
        self.assertFalse(self.permits(h1, h2))
        self.assertFalse(self.permits(h2, h1))
        for option in (dict(pilot_release=False), dict(no_accounts=True), dict(course_domain='other.invalid'),
                       dict(edge='/other'), dict(accounts_port=8080), dict(web_port=8090)):
            self.assertFalse(self.permits(h2, h2, **option))

    def test_domain_distinguishes_bootstrap_from_missing_pilot_credentials(self):
        missing = dict(exists=False)
        static = dict(isreg=True, checksum=OLD_STATIC)
        self.assertTrue(self.permits(missing, missing, pilot=False, course_domain='other.invalid'))
        self.assertTrue(self.permits(static, static, pilot=False, pilot_http2=False))
        self.assertFalse(self.permits(static, static, pilot=False, pilot_http2=True))
        self.assertFalse(self.permits(static, static, pilot=False, pilot_release=True))
        for flag in (False, True):
            config = dict(isreg=True, checksum=sha256(edge(pilot_http2=flag).encode()).hexdigest())
            self.assertFalse(self.permits(config, missing, pilot=False))
            self.assertFalse(self.permits(missing, config, pilot=False))
            self.assertFalse(self.permits(config, config, pilot=False, course_domain='other.invalid'))

    def test_domain_preflight_is_read_only_and_prevents_http_fallback(self):
        self.assertEqual(self.read['ansible.builtin.stat']['checksum_algorithm'], 'sha256')
        self.assertEqual(self.read['loop'], ['/etc/daymayr-edge/https.conf', '/etc/nginx/conf.d/daymayr-edge.conf'])
        self.assertLess(self.tasks.index(self.read), self.tasks.index(self.guard))
        self.assertLess(self.tasks.index(self.guard), self.tasks.index(self.cert))
        for task in self.tasks[:self.tasks.index(self.cert) + 1]:
            self.assertTrue({'ansible.builtin.stat', 'ansible.builtin.assert'}.intersection(task))
        self.assertEqual(self.cert['loop'], ['fullchain.pem', 'privkey.pem'])
        self.assertTrue(self.cert['ansible.builtin.stat']['follow'])
        for pilot in (False, True):
            self.assertIs(condition(self.cert['when'], pilot_credentials=dict(stat=dict(exists=pilot))), pilot)
        for stat, failed in [(dict(exists=False), True), (dict(isreg=False), True),
                             (dict(isreg=True, size=0), True), (dict(isreg=True, size=1), False)]:
            self.assertIs(condition(self.cert['failed_when'], pilot_tls_file=dict(stat=stat)), failed)


class PilotHttp2(unittest.TestCase):
    def test_exact_delta(self):
        baseline = edge()
        self.assertEqual(sha256(baseline.encode()).hexdigest(), OLD_PILOT)
        self.assertEqual(edge(pilot_http2=False), baseline)
        anchor = f'    listen 18443 ssl;\n    server_name {DOMAIN} www.{DOMAIN};\n'
        self.assertEqual(baseline.count(anchor), 1)
        self.assertEqual(edge(pilot_http2=True), baseline.replace(anchor, anchor + '    http2 on;\n'))
        for context in [dict(secure=False), dict(pilot_release=False), dict(no_accounts=True),
                        dict(course_domain='other.invalid')]:
            self.assertEqual(edge(**context, pilot_http2=True), edge(**context))

    def test_flag_is_an_explicit_pilot_boolean(self):
        self.assertNotIn('pilot_http2', SITE['vars'])
        task = SITE['tasks'][0]
        for flag, pilot, allowed in [(True, True, True), (False, True, True), (False, False, True),
                                     (True, False, False), ('true', True, False), ('false', True, False),
                                     (1, True, False), (None, True, False)]:
            self.assertEqual(passes(task, revision='a' * 40, web_port=8081, pilot_audit_only=False,
                                    pilot_http2=flag, pilot_release=pilot), allowed)

    def test_audit_fails_closed_before_service_tasks(self):
        first = SITE['tasks'][0]
        self.assertEqual(first['ansible.builtin.assert']['that'][0], 'pilot_audit_only is boolean')
        self.assertIs(SITE['vars']['pilot_audit_only'], False)
        end = next(t for t in SITE['tasks'] if t.get('ansible.builtin.meta') == 'end_host')
        for raw in ['{"pilot_audit_only":true}', '{"pilot_audit_only":true,"pilot_http2":true}']:
            values = LOADER.load(raw)
            self.assertTrue(passes(first, revision='a' * 40, web_port=8081, **values))
            self.assertTrue(condition(end['when'], **values))
            self.assertFalse(passes(first, revision='a' * 40, web_port=8081, pilot_release=False, **values))
        invalid = [parse_kv('pilot_audit_only=' + value) for value in ('true', 'false', 'tru', '1')]
        invalid.extend([dict(pilot_audit_only=x) for x in (None, 1, 0, [], {})])
        for values in invalid:
            self.assertFalse(passes(first, **values))

    def test_forward_and_reverse_migration(self):
        templates = next(t for t in CHECK if 'no_account_template' in t.get('ansible.builtin.set_fact', {}))
        remember = next(t for t in CHECK if 'pilot_previous_http2' in t.get('ansible.builtin.set_fact', {}))
        allow = next(t for t in CHECK if t.get('loop') == '{{ active_edge.results }}')
        reload_when = next(t['when'] for t in ACTIVATE if t.get('ansible.builtin.include_tasks') == 'https.yml')
        new = sha256(edge(pilot_http2=True).encode()).hexdigest()
        for flags in ({}, dict(pilot_http2=False), dict(pilot_http2=True)):
            hashes = facts(templates, **flags)
            self.assertEqual(set(hashes.values()), {OLD_STATIC, OLD_PILOT, new})
            for checksum in (OLD_STATIC, OLD_PILOT, new, 'f' * 64):
                item = dict(stat=dict(isreg=True, checksum=checksum))
                self.assertEqual(passes(allow, item=item, **hashes), checksum in (OLD_STATIC, OLD_PILOT, new))
                if checksum == 'f' * 64:
                    continue
                active = dict(results=[item, item])
                selection = facts(remember, active_edge=active, **hashes, **flags)
                enabled = flags.get('pilot_http2', checksum == new)
                self.assertIs(selection['pilot_previous_http2'], checksum == new)
                self.assertIs(selection['pilot_http2'], enabled)
                self.assertIs(condition(SUPPORT['when'], **selection), enabled or checksum == new)
                self.assertEqual(sha256(edge(**selection).encode()).hexdigest(), new if enabled else OLD_PILOT)
                self.assertEqual(condition(reload_when, **hashes, **selection, route_template=dict(changed=False),
                                           active_edge=active), checksum != (new if enabled else OLD_PILOT))

    def test_paired_config_and_site_identity(self):
        guard = next(t for t in CHECK if any('active_edge.results[0].stat.checksum' in expr
                     for expr in t.get('ansible.builtin.assert', {}).get('that', [])))
        new = sha256(edge(pilot_http2=True).encode()).hexdigest()
        proxy = condition("lookup('ansible.builtin.template', 'domain/proxy.inc.j2') | hash('sha256')", web_port=8081)
        for disk, active, original_proxy, audience, allowed in [
                (new, new, True, 'pilot', True), (OLD_PILOT, new, True, 'pilot', False),
                (new, new, False, 'pilot', False), (new, new, True, 'regular', False)]:
            config = dict(results=[dict(stat=dict(checksum=x)) for x in (disk, active)])
            static = dict(stat=dict(isreg=True, checksum=proxy if original_proxy else 'f' * 64))
            container = dict(State=dict(Running=True), Config=dict(Labels={'com.daymayr.audience': audience}))
            self.assertEqual(passes(guard, active_edge=config, pilot_proxy=static, web_port=8081, previous='a' * 40,
                                    no_account_template=OLD_STATIC, current=dict(exists=True, container=container)), allowed)

    def test_probe_runs_after_activation_or_restore(self):
        include = 'ansible.builtin.include_tasks'
        self.assertEqual(RELEASE['block'][-2][include], 'pilot/activate.yml')
        self.assertEqual(RELEASE['rescue'][0][include], 'pilot/rollback.yml')
        self.assertTrue(condition(RELEASE['rescue'][0]['when']))
        rollback = LOADER.load((DEPLOY / 'pilot/rollback.yml').read_text())[0]['block']
        self.assertEqual(rollback[0]['ansible.builtin.copy']['src'], '{{ route_template.backup_file }}')
        self.assertEqual(rollback[0]['ansible.builtin.copy']['dest'], '/etc/daymayr-edge/https.conf')
        self.assertEqual(rollback[1][include], 'https.yml')
        for task in rollback:
            self.assertTrue(condition(task['when'], route_template=dict(backup_file='fixture')))
        route = next(t for t in ACTIVATE if t.get('register') == 'route_template')
        self.assertTrue(route['ansible.builtin.template']['backup'])
        self.assertLess(ACTIVATE.index(route), next(i for i, t in enumerate(ACTIVATE) if t.get(include) == 'https.yml'))

    def test_build_support_before_activation(self):
        Block.load(SUPPORT, loader=LOADER)
        nginx, curl, probe, requirements, warning = SUPPORT['block']
        self.assertEqual(nginx['ansible.builtin.command']['argv'], ['nginx', '-V'])
        self.assertEqual(curl['ansible.builtin.command']['argv'], ['curl', '--disable', '--version'])
        self.assertIs(curl['failed_when'], False)
        for version, module, allowed in [('1.28.3', 'http_v2', True), ('1.25.1', 'http_v2', True),
                                         ('1.25.0', 'http_v2', False), ('unknown', 'http_v2', False),
                                         ('1.28.3', 'http_v2_extra', False)]:
            build = f'nginx version: nginx/{version} (Ubuntu)\nconfigure arguments: --with-{module}_module'
            self.assertEqual(passes(requirements, pilot_nginx_build=dict(stderr=build), pilot_protocol_probe=True), allowed)
        for version, feature, protocol, allowed in [('7.50.0', 'HTTP2', 'https', True), ('8.7.1', 'HTTP2', 'https', True),
                                                    ('7.49.1', 'HTTP2', 'https', False), ('8.7.1', 'HTTP20', 'https', False),
                                                    ('8.7.1', 'HTTP2', 'http', False), ('unknown', 'HTTP2', 'https', False)]:
            client = f'curl {version} (example)\nProtocols: {protocol}\nFeatures: SSL {feature} UnixSockets'
            actual = facts(probe, pilot_curl_build=dict(rc=0, stdout=client))
            self.assertIs(actual['pilot_protocol_probe'], allowed)
        missing = facts(probe, pilot_curl_build=dict(rc=2))
        self.assertIs(missing['pilot_protocol_probe'], False)
        self.assertTrue(condition(warning['when'], **missing))
        self.assertFalse(condition(requirements['when'], pilot_http2=False))
        self.assertTrue(condition(requirements['when'], pilot_http2=True))
        good = 'nginx version: nginx/1.28.3\nconfigure arguments: --with-http_v2_module'
        self.assertFalse(passes(requirements, pilot_nginx_build=dict(stderr=good), **missing))

    def test_probe_is_local_and_skips_unrelated_deployments(self):
        probe = RELEASE['block'][-1]['block'][0]
        self.assertFalse(condition(probe['when'], pilot_release=False))
        self.assertFalse(condition(probe['when'], pilot_http2=False, pilot_previous_http2=False))
        self.assertFalse(condition(probe['when'], pilot_http2=False, pilot_previous_http2=True, pilot_protocol_probe=False))
        self.assertEqual(probe['loop'], ['--http2', '--http1.1'])
        for item in probe['loop']:
            args = [render(arg, item=item) for arg in probe['ansible.builtin.command']['argv']]
            self.assertEqual(args[0:2], ['curl', '--disable'])
            self.assertEqual(args[args.index('--noproxy') + 1], DOMAIN)
            self.assertEqual(args[args.index('--resolve') + 1], DOMAIN + ':18443:127.0.0.1')
            self.assertEqual(args[-1], f'https://{DOMAIN}:18443/healthz')
            self.assertIn(item, args)
            self.assertFalse(set(args).intersection(['-k', '--insecure', '-L', '--location']))

    def test_probe_confirms_actual_protocol_in_both_directions(self):
        for rollback, block in [(False, RELEASE['block'][-1]), (True, RELEASE['rescue'][1])]:
            Block.load(block, loader=LOADER)
            probe = block['block'][0]
            for previous, target in [(False, True), (True, False), (True, True)]:
                ctx = scoped(block, pilot_http2=target, pilot_previous_http2=previous, pilot_protocol_probe=True)
                self.assertTrue(condition(probe['when'], **ctx))
                expected = previous if rollback else target
                self.assertIs(ctx['expect_http2'], expected)
                for item in probe['loop']:
                    good = '2 200' if expected and item == '--http2' else '1.1 200'
                    for rc, stdout in [(0, '2 200'), (0, '1.1 200'), (0, '2 500'), (28, good)]:
                        self.assertEqual(condition(probe['until'], item=item, **ctx,
                                                   pilot_tls_probe=dict(rc=rc, stdout=stdout)), rc == 0 and stdout == good)


if __name__ == '__main__':
    unittest.main()
