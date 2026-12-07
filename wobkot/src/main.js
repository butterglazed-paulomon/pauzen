const ui = {
  init() {
    this.platformBadge = document.getElementById('platform-badge');
    this.fwBadge = document.getElementById('fw-badge');
    this.moduleBadge = document.getElementById('module-badge');
    this.statusBadge = document.getElementById('status-badge');
  },
  setStatus(text, variant = '') {
    if (!this.statusBadge) return;

    this.statusBadge.textContent = text;
    this.statusBadge.className = variant ? `badge ${variant}` : 'badge';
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

ui.init();
logger.init();
main();
