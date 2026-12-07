const ui = {
  init() {
    this.platformBadge = document.getElementById('platform-badge');
    this.fwBadge = document.getElementById('fw-badge');
    this.moduleBadge = document.getElementById('module-badge');
    this.cacheBadge = document.getElementById('cache-badge');
    this.statusBadge = document.getElementById('status-badge');
    this.detectAgent();
  },
  setStatus(text, variant = '') {
    if (!this.statusBadge) return;

    this.statusBadge.textContent = text;
    this.statusBadge.className = variant ? `badge ${variant}` : 'badge';
  },
  setCache(text, variant = '') {
    if (!this.cacheBadge) return;

    this.cacheBadge.textContent = text;
    this.cacheBadge.className = variant ? `badge ${variant}` : 'badge';
  },
  setMeta({ platform, firmware, module } = {}) {
    if (platform !== undefined && this.platformBadge) {
      this.platformBadge.textContent = platform;
    }

    if (firmware !== undefined && this.fwBadge) {
      this.fwBadge.textContent = firmware;
    }

    if (module !== undefined && this.moduleBadge) {
      this.moduleBadge.textContent = module;
    }
  },
  detectAgent() {
    const match = /PlayStation\s+(\d+)[/ ](\d+)\.(\d+)/.exec(navigator.userAgent);
    if (!match) return;

    const [, consoleStr, majorStr, minorStr] = match;
    const consoleNum = Number.parseInt(consoleStr, 10);
    const majorNum = Number.parseInt(majorStr, 10);
    const minorHex = Number.parseInt(minorStr, 16).toString(16).padStart(2, '0');
    const firmware = `${majorNum}.${minorHex}`;

    if (consoleNum === 4) {
      this.setMeta({ platform: 'PS4', firmware, module: 'Afterglow' });
    } else if (consoleNum === 5) {
      this.setMeta({ platform: 'PS5', firmware, module: majorNum < 3 ? 'Lapse' : 'Relapse' });
    }
  },
};

const logger = {
  verbose: true, // enable for debug logs

  init() {
    this.console = document.getElementById('console');
  },
  info(msg) {
    this.log('[+]', `${msg}`);
  },
  error(msg) {
    if (ui.statusBadge && ui.statusBadge.textContent !== 'Unsupported') {
      ui.setStatus('Error', 'danger');
    }
    this.log('[-]', `${msg}`);
  },
  debug(msg) {
    if (this.verbose) this.log('[*]', `${msg}`);
  },
  log(prefix, msg) {
    if (!this.console) return;

    this.console.append(`${prefix} ${String(msg).replace(/\n/g, `\n${prefix} `)}\n`);
    this.console.scrollTop = this.console.scrollHeight;
  },
};

window.onerror = function (message, source, line, column, error) {
  let msg = message;

  if (error && error.stack) {
    msg += `\n${error.stack}`;
  } else {
    msg += `\n@${source}:${line}:${column}`;
  }

  logger.error(msg);
  return true;
};

window.onunhandledrejection = function (event) {
  const err = event.reason;

  let msg = err && err.message ? err.message : String(err);

  if (err && err.stack) {
    msg += `\n${err.stack}`;
  }

  logger.error(msg);
};

function load_script(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = resolve;
    script.onerror = () => {
      reject(new Error(`Failed to load script: ${src}`));
    };
    document.head.appendChild(script);
  });
}

