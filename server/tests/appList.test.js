const fs = require('fs');
const os = require('os');
const path = require('path');
const { loadApps, parseServerNames } = require('../lib/appList');

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'app-hub-'));
}

function writeJson(file, data) {
  fs.writeFileSync(file, JSON.stringify(data));
  return file;
}

const BUNDLED = [
  { id: 'one', name: 'One', url: 'https://one.jblairkiel.com', description: 'd', category: 'A' },
  { id: 'two', name: 'Two', url: 'https://two.jblairkiel.com', description: 'd', category: 'B' },
];

describe('loadApps', () => {
  let dir;
  let env;

  beforeEach(() => {
    dir = tmpDir();
    env = { APPS_BUNDLED_FILE: writeJson(path.join(dir, 'bundled.json'), BUNDLED) };
  });

  it('returns the bundled list when nothing else is set', () => {
    expect(loadApps(env).map((a) => a.id)).toEqual(['one', 'two']);
  });

  it('ignores an APPS_FILE that does not exist', () => {
    env.APPS_FILE = path.join(dir, 'missing.json');
    expect(loadApps(env)).toHaveLength(2);
  });

  it('lets APPS_FILE override by id, add apps and hide apps', () => {
    env.APPS_FILE = writeJson(path.join(dir, 'local.json'), [
      { id: 'one', name: 'One renamed' },
      { id: 'two', hidden: true },
      { id: 'three', name: 'Three', url: 'https://three.jblairkiel.com', description: 'd', category: 'C' },
    ]);
    const apps = loadApps(env);
    expect(apps.map((a) => a.id)).toEqual(['one', 'three']);
    expect(apps[0]).toMatchObject({ name: 'One renamed', url: 'https://one.jblairkiel.com' });
  });

  it('fails loudly when APPS_FILE is not valid JSON', () => {
    env.APPS_FILE = path.join(dir, 'bad.json');
    fs.writeFileSync(env.APPS_FILE, '{ nope');
    expect(() => loadApps(env)).toThrow();
  });

  describe('nginx discovery', () => {
    let sites;

    beforeEach(() => {
      sites = path.join(dir, 'sites-enabled');
      const available = path.join(dir, 'sites-available');
      fs.mkdirSync(sites);
      fs.mkdirSync(available);
      fs.writeFileSync(
        path.join(available, 'new-app'),
        'server {\n  server_name new-app.jblairkiel.com; # the new one\n  listen 80;\n}\n'
      );
      fs.symlinkSync(path.join(available, 'new-app'), path.join(sites, 'new-app'));
      fs.writeFileSync(
        path.join(sites, 'misc'),
        [
          'server { server_name one.jblairkiel.com; }',
          'server { server_name apps.jblairkiel.com www.blog.jblairkiel.com blog.jblairkiel.com; }',
          'server { server_name _ localhost *.jblairkiel.com 203.0.113.5 other.example.org; }',
          '# server_name commented.jblairkiel.com;',
        ].join('\n')
      );
      fs.symlinkSync(path.join(available, 'gone'), path.join(sites, 'broken'));
      env.NGINX_SITES_DIR = sites;
      env.DISCOVERY_EXCLUDE = 'apps.jblairkiel.com';
    });

    it('adds hosts that no entry covers, and skips the rest', () => {
      const discovered = loadApps(env).filter((a) => a.discovered);
      expect(discovered.map((a) => a.url)).toEqual([
        'https://blog.jblairkiel.com',
        'https://new-app.jblairkiel.com',
      ]);
      expect(discovered[1]).toMatchObject({
        id: 'nginx-new-app.jblairkiel.com',
        name: 'New App',
        category: 'New on the server',
      });
    });

    it('does not add a host that a hidden entry covers', () => {
      env.APPS_FILE = writeJson(path.join(dir, 'local.json'), [
        { id: 'blog', url: 'https://blog.jblairkiel.com', hidden: true },
      ]);
      const urls = loadApps(env).map((a) => a.url);
      expect(urls).not.toContain('https://blog.jblairkiel.com');
      expect(urls).toContain('https://new-app.jblairkiel.com');
    });

    it('can widen the domains it looks at', () => {
      env.DISCOVERY_DOMAINS = 'jblairkiel.com, example.org';
      const urls = loadApps(env).map((a) => a.url);
      expect(urls).toContain('https://other.example.org');
    });

    it('does nothing when the sites folder is missing', () => {
      env.NGINX_SITES_DIR = path.join(dir, 'nope');
      expect(loadApps(env)).toHaveLength(2);
    });
  });
});

describe('parseServerNames', () => {
  it('reads several names across lines and ignores comments', () => {
    const text = 'server_name a.com\n  b.com; # server_name c.com;\nserver_name d.com;';
    expect(parseServerNames(text)).toEqual(['a.com', 'b.com', 'd.com']);
  });
});