async function load_file(src) {
  const res = await fetch(src);

  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${src}`);
  }

  const buf = await res.arrayBuffer();
  return new Uint8Array(buf);
}

function wait_for_input(promptMsg) {
  logger.info(promptMsg);

  return new Promise((resolve) => {
    function onInput() {
      window.removeEventListener('click', onInput);
      window.removeEventListener('keydown', onInput);
      resolve();
    }

    window.addEventListener('click', onInput);
    window.addEventListener('keydown', onInput);
  });
}

async function ensure_cache() {
  const ac = window.applicationCache;

  if (!ac || !document.documentElement.hasAttribute('manifest')) {
    ui.setCache('Unavailable', 'warning');
    return;
  }

  if (!navigator.onLine) {
    ui.setCache('Offline Ready', '');
    logger.info('Offline mode — loading from browser cache.');
    return;
  }

  if (ac.status === ac.UNCACHED) {
    ui.setCache('Uncached', 'warning');
    return;
  }

  if (ac.status === ac.IDLE) {
    ui.setCache('Offline Ready', '');
    return;
  }

  if (ac.status === ac.UPDATEREADY) {
    try {
      ac.swapCache();
    } catch (e) {}

    ui.setCache('Updated', 'cyan');
    ui.setStatus('Tap to Reload', 'warning');
    await wait_for_input('Cache update ready — press X or click anywhere to reload.');
    location.reload();
    return new Promise(() => {});
  }

  ui.setCache('Checking...', 'warning');
  ui.setStatus('Caching', 'warning');

  await new Promise((resolve) => {
    const handlers = {};

    function cleanup() {
      for (const [event, fn] of Object.entries(handlers)) {
        ac.removeEventListener(event, fn, false);
      }
    }

    handlers.downloading = () => {
      ui.setCache('Downloading...', 'warning');
      logger.debug('Downloading files for offline cache...');
    };

    handlers.progress = (e) => {
      if (e && e.total) {
        const pct = Math.round((e.loaded / e.total) * 100);
        ui.setCache(`Caching ${pct}%`, 'warning');
      }
    };

    handlers.noupdate = () => {
      ui.setCache('Offline Ready', '');
      logger.debug('Offline cache is up to date.');
      cleanup();
      resolve();
    };

    handlers.cached = async () => {
      ui.setCache('Offline Ready', '');
      ui.setStatus('Tap to Run', 'cyan');
      cleanup();
      await wait_for_input('Cached for offline use! You may go offline now, or press X / click to run.');
      resolve();
    };

    handlers.updateready = async () => {
      try {
        ac.swapCache();
      } catch (e) {}

      ui.setCache('Updated', 'cyan');
      ui.setStatus('Tap to Reload', 'warning');
      cleanup();
      await wait_for_input('Cache update downloaded — press X or click anywhere to reload.');
      location.reload();
    };

    handlers.error = async () => {
      ui.setCache('Failed', 'danger');
      ui.setStatus('Tap to Run', 'warning');
      cleanup();
      await wait_for_input('Offline cache failed — press X or click anywhere to run online.');
      resolve();
    };

    handlers.obsolete = () => {
      ui.setCache('Obsolete', 'warning');
      cleanup();
      resolve();
    };

    for (const [event, fn] of Object.entries(handlers)) {
      ac.addEventListener(event, fn, false);
    }
  });
}

async function main() {
  ui.setStatus('Running', 'warning');

  await load_script('src/misc.js');

  try {
    version.init();
  } catch (err) {
    ui.setMeta({ platform: 'Unsupported', firmware: 'Unknown' });
    ui.setStatus('Unsupported', 'danger');
    throw err;
  }

  switch (version.console) {
    case 4:
      ui.setMeta({ platform: 'PS4', firmware: version.toString(), module: 'Afterglow' });
      await load_script('src/ps4/impl.js');
      break;
    case 5:
      ui.setMeta({
        platform: 'PS5',
        firmware: version.toString(),
        module: version.major < 3 ? 'Lapse' : 'Relapse',
      });
      await load_script('src/ps5/impl.js');
      break;
    default:
      ui.setMeta({ platform: `Console ${version.console}`, firmware: version.toString() });
      ui.setStatus('Unsupported', 'danger');
      throw new Error(`Unsupported console ${version.console}`);
  }

  await load_script('src/userland.js');
  await userland_main();

  await load_script('src/kernel.js');
  await kernel_main();

  ui.setStatus('Ready', '');
}

async function boot() {
  ui.init();
  logger.init();
  await ensure_cache();
  await main();
}

boot();
